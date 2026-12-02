import { api } from '../api/client.js';
import { renderEmptyState, renderPaginationBar, renderTableSkeleton } from '../components/table.js';
import { debounce, escapeHtml, formatDate, formatRole, renderBadge } from '../utils/dom.js';

export async function renderActivityLogsView(container, session) {
  const isSuperAdmin = session.user.role === 'super_admin';
  const state = {
    page: 1,
    search: '',
    actorRole: '',
  };

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2>${isSuperAdmin ? 'Platform Audit Logs' : 'Company Activity Logs'}</h2>
        <p>${
          isSuperAdmin
            ? 'Immutable trail of authentication, tenant provisioning, and platform mutations.'
            : 'Audit trail of actions inside your isolated organization workspace.'
        }</p>
      </div>
    </div>

    <div class="card">
      <div class="toolbar">
        <div class="toolbar-filters">
          <div class="search-input-wrap">
            <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="11" cy="11" r="8"></circle>
              <path d="m21 21-4.3-4.3"></path>
            </svg>
            <input id="log-search" type="search" class="form-input" placeholder="Search actor, action, or summary..." aria-label="Search activity logs" />
          </div>
          <select id="log-role-filter" class="form-select" aria-label="Filter by actor role">
            <option value="">All Actor Roles</option>
            ${isSuperAdmin ? '<option value="super_admin">Super Admin</option>' : ''}
            <option value="company_admin">Company Admin</option>
            <option value="employee">Employee</option>
          </select>
        </div>
      </div>

      <div id="logs-table-region"></div>
    </div>
  `;

  const region = container.querySelector('#logs-table-region');

  async function loadLogs() {
    region.innerHTML = renderTableSkeleton(5, 6);
    try {
      const endpoint = isSuperAdmin ? '/api/v1/admin/logs' : '/api/v1/logs';
      const res = await api.get(endpoint, {
        query: {
          page: state.page,
          limit: 12,
          search: state.search,
          actorRole: state.actorRole,
        },
      });
      const { items, pagination } = res.data;

      if (!items.length) {
        region.innerHTML = renderEmptyState({
          title: 'No audit events match your filters',
          description: 'Try adjusting your search keywords or role filter.',
        });
        return;
      }

      region.innerHTML = `
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Event</th>
                <th>Actor</th>
                ${isSuperAdmin ? '<th>Scope</th>' : ''}
                <th>Action</th>
                <th>Timestamp</th>
              </tr>
            </thead>
            <tbody>
              ${items
                .map(
                  (log) => `
                <tr>
                  <td class="cell-primary">${escapeHtml(log.summary)}</td>
                  <td>
                    <div>${escapeHtml(log.actorName)}</div>
                    <div class="cell-secondary">${escapeHtml(formatRole(log.actorRole))} &bull; ${escapeHtml(log.actorEmail)}</div>
                  </td>
                  ${isSuperAdmin ? `<td>${escapeHtml(log.tenantName || 'Platform')}</td>` : ''}
                  <td>${renderBadge(log.action.toLowerCase(), 'brand')}</td>
                  <td>${formatDate(log.createdAt, true)}</td>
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
          loadLogs();
        })
      );
    } catch (err) {
      region.innerHTML = `<div class="alert-banner alert-danger">${escapeHtml(err.message)}</div>`;
    }
  }

  container.querySelector('#log-search').addEventListener(
    'input',
    debounce((e) => {
      state.search = e.target.value.trim();
      state.page = 1;
      loadLogs();
    })
  );

  container.querySelector('#log-role-filter').addEventListener('change', (e) => {
    state.actorRole = e.target.value;
    state.page = 1;
    loadLogs();
  });

  await loadLogs();
}
