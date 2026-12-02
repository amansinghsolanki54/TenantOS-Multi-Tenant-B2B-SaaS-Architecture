import { api } from './api/client.js';
import { initModalHandlers } from './components/modal.js';
import { showToast } from './components/toast.js';
import { formatRole, getInitials } from './utils/dom.js';
import { renderSuperAdminDashboard } from './views/superAdminDashboard.js';
import { renderTenantsView } from './views/tenantsView.js';
import { renderCompanyDashboard } from './views/companyDashboard.js';
import { renderUsersView } from './views/usersView.js';
import { renderProjectsView } from './views/projectsView.js';
import { renderSubscriptionView } from './views/subscriptionView.js';
import { renderActivityLogsView } from './views/activityLogsView.js';
import { renderSettingsView } from './views/settingsView.js';

const ICONS = {
  dashboard: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="9" rx="1"></rect><rect x="14" y="3" width="7" height="5" rx="1"></rect><rect x="14" y="12" width="7" height="9" rx="1"></rect><rect x="3" y="16" width="7" height="5" rx="1"></rect></svg>`,
  tenants: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 21h18"></path><path d="M5 21V7l8-4v18"></path><path d="M19 21V11l-6-4"></path></svg>`,
  users: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M22 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>`,
  projects: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>`,
  subscription: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="1" y="4" width="22" height="16" rx="2"></rect><line x1="1" y1="10" x2="23" y2="10"></line></svg>`,
  logs: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>`,
  settings: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>`,
};

let currentSession = null;

function getNavItemsForRole(role) {
  if (role === 'super_admin') {
    return [
      { id: 'dashboard', label: 'Platform Overview', subtitle: 'Cross-tenant governance', icon: ICONS.dashboard },
      { id: 'tenants', label: 'Organizations', subtitle: 'Tenant provisioning & status', icon: ICONS.tenants },
      { id: 'users', label: 'All Users', subtitle: 'Global user directory', icon: ICONS.users },
      { id: 'logs', label: 'Platform Logs', subtitle: 'System-wide audit trail', icon: ICONS.logs },
      { id: 'settings', label: 'Account Security', subtitle: 'Password & credentials', icon: ICONS.settings },
    ];
  }

  if (role === 'company_admin') {
    return [
      { id: 'dashboard', label: 'Company Dashboard', subtitle: 'Workspace KPIs & usage', icon: ICONS.dashboard },
      { id: 'projects', label: 'Projects', subtitle: 'Tenant-isolated initiatives', icon: ICONS.projects },
      { id: 'users', label: 'Team Members', subtitle: 'Users & seat management', icon: ICONS.users },
      { id: 'subscription', label: 'Subscription', subtitle: 'Plan tiers & seat limits', icon: ICONS.subscription },
      { id: 'logs', label: 'Activity Logs', subtitle: 'Company audit trail', icon: ICONS.logs },
      { id: 'settings', label: 'Company Settings', subtitle: 'Workspace & account', icon: ICONS.settings },
    ];
  }

  return [
    { id: 'dashboard', label: 'Workspace Home', subtitle: 'Company overview', icon: ICONS.dashboard },
    { id: 'projects', label: 'Projects', subtitle: 'Collaborate on initiatives', icon: ICONS.projects },
    { id: 'users', label: 'Team Directory', subtitle: 'Colleagues in your org', icon: ICONS.users },
    { id: 'subscription', label: 'Plan Info', subtitle: 'Current workspace plan', icon: ICONS.subscription },
    { id: 'settings', label: 'Account Security', subtitle: 'Manage your password', icon: ICONS.settings },
  ];
}

function applyTenantBranding(session) {
  const brandColor = session?.tenant?.settings?.brandColor || '#4f46e5';
  document.documentElement.style.setProperty('--brand', brandColor);
  document.documentElement.style.setProperty('--brand-hover', brandColor);
}

function updateChrome(session) {
  const { user, tenant } = session;
  applyTenantBranding(session);

  document.getElementById('user-avatar').textContent = getInitials(user.name);
  document.getElementById('user-name').textContent = user.name;
  document.getElementById('user-role').textContent = formatRole(user.role);

  const scopeLabel = document.getElementById('sidebar-scope-label');
  const tenantNameEl = document.getElementById('sidebar-tenant-name');
  const tenantMetaEl = document.getElementById('sidebar-tenant-meta');
  const planBadge = document.getElementById('topbar-plan-badge');

  if (user.role === 'super_admin') {
    scopeLabel.textContent = 'Platform Control';
    tenantNameEl.textContent = 'Global Super Admin';
    tenantMetaEl.textContent = 'All tenants visible';
    planBadge.hidden = true;
  } else {
    scopeLabel.textContent = 'Tenant Workspace';
    tenantNameEl.textContent = tenant?.name || 'Organization';
    tenantMetaEl.textContent = `${tenant?.slug || ''} • ${tenant?.status || 'active'}`;
    planBadge.textContent = `${tenant?.plan || 'starter'} plan`;
    planBadge.hidden = false;
  }
}

function closeMobileSidebar() {
  document.getElementById('sidebar').classList.remove('is-open');
  document.getElementById('sidebar-backdrop').classList.remove('is-open');
  document.getElementById('menu-toggle').setAttribute('aria-expanded', 'false');
}

function openMobileSidebar() {
  document.getElementById('sidebar').classList.add('is-open');
  document.getElementById('sidebar-backdrop').classList.add('is-open');
  document.getElementById('menu-toggle').setAttribute('aria-expanded', 'true');
}

function renderSidebarNav(navItems, activeId) {
  const nav = document.getElementById('sidebar-nav');
  nav.innerHTML = `
    <div class="nav-section-label">Workspace</div>
    ${navItems
      .map(
        (item) => `
      <button
        type="button"
        class="nav-item ${item.id === activeId ? 'is-active' : ''}"
        data-route="${item.id}"
      >
        ${item.icon}
        <span>${item.label}</span>
      </button>`
      )
      .join('')}
  `;

  nav.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      window.location.hash = `#${btn.dataset.route}`;
      closeMobileSidebar();
    });
  });
}

