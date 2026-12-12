# CLAUDE.md - InvoiceFlow Project Rules

> Project-specific rules for Claude Code. This file is read automatically.

---

## Project Overview

**Project Name:** InvoiceFlow
**Description:** GST-aware invoicing SaaS for freelancers and small agencies in India:
clients, invoices with line items, PDF + email delivery, paid/overdue tracking, dashboard.

**Tech Stack:**
- Backend: FastAPI + Python 3.11+
- Frontend: React + Vite + TypeScript
- Database: PostgreSQL + SQLAlchemy 2.0 + Alembic
- Auth: Email/Password + Google OAuth (JWT access + refresh)
- UI: Tailwind CSS + shadcn/ui + Framer Motion
- PDF: reportlab · Email: SMTP

---

## Project Structure

```
invoiceflow/
├── backend/
│   ├── app/
│   │   ├── main.py, config.py, database.py, exceptions.py, dependencies.py
│   │   ├── models/
│   │   │   ├── base.py               # TimestampMixin, SoftDeleteMixin
│   │   │   ├── user.py               # User, RefreshToken
│   │   │   ├── business_profile.py
│   │   │   ├── client.py
│   │   │   └── invoice.py            # Invoice, InvoiceItem, enums
│   │   ├── schemas/                  # auth, user, settings, client, invoice, dashboard
│   │   ├── routers/                  # auth, settings, clients, invoices, dashboard
│   │   ├── services/                 # auth, client, invoice, gst, pdf, email, dashboard
│   │   ├── auth/                     # jwt.py, google.py
│   │   └── utils/validators.py       # GSTIN, pincode, state code
│   ├── alembic/
│   ├── tests/
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/ui/            # shadcn/ui + GlassCard, GradientButton, AnimatedInput...
│   │   ├── components/layout/        # AppShell (sidebar), PageWrapper, MeshBackground
│   │   ├── components/{auth,clients,invoices,dashboard}/
│   │   ├── pages/
│   │   ├── hooks/                    # React Query hooks per resource
│   │   ├── services/                 # api.ts (axios) + per-resource services
│   │   ├── context/AuthContext.tsx
│   │   ├── types/
│   │   └── lib/                      # cn(), formatINR(), dates
│   └── package.json
├── docker-compose.yml, docker-compose.dev.yml, .env.example
├── .github/workflows/ci.yml
├── .claude/commands/  skills/  agents/  PRPs/
```

---

## Code Standards

### Python (Backend)
```python
# ALWAYS use type hints
def get_client(db: Session, user_id: int, client_id: int) -> Client:
    ...

# ALWAYS add docstrings for public functions
def create_invoice(db: Session, user_id: int, data: InvoiceCreate) -> Invoice:
    """
    Create a draft invoice with items and computed GST.

    Args:
        db: Database session
        user_id: Owner of the invoice
        data: Invoice creation data

    Returns:
        Created Invoice object
    """
```

- Routers stay thin: validate, call a service, return a response schema.
- Services raise custom exceptions; `main.py` maps them to HTTP responses.
- Never return ORM objects directly; always use Pydantic response models.

### TypeScript (Frontend)
```typescript
// ALWAYS define interfaces for props and data
interface Invoice {
  id: number;
  invoice_number: string;
  status: 'draft' | 'sent' | 'paid' | 'cancelled';
  is_overdue: boolean;
  total: string;   // Decimal from API arrives as string; never parseFloat for math
}

// NO any types allowed
const fetchInvoice = async (id: number): Promise<Invoice> => { ... };
```

- Server state via React Query; no duplicating server data in useState.
- Format money with `formatINR()` (Intl.NumberFormat 'en-IN', INR). Display only, no client-side money math
  except the live preview on the invoice form, which is cosmetic (the server is the source of truth).

---

## Multi-Tenancy Rules (CRITICAL)

- Every Client, Invoice and BusinessProfile has `user_id`.
- **Every** query filters by `current_user.id`. Services take `user_id` as a parameter.
- Accessing another user's record returns **404** (not 403), so existence isn't leaked.
- When creating an invoice, verify `client_id` belongs to the current user.

---

## Money and GST Rules (CRITICAL)

- All money is `Decimal`; DB columns `Numeric(12, 2)`. Never `float`.
- Round with `quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)` per line and per tax component.
- Totals are always computed on the server; ignore client-sent totals.
- `item.amount = quantity * rate`; tax per item = `amount * gst_rate / 100`.
- Intra-state (business `state_code` == client `state_code`): CGST = SGST = tax / 2.
- Inter-state: IGST = full tax.
- Allowed GST rates: 0, 5, 12, 18, 28.
- GST logic lives in `services/gst.py` as pure functions, heavily unit-tested.

---

## Module-Specific Rules

### Business Profile
- One per user; `PUT /settings` upserts.
- Creating an invoice without a profile → 400 ("Set up business profile first").
- Frontend: after login, redirect to /settings until a profile exists.

### Clients
- Soft delete only. Deleted clients are hidden and cannot be invoiced.
- Deleting a client with `sent` invoices → 409.
- `state_code` required.

### Invoices
- Seller with a GSTIN → **Tax Invoice** (Rule 46). Seller without one → **Bill of Supply** (Rule 49): GST forced to 0.
  The seller GSTIN is snapshotted on the invoice (`supplier_gstin`); `document_type` is derived from it.
