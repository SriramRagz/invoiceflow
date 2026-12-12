# PRP: InvoiceFlow

> Implementation blueprint for parallel agent execution

---

## METADATA

| Field | Value |
|-------|-------|
| **Product** | InvoiceFlow |
| **Type** | SaaS |
| **Version** | 1.0 |
| **Created** | 2026-12-12 |
| **Complexity** | Medium |
| **Source** | INITIAL.md, CLAUDE.md |

---

## PRODUCT OVERVIEW

**Description:** GST-aware invoicing app for freelancers and small agencies in India.
Users sign up, save business details, manage clients, create GST invoices with line items,
download/email them as PDFs, mark them paid, and track billed/paid/outstanding on a dashboard.

**Value Proposition:** Correct Indian GST invoices (CGST+SGST vs IGST, financial-year numbering)
in under a minute, with a clear view of who still owes money, without spreadsheets or
heavyweight accounting software.

**MVP Scope:**
- [ ] Register / login with email+password or Google
- [ ] Business profile onboarding (name, GSTIN, state, address)
- [ ] Client CRUD + search + soft delete
- [ ] GST invoices with line items and correct tax split
- [ ] PDF download and email to client
- [ ] Mark paid, overdue detection
- [ ] Dashboard totals + recent invoices

---

## TECH STACK

| Layer | Technology | Skill Reference |
|-------|------------|-----------------|
| Backend | FastAPI + Python 3.11+ | skills/BACKEND.md |
| Frontend | React + TypeScript + Vite | skills/FRONTEND.md |
| Database | PostgreSQL + SQLAlchemy 2.0 + Alembic | skills/DATABASE.md |
| Auth | JWT (python-jose) + bcrypt (passlib) + Google OAuth (httpx) | skills/BACKEND.md |
| UI | Tailwind CSS + shadcn/ui + Framer Motion | skills/FRONTEND.md |
| Data fetching | Axios + TanStack React Query | skills/FRONTEND.md |
| PDF | reportlab | — |
| Email | SMTP (aiosmtplib) | — |
| Rate limiting | slowapi | — |
| Testing | pytest + pytest-cov; Vitest + React Testing Library + MSW | skills/TESTING.md |
| Deployment | Docker + Docker Compose + GitHub Actions | skills/DEPLOYMENT.md |

**Extra backend requirements** (on top of skills/BACKEND.md): `email-validator`, `reportlab`,
`aiosmtplib`, `slowapi`, `pytest`, `pytest-asyncio`, `pytest-cov`, `ruff`, `mypy`.

---

## AGENT MAPPING

```yaml
DATABASE-AGENT:
  models: [User, RefreshToken, BusinessProfile, Client, Invoice, InvoiceItem]
  skills: [skills/DATABASE.md]

BACKEND-AGENT:
  modules: [Auth, BusinessProfile, Clients, Invoices, Dashboard]
  skills: [skills/BACKEND.md]

FRONTEND-AGENT:
  modules: [Auth, BusinessProfile, Clients, Invoices, Dashboard]
  skills: [skills/FRONTEND.md]

DEVOPS-AGENT:
  tasks: [Dockerfiles, docker-compose (db, backend, frontend), .env.example, CI]
  skills: [skills/DEPLOYMENT.md]

TEST-AGENT:
  coverage: [All modules, 80%+ backend]
  skills: [skills/TESTING.md]

REVIEW-AGENT:
  review: [Multi-tenancy isolation, auth/OAuth security, money correctness, performance]
```

---

## DATABASE MODELS

All tables use `TimestampMixin` (created_at, updated_at). Money = `Numeric(12,2)`. Never Float.

### User
- id (PK), email (unique, indexed), hashed_password (nullable), full_name, is_active (default true),
  is_verified (default false), oauth_provider (nullable: "google"), google_id (unique, nullable, indexed), avatar_url
- Relationships: business_profile (1:1), clients (1:N), invoices (1:N), refresh_tokens (1:N)

### RefreshToken
- id, user_id (FK users, CASCADE, indexed), token_hash (unique, sha256 of token), expires_at, revoked (default false)

