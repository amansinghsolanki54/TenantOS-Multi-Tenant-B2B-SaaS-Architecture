import { connectDB, disconnectDB } from '../config/db.js';
import { PLAN_CATALOG } from '../config/plans.js';
import { Tenant } from '../models/Tenant.js';
import { User } from '../models/User.js';
import { Project } from '../models/Project.js';
import { ActivityLog } from '../models/ActivityLog.js';

const shouldReset = process.argv.includes('--reset');

async function seedDatabase() {
  await connectDB();

  const existingUsers = await User.countDocuments();
  if (existingUsers > 0 && !shouldReset) {
    console.log('[Seed] Database already contains data. Run `npm run seed -- --reset` to reset.');
    return;
  }

  if (shouldReset) {
    console.log('[Seed] Resetting collections...');
    await Promise.all([
      ActivityLog.deleteMany({}),
      Project.deleteMany({}),
      User.deleteMany({}),
      Tenant.deleteMany({}),
    ]);
  }

  // 1. Create Platform Super Admin
  const superAdminHash = await User.hashPassword('Admin@12345');
  const superAdmin = await User.create({
    name: 'Aman Singh Solanki',
    email: 'superadmin@tenantos.io',
    passwordHash: superAdminHash,
    role: 'super_admin',
    tenantId: null,
    jobTitle: 'Platform Architect',
    status: 'active',
  });

  // 2. Create Demo Tenants
  const [acme, nova, vertex] = await Tenant.create([
    {
      name: 'Acme Cloud Corp',
      slug: 'acme-cloud',
      industry: 'Cloud Infrastructure',
      plan: 'growth',
      status: 'active',
      maxUsers: PLAN_CATALOG.growth.maxUsers,
      settings: {
        timezone: 'America/New_York',
        supportEmail: 'ops@acmecloud.io',
        brandColor: '#4f46e5',
        allowEmployeeProjectCreate: true,
      },
    },
    {
      name: 'Nova HealthTech',
      slug: 'nova-healthtech',
      industry: 'Healthcare SaaS',
      plan: 'enterprise',
      status: 'active',
      maxUsers: PLAN_CATALOG.enterprise.maxUsers,
      settings: {
        timezone: 'Asia/Kolkata',
        supportEmail: 'security@novahealth.io',
        brandColor: '#0f766e',
        allowEmployeeProjectCreate: true,
      },
    },
    {
      name: 'Vertex Logistics',
      slug: 'vertex-logistics',
      industry: 'Supply Chain',
      plan: 'starter',
      status: 'trial',
      maxUsers: PLAN_CATALOG.starter.maxUsers,
      settings: {
        timezone: 'Europe/London',
        supportEmail: 'hello@vertexlog.io',
        brandColor: '#2563eb',
        allowEmployeeProjectCreate: false,
      },
    },
  ]);

  // 3. Create Company Admins and Employees
  const acmePass = await User.hashPassword('Acme@12345');
  const novaPass = await User.hashPassword('Nova@12345');
  const vertexPass = await User.hashPassword('Vertex@12345');

  const [acmeAdmin, acmeEmp1, acmeEmp2, novaAdmin, novaEmp, vertexAdmin] = await User.create([
    {
      name: 'Sarah Jenkins',
      email: 'sarah@acmecloud.io',
      passwordHash: acmePass,
      role: 'company_admin',
      tenantId: acme._id,
      jobTitle: 'VP of Engineering',
      status: 'active',
    },
    {
      name: 'Alex Rivera',
      email: 'alex@acmecloud.io',
      passwordHash: acmePass,
      role: 'employee',
      tenantId: acme._id,
      jobTitle: 'Platform Engineer',
      status: 'active',
    },
    {
      name: 'Priya Nair',
      email: 'priya@acmecloud.io',
      passwordHash: acmePass,
      role: 'employee',
      tenantId: acme._id,
      jobTitle: 'Product Designer',
      status: 'active',
    },
    {
      name: 'Marcus Vance',
      email: 'marcus@novahealth.io',
      passwordHash: novaPass,
      role: 'company_admin',
      tenantId: nova._id,
      jobTitle: 'Head of Operations',
      status: 'active',
    },
    {
      name: 'Elena Rostova',
      email: 'elena@novahealth.io',
      passwordHash: novaPass,
      role: 'employee',
      tenantId: nova._id,
      jobTitle: 'Compliance Analyst',
      status: 'active',
    },
    {
      name: 'Rohan Mehta',
      email: 'rohan@vertexlog.io',
      passwordHash: vertexPass,
      role: 'company_admin',
      tenantId: vertex._id,
      jobTitle: 'Operations Director',
      status: 'active',
    },
  ]);

  // 4. Create Tenant-Isolated Projects
  await Project.create([
    {
      tenantId: acme._id,
      title: 'Zero-Downtime Cluster Migration',
      description: 'Migrate primary EU workload nodes with automated canary checks.',
      status: 'in_progress',
      priority: 'high',
      ownerId: acmeEmp1._id,
      dueDate: new Date(Date.now() + 10 * 86400000),
    },
    {
      tenantId: acme._id,
      title: 'Customer SSO Rollout',
      description: 'Standardize SAML assertion mappings for enterprise accounts.',
      status: 'review',
      priority: 'critical',
      ownerId: acmeAdmin._id,
      dueDate: new Date(Date.now() + 4 * 86400000),
    },
    {
      tenantId: acme._id,
      title: 'Design System Token Refresh',
      description: 'Update spacing and accessibility contrast tokens across internal dashboards.',
      status: 'completed',
      priority: 'medium',
      ownerId: acmeEmp2._id,
      dueDate: new Date(Date.now() - 2 * 86400000),
    },
    {
      tenantId: nova._id,
      title: 'HIPAA Audit Evidence Vault',
      description: 'Automate monthly access log exports for compliance verification.',
      status: 'in_progress',
      priority: 'critical',
      ownerId: novaEmp._id,
      dueDate: new Date(Date.now() + 7 * 86400000),
    },
    {
      tenantId: nova._id,
      title: 'Clinic Onboarding Portal v2',
      description: 'Streamline multi-location clinic provisioning workflow.',
      status: 'planning',
      priority: 'medium',
      ownerId: novaAdmin._id,
      dueDate: new Date(Date.now() + 21 * 86400000),
    },
    {
      tenantId: vertex._id,
      title: 'Fleet Telemetry Webhook Sync',
      description: 'Ingest real-time shipment status updates into regional hubs.',
      status: 'planning',
      priority: 'high',
      ownerId: vertexAdmin._id,
      dueDate: new Date(Date.now() + 14 * 86400000),
    },
  ]);

  // 5. Create Initial Audit Logs
  await ActivityLog.create([
    {
      tenantId: null,
      actorId: superAdmin._id,
      actorName: superAdmin.name,
      actorEmail: superAdmin.email,
      actorRole: superAdmin.role,
      action: 'PLATFORM_INITIALIZED',
      targetType: 'system',
      summary: 'Seeded TenantOS platform with 3 demo organizations.',
    },
    {
      tenantId: acme._id,
      actorId: acmeAdmin._id,
      actorName: acmeAdmin.name,
      actorEmail: acmeAdmin.email,
      actorRole: acmeAdmin.role,
      action: 'TENANT_WORKSPACE_READY',
      targetType: 'tenant',
      targetId: String(acme._id),
      summary: 'Acme Cloud Corp workspace initialized on Growth plan.',
    },
    {
      tenantId: nova._id,
      actorId: novaAdmin._id,
      actorName: novaAdmin.name,
      actorEmail: novaAdmin.email,
      actorRole: novaAdmin.role,
      action: 'TENANT_WORKSPACE_READY',
      targetType: 'tenant',
      targetId: String(nova._id),
      summary: 'Nova HealthTech workspace initialized on Enterprise plan.',
    },
  ]);

  console.log('[Seed] Seeded successfully!');
  console.log('  Super Admin : superadmin@tenantos.io / Admin@12345');
  console.log('  Acme Admin  : sarah@acmecloud.io     / Acme@12345');
  console.log('  Acme Emp    : alex@acmecloud.io      / Acme@12345');
  console.log('  Nova Admin  : marcus@novahealth.io   / Nova@12345');
  console.log('  Vertex Admin: rohan@vertexlog.io     / Vertex@12345');
}

seedDatabase()
  .catch((err) => {
    console.error('[Seed Error]', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDB();
  });
