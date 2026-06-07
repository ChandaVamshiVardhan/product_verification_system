# Product Verification System

A full-stack warehouse product lifecycle verification platform built for Flipkart's Supply Chain Digital Automation team.

## Features

### Core
- **Bulk CSV Import** — Upload CSVs with millions of rows; processed in 10,000-row batches via PostgreSQL upsert. No memory overflow.
- **On-floor Product Validation** — Scan a product's WID via barcode (camera) or manual entry. Capture a product photo. Instantly see EAN, manufacturing date, and expiry date. Every event is logged.
- **Verification Reports** — Date-range reports with pagination and CSV download.

### Optional (Implemented)
- **Role-Based Auth** — JWT-secured login. Two roles: `admin` and `operator`.
  - Admin: upload CSV, view/download reports, manage users
  - Operator: validate products only
- **User Management** — Admin can create/enable/disable accounts.
- **AI Date Extraction** — When `ANTHROPIC_API_KEY` is set, Claude Vision analyzes the captured product photo, extracts manufacturing and expiry dates, and compares them against the database (`MATCH` / `MISMATCH` / `UNABLE_TO_EXTRACT`).

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend | FastAPI (Python 3.11) |
| Database | PostgreSQL 16 |
| ORM | SQLAlchemy 2.0 |
| Auth | JWT (python-jose + bcrypt) |
| Frontend | React 18 + TypeScript + Vite |
| Styling | Tailwind CSS |
| Barcode scan | html5-qrcode |
| Camera | react-webcam |
| AI (optional) | Claude Vision API (Anthropic) |

---

## Prerequisites

- Python 3.11+
- Node.js 18+
- PostgreSQL 16 running locally

---

## Setup & Run (Local Development)

### 1. Clone the repository

```bash
git clone https://github.com/ChandaVamshiVardhan/product_verification_system.git
cd product_verification_system
```

### 2. Set up the database

Create a PostgreSQL database:

```sql
CREATE DATABASE product_verification;
```

### 3. Configure the backend

```bash
cd backend
cp .env.example .env
```

Open `backend/.env` and set your values:

```env
DATABASE_URL=postgresql://postgres:<your-password>@localhost:5432/product_verification
SECRET_KEY=any-long-random-string-here
UPLOAD_DIR=./uploads
ANTHROPIC_API_KEY=          # optional — leave blank to disable AI feature
```

### 4. Install backend dependencies and start the server

```bash
# Inside the backend/ folder
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate

pip install -r requirements.txt

uvicorn app.main:app --reload --port 8000
```

- Backend API: **http://localhost:8000**
- Interactive API docs: **http://localhost:8000/docs**

> On first startup the app automatically creates all database tables and seeds a default `admin` account.

### 5. Install frontend dependencies and start the dev server

Open a **second terminal**:

```bash
cd frontend
npm install
npm run dev
```

- Frontend: **http://localhost:3000**

The Vite dev server proxies all `/api` requests to the backend on port 8000 — no extra configuration needed.

### Default login credentials

| Username | Password | Role |
|----------|----------|------|
| `admin` | `admin123` | Admin |

---

## End-to-End Test Walkthrough

Follow these steps to verify every feature after starting the app.

### 1. Login
Go to **http://localhost:3000** → log in as `admin / admin123`.

### 2. Upload product data (Admin)
- Navigate to **Upload CSV**.
- Drag-and-drop `sample_data.csv` (16 rows, included in repo) for a quick test,  
  or upload the full `product_data.csv` (10 M rows, ~438 MB) to test at scale.
- You should see "Import Complete" with the row count.

### 3. Validate a product (Operator)
- Navigate to **Validate**.
- Type any WID from the uploaded file (e.g. `WH-001-A` from sample, or `18739945` from the full file).
- Or click 📷 to open the barcode scanner and scan the product's barcode with your camera.
- Optionally tap **Capture Photo** → photograph the product label → submit.
- The EAN, Manufacturing Date, and Expiry Date are displayed instantly.
- If `ANTHROPIC_API_KEY` is set, the AI match result (MATCH / MISMATCH) also appears.

### 4. View reports (Admin)
- Navigate to **Reports**.
- Set a date range (e.g. today ↔ today) → **Generate Report**.
- The validation events you just created appear in the table.
- Click **↓ Download CSV** to export.

### 5. Create an operator account (Admin)
- Navigate to **Users** → fill in username, password, select role = Operator → **Create User**.
- Log out → log in as the new operator → confirm they can only access the Validate page.

---

## CSV Format

```csv
WID,EAN,Manufacturing_Date,Expiry_Date
WH-001-A,8901234567890,2024-01-15,2026-01-15
WH-002-A,7501234567890,2023-12-01,2025-12-01
```

| Column | Description |
|--------|-------------|
| `WID` | Unique Warehouse ID (primary key). Duplicate WIDs are **upserted** (updated). |
| `EAN` | European Article Number / barcode ID |
| `Manufacturing_Date` | Format: `YYYY-MM-DD` |
| `Expiry_Date` | Format: `YYYY-MM-DD` |

`sample_data.csv` (16 rows) is included in the root of the repo.

---

## Architecture