### BusinessProfile
- id, user_id (FK users, CASCADE, **unique**), business_name, gstin, email, phone,
  address_line1, address_line2, city, state, state_code (2 chars), pincode (6 chars),
  invoice_prefix (default "INV"), default_gst_rate (Numeric(5,2), default 18.00), bank_details (Text)

### Client (+ SoftDeleteMixin)
- id, user_id (FK users, CASCADE, indexed), name, company, email, phone, gstin,
  address_line1, address_line2, city, state, state_code (required), pincode
- Index: (user_id, is_deleted), (user_id, name)

### Invoice
- id, user_id (FK, CASCADE, indexed), client_id (FK clients, RESTRICT), invoice_number,
  financial_year (e.g. "2026-27"), sequence (int), issue_date, due_date,
  status (Enum: draft, sent, paid, cancelled; default draft),
  tax_type (Enum: intra_state, inter_state), subtotal, cgst_amount, sgst_amount, igst_amount, total,
  currency (default "INR"), notes, sent_at, paid_at, payment_reference
- Unique: (user_id, invoice_number), (user_id, financial_year, sequence)
- Index: (user_id, status, due_date), (user_id, client_id)
- CHECK: due_date >= issue_date

### InvoiceItem
- id, invoice_id (FK invoices, CASCADE, indexed), description, hsn_sac, quantity (Numeric(10,2)),
  rate (Numeric(12,2)), gst_rate (Numeric(5,2)), amount (Numeric(12,2)), position (int)

---

## API CONTRACT (shared by backend and frontend agents)

Both agents MUST use exactly these shapes. Decimal fields serialize as **strings** (`"1180.00"`).

```typescript
// frontend/src/types/index.ts  (mirrors backend Pydantic schemas)
export interface User { id: number; email: string; full_name: string | null; avatar_url: string | null; oauth_provider: string | null; created_at: string; }
export interface TokenPair { access_token: string; refresh_token: string; token_type: 'bearer'; }

export interface BusinessProfile {
  id: number; business_name: string; gstin: string | null; email: string | null; phone: string | null;
  address_line1: string | null; address_line2: string | null; city: string | null;
  state: string; state_code: string; pincode: string | null;
  invoice_prefix: string; default_gst_rate: string; bank_details: string | null;
}

export interface Client {
  id: number; name: string; company: string | null; email: string | null; phone: string | null;
  gstin: string | null; address_line1: string | null; address_line2: string | null; city: string | null;
  state: string; state_code: string; pincode: string | null; created_at: string;
}
export interface ClientDetail extends Client { invoice_count: number; outstanding_total: string; }

export type InvoiceStatus = 'draft' | 'sent' | 'paid' | 'cancelled';
export interface InvoiceItem { id?: number; description: string; hsn_sac: string | null; quantity: string; rate: string; gst_rate: string; amount?: string; position: number; }
export interface Invoice {
  id: number; invoice_number: string; client: Pick<Client, 'id' | 'name' | 'company' | 'email'>;
  issue_date: string; due_date: string; status: InvoiceStatus; is_overdue: boolean;
  tax_type: 'intra_state' | 'inter_state';
  subtotal: string; cgst_amount: string; sgst_amount: string; igst_amount: string; total: string;
  currency: 'INR'; notes: string | null; sent_at: string | null; paid_at: string | null;
  payment_reference: string | null; created_at: string;
}
export interface InvoiceDetail extends Invoice { items: InvoiceItem[]; }
export interface InvoiceCreate { client_id: number; issue_date: string; due_date: string; notes?: string; items: Omit<InvoiceItem, 'id' | 'amount'>[]; }

export interface Paginated<T> { items: T[]; total: number; page: number; page_size: number; }
export interface DashboardSummary {
  total_billed: string; total_paid: string; total_outstanding: string;
  overdue_count: number; overdue_amount: string;
  invoice_counts_by_status: Record<InvoiceStatus | 'overdue', number>;
  this_month_billed: string; this_month_paid: string;
}
export interface ApiError { error: { code: string; message: string } }
```

