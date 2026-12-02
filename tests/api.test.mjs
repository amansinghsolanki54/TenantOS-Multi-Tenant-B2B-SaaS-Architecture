import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { Tenant } from '../src/models/Tenant.js';
import { User } from '../src/models/User.js';
import { Project } from '../src/models/Project.js';
import { ActivityLog } from '../src/models/ActivityLog.js';

let server;
let baseUrl;
const runId = Date.now();
const createdTenantIds = [];
const createdUserIds = [];

async function apiCall(path, { method = 'GET', body = null, cookie = '' } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  const setCookie = res.headers.get('set-cookie');
  const nextCookie = setCookie ? setCookie.split(';')[0] : cookie;
  const json = await res.json().catch(() => null);
  return { status: res.status, json, cookie: nextCookie };
}

before(async () => {
  await connectDB();

  server = app.listen(0);
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;

  const superHash = await User.hashPassword('TestPass123');
  const superUser = await User.create({
    name: 'Test Super Admin',
    email: `super.${runId}@test.local`,
    passwordHash: superHash,
    role: 'super_admin',
    tenantId: null,
    status: 'active',
  });
  createdUserIds.push(superUser._id);
});

after(async () => {
  if (createdTenantIds.length) {
    await Project.deleteMany({ tenantId: { $in: createdTenantIds } });
    await ActivityLog.deleteMany({ tenantId: { $in: createdTenantIds } });
    await User.deleteMany({ tenantId: { $in: createdTenantIds } });
    await Tenant.deleteMany({ _id: { $in: createdTenantIds } });
  }
  if (createdUserIds.length) {
    await ActivityLog.deleteMany({ actorId: { $in: createdUserIds } });
    await User.deleteMany({ _id: { $in: createdUserIds } });
  }
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await disconnectDB();
});