- B2B (client has a GSTIN): HSN/SAC is required on every item.
- Status ∈ {draft, sent, paid, cancelled}. Transitions: draft→sent, draft→cancelled,
  sent→paid, sent→cancelled. Others → 409.
- Only drafts can be edited or deleted.
- Overdue = `status == sent and due_date < today` (computed, returned as `is_overdue`).
- Number format `{prefix}/{YY-YY}/{seq:04d}` (e.g. `INV/26-27/0001`), max 16 characters (CGST Rule 46(b));
  prefix is 1–5 letters/digits. Unique per user,
  sequence restarts each 1 April. Generate inside the insert transaction with a
  unique constraint on (user_id, invoice_number).
- `/send`: build PDF → send email → only then set `sent`. SMTP failure → 502, stays draft.
- `/send` requires the client to have an email (400 otherwise).

---

## Forbidden Patterns

### Backend
- ❌ `print()`: use `logging`
- ❌ `float` for money
- ❌ Plain-text passwords or refresh tokens: bcrypt passwords, hash refresh tokens
- ❌ Hardcoded secrets: use environment variables
- ❌ Raw SQL strings: use the ORM
- ❌ Queries not scoped to the current user
- ❌ Skipping input validation

### Frontend
- ❌ `any` type
- ❌ `console.log` in production
- ❌ Async calls without error handling (show a toast)
- ❌ Inline styles: use Tailwind classes
- ❌ Plain `parseFloat` math on money values

---

## UI Rules

- Follow `skills/FRONTEND.md`: PageWrapper on every page, GlassCard for cards,
  GradientButton for primary actions, AnimatedInput for inputs, AnimatedList for lists,
  MeshBackground on auth pages.
- Use shadcn/ui for tables, dialogs, dropdowns, tabs, toasts, date pickers.
- Logged-in pages use an AppShell with sidebar: Dashboard, Invoices, Clients, Settings.
- Invoice status badges: draft (gray), sent (blue), overdue (red), paid (green), cancelled (muted).
- Destructive actions (delete, cancel) require a confirm dialog.
- Responsive down to mobile width.

---

## API Conventions

- All endpoints prefixed with `/api/v1/`
- Plural resources: `/clients`, `/invoices`; actions as `POST /invoices/{id}/send`
- Lists paginated: `?page=1&page_size=20` → `{items, total, page, page_size}`
- Status codes: 200, 201, 204, 400, 401, 404, 409, 422, 429 (rate limit), 502 (email failure)
- Error body: `{"error": {"code": "NOT_FOUND", "message": "Client not found"}}`
- `GET /health` → `{"status": "healthy"}`

---

## Authentication

### JWT Configuration
- Access token expires: 30 minutes
- Refresh token expires: 7 days, rotated on every refresh, stored hashed, revoked on logout
- Algorithm: HS256
- Rate limit login/register (e.g. 5/minute per IP)

### OAuth Providers
- Google OAuth 2.0 enabled
- Always verify the state parameter for CSRF protection
- Google user with an existing email account → link `google_id` to that account

---

## Environment Variables

```env
# Database
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/invoiceflow

# Auth
SECRET_KEY=your-secret-key-change-in-production
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=30
REFRESH_TOKEN_EXPIRE_DAYS=7

# Google OAuth
GOOGLE_CLIENT_ID=your-client-id
GOOGLE_CLIENT_SECRET=your-client-secret

# App
FRONTEND_URL=http://localhost:3000
ALLOWED_ORIGINS=http://localhost:3000

# Email (SMTP)
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_USERNAME=
SMTP_PASSWORD=
SMTP_FROM_EMAIL=invoices@example.com
SMTP_USE_TLS=true

# Frontend
VITE_API_URL=http://localhost:8000
```

---

## Development Commands

```bash
# Backend
cd backend
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload

# Frontend
cd frontend
npm install
npm run dev

# Docker
docker-compose up -d

# Tests
pytest backend/tests -v --cov=backend/app --cov-fail-under=80
cd frontend && npm test

# Linting
ruff check backend/ && mypy backend/app --ignore-missing-imports
cd frontend && npm run lint && npm run type-check
```

---

## Testing Rules

- Mock SMTP and Google in tests; never call real services.
- Must cover: GST split (intra/inter, mixed rates, rounding), numbering across financial-year
  boundaries, every status transition, overdue logic, soft delete, dashboard totals,
  PDF output, **cross-user access returns 404 on every resource**, token refresh/logout.

---

## Commit Message Format

```
feat(invoices): add mark-paid endpoint
fix(gst): correct IGST rounding
refactor(clients): extract search query
test(auth): cover refresh rotation
docs: update README
```

---

## Skills Reference

| Task | Skill to Read |
|------|---------------|
| Database models | skills/DATABASE.md |
| API + Auth | skills/BACKEND.md |
| React + UI | skills/FRONTEND.md |
| Testing | skills/TESTING.md |
| Deployment | skills/DEPLOYMENT.md |

---

## Agent Coordination

For complex tasks, the ORCHESTRATOR coordinates:
- DATABASE-AGENT → models + migrations
- BACKEND-AGENT → API, auth, GST, PDF, email
- FRONTEND-AGENT → pages + components
- TEST-AGENT → testing
- REVIEW-AGENT → security + code review
- DEVOPS-AGENT → Docker + CI/CD

Read agent definitions in `/agents/`.
