# TenantOS Architecture Reference

## 1. Multi-Tenancy Strategy
TenantOS implements **Shared Database, Shared Schema (Logical Isolation)**:
- Every tenant-owned collection (`users`, `projects`, `activitylogs`) carries an indexed `tenantId` (`ObjectId` referencing `tenants`).
- Compound indexes such as `{ tenantId: 1, role: 1, status: 1 }` and `{ tenantId: 1, status: 1, priority: 1 }` ensure tenant-scoped queries remain fast as data grows.
- `super_admin` accounts strictly enforce `tenantId === null` via a Mongoose `pre('validate')` hook (`src/models/User.js`).

## 2. Request Security Pipeline
1. **Transport & Parsing (`src/app.js`)**: Helmet CSP headers, CORS (`credentials: true`), `10kb` JSON body limit, cookie parsing, and rate limiting.
2. **Authentication (`src/middleware/auth.js`)**: Verifies the `tenantos_token` JWT cookie, queries the `User` and `Tenant` records live from MongoDB, rejects disabled users, and rejects users whose organization is `suspended`.
3. **RBAC & Scope Guards (`src/middleware/rbac.js`)**:
   - `requireSuperAdmin`: Only `role === 'super_admin'` and `tenantId === null`.
   - `requireTenantScope`: Only tenant-bound roles (`company_admin`, `employee`) with a non-null `tenantId`.
   - `requireRole(...)`: Fine-grained action control (e.g., only `company_admin` can delete projects, edit settings, switch plans, or view company logs).
4. **Controller Enforcement**: All database reads/updates/deletes include `{ tenantId: req.auth.tenantId }` in the query predicate so cross-tenant object IDs return `404`.