test('Health check reports connected database', async () => {
  const res = await apiCall('/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.json.success, true);
  assert.equal(res.json.database.state, 'connected');
});

test('Invalid login returns 401 and empty credentials return 400', async () => {
  const emptyRes = await apiCall('/api/v1/auth/login', {
    method: 'POST',
    body: { email: '', password: '' },
  });
  assert.equal(emptyRes.status, 400);

  const badRes = await apiCall('/api/v1/auth/login', {
    method: 'POST',
    body: { email: `super.${runId}@test.local`, password: 'WrongPassword1' },
  });
  assert.equal(badRes.status, 401);
});

test('End-to-end multi-tenant RBAC, isolation, CRUD, and suspension checks', async () => {
  // 1. Login as Super Admin
  const superLogin = await apiCall('/api/v1/auth/login', {
    method: 'POST',
    body: { email: `super.${runId}@test.local`, password: 'TestPass123' },
  });
  assert.equal(superLogin.status, 200);
  const superCookie = superLogin.cookie;
  assert.ok(superCookie.includes('tenantos_token='));

  // 2. Super Admin cannot access tenant-scoped routes
  const superOnTenantRoute = await apiCall('/api/v1/tenant/dashboard', { cookie: superCookie });
  assert.equal(superOnTenantRoute.status, 403);

  // 3. Create Tenant A + Admin A
  const tenantARes = await apiCall('/api/v1/admin/tenants', {
    method: 'POST',
    cookie: superCookie,
    body: {
      name: `Alpha Org ${runId}`,
      slug: `alpha-${runId}`,
      plan: 'starter',
      adminName: 'Alpha Admin',
      adminEmail: `alpha.admin.${runId}@test.local`,
      adminPassword: 'AlphaPass123',
    },
  });
  assert.equal(tenantARes.status, 201);
  const tenantAId = tenantARes.json.data.tenant.id;
  createdTenantIds.push(tenantAId);

  // 4. Create Tenant B + Admin B
  const tenantBRes = await apiCall('/api/v1/admin/tenants', {
    method: 'POST',
    cookie: superCookie,
    body: {
      name: `Beta Org ${runId}`,
      slug: `beta-${runId}`,
      plan: 'growth',
      adminName: 'Beta Admin',
      adminEmail: `beta.admin.${runId}@test.local`,
      adminPassword: 'BetaPass123',
    },
  });
  assert.equal(tenantBRes.status, 201);
  const tenantBId = tenantBRes.json.data.tenant.id;
  const betaAdminId = tenantBRes.json.data.adminUser.id;
  createdTenantIds.push(tenantBId);

  // 5. Login as Alpha Admin
  const alphaLogin = await apiCall('/api/v1/auth/login', {
    method: 'POST',
    body: { email: `alpha.admin.${runId}@test.local`, password: 'AlphaPass123' },
  });
  assert.equal(alphaLogin.status, 200);
  const alphaCookie = alphaLogin.cookie;

  // 6. Alpha Admin cannot access Super Admin endpoints
  const alphaOnAdmin = await apiCall('/api/v1/admin/tenants', { cookie: alphaCookie });
  assert.equal(alphaOnAdmin.status, 403);

  // 7. Alpha Admin creates an employee even if body tries to spoof tenantId/super_admin
  const spoofRoleRes = await apiCall('/api/v1/users', {
    method: 'POST',
    cookie: alphaCookie,
    body: {
      name: 'Spoof Attempt',
      email: `spoof.${runId}@test.local`,
      password: 'UserPass123',
      role: 'super_admin',
      tenantId: tenantBId,
    },
  });
  assert.equal(spoofRoleRes.status, 403);

  const empCreate = await apiCall('/api/v1/users', {
    method: 'POST',
    cookie: alphaCookie,
    body: {
      name: 'Alpha Employee',
      email: `alpha.emp.${runId}@test.local`,
      password: 'EmpPass123',
      role: 'employee',
      tenantId: tenantBId, // must be ignored server-side!
    },
  });
  assert.equal(empCreate.status, 201);
  assert.equal(empCreate.json.data.user.tenantId, tenantAId);
  const alphaEmpId = empCreate.json.data.user.id;

  // 8. Cross-tenant isolation: Alpha Admin cannot update or delete Beta Admin
  const crossEdit = await apiCall(`/api/v1/users/${betaAdminId}`, {
    method: 'PATCH',
    cookie: alphaCookie,
    body: { name: 'Hacked Beta' },
  });
  assert.equal(crossEdit.status, 404);

  // 9. Alpha Admin creates a project; Employee creates a project and fails to delete it
  const projCreate = await apiCall('/api/v1/projects', {
    method: 'POST',
    cookie: alphaCookie,
    body: { title: `Alpha Roadmap ${runId}`, priority: 'high' },
  });
  assert.equal(projCreate.status, 201);
  const projectAId = projCreate.json.data.project.id;

  const empLogin = await apiCall('/api/v1/auth/login', {
    method: 'POST',
    body: { email: `alpha.emp.${runId}@test.local`, password: 'EmpPass123' },
  });
  assert.equal(empLogin.status, 200);
  const empCookie = empLogin.cookie;

  const empDeleteProj = await apiCall(`/api/v1/projects/${projectAId}`, {
    method: 'DELETE',
    cookie: empCookie,
  });
  assert.equal(empDeleteProj.status, 403);

  const empLogs = await apiCall('/api/v1/logs', { cookie: empCookie });
  assert.equal(empLogs.status, 403);

  // 10. Search & pagination check
  const searchProj = await apiCall(`/api/v1/projects?search=${runId}&page=1&limit=5`, {
    cookie: empCookie,
  });
  assert.equal(searchProj.status, 200);
  assert.equal(searchProj.json.data.items.length, 1);

  // 11. Suspending Tenant A immediately blocks Alpha Admin
  const suspendRes = await apiCall(`/api/v1/admin/tenants/${tenantAId}`, {
    method: 'PATCH',
    cookie: superCookie,
    body: { status: 'suspended' },
  });
  assert.equal(suspendRes.status, 200);

  const blockedMe = await apiCall('/api/v1/auth/me', { cookie: alphaCookie });
  assert.equal(blockedMe.status, 403);

  // 12. Delete Tenant B cascades cleanly
  const delTenantB = await apiCall(`/api/v1/admin/tenants/${tenantBId}`, {
    method: 'DELETE',
    cookie: superCookie,
  });
  assert.equal(delTenantB.status, 200);

  // 13. Logout clears session
  const logoutRes = await apiCall('/api/v1/auth/logout', {
    method: 'POST',
    cookie: superCookie,
  });
  assert.equal(logoutRes.status, 200);
  assert.ok(alphaEmpId);
});
