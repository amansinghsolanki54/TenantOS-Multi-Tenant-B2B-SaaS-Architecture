import { api } from '../api/client.js';
import { closeModal, openConfirmModal, openModal } from '../components/modal.js';
import { renderEmptyState, renderPaginationBar, renderTableSkeleton } from '../components/table.js';
import { showToast } from '../components/toast.js';
import { debounce, escapeHtml, formatDate, renderBadge, setButtonLoading } from '../utils/dom.js';
import { showFieldErrors, validateEmail, validatePassword, validateRequired } from '../utils/validators.js';

export async function renderTenantsView(container) {
  const state = {
    page: 1,
    search: '',
    status: '',
    plan: '',
  };

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2>Organizations (Tenants)</h2>
        <p>Provision, monitor, suspend, or remove isolated B2B company workspaces.</p>
      </div>
      <button id="add-tenant-btn" type="button" class="btn btn-primary">+ New Organization</button>
    </div>

    <div class="card">
      <div class="toolbar">
        <div class="toolbar-filters">
          <div class="search-input-wrap">
            <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="11" cy="11" r="8"></circle>
              <path d="m21 21-4.3-4.3"></path>
            </svg>
            <input id="tenant-search" type="search" class="form-input" placeholder="Search company, slug, or industry..." aria-label="Search organizations" />
          </div>
          <select id="tenant-status-filter" class="form-select" aria-label="Filter by status">
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="trial">Trial</option>
            <option value="suspended">Suspended</option>
          </select>
          <select id="tenant-plan-filter" class="form-select" aria-label="Filter by plan">
            <option value="">All Plans</option>
            <option value="starter">Starter</option>
            <option value="growth">Growth</option>
            <option value="enterprise">Enterprise</option>
          </select>
        </div>
      </div>

      <div id="tenants-table-region"></div>
    </div>
  `;

  const region = container.querySelector('#tenants-table-region');

  async function loadTenants() {
    region.innerHTML = renderTableSkeleton(6, 5);
    try {
      const res = await api.get('/api/v1/admin/tenants', {
        query: {
          page: state.page,
          limit: 8,
          search: state.search,
          status: state.status,
          plan: state.plan,
        },
      });
      const { items, pagination } = res.data;

      if (!items.length) {
        region.innerHTML = renderEmptyState({
          title: 'No organizations match your filters',
          description: 'Try clearing your search filters or create a new tenant workspace.',
          actionHtml: `<button type="button" class="btn btn-primary btn-sm" id="empty-create-tenant">+ Create Organization</button>`,
        });
        region.querySelector('#empty-create-tenant')?.addEventListener('click', () => openTenantFormModal());
        return;
      }

      region.innerHTML = `
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Organization</th>
                <th>Plan</th>
                <th>Status</th>
                <th>Seats</th>
                <th>Projects</th>
                <th>Created</th>
                <th style="text-align: right;">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${items
                .map(
                  (t) => `
                <tr>
                  <td>
                    <div class="cell-primary">${escapeHtml(t.name)}</div>
                    <div class="cell-secondary mono">${escapeHtml(t.slug)} &bull; ${escapeHtml(t.industry)}</div>
                  </td>
                  <td>${renderBadge(t.plan, t.plan)}</td>
                  <td>${renderBadge(t.status, t.status)}</td>
                  <td>${t.userCount} / ${t.maxUsers}</td>
                  <td>${t.projectCount}</td>
                  <td>${formatDate(t.createdAt)}</td>
                  <td>
                    <div class="table-actions">
                      <button type="button" class="btn btn-secondary btn-sm" data-action="edit" data-id="${t.id}">Edit</button>
                      <button type="button" class="btn btn-danger btn-sm" data-action="delete" data-id="${t.id}">Delete</button>
                    </div>
                  </td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
      `;

      region.appendChild(
        renderPaginationBar(pagination, (nextPage) => {
          state.page = nextPage;
          loadTenants();
        })
      );

      region.querySelectorAll('[data-action="edit"]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const tenant = items.find((item) => item.id === btn.dataset.id);
          if (tenant) openTenantFormModal(tenant);
        });
      });

      region.querySelectorAll('[data-action="delete"]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const tenant = items.find((item) => item.id === btn.dataset.id);
          if (!tenant) return;
          openConfirmModal({
            title: 'Delete Organization',
            message: `Delete "${tenant.name}"? This permanently removes all ${tenant.userCount} users, ${tenant.projectCount} projects, and workspace logs.`,
            confirmLabel: 'Delete Organization',
            onConfirm: async () => {
              await api.del(`/api/v1/admin/tenants/${tenant.id}`);
              showToast(`Deleted "${tenant.name}".`, 'success');
              await loadTenants();
            },
          });
        });
      });
    } catch (err) {
      region.innerHTML = `<div class="alert-banner alert-danger">${escapeHtml(err.message)}</div>`;
    }
  }

  function openTenantFormModal(existingTenant = null) {
    const isEdit = Boolean(existingTenant);
    openModal({
      title: isEdit ? `Edit ${existingTenant.name}` : 'Create New Organization',
      bodyHtml: `
        <form id="tenant-modal-form" novalidate>
          <div id="tenant-modal-alert" class="alert-banner alert-danger" hidden></div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="t-name">Company Name</label>
              <input id="t-name" name="name" class="form-input" value="${escapeHtml(existingTenant?.name || '')}" placeholder="Acme Cloud Corp" required />
              <span class="form-error" data-error-for="name"></span>
            </div>
            <div class="form-group">
              <label class="form-label" for="t-slug">Workspace Slug</label>
              <input id="t-slug" name="slug" class="form-input mono" value="${escapeHtml(existingTenant?.slug || '')}" placeholder="acme-cloud" />
              <span class="form-error" data-error-for="slug"></span>
            </div>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="t-industry">Industry</label>
              <input id="t-industry" name="industry" class="form-input" value="${escapeHtml(existingTenant?.industry || 'Technology')}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="t-plan">Subscription Plan</label>
              <select id="t-plan" name="plan" class="form-select">
                <option value="starter" ${existingTenant?.plan === 'starter' ? 'selected' : ''}>Starter (10 seats)</option>
                <option value="growth" ${existingTenant?.plan === 'growth' ? 'selected' : ''}>Growth (50 seats)</option>
                <option value="enterprise" ${existingTenant?.plan === 'enterprise' ? 'selected' : ''}>Enterprise (500 seats)</option>
              </select>
            </div>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="t-status">Status</label>
              <select id="t-status" name="status" class="form-select">
                <option value="active" ${existingTenant?.status === 'active' ? 'selected' : ''}>Active</option>
                <option value="trial" ${existingTenant?.status === 'trial' ? 'selected' : ''}>Trial</option>
                <option value="suspended" ${existingTenant?.status === 'suspended' ? 'selected' : ''}>Suspended</option>
              </select>
            </div>
            ${
              isEdit
                ? `<div class="form-group">
                    <label class="form-label" for="t-max-users">Seat Limit</label>
                    <input id="t-max-users" name="maxUsers" type="number" min="1" max="10000" class="form-input" value="${existingTenant.maxUsers}" />
                  </div>`
                : `<div></div>`
            }
          </div>

          ${
            !isEdit
              ? `
            <hr style="border: 0; border-top: 1px solid var(--border); margin: 0.75rem 0 1rem;" />
            <p class="form-hint" style="margin-bottom: 0.75rem;">Optional: Provision an initial Company Admin account alongside this workspace.</p>
            <div class="form-row">
              <div class="form-group">
                <label class="form-label" for="t-admin-name">Admin Name</label>
                <input id="t-admin-name" name="adminName" class="form-input" placeholder="Jane Doe" />
                <span class="form-error" data-error-for="adminName"></span>
              </div>
              <div class="form-group">
                <label class="form-label" for="t-admin-email">Admin Email</label>
                <input id="t-admin-email" name="adminEmail" type="email" class="form-input" placeholder="jane@company.io" />
                <span class="form-error" data-error-for="adminEmail"></span>
              </div>
            </div>
            <div class="form-group">
              <label class="form-label" for="t-admin-pass">Initial Password</label>
              <input id="t-admin-pass" name="adminPassword" type="password" class="form-input" placeholder="Min 8 chars, letters + numbers" />
              <span class="form-error" data-error-for="adminPassword"></span>
            </div>`
              : ''
          }
        </form>
      `,
      footerButtons: [
        { label: 'Cancel', variant: 'btn-secondary', onClick: ({ close }) => close() },
        {
          label: isEdit ? 'Save Changes' : 'Create Organization',
          variant: 'btn-primary',
          onClick: async ({ button }) => {
            const form = document.getElementById('tenant-modal-form');
            const alertEl = document.getElementById('tenant-modal-alert');
            alertEl.hidden = true;

            const name = form.name.value.trim();
            const slug = form.slug.value.trim().toLowerCase();
            const errors = {
              name: validateRequired(name, 'Company name', 2, 80),
            };

            if (!isEdit) {
              const adminName = form.adminName.value.trim();
              const adminEmail = form.adminEmail.value.trim();
              const adminPassword = form.adminPassword.value;
              if (adminName || adminEmail || adminPassword) {
                errors.adminName = validateRequired(adminName, 'Admin name', 2, 80);
                errors.adminEmail = validateEmail(adminEmail);
                errors.adminPassword = validatePassword(adminPassword, true);
              }
            }

            if (showFieldErrors(form, errors)) return;

            setButtonLoading(button, true);
            try {
              const payload = {
                name,
                slug: slug || undefined,
                industry: form.industry.value.trim(),
                plan: form.plan.value,
                status: form.status.value,
              };
              if (isEdit) {
                payload.maxUsers = Number.parseInt(form.maxUsers.value, 10);
                await api.patch(`/api/v1/admin/tenants/${existingTenant.id}`, payload);
                showToast('Organization updated successfully.', 'success');
              } else {
                if (form.adminEmail.value.trim()) {
                  payload.adminName = form.adminName.value.trim();
                  payload.adminEmail = form.adminEmail.value.trim();
                  payload.adminPassword = form.adminPassword.value;
                }
                await api.post('/api/v1/admin/tenants', payload);
                showToast('Organization created successfully.', 'success');
              }
              closeModal();
              await loadTenants();
            } catch (err) {
              alertEl.textContent = err.message;
              alertEl.hidden = false;
            } finally {
              setButtonLoading(button, false);
            }
          },
        },
      ],
    });
  }

  container.querySelector('#add-tenant-btn').addEventListener('click', () => openTenantFormModal());

  container.querySelector('#tenant-search').addEventListener(
    'input',
    debounce((e) => {
      state.search = e.target.value.trim();
      state.page = 1;
      loadTenants();
    })
  );

  container.querySelector('#tenant-status-filter').addEventListener('change', (e) => {
    state.status = e.target.value;
    state.page = 1;
    loadTenants();
  });

  container.querySelector('#tenant-plan-filter').addEventListener('change', (e) => {
    state.plan = e.target.value;
    state.page = 1;
    loadTenants();
  });

  await loadTenants();
}
