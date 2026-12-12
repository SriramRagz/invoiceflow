# INITIAL.md - InvoiceFlow Product Definition

> Lets freelancers create invoices, send them to clients, and track which ones are paid.

---

## PRODUCT

### Name
InvoiceFlow

### Description
InvoiceFlow is a GST-aware invoicing app for freelancers and small agencies in India.
A user signs up, saves their business details, keeps a list of clients, creates invoices
with line items and GST, downloads or emails them as PDFs, marks them paid, and sees
how much is billed, paid and outstanding on a dashboard.

### Target User
Freelancers and small agencies in India.

### Type
- [x] SaaS (Software as a Service)

---

## TECH STACK

### Backend
- [x] FastAPI + Python 3.11+

### Frontend
- [x] React + Vite + TypeScript

### Database
- [x] PostgreSQL + SQLAlchemy 2.0 + Alembic

### Authentication
- [x] Email/Password + Google OAuth (JWT access + refresh tokens)

### UI Framework
- [x] Tailwind CSS + shadcn/ui + Framer Motion

### Payments
- [ ] None. Invoices are marked paid manually.

### Other
- [x] PDF generation (reportlab; pure Python, no system libraries)
- [x] Email sending via SMTP (settings from env vars)

---

## MODULES

### Module 1: Authentication (Required)

**Description:** User accounts. Every piece of data belongs to exactly one user.

**Models:**
- User: id, email (unique), hashed_password (nullable for Google-only users), full_name,
  is_active, is_verified, oauth_provider, google_id, avatar_url, created_at, updated_at
- RefreshToken: id, user_id, token_hash, expires_at, revoked, created_at

**API Endpoints:**
- POST /api/v1/auth/register - Create new account
- POST /api/v1/auth/login - Login with email/password
- POST /api/v1/auth/refresh - Refresh access token (rotates refresh token)
- POST /api/v1/auth/logout - Revoke refresh token
- GET  /api/v1/auth/me - Get current user profile
- PUT  /api/v1/auth/me - Update profile (name)
- GET  /api/v1/auth/google - Start Google OAuth (with state parameter)
- GET  /api/v1/auth/google/callback - Finish Google OAuth, issue tokens

**Frontend Pages:**
- /login - Login page (email/password + "Continue with Google")
- /register - Registration page
- /auth/callback - Google OAuth landing page
- /profile - User profile page (protected)

---

### Module 2: Business Profile (Settings)

**Description:** The sender details printed on the user's invoices. One per user.

**Models:**
```
BusinessProfile:
  - id, user_id (FK, unique)
  - business_name: str (required)
  - gstin: str (15 chars, optional, validated format)
  - email, phone: str
  - address_line1, address_line2, city: str
  - state: str (Indian state name)
  - state_code: str (2-digit GST state code, e.g. "29" Karnataka)
  - pincode: str (6 digits)
  - invoice_prefix: str (default "INV")
  - default_gst_rate: decimal (default 18.00)
  - bank_details: text (optional, printed on invoice)
  - created_at, updated_at
```

**API Endpoints:**
```
GET  /api/v1/settings   - Get current user's business profile (404 until created)
PUT  /api/v1/settings   - Create or update it
```

**Frontend Pages:**
```
/settings - Business profile form (shown as onboarding step after first login)
```

---

### Module 3: Clients

**Description:** The people and companies a user invoices.

**Models:**
```
Client:
  - id, user_id (FK)
  - name: str (required)
  - company: str (optional)
  - email: str (optional, validated)
  - phone: str (optional)
  - gstin: str (optional, validated format)
  - address_line1, address_line2, city: str
  - state: str
  - state_code: str (required; decides CGST+SGST vs IGST)
  - pincode: str
  - is_deleted, deleted_at (soft delete)
  - created_at, updated_at
```

**API Endpoints:**
```
GET    /api/v1/clients        - List own clients (search, paginated)
POST   /api/v1/clients        - Create
GET    /api/v1/clients/{id}   - Get one (with invoice count and outstanding total)
PUT    /api/v1/clients/{id}   - Update
DELETE /api/v1/clients/{id}   - Soft delete (409 if client has unpaid invoices)
```

**Frontend Pages:**
```
/clients            - List with search
/clients/new        - Create form
/clients/{id}       - Detail (info + their invoices)
/clients/{id}/edit  - Edit form
```

---

### Module 4: Invoices

**Description:** GST invoices with line items, PDF output and email delivery.

**Models:**
```
Invoice:
  - id, user_id (FK)
  - invoice_number: str (unique per user, e.g. "INV/26-27/0001", max 16 chars per GST Rule 46; sequence restarts
    each Indian financial year, 1 April to 31 March)
  - client_id (FK -> clients, must belong to same user)
  - issue_date: date
  - due_date: date (>= issue_date)
  - status: enum (draft, sent, paid, cancelled)
  - tax_type: enum (intra_state, inter_state), from business vs client state_code
  - subtotal, cgst_amount, sgst_amount, igst_amount, total: decimal(12,2)
  - currency: "INR"
  - notes: text (optional)
  - sent_at, paid_at: datetime (nullable)
  - payment_reference: str (optional, e.g. UPI ref)
  - created_at, updated_at

InvoiceItem:
  - id, invoice_id (FK, cascade delete)
  - description: str
  - hsn_sac: str (optional)
  - quantity: decimal(10,2) (> 0)
  - rate: decimal(12,2) (>= 0)
  - gst_rate: decimal(5,2) (0, 5, 12, 18 or 28)
  - amount: decimal(12,2)
  - position: int
```

