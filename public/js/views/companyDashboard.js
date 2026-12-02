import { api } from '../api/client.js';
import { renderBarList, renderDonutChart } from '../components/chart.js';
import { escapeHtml, formatDate, renderBadge } from '../utils/dom.js';

export async function renderCompanyDashboard(container, session) {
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
    const res = await api.get('/api/v1/tenant/dashboard');
    const { tenant, metrics, projectsByStatus, projectsByPriority, recentProjects, recentActivity } =
      res.data;

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h2>${escapeHtml(tenant.name)} Workspace</h2>
          <p>Isolated company metrics, team seat utilization, and project delivery status.</p>
        </div>
        <a href="#projects" class="btn btn-primary">Open Projects</a>
      </div>

      <div class="grid-4">
        <div class="kpi-card">
          <span class="kpi-label">Team Members</span>
          <span class="kpi-value">${metrics.totalUsers} <span style="font-size: 1rem; font-weight: 600; color: var(--text-muted);">/ ${metrics.maxUsers}</span></span>
          <div class="progress-track" style="margin-top: 0.25rem;">
            <div class="progress-fill" style="width: ${metrics.seatUtilizationPct}%;"></div>
          </div>
          <span class="kpi-meta">${metrics.activeUsers} active (${metrics.seatUtilizationPct}% seats used)</span>
        </div>

        <div class="kpi-card">
          <span class="kpi-label">Total Projects</span>
          <span class="kpi-value">${metrics.totalProjects}</span>
          <span class="kpi-meta">Scoped exclusively to ${escapeHtml(tenant.name)}</span>
        </div>

        <div class="kpi-card">
          <span class="kpi-label">In Flight</span>
          <span class="kpi-value">${metrics.activeProjects}</span>
          <span class="kpi-meta">In progress or under review</span>
        </div>

        <div class="kpi-card">
          <span class="kpi-label">Completed</span>
          <span class="kpi-value">${metrics.completedProjects}</span>
          <span class="kpi-meta">Workspace plan: ${escapeHtml(tenant.plan.toUpperCase())}</span>
        </div>
      </div>

      <div class="grid-2">
        <section class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Projects by Stage</h3>
              <p class="card-subtitle">Live status breakdown</p>
            </div>
          </div>
          ${renderDonutChart(
            [
              { label: 'Planning', value: projectsByStatus.planning, color: '#64748b' },
              { label: 'In Progress', value: projectsByStatus.in_progress, color: '#0284c7' },
              { label: 'Review', value: projectsByStatus.review, color: '#d97706' },
              { label: 'Completed', value: projectsByStatus.completed, color: '#059669' },
            ],
            'Projects'
          )}
        </section>

        <section class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Priority Distribution</h3>
              <p class="card-subtitle">Current workload urgency</p>
            </div>
          </div>
          ${renderBarList([
            { label: 'Critical', value: projectsByPriority.critical, max: Math.max(1, metrics.totalProjects) },
            { label: 'High', value: projectsByPriority.high, max: Math.max(1, metrics.totalProjects) },
            { label: 'Medium', value: projectsByPriority.medium, max: Math.max(1, metrics.totalProjects) },
            { label: 'Low', value: projectsByPriority.low, max: Math.max(1, metrics.totalProjects) },
          ])}
        </section>
      </div>

      <div class="grid-2">
        <section class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Recent Projects</h3>
              <p class="card-subtitle">Latest updates from your team</p>
            </div>
            <a href="#projects" class="btn btn-secondary btn-sm">All Projects</a>
          </div>
          ${
            recentProjects.length
              ? `<div class="activity-list">
                  ${recentProjects
                    .map(
                      (p) => `
                    <div class="activity-item">
                      <div>
                        <div class="activity-summary">${escapeHtml(p.title)}</div>
                        <div class="activity-meta">Owner: ${escapeHtml(p.ownerName)} &bull; Updated ${formatDate(p.updatedAt)}</div>
                      </div>
                      ${renderBadge(p.status, p.status)}
                    </div>`
                    )
                    .join('')}
                </div>`
              : `<p class="text-muted" style="margin: 0;">No projects created yet.</p>`
          }
        </section>

        <section class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Company Activity</h3>
              <p class="card-subtitle">Recent workspace audit events</p>
            </div>
            ${
              session.user.role === 'company_admin'
                ? `<a href="#logs" class="btn btn-secondary btn-sm">View Logs</a>`
                : ''
            }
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
                        <div class="activity-meta">${escapeHtml(log.actorName)} &bull; ${formatDate(log.createdAt, true)}</div>
                      </div>
                      ${renderBadge(log.action.toLowerCase(), 'brand')}
                    </div>`
                    )
                    .join('')}
                </div>`
              : `<p class="text-muted" style="margin: 0;">No company activity recorded yet.</p>`
          }
        </section>
      </div>
    `;
  } catch (err) {
    container.innerHTML = `<div class="alert-banner alert-danger">${escapeHtml(err.message)}</div>`;
  }
}
