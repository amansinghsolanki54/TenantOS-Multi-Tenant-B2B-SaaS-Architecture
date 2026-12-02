import { api } from '../api/client.js';
import { closeModal, openConfirmModal, openModal } from '../components/modal.js';
import { renderEmptyState, renderPaginationBar, renderTableSkeleton } from '../components/table.js';
import { showToast } from '../components/toast.js';
import {
  debounce,
  escapeHtml,
  formatDate,
  formatRole,
  renderBadge,
  setButtonLoading,
} from '../utils/dom.js';
import {
  showFieldErrors,
  validateEmail,
  validatePassword,
  validateRequired,
} from '../utils/validators.js';

export async function renderUsersView(container, session) {
  const isSuperAdmin = session.user.role === 'super_admin';
  const canManage = isSuperAdmin || session.user.role === 'company_admin';

  const state = {
    page: 1,
    search: '',
    role: '',
    status: '',
    tenantId: '',
  };

  let tenantsList = [];
  if (isSuperAdmin) {
    try {
      const tRes = await api.get('/api/v1/admin/tenants', { query: { limit: 50, page: 1 } });
      tenantsList = tRes.data.items || [];
    } catch {
      tenantsList = [];
    }
  }

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2>${isSuperAdmin ? 'Platform Users Directory' : 'Team & Access Management'}</h2>
        <p>${
          isSuperAdmin
            ? 'Manage Super Admins, Company Admins, and Employees across all organizations.'
            : canManage
              ? 'Invite and manage employees within your isolated company workspace.'
              : 'View your colleagues inside your company workspace.'
        }</p>
      </div>
      ${canManage ? `<button id="add-user-btn" type="button" class="btn btn-primary">+ Add User</button>` : ''}
    </div>

    <div id="seat-banner" class="alert-banner alert-info" hidden></div>

    <div class="card">
      <div class="toolbar">
        <div class="toolbar-filters">
          <div class="search-input-wrap">
            <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="11" cy="11" r="8"></circle>
              <path d="m21 21-4.3-4.3"></path>
            </svg>
            <input id="user-search" type="search" class="form-input" placeholder="Search name, email, or title..." aria-label="Search users" />
          </div>
          <select id="user-role-filter" class="form-select" aria-label="Filter by role">
            <option value="">All Roles</option>
            ${isSuperAdmin ? '<option value="super_admin">Super Admin</option>' : ''}
            <option value="company_admin">Company Admin</option>
            <option value="employee">Employee</option>
          </select>
          <select id="user-status-filter" class="form-select" aria-label="Filter by status">
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="invited">Invited</option>
            <option value="disabled">Disabled</option>
          </select>
          ${
            isSuperAdmin
              ? `<select id="user-tenant-filter" class="form-select" aria-label="Filter by organization">
                  <option value="">All Organizations</option>
                  <option value="platform">Platform Only</option>
                  ${tenantsList.map((t) => `<option value="${t.id}">${escapeHtml(t.name)}</option>`).join('')}
                </select>`
              : ''
          }
        </div>
      </div>

      <div id="users-table-region"></div>
    </div>
  `;

  const region = container.querySelector('#users-table-region');
  const seatBanner = container.querySelector('#seat-banner');

  async function loadUsers() {
    region.innerHTML = renderTableSkeleton(isSuperAdmin ? 6 : 5, 5);
    try {
      const endpoint = isSuperAdmin ? '/api/v1/admin/users' : '/api/v1/users';
      const res = await api.get(endpoint, {
        query: {
          page: state.page,
          limit: 8,
          search: state.search,
          role: state.role,
          status: state.status,
          ...(isSuperAdmin ? { tenantId: state.tenantId } : {}),
        },
      });

      const { items, pagination, seatInfo } = res.data;

      if (seatInfo) {
        seatBanner.textContent = `Workspace seat usage: ${seatInfo.used} of ${seatInfo.maxUsers} seats used.`;
        seatBanner.hidden = false;
      }

      if (!items.length) {
        region.innerHTML = renderEmptyState({
          title: 'No users found',
          description: 'No team members matched your current search or filter criteria.',
          actionHtml: canManage
            ? `<button type="button" class="btn btn-primary btn-sm" id="empty-add-user">+ Add User</button>`
            : '',
        });
        region.querySelector('#empty-add-user')?.addEventListener('click', () => openUserModal());
        return;
      }

      region.innerHTML = `
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Member</th>
                ${isSuperAdmin ? '<th>Organization</th>' : ''}
                <th>Role</th>
                <th>Status</th>
                <th>Last Login</th>
                ${canManage ? '<th style="text-align: right;">Actions</th>' : ''}
              </tr>
            </thead>
            <tbody>
              ${items
                .map((u) => {
                  const isSelf = u.id === session.user.id;
                  return `
                  <tr>
                    <td>
                      <div class="cell-primary">${escapeHtml(u.name)} ${isSelf ? '<span class="badge badge-neutral">You</span>' : ''}</div>
                      <div class="cell-secondary">${escapeHtml(u.email)} &bull; ${escapeHtml(u.jobTitle)}</div>
                    </td>
                    ${isSuperAdmin ? `<td>${escapeHtml(u.tenantName || 'Platform')}</td>` : ''}
                    <td>${renderBadge(formatRole(u.role), u.role === 'super_admin' ? 'brand' : 'info')}</td>
                    <td>${renderBadge(u.status, u.status)}</td>
                    <td>${formatDate(u.lastLoginAt, true)}</td>
                    ${
                      canManage
                        ? `<td>
                            <div class="table-actions">
                              <button type="button" class="btn btn-secondary btn-sm" data-action="edit" data-id="${u.id}">Edit</button>
                              <button type="button" class="btn btn-danger btn-sm" data-action="delete" data-id="${u.id}" ${isSelf ? 'disabled title="You cannot delete yourself"' : ''}>Delete</button>
                            </div>
                          </td>`
                        : ''
                    }
                  </tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      `;

      region.appendChild(
        renderPaginationBar(pagination, (nextPage) => {
          state.page = nextPage;
          loadUsers();
        })
      );

      if (canManage) {
        region.querySelectorAll('[data-action="edit"]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const targetUser = items.find((u) => u.id === btn.dataset.id);
            if (targetUser) openUserModal(targetUser);
          });
        });

        region.querySelectorAll('[data-action="delete"]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const targetUser = items.find((u) => u.id === btn.dataset.id);
            if (!targetUser) return;
            openConfirmModal({
              title: 'Remove User',
              message: `Permanently delete ${targetUser.name} (${targetUser.email})?`,
              confirmLabel: 'Remove User',
              onConfirm: async () => {
                const delUrl = isSuperAdmin
                  ? `/api/v1/admin/users/${targetUser.id}`
                  : `/api/v1/users/${targetUser.id}`;
                await api.del(delUrl);
                showToast(`Removed ${targetUser.name}.`, 'success');
                await loadUsers();
              },
            });
          });
        });
      }
    } catch (err) {
      region.innerHTML = `<div class="alert-banner alert-danger">${escapeHtml(err.message)}</div>`;
    }
  }

  function openUserModal(existingUser = null) {
    const isEdit = Boolean(existingUser);
    openModal({
      title: isEdit ? `Edit ${existingUser.name}` : 'Add New User',
      bodyHtml: `
        <form id="user-modal-form" novalidate>
          <div id="user-modal-alert" class="alert-banner alert-danger" hidden></div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="u-name">Full Name</label>
              <input id="u-name" name="name" class="form-input" value="${escapeHtml(existingUser?.name || '')}" required />
              <span class="form-error" data-error-for="name"></span>
            </div>
            <div class="form-group">
              <label class="form-label" for="u-email">Work Email</label>
              <input id="u-email" name="email" type="email" class="form-input" value="${escapeHtml(existingUser?.email || '')}" ${isEdit ? 'disabled' : ''} required />
              <span class="form-error" data-error-for="email"></span>
            </div>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="u-title">Job Title</label>
              <input id="u-title" name="jobTitle" class="form-input" value="${escapeHtml(existingUser?.jobTitle || 'Team Member')}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="u-role">Role</label>
              <select id="u-role" name="role" class="form-select">
                ${isSuperAdmin ? `<option value="super_admin" ${existingUser?.role === 'super_admin' ? 'selected' : ''}>Super Admin</option>` : ''}
                <option value="company_admin" ${existingUser?.role === 'company_admin' ? 'selected' : ''}>Company Admin</option>
                <option value="employee" ${!existingUser || existingUser?.role === 'employee' ? 'selected' : ''}>Employee</option>
              </select>
            </div>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="u-status">Account Status</label>
              <select id="u-status" name="status" class="form-select">
                <option value="active" ${existingUser?.status === 'active' ? 'selected' : ''}>Active</option>
                <option value="invited" ${existingUser?.status === 'invited' ? 'selected' : ''}>Invited</option>
                <option value="disabled" ${existingUser?.status === 'disabled' ? 'selected' : ''}>Disabled</option>
              </select>
            </div>
            ${
              isSuperAdmin
                ? `<div class="form-group" id="u-tenant-group">
                    <label class="form-label" for="u-tenant">Organization</label>
                    <select id="u-tenant" name="tenantId" class="form-select">
                      <option value="">Select organization...</option>
                      ${tenantsList
                        .map(
                          (t) =>
                            `<option value="${t.id}" ${existingUser?.tenantId === t.id ? 'selected' : ''}>${escapeHtml(t.name)}</option>`
                        )
                        .join('')}
                    </select>
                    <span class="form-error" data-error-for="tenantId"></span>
                  </div>`
                : '<div></div>'
            }
          </div>

          <div class="form-group">
            <label class="form-label" for="u-pass">${isEdit ? 'New Password (optional)' : 'Password'}</label>
            <input id="u-pass" name="password" type="password" class="form-input" placeholder="Min 8 chars, include letter & number" />
            <span class="form-error" data-error-for="password"></span>
          </div>
        </form>
      `,
      onMount: (bodyEl) => {
        if (!isSuperAdmin) return;
        const roleSelect = bodyEl.querySelector('#u-role');
        const tenantGroup = bodyEl.querySelector('#u-tenant-group');
        const syncVisibility = () => {
          tenantGroup.hidden = roleSelect.value === 'super_admin';
        };
        roleSelect.addEventListener('change', syncVisibility);
        syncVisibility();
      },
      footerButtons: [
        { label: 'Cancel', variant: 'btn-secondary', onClick: ({ close }) => close() },
        {
          label: isEdit ? 'Save Changes' : 'Create User',
          variant: 'btn-primary',
          onClick: async ({ button }) => {
            const form = document.getElementById('user-modal-form');
            const alertEl = document.getElementById('user-modal-alert');
            alertEl.hidden = true;

            const name = form.name.value.trim();
            const email = form.email.value.trim();
            const role = form.role.value;
            const password = form.password.value;

            const errors = {
              name: validateRequired(name, 'Name', 2, 80),
              email: isEdit ? '' : validateEmail(email),
              password: validatePassword(password, !isEdit),
            };

            if (isSuperAdmin && role !== 'super_admin' && !form.tenantId.value) {
              errors.tenantId = 'Select an organization for this user.';
            }

            if (showFieldErrors(form, errors)) return;

            setButtonLoading(button, true);
            try {
              const payload = {
                name,
                jobTitle: form.jobTitle.value.trim(),
                role,
                status: form.status.value,
                ...(password ? { password } : {}),
                ...(isSuperAdmin && role !== 'super_admin' ? { tenantId: form.tenantId.value } : {}),
              };

              if (isEdit) {
                const patchUrl = isSuperAdmin
                  ? `/api/v1/admin/users/${existingUser.id}`
                  : `/api/v1/users/${existingUser.id}`;
                await api.patch(patchUrl, payload);
                showToast('User updated successfully.', 'success');
              } else {
                payload.email = email;
                const postUrl = isSuperAdmin ? '/api/v1/admin/users' : '/api/v1/users';
                await api.post(postUrl, payload);
                showToast('User created successfully.', 'success');
              }
              closeModal();
              await loadUsers();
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

  container.querySelector('#add-user-btn')?.addEventListener('click', () => openUserModal());

  container.querySelector('#user-search').addEventListener(
    'input',
    debounce((e) => {
      state.search = e.target.value.trim();
      state.page = 1;
      loadUsers();
    })
  );

  container.querySelector('#user-role-filter').addEventListener('change', (e) => {
    state.role = e.target.value;
    state.page = 1;
    loadUsers();
  });

  container.querySelector('#user-status-filter').addEventListener('change', (e) => {
    state.status = e.target.value;
    state.page = 1;
    loadUsers();
  });

  container.querySelector('#user-tenant-filter')?.addEventListener('change', (e) => {
    state.tenantId = e.target.value;
    state.page = 1;
    loadUsers();
  });

  await loadUsers();
}
