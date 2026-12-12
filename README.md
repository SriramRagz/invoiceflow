# InvoiceFlow

**Simple GST invoicing for freelancers and small agencies in India.**

Live app: https://srv2173019.hstgr.cloud

---

## What is InvoiceFlow?

InvoiceFlow helps you make GST invoices without spreadsheets or manual tax maths.

You add your business details once, add your clients, and create invoices.
The app works out the GST for you, gives you a ready PDF, and shows you who has
paid and who still owes you money.

---

## Who is it for?

- Freelancers (designers, developers, writers, consultants)
- Small agencies and studios
- Anyone in India who sends invoices and needs the GST split done right

---

## What can you do with it?

| Feature | What it means for you |
|---------|----------------------|
| Sign up and log in | Your own private account. Nobody else can see your data. |
| Business profile | Enter your name, address, state and GSTIN once. They print on every invoice. |
| Clients | Keep a list of the people and companies you bill. Search them any time. |
| Invoices | Add items, pick a GST rate, and the totals are calculated for you. |
| Automatic GST | Same state as you: CGST + SGST. Different state: IGST. The app decides. |
| PDF download | One click gives you a clean, ready-to-send invoice PDF. |
| Payment tracking | Mark invoices as sent or paid. Late ones show up as overdue. |
| Dashboard | See total billed, paid, outstanding and overdue at a glance. |

---

## How it works (for users)

```mermaid
flowchart TD
    A[Sign up / Log in] --> B[Fill in your business profile<br/>name, address, state, GSTIN]
    B --> C[Add your clients]
    C --> D[Create an invoice<br/>add items and GST rate]
    D --> E{Is the client in<br/>your state?}
    E -- Yes --> F[CGST + SGST<br/>half each]
    E -- No --> G[IGST<br/>full rate]
    F --> H[Save invoice<br/>number like INV/26-27/0001]
    G --> H
    H --> I[Download PDF and send it]
    I --> J{Has the client paid?}
    J -- Yes --> K[Mark as Paid]
    J -- Not yet, past due date --> L[Shows as Overdue]
    K --> M[Dashboard updates<br/>billed, paid, outstanding]
    L --> M
```

### A quick GST example

You are in **Karnataka** and bill **Rs. 10,000** at **18% GST**:

| Client is in | Tax | Total |
|--------------|-----|-------|
| Karnataka (same state) | CGST Rs. 900 + SGST Rs. 900 | Rs. 11,800 |
| Maharashtra (other state) | IGST Rs. 1,800 | Rs. 11,800 |

If your business has **no GSTIN**, the app makes a **Bill of Supply** with no
tax, as GST rules require.

---

## How it is built (for developers)

```mermaid
flowchart LR
    U[User's browser] -->|HTTPS| T[Traefik<br/>web server + free SSL]
    T -->|pages| F[Frontend<br/>React + TypeScript]
    T -->|/api| B[Backend<br/>FastAPI + Python]
    B --> D[(PostgreSQL<br/>database)]
    B --> P[PDF maker]
    B -.optional.-> E[Email SMTP]
    B -.optional.-> G[Google sign-in]
```

| Part | Technology |
|------|-----------|
| Frontend | React, TypeScript, Vite, Tailwind CSS, shadcn/ui |
| Backend | FastAPI (Python), SQLAlchemy, Alembic |
| Database | PostgreSQL |
| Login | Email + password with JWT tokens (Google sign-in optional) |
| PDF | ReportLab |
| Hosting | Hostinger VPS, Docker Compose, Traefik with automatic HTTPS |
| Tests | pytest (backend, 97% coverage), Vitest (frontend) |

### How this project was made

```mermaid
flowchart LR
    A[Idea] --> B[INITIAL.md<br/>describe the product]
    B --> C["/generate-prp<br/>build plan"]
    C --> D["/execute-prp<br/>AI agents write the code"]
    D --> E[Tests and<br/>security review]
    E --> F[Run locally]
    F --> G[Deploy to<br/>Hostinger VPS]
```

Built with Claude Code from the MicroSaaS template, using parallel agents for the
database, backend, frontend and tests.

---

## Run it on your computer

You need: Docker Desktop, Python 3.11+, Node.js 20+.

```bash
# 1. Settings
cp .env.example backend/.env      # then edit backend/.env

# 2. Database
docker compose -f docker-compose.dev.yml up -d db

# 3. Backend (terminal 1)
cd backend
python -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/alembic upgrade head
.venv/bin/uvicorn app.main:app --reload --port 8000

# 4. Frontend (terminal 2)
cd frontend
npm install
npm run dev -- --port 5173
```

Open http://localhost:5173. API docs: http://localhost:8000/docs

### Run the tests

```bash
cd backend && .venv/bin/pytest --cov
cd frontend && npm test
```

---

## Project folders

```
backend/     FastAPI app: models, API routes, GST logic, PDF, email, tests
frontend/    React app: pages, components, API calls
PRPs/        The build plan the AI agents followed
agents/      Instructions for each AI agent
skills/      Code patterns the agents used
INITIAL.md   The product description everything started from
```

---

## Coming next

- Online payments (Razorpay / Stripe)
- Email invoices to clients
- Recurring invoices and payment reminders
- Forgot password