"Overdue" is computed, never stored: `status == sent and due_date < today`.

**API Endpoints:**
```
GET    /api/v1/invoices                 - List own (filter: status incl. overdue,
                                          client_id, date range; paginated)
POST   /api/v1/invoices                 - Create draft with items
GET    /api/v1/invoices/{id}            - Get one with items and client
PUT    /api/v1/invoices/{id}            - Update (draft only)
DELETE /api/v1/invoices/{id}            - Delete (draft only)
POST   /api/v1/invoices/{id}/send       - Email PDF to client; draft -> sent
POST   /api/v1/invoices/{id}/mark-paid  - sent -> paid
POST   /api/v1/invoices/{id}/cancel     - draft/sent -> cancelled
GET    /api/v1/invoices/{id}/pdf        - Download PDF
```

**Status rules:** draft→sent, draft→cancelled, sent→paid, sent→cancelled. Everything else → 409.

**Frontend Pages:**
```
/invoices            - List with status tabs (All, Draft, Sent, Overdue, Paid)
/invoices/new        - Create form with dynamic line items and live total preview
/invoices/{id}       - Detail/preview with actions (Send, Mark paid, Cancel, Download PDF)
/invoices/{id}/edit  - Edit form (drafts only)
```

---

### Module 5: Dashboard

**Description:** Overview of the user's business.

**API Endpoints:**
```
GET /api/v1/dashboard/summary
  -> total_billed, total_paid, total_outstanding, overdue_count, overdue_amount,
     invoice_counts_by_status, this_month_billed, this_month_paid
     (draft and cancelled excluded from money totals)
GET /api/v1/dashboard/recent-invoices?limit=5
```

**Frontend Pages:**
```
/dashboard - Stat cards (billed, paid, outstanding, overdue) + recent invoices
/          - Redirects to /dashboard (logged in) or /login
```

---

## MVP SCOPE

### Must Have (MVP)
- [x] User registration and login (email/password + Google)
- [ ] Save business profile (onboarding after first login)
- [ ] Create, edit, search and delete clients
- [ ] Create GST invoices with line items; correct CGST+SGST or IGST split
- [ ] Download invoice as PDF
- [ ] Email invoice PDF to client
- [ ] Mark invoice paid; overdue detection
- [ ] Dashboard with totals

### Nice to Have (Post-MVP)
- Online payments (Razorpay / Stripe / Dodo)
- Recurring invoices and payment reminders
- Forgot-password / email verification
- Multi-currency, admin panel

---

## ACCEPTANCE CRITERIA

### Authentication
- [ ] User can register and log in with email/password
- [ ] User can sign in with Google (state parameter verified)
- [ ] Access token refresh works; logout revokes the refresh token
- [ ] Protected routes redirect to /login
- [ ] A user can never read or change another user's clients, invoices or settings (404)

### Business Profile
- [ ] First login sends the user to /settings until a profile exists
- [ ] Invalid GSTIN or pincode is rejected

### Clients
- [ ] CRUD + search works; deleted clients disappear from lists
- [ ] Deleting a client with unpaid invoices returns 409

### Invoices
- [ ] Invoice numbers are unique per user, sequential, restart each financial year
- [ ] Same-state client → CGST + SGST; other-state client → IGST
- [ ] All money is Decimal, rounded to 2 places; totals computed on the server
- [ ] Only drafts can be edited or deleted; invalid status changes return 409
- [ ] PDF shows business, client, items, tax split and total
- [ ] Send emails the PDF; on SMTP failure the invoice stays draft and the UI shows an error
- [ ] Overdue tab shows only sent invoices past due date

### Dashboard
- [ ] Totals match the user's invoices

### Quality
- [ ] All API endpoints documented in OpenAPI
- [ ] Backend test coverage 80%+
- [ ] Frontend TypeScript strict mode passes, no `any`
- [ ] Docker builds and runs successfully

---

## SPECIAL REQUIREMENTS

### Security
- [x] Rate limiting on auth endpoints
- [x] Input validation on all endpoints
- [x] SQL injection prevention (ORM only)
- [x] XSS prevention
- [x] CSRF protection on OAuth (state parameter)
- [x] Every query scoped to the current user
- [x] Refresh tokens stored hashed

### Integrations
- [x] Email service (SMTP) for sending invoices
- [ ] Payments: none
- [ ] File uploads: none

---

## AGENTS

| Agent | Role | Works On |
|-------|------|----------|
| DATABASE-AGENT | Models and migrations | User, RefreshToken, BusinessProfile, Client, Invoice, InvoiceItem |
| BACKEND-AGENT | API endpoints, services, GST, PDF, email | All modules' backends |
| FRONTEND-AGENT | Pages and components | All modules' frontends |
| DEVOPS-AGENT | Docker, CI/CD, environments | Infrastructure |
| TEST-AGENT | Unit and integration tests | All code |
| REVIEW-AGENT | Security and code quality audit | All code |

---

# READY?

```bash
/generate-prp INITIAL.md
```

Then:

```bash
/execute-prp PRPs/invoiceflow-prp.md
```