---

## MODULES

### Module 1: Authentication
**Agents:** DATABASE-AGENT + BACKEND-AGENT + FRONTEND-AGENT

**Backend Endpoints:**
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | /api/v1/auth/register | Create account → 201 User (rate limited) |
| POST | /api/v1/auth/login | Form (username, password) → TokenPair (rate limited) |
| POST | /api/v1/auth/refresh | `{refresh_token}` → new TokenPair; old token revoked (rotation) |
| POST | /api/v1/auth/logout | `{refresh_token}` → 204, token revoked |
| GET | /api/v1/auth/me | Current User |
| PUT | /api/v1/auth/me | Update full_name |
| GET | /api/v1/auth/google | Redirect to Google with signed `state` (short-lived JWT or cookie) |
| GET | /api/v1/auth/google/callback | Verify state, exchange code, upsert/link user, redirect to `{FRONTEND_URL}/auth/callback#access_token=..&refresh_token=..` |

**Frontend Pages:**
| Route | Page | Components |
|-------|------|------------|
| /login | LoginPage | MeshBackground, GlassCard, LoginForm, AnimatedInput, GradientButton, GoogleLoginButton |
| /register | RegisterPage | MeshBackground, GlassCard, RegisterForm |
| /auth/callback | AuthCallbackPage | Reads tokens from URL hash, stores them, clears hash, redirects |
| /profile | ProfilePage | AppShell, GlassCard, profile form |

Also: `AuthContext`, `ProtectedRoute`, `RequireBusinessProfile` guard (redirects to /settings if GET /settings → 404).

---

### Module 2: Business Profile
**Agents:** BACKEND-AGENT + FRONTEND-AGENT

**Backend Endpoints:**
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/v1/settings | Current user's profile (404 if none) |
| PUT | /api/v1/settings | Upsert; validates GSTIN regex, pincode `^\d{6}$`, state_code in GST state list |

**Frontend Pages:**
| Route | Page | Components |
|-------|------|------------|
| /settings | SettingsPage | AppShell, GlassCard, BusinessProfileForm (state dropdown sets state + state_code), onboarding banner when no profile |

---

### Module 3: Clients
**Agents:** BACKEND-AGENT + FRONTEND-AGENT

**Backend Endpoints:**
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/v1/clients?search=&page=&page_size= | List own, non-deleted, paginated |
| POST | /api/v1/clients | Create → 201 |
| GET | /api/v1/clients/{id} | ClientDetail (invoice_count, outstanding_total) |
| PUT | /api/v1/clients/{id} | Update |
| DELETE | /api/v1/clients/{id} | Soft delete → 204; 409 if any `sent` invoices |

**Frontend Pages:**
| Route | Page | Components |
|-------|------|------------|
| /clients | ClientsPage | AppShell, search input, shadcn Table / AnimatedList, empty state |
| /clients/new | ClientCreatePage | ClientForm |
| /clients/:id | ClientDetailPage | GlassCard info, client's invoices list, delete confirm dialog |
| /clients/:id/edit | ClientEditPage | ClientForm |

---

### Module 4: Invoices
**Agents:** BACKEND-AGENT + FRONTEND-AGENT

**Backend Endpoints:**
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/v1/invoices?status=&client_id=&from=&to=&page= | List own; `status=overdue` supported |
| POST | /api/v1/invoices | Create draft; 400 if no business profile; 404 if client not own/deleted |
| GET | /api/v1/invoices/{id} | InvoiceDetail |
| PUT | /api/v1/invoices/{id} | Replace fields + items (draft only, else 409) |
| DELETE | /api/v1/invoices/{id} | Delete (draft only, else 409) → 204 |
| POST | /api/v1/invoices/{id}/send | PDF → email → status sent; 400 if client has no email; 502 on SMTP failure |
| POST | /api/v1/invoices/{id}/mark-paid | `{paid_at?, payment_reference?}`; sent → paid |
| POST | /api/v1/invoices/{id}/cancel | draft/sent → cancelled |
| GET | /api/v1/invoices/{id}/pdf | `application/pdf`, filename `{invoice_number}.pdf` |