```
┌──────────────────────┐    HTTP / JSON     ┌──────────────────────┐
│  React Frontend       │◄──────────────────►│  FastAPI Backend      │
│  Vite dev :3000       │   proxied /api/    │  uvicorn :8000        │
└──────────────────────┘                    └──────────┬────────────┘
                                                        │ SQLAlchemy
                                            ┌───────────▼────────────┐
                                            │   PostgreSQL 16         │
                                            │                         │
                                            │  products  (wid PK)     │
                                            │  validation_events      │
                                            │  users                  │
                                            └─────────────────────────┘
```

### Database Schema

**products**
- `wid` VARCHAR PRIMARY KEY — unique per physical item
- `ean` VARCHAR INDEXED — product barcode
- `manufacturing_date` DATE
- `expiry_date` DATE
- `created_at` TIMESTAMP

**validation_events**
- `id` SERIAL PRIMARY KEY
- `wid` FK → products
- `verified_by` VARCHAR — username
- `verified_at` TIMESTAMP INDEXED — used for date-range report queries
- `image_path` VARCHAR — filename under `/uploads/`
- `ai_extracted_mfg_date`, `ai_extracted_exp_date` VARCHAR
- `ai_match` VARCHAR — MATCH | MISMATCH | UNABLE_TO_EXTRACT

**users**
- `id`, `username` (unique), `password_hash`, `role`, `is_active`, `created_at`

### Scalability Design Decisions

1. **CSV ingestion at scale**: File is read once with `await file.read()`, decoded to a string, then iterated row-by-row via `csv.DictReader` and inserted via PostgreSQL `INSERT ... ON CONFLICT DO UPDATE` in batches of 10,000 rows.
2. **Fast lookups**: `wid` is the primary key (B-tree index). `verified_at` is indexed for report queries. `ean` is indexed for product-level lookups.
3. **Report pagination**: Returns max 500 rows per page with total count. CSV download streams the full result set.
4. **Connection pooling**: SQLAlchemy configured with `pool_size=20`, `max_overflow=10`, `pool_pre_ping=True`.

---

## API Reference

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/auth/login` | — | Get JWT token |
| GET | `/api/auth/me` | Any | Current user info |
| POST | `/api/auth/users` | Admin | Create user |
| GET | `/api/auth/users` | Admin | List all users |
| PATCH | `/api/auth/users/{id}/toggle` | Admin | Enable/disable user |
| POST | `/api/products/upload` | Admin | Bulk CSV import |
| GET | `/api/products/{wid}` | Any | Get product by WID |
| POST | `/api/validation/` | Any | Log validation event |
| GET | `/api/reports/` | Admin | Date-range report (paginated) |
| GET | `/api/reports/download` | Admin | Download report as CSV |

Full interactive docs: **http://localhost:8000/docs**

---

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `DATABASE_URL` | — | PostgreSQL connection string |
| `SECRET_KEY` | — | JWT signing key — use a long random string |
| `UPLOAD_DIR` | `./uploads` | Directory where product photos are saved |
| `ANTHROPIC_API_KEY` | `` (empty) | Enables AI date extraction when set |

---

## Project Structure

```
product_verification_system/
├── backend/
│   ├── app/
│   │   ├── main.py            # FastAPI app, CORS, table init, admin seed
│   │   ├── config.py          # Pydantic settings (reads .env)
│   │   ├── database.py        # SQLAlchemy engine + session
│   │   ├── models.py          # ORM models: Product, ValidationEvent, User
│   │   ├── schemas.py         # Pydantic request/response schemas
│   │   ├── auth.py            # JWT helpers + dependency guards
│   │   └── routers/
│   │       ├── auth.py        # Login, user CRUD
│   │       ├── products.py    # CSV upload (streaming batch upsert), product lookup
│   │       ├── validation.py  # Validate product, log event, AI image analysis
│   │       └── reports.py     # Date-range reports + CSV download
│   ├── requirements.txt
│   ├── .env.example
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── App.tsx            # Routing + role-based protected routes
│   │   ├── api/index.ts       # Axios client with JWT interceptor
│   │   ├── context/AuthContext.tsx
│   │   ├── components/
│   │   │   ├── Layout.tsx
│   │   │   ├── BarcodeScanner.tsx   # html5-qrcode camera wrapper
│   │   │   └── CameraCapture.tsx    # react-webcam photo capture
│   │   └── pages/
│   │       ├── LoginPage.tsx
│   │       ├── UploadPage.tsx       # Admin: drag-drop CSV upload
│   │       ├── ValidatePage.tsx     # Operator: scan + verify + photo
│   │       ├── ReportsPage.tsx      # Admin: date-range reports
│   │       └── UsersPage.tsx        # Admin: user management
│   ├── vite.config.ts         # Proxies /api → :8000
│   ├── package.json
│   └── Dockerfile
├── docker-compose.yml         # Optional containerised deployment
├── sample_data.csv            # 16-row test file
├── .env.example
└── README.md
```

---

## Optional: Docker Deployment

A `docker-compose.yml` is included for containerised deployment (PostgreSQL + backend + nginx + frontend in one command).

```bash
cp .env.example .env   # set SECRET_KEY and optionally ANTHROPIC_API_KEY
docker compose up --build
```

App available at **http://localhost** once all containers are healthy.
