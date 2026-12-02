# TenantOS — Multi-Tenant B2B SaaS Architecture

TenantOS is a full-stack multi-tenant B2B SaaS platform built from scratch using **HTML5, CSS3, Vanilla JavaScript, Node.js, Express.js, and MongoDB** (with zero frontend UI frameworks).

Multiple companies share a single application deployment while keeping their users, projects, workspace settings, subscription plans, and audit logs strictly isolated.

---

## Key Capabilities

- **3-Role RBAC Model**
  - **Super Admin (`super_admin`)**: Platform overview KPIs, organization CRUD (create, edit, suspend, cascade delete), cross-tenant user management, and global audit logs.
  - **Company Admin (`company_admin`)**: Company dashboard, team member CRUD with plan seat caps, workspace projects CRUD, demo subscription tier switching, company branding/settings, and company audit logs.
  - **Employee (`employee`)**: Company workspace overview, project collaboration (create/update stage & priority based on company policy), team directory, plan info, and personal password management.
- **Server-Side Tenant Isolation**
  - Client-supplied `tenantId` or `role` values are never trusted for authorization.
  - Every authenticated request verifies the `HttpOnly` JWT cookie and loads fresh `User` + `Tenant` state from MongoDB (`src/middleware/auth.js`).
  - Suspended organizations and disabled user accounts are blocked immediately across all endpoints.
- **Modern Vanilla SaaS UI**
  - Responsive sidebar drawer, sticky top navbar, dynamic tenant brand accent color, SVG donut & bar charts, skeleton loaders, accessible modal dialogs, toast notifications, debounced search, filters, and pagination.

---

## Tech Stack

- **Frontend:** HTML5, CSS3 (Design Tokens, Grid/Flexbox), Vanilla ES Modules (`fetch` API, custom SVG charts)
- **Backend:** Node.js, Express.js, Helmet, CORS, Express Rate Limit, Cookie Parser
- **Database:** MongoDB + Mongoose ODM (compound `{ tenantId: 1, ... }` indexes)
- **Security:** `bcryptjs` (12 salt rounds), `jsonwebtoken` in `HttpOnly` cookies, CSP headers, regex escaping, centralized validation & error handling

---

## Quick Start

### 1. Prerequisites
- Node.js `v18+` (tested on `v24.x`)
- MongoDB running locally (`mongodb://127.0.0.1:27017/tenantos`) or a MongoDB Atlas connection string

### 2. Install & Configure
```bash
npm install
cp .env.example .env
```
Update `MONGO_URI` and `JWT_SECRET` in `.env` if needed.

### 3. Seed Demo Data
```bash
npm run seed
```
To wipe and re-seed from scratch:
```bash
npm run seed -- --reset
```

### 4. Run the Server
```bash
npm run dev
```
Open `http://localhost:5000/login.html` in your browser.

### Demo Credentials (After Seeding)
| Role | Organization | Email | Password |
| :--- | :--- | :--- | :--- |
| Super Admin | Platform Scope | `superadmin@tenantos.io` | `Admin@12345` |
| Company Admin | Acme Cloud Corp | `sarah@acmecloud.io` | `Acme@12345` |
| Employee | Acme Cloud Corp | `alex@acmecloud.io` | `Acme@12345` |
| Company Admin | Nova HealthTech | `marcus@novahealth.io` | `Nova@12345` |
| Company Admin | Vertex Logistics (Trial) | `rohan@vertexlog.io` | `Vertex@12345` |

---

## Running Automated Tests
Make sure MongoDB is running and `.env` is configured, then execute:
```bash
npm test
```

---

## API Overview (`/api/v1`)
- `GET /api/health` — Server & MongoDB readiness check
- `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`, `PATCH /api/v1/auth/password`
- `GET /api/v1/admin/overview`, `/tenants`, `/users`, `/logs` *(Super Admin only)*
- `GET /api/v1/tenant/dashboard`, `/settings`, `/subscription` *(Tenant-scoped)*
- `GET/POST/PATCH/DELETE /api/v1/users` *(Tenant-scoped)*
- `GET/POST/PATCH/DELETE /api/v1/projects` *(Tenant-scoped)*
- `GET /api/v1/logs` *(Company Admin, tenant-scoped)*