**Key service logic (`services/gst.py`, `services/invoice_service.py`):**
```python
# gst.py: pure functions
def financial_year(d: date) -> str: ...            # 2026-12-12 -> "2026-27"; 2027-03-31 -> "2026-27"; 2027-04-01 -> "2027-28"
def compute_totals(items, business_state_code, client_state_code) -> Totals: ...
#   per item: amount = q(quantity*rate); tax = q(amount*gst_rate/100)
#   intra: cgst += q(tax/2); sgst += tax - q(tax/2)   (halves always sum to tax)
#   inter: igst += tax
#   total = subtotal + cgst + sgst + igst

# invoice_service.py: numbering inside the create transaction
#   SELECT max(sequence) ... WHERE user_id=? AND financial_year=? FOR UPDATE (or retry on IntegrityError)
#   invoice_number = f"{prefix}-{fy}-{seq:04d}"
```

**Frontend Pages:**
| Route | Page | Components |
|-------|------|------------|
| /invoices | InvoicesPage | AppShell, shadcn Tabs (All/Draft/Sent/Overdue/Paid), table, StatusBadge |
| /invoices/new | InvoiceCreatePage | InvoiceForm: client select, dates, LineItemsEditor (add/remove rows), live TotalsPreview |
| /invoices/:id | InvoiceDetailPage | Invoice preview, actions: Send, Mark paid (dialog), Cancel (confirm), Download PDF, Edit (draft) |
| /invoices/:id/edit | InvoiceEditPage | InvoiceForm (drafts only; others redirect to detail) |

---

### Module 5: Dashboard
**Agents:** BACKEND-AGENT + FRONTEND-AGENT

**Backend Endpoints:**
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/v1/dashboard/summary | DashboardSummary (draft + cancelled excluded from money totals) |
| GET | /api/v1/dashboard/recent-invoices?limit=5 | Invoice[] newest first |

**Frontend Pages:**
| Route | Page | Components |
|-------|------|------------|
| /dashboard | DashboardPage | AppShell, 4 StatCards (GlassCard), recent invoices AnimatedList, "New invoice" GradientButton |
| / | redirect | → /dashboard if logged in, else /login |

---

## FILE OWNERSHIP (prevents parallel agents overwriting each other)

Phase 1 creates **all shared files**, including stubs, so Phase 2 agents only touch their own module's files.

