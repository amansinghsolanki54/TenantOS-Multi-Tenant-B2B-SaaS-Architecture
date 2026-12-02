import { api } from '../api/client.js';
import { openConfirmModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { escapeHtml, renderBadge } from '../utils/dom.js';

export async function renderSubscriptionView(container, session, onSessionRefresh) {
  const isAdmin = session.user.role === 'company_admin';
  container.innerHTML = `<div class="card"><div class="skeleton" style="height: 220px;"></div></div>`;

  try {
    const res = await api.get('/api/v1/tenant/subscription');
    const { currentPlan, tenantStatus, maxUsers, usage, plans } = res.data;

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h2>Subscription &amp; Capacity</h2>
          <p>Demo billing tier management and seat enforcement for ${escapeHtml(session.tenant.name)}.</p>
        </div>
        ${renderBadge(tenantStatus, tenantStatus)}
      </div>

      <div class="card" style="margin-bottom: 1.5rem;">
        <div class="card-header">
          <div>
            <h3 class="card-title">Current Resource Utilization</h3>
            <p class="card-subtitle">Active plan: <strong>${escapeHtml(currentPlan.toUpperCase())}</strong></p>
          </div>
        </div>
        <div class="grid-2" style="margin-bottom: 0;">
          <div>
            <div style="display: flex; justify-content: space-between; font-size: 0.875rem; margin-bottom: 0.35rem;">
              <span>Team Seats Used</span>
              <strong>${usage.users} / ${maxUsers}</strong>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width: ${Math.min(100, Math.round((usage.users / Math.max(1, maxUsers)) * 100))}%;"></div>
            </div>
          </div>
          <div>
            <div style="display: flex; justify-content: space-between; font-size: 0.875rem; margin-bottom: 0.35rem;">
              <span>Active Workspace Projects</span>
              <strong>${usage.projects}</strong>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width: ${Math.min(100, usage.projects * 5)}%;"></div>
            </div>
          </div>
        </div>
      </div>

      <div class="grid-3">
        ${plans
          .map((plan) => {
            const isCurrent = plan.id === currentPlan;
            return `
              <article class="plan-card ${isCurrent ? 'is-current' : ''}">
                <div style="display: flex; justify-content: space-between; align-items: center;">
                  <h3 style="margin: 0; font-size: 1.125rem;">${escapeHtml(plan.name)}</h3>
                  ${isCurrent ? '<span class="badge badge-brand">Current Plan</span>' : ''}
                </div>
                <div class="plan-price">$${plan.monthlyPrice}<span> / month (demo)</span></div>
                <p class="text-muted" style="font-size: 0.875rem; margin: 0;">${escapeHtml(plan.description)}</p>
                <ul class="plan-features">
                  ${plan.features.map((f) => `<li>${escapeHtml(f)}</li>`).join('')}
                </ul>
                ${
                  isAdmin
                    ? `<button
                        type="button"
                        class="btn ${isCurrent ? 'btn-secondary' : 'btn-primary'}"
                        data-plan-id="${plan.id}"
                        ${isCurrent ? 'disabled' : ''}
                      >
                        ${isCurrent ? 'Active Plan' : `Switch to ${escapeHtml(plan.name)}`}
                      </button>`
                    : `<span class="text-muted" style="font-size: 0.75rem;">Only Company Admins can change plans.</span>`
                }
              </article>
            `;
          })
          .join('')}
      </div>
    `;

    if (isAdmin) {
      container.querySelectorAll('[data-plan-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const planId = btn.dataset.planId;
          const target = plans.find((p) => p.id === planId);
          if (!target) return;

          openConfirmModal({
            title: `Switch to ${target.name} Plan`,
            message: `Update your demo subscription to ${target.name} ($${target.monthlyPrice}/mo, ${target.maxUsers} user seats)?`,
            confirmLabel: `Activate ${target.name}`,
            confirmVariant: 'btn-primary',
            onConfirm: async () => {
              try {
                await api.patch('/api/v1/tenant/subscription', { plan: planId });
                showToast(`Switched to ${target.name} plan.`, 'success');
                await onSessionRefresh();
                await renderSubscriptionView(container, session, onSessionRefresh);
              } catch (err) {
                showToast(err.message, 'error');
              }
            },
          });
        });
      });
    }
  } catch (err) {
    container.innerHTML = `<div class="alert-banner alert-danger">${escapeHtml(err.message)}</div>`;
  }
}
