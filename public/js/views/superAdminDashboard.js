import { api } from '../api/client.js';
import { renderBarList, renderDonutChart } from '../components/chart.js';
import { escapeHtml, formatDate, renderBadge } from '../utils/dom.js';

export async function renderSuperAdminDashboard(container) {
  container.innerHTML = `
    <div class="grid-4">
      <div class="skeleton skeleton-card"></div>
      <div class="skeleton skeleton-card"></div>
      <div class="skeleton skeleton-card"></div>
      <div class="skeleton skeleton-card"></div>
    </div>
    <div class="grid-2">
      <div class="card"><div class="skeleton" style="height: 200px;"></div></div>
      <div class="card"><div class="skeleton" style="height: 200px;"></div></div>
    </div>
  `;

  try {
    const res = await api.get('/api/v1/admin/overview');
    const { metrics, planDistribution, topTenants, recentActivity } = res.data;

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h2>Platform Control Overview</h2>
          <p>Cross-tenant governance, subscription distribution, and real-time platform activity.</p>
        </div>
        <a href="#tenants" class="btn btn-primary">Manage Organizations</a>
      </div>

      <div class="grid-4">
        <div class="kpi-card">
          <span class="kpi-label">Organizations</span>
          <span class="kpi-value">${metrics.totalTenants}</span>
          <span class="kpi-meta">${metrics.activeTenants} active &bull; ${metrics.trialTenants} trial &bull; ${metrics.suspendedTenants} suspended</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Platform Users</span>
          <span class="kpi-value">${metrics.totalUsers}</span>
          <span class="kpi-meta">${metrics.activeUsers} currently active accounts</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Tenant Projects</span>
          <span class="kpi-value">${metrics.totalProjects}</span>
          <span class="kpi-meta">Strictly isolated per organization</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Estimated Demo MRR</span>
          <span class="kpi-value">$${metrics.estimatedMrr}</span>
          <span class="kpi-meta">Based on active organization plans</span>
        </div>
      </div>

      <div class="grid-2">
        <section class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Subscription Plan Mix</h3>
              <p class="card-subtitle">Distribution across Starter, Growth, and Enterprise</p>
            </div>
          </div>
          ${renderDonutChart(
            [
              { label: 'Starter ($29)', value: planDistribution.starter, color: '#64748b' },
              { label: 'Growth ($79)', value: planDistribution.growth, color: '#4f46e5' },
              { label: 'Enterprise ($199)', value: planDistribution.enterprise, color: '#059669' },
            ],
            'Tenants'
          )}
        </section>

        <section class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Top Organizations by Seats</h3>
              <p class="card-subtitle">Active user consumption vs. plan capacity</p>
            </div>
          </div>
          ${renderBarList(
            topTenants.map((t) => ({
              label: `${t.name} (${t.plan})`,
              value: t.userCount,
              max: Math.max(t.maxUsers, t.userCount, 1),
              hint: `${t.userCount} / ${t.maxUsers} seats`,
            }))
          )}
        </section>
      </div>

      <section class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Recent Platform Activity</h3>
            <p class="card-subtitle">Latest cross-tenant audit events</p>
          </div>
          <a href="#logs" class="btn btn-secondary btn-sm">View All Logs</a>
        </div>
        ${
          recentActivity.length
            ? `<div class="activity-list">
                ${recentActivity
                  .map(
                    (log) => `
                  <div class="activity-item">
                    <div>
                      <div class="activity-summary">${escapeHtml(log.summary)}</div>
                      <div class="activity-meta">
                        ${escapeHtml(log.actorName)} &bull; ${escapeHtml(log.tenantName)} &bull; ${formatDate(log.createdAt, true)}
                      </div>
                    </div>
                    ${renderBadge(log.action.toLowerCase(), 'brand')}
                  </div>`
                  )
                  .join('')}
              </div>`
            : `<p class="text-muted" style="margin: 0;">No activity recorded yet.</p>`
        }
      </section>
    `;
  } catch (err) {
    container.innerHTML = `<div class="alert-banner alert-danger">${escapeHtml(err.message)}</div>`;
  }
}