async function refreshSession() {
  const res = await api.get('/api/v1/auth/me');
  currentSession = res.data;
  updateChrome(currentSession);
}

async function navigateToRoute() {
  if (!currentSession) return;
  const navItems = getNavItemsForRole(currentSession.user.role);
  const rawHash = window.location.hash.replace(/^#/, '').trim();
  const routeExists = navItems.some((item) => item.id === rawHash);
  const activeRoute = routeExists ? rawHash : 'dashboard';

  if (rawHash && !routeExists) {
    showToast('You do not have access to that section.', 'warning');
    window.location.hash = '#dashboard';
    return;
  }

  const activeMeta = navItems.find((item) => item.id === activeRoute);
  document.getElementById('topbar-title').textContent = activeMeta?.label || 'Dashboard';
  document.getElementById('topbar-subtitle').textContent = activeMeta?.subtitle || '';
  renderSidebarNav(navItems, activeRoute);

  const mainEl = document.getElementById('main-content');
  const role = currentSession.user.role;

  switch (activeRoute) {
    case 'dashboard':
      if (role === 'super_admin') {
        await renderSuperAdminDashboard(mainEl);
      } else {
        await renderCompanyDashboard(mainEl, currentSession);
      }
      break;
    case 'tenants':
      await renderTenantsView(mainEl);
      break;
    case 'users':
      await renderUsersView(mainEl, currentSession);
      break;
    case 'projects':
      await renderProjectsView(mainEl, currentSession);
      break;
    case 'subscription':
      await renderSubscriptionView(mainEl, currentSession, refreshSession);
      break;
    case 'logs':
      await renderActivityLogsView(mainEl, currentSession);
      break;
    case 'settings':
      await renderSettingsView(mainEl, currentSession, refreshSession);
      break;
    default:
      break;
  }
}

async function initApp() {
  initModalHandlers();

  document.getElementById('menu-toggle').addEventListener('click', openMobileSidebar);
  document.getElementById('sidebar-close').addEventListener('click', closeMobileSidebar);
  document.getElementById('sidebar-backdrop').addEventListener('click', closeMobileSidebar);

  document.getElementById('logout-btn').addEventListener('click', async () => {
    try {
      await api.post('/api/v1/auth/logout', {}, { skipAuthRedirect: true });
    } catch {
      // Proceed to login even if cookie already cleared
    }
    window.location.replace('/login.html');
  });

  try {
    await refreshSession();
  } catch {
    window.location.replace('/login.html');
    return;
  }

  document.getElementById('app-boot-loader').hidden = true;
  document.getElementById('app-shell').hidden = false;

  window.addEventListener('hashchange', navigateToRoute);
  await navigateToRoute();
}

initApp();