| Shared file | Created in Phase 1 by | Phase 2 rule |
|-------------|----------------------|--------------|
| backend/app/main.py | BACKEND (foundation) | Already includes ALL 5 routers; do not edit |
| backend/app/routers/{auth,settings,clients,invoices,dashboard}.py | BACKEND (foundation), as empty `APIRouter` stubs | Each module agent fills only its own router |
| backend/app/dependencies.py | BACKEND (foundation): `get_db`, `get_current_user` (fully implemented, JWT decode) | Do not edit |
| backend/app/auth/jwt.py | BACKEND (foundation): hash/verify password, create/decode tokens | Auth agent may add, not change signatures |
| backend/app/models/* | DATABASE | Do not edit; report needed changes to orchestrator |
| frontend/src/App.tsx | FRONTEND (foundation): ALL routes wired to placeholder pages | Do not edit; replace the placeholder page files |
| frontend/src/types/index.ts | FRONTEND (foundation): exact API CONTRACT above | Do not edit |
| frontend/src/services/api.ts | FRONTEND (foundation) | Do not edit |
| frontend/src/components/layout/AppShell.tsx | FRONTEND (foundation) | Do not edit |

Module-to-module dependencies in Phase 2:
- Invoices backend needs `client_service.get_client(db, user_id, id)` and `settings` lookup. Invoices
  agent queries the models directly via its own small helpers rather than waiting on other agents.
- Dashboard backend queries Invoice model directly.

---

## PHASE EXECUTION PLAN

**Phase 1: Foundation (4 agents in parallel)**
- DATABASE-AGENT: base mixins, all 6 models, `database.py`, Alembic init + env.py, initial migration
- BACKEND-AGENT: requirements.txt, main.py (CORS from ALLOWED_ORIGINS, exception handlers → error body format,
  slowapi, /health, all routers included), config.py, exceptions.py, dependencies.py, auth/jwt.py, router stubs,
  utils/validators.py (GSTIN regex, pincode, GST state code table)
- FRONTEND-AGENT: Vite react-ts, Tailwind + shadcn/ui init, Framer Motion, React Query, React Router,
  types/index.ts (contract), services/api.ts (with refresh interceptor), lib/ (cn, formatINR, dates),
  skill components (GlassCard, GradientButton, PageWrapper, AnimatedList, AnimatedInput, MeshBackground),
  AppShell with sidebar, App.tsx with all routes → placeholder pages, Toaster
- DEVOPS-AGENT: backend/Dockerfile, frontend/Dockerfile + nginx.conf, docker-compose.yml (db, backend, frontend; frontend nginx port mapped `3000:80`),
  docker-compose.dev.yml, .env.example (all vars from CLAUDE.md), .gitignore, .github/workflows/ci.yml

**Validation Gate 1:** pip install, alembic upgrade head, npm install, npm run build, docker-compose config

**Phase 2: Modules (5 backend + frontend pairs, all in parallel)**
- Auth: register/login/refresh/logout/me/Google + Login/Register/Callback/Profile pages, AuthContext, guards
- Business Profile: settings endpoints + SettingsPage with onboarding
- Clients: CRUD + soft delete + pages
- Invoices: GST service, numbering, status machine, PDF, email + list/create/detail/edit pages
- Dashboard: summary + recent + DashboardPage

**Validation Gate 2:** ruff check, ruff format --check, mypy, npm run lint, npm run type-check, npm run build

**Phase 3: Quality (3 agents in parallel)**
- TEST-AGENT: pytest (conftest with Postgres test DB, mocked SMTP + Google), RTL tests; 80%+ backend coverage.
  Required: GST split + rounding, FY numbering boundaries (31 Mar / 1 Apr), every status transition,
  overdue, soft delete 409, dashboard totals, PDF bytes start with `%PDF`, **cross-user 404 on every resource**,
  refresh rotation + logout
- REVIEW-AGENT: OWASP checklist, user scoping on every query, OAuth state, token storage, Decimal everywhere,
  N+1 (eager load items/client), indexes, bundle size
- RESEARCH-AGENT: FastAPI/React best practices, dependency advisories, GST invoice field requirements

**Final Validation:** full test suite, docker build, docker-compose up, health checks

---

## VALIDATION GATES

| Gate | Commands |
|------|----------|
| 1 | `pip install -r backend/requirements.txt`, `alembic upgrade head`, `cd frontend && npm install && npm run build`, `docker-compose config` |
| 2 | `ruff check backend/`, `mypy backend/app --ignore-missing-imports`, `cd frontend && npm run lint && npm run type-check` |
| 3 | `pytest backend/tests --cov=backend/app --cov-fail-under=80`, `cd frontend && npm test` |
| Final | `docker-compose up -d`, `curl -f localhost:8000/health`, `curl -f localhost:3000` |

---

## ENVIRONMENT VARIABLES

```env
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/invoiceflow
SECRET_KEY=your-secret-key-change-in-production
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=30
REFRESH_TOKEN_EXPIRE_DAYS=7
GOOGLE_CLIENT_ID=your-client-id
GOOGLE_CLIENT_SECRET=your-client-secret
FRONTEND_URL=http://localhost:3000
ALLOWED_ORIGINS=http://localhost:3000
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_USERNAME=
SMTP_PASSWORD=
SMTP_FROM_EMAIL=invoices@example.com
SMTP_USE_TLS=true
VITE_API_URL=http://localhost:8000
```

The app must start and work **without** Google or SMTP credentials: the Google button shows
"not configured", and Send returns a clear 502/503 message. Everything else works.

---

## NEXT STEP

Execute with parallel agents:
/execute-prp PRPs/invoiceflow-prp.md
