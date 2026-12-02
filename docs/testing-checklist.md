# TenantOS Verification Checklist

| # | Test Scenario | Expected Outcome | Coverage |
|---|---|---|---|
| 1 | Login & Logout | Valid credentials issue `HttpOnly` cookie and load role dashboard; logout clears cookie | `tests/api.test.mjs`, `login.js` |
| 2 | Invalid Login | Wrong password returns `401`; empty/malformed fields show inline errors | `tests/api.test.mjs`, `login.js` |
| 3 | Add Tenant | Super Admin creates organization + optional Company Admin; duplicate slug returns `409` | `tests/api.test.mjs`, `tenantsView.js` |
| 4 | Edit & Suspend Tenant | Editing updates plan/seats; suspending blocks tenant logins & active sessions immediately | `tests/api.test.mjs`, `tenantsView.js` |
| 5 | Delete Tenant | Cascade removes users, projects, and tenant logs cleanly | `tests/api.test.mjs`, `adminController.js` |
| 6 | Add / Edit / Delete User | Enforces plan seat limits, password strength, and blocks self-delete / self-demotion | `userController.js`, `usersView.js` |
| 7 | Role Restrictions | Employee cannot delete projects, view logs, manage users, or change plan/settings | `tests/api.test.mjs`, `rbac.js` |
| 8 | Tenant Isolation | Tenant A cannot read/edit/delete Tenant B IDs; spoofed `tenantId` in body is ignored | `tests/api.test.mjs`, `userController.js` |
| 9 | API Errors & Validation | Invalid ObjectIds (`400`), unknown routes (`404`), and validation errors return structured JSON | `errorHandler.js`, `validate.js` |
| 10 | Search, Filters & Pagination | Debounced search, role/status/plan filters, and page controls work across all tables | `tenantsView.js`, `usersView.js`, `projectsView.js` |
| 11 | Empty States & Loading | Skeleton tables while loading; friendly empty states with quick CTA when 0 rows match | `table.js` |
| 12 | Responsive Layout & Accessibility | Collapsible sidebar drawer `<1024px`, Escape-closable modals, focus outlines, skip link | `layout.css`, `modal.js`, `index.html` |
