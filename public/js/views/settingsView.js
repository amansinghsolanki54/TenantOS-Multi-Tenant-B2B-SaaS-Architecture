import { api } from '../api/client.js';
import { showToast } from '../components/toast.js';
import { escapeHtml, setButtonLoading } from '../utils/dom.js';
import {
  showFieldErrors,
  validateEmail,
  validateHexColor,
  validatePassword,
  validateRequired,
} from '../utils/validators.js';

export async function renderSettingsView(container, session, onSessionRefresh) {
  const isCompanyAdmin = session.user.role === 'company_admin';
  const tenant = session.tenant;

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2>${isCompanyAdmin ? 'Workspace & Account Settings' : 'Account Security'}</h2>
        <p>${
          isCompanyAdmin
            ? 'Configure company branding, support contacts, permissions, and your personal password.'
            : 'Manage your TenantOS password and session security.'
        }</p>
      </div>
    </div>

    <div class="${isCompanyAdmin ? 'grid-2' : ''}" style="${isCompanyAdmin ? '' : 'max-width: 560px;'}">
      ${
        isCompanyAdmin && tenant
          ? `<section class="card">
              <div class="card-header">
                <div>
                  <h3 class="card-title">Company Workspace Settings</h3>
                  <p class="card-subtitle">Slug: <span class="mono">${escapeHtml(tenant.slug)}</span></p>
                </div>
              </div>
              <div id="company-settings-alert" class="alert-banner alert-danger" hidden></div>
              <form id="company-settings-form" novalidate>
                <div class="form-group">
                  <label class="form-label" for="s-name">Company Name</label>
                  <input id="s-name" name="name" class="form-input" value="${escapeHtml(tenant.name)}" required />
                  <span class="form-error" data-error-for="name"></span>
                </div>
                <div class="form-row">
                  <div class="form-group">
                    <label class="form-label" for="s-industry">Industry</label>
                    <input id="s-industry" name="industry" class="form-input" value="${escapeHtml(tenant.industry || '')}" />
                  </div>
                  <div class="form-group">
                    <label class="form-label" for="s-tz">Timezone</label>
                    <input id="s-tz" name="timezone" class="form-input" value="${escapeHtml(tenant.settings?.timezone || 'UTC')}" />
                  </div>
                </div>
                <div class="form-row">
                  <div class="form-group">
                    <label class="form-label" for="s-support">Support Email</label>
                    <input id="s-support" name="supportEmail" type="email" class="form-input" value="${escapeHtml(tenant.settings?.supportEmail || '')}" />
                    <span class="form-error" data-error-for="supportEmail"></span>
                  </div>
                  <div class="form-group">
                    <label class="form-label" for="s-color">Brand Accent Color</label>
                    <input id="s-color" name="brandColor" type="text" class="form-input mono" value="${escapeHtml(tenant.settings?.brandColor || '#4f46e5')}" />
                    <span class="form-error" data-error-for="brandColor"></span>
                  </div>
                </div>
                <div class="form-group">
                  <label class="form-checkbox">
                    <input type="checkbox" name="allowEmployeeProjectCreate" ${tenant.settings?.allowEmployeeProjectCreate !== false ? 'checked' : ''} />
                    <span>Allow employees to create new workspace projects</span>
                  </label>
                </div>
                <button id="save-company-settings-btn" type="submit" class="btn btn-primary">
                  Save Company Settings
                </button>
              </form>
            </section>`
          : ''
      }

      <section class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Change Password</h3>
            <p class="card-subtitle">Signed in as ${escapeHtml(session.user.email)}</p>
          </div>
        </div>
        <div id="password-alert" class="alert-banner alert-danger" hidden></div>
        <form id="password-form" novalidate>
          <div class="form-group">
            <label class="form-label" for="pw-current">Current Password</label>
            <input id="pw-current" name="currentPassword" type="password" class="form-input" autocomplete="current-password" required />
            <span class="form-error" data-error-for="currentPassword"></span>
          </div>
          <div class="form-group">
            <label class="form-label" for="pw-new">New Password</label>
            <input id="pw-new" name="newPassword" type="password" class="form-input" autocomplete="new-password" placeholder="Min 8 chars, include letter & number" required />
            <span class="form-error" data-error-for="newPassword"></span>
          </div>
          <div class="form-group">
            <label class="form-label" for="pw-confirm">Confirm New Password</label>
            <input id="pw-confirm" name="confirmPassword" type="password" class="form-input" autocomplete="new-password" required />
            <span class="form-error" data-error-for="confirmPassword"></span>
          </div>
          <button id="save-password-btn" type="submit" class="btn btn-secondary">
            Update Password
          </button>
        </form>
      </section>
    </div>
  `;

  const companyForm = container.querySelector('#company-settings-form');
  if (companyForm) {
    companyForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const alertEl = container.querySelector('#company-settings-alert');
      const btn = container.querySelector('#save-company-settings-btn');
      alertEl.hidden = true;

      const name = companyForm.name.value.trim();
      const supportEmail = companyForm.supportEmail.value.trim();
      const brandColor = companyForm.brandColor.value.trim();

      const hasErrors = showFieldErrors(companyForm, {
        name: validateRequired(name, 'Company name', 2, 80),
        supportEmail: validateEmail(supportEmail),
        brandColor: validateHexColor(brandColor),
      });
      if (hasErrors) return;

      setButtonLoading(btn, true);
      try {
        await api.patch('/api/v1/tenant/settings', {
          name,
          industry: companyForm.industry.value.trim(),
          settings: {
            timezone: companyForm.timezone.value.trim(),
            supportEmail,
            brandColor,
            allowEmployeeProjectCreate: companyForm.allowEmployeeProjectCreate.checked,
          },
        });
        showToast('Company settings updated.', 'success');
        await onSessionRefresh();
      } catch (err) {
        alertEl.textContent = err.message;
        alertEl.hidden = false;
      } finally {
        setButtonLoading(btn, false);
      }
    });
  }

  const passwordForm = container.querySelector('#password-form');
  passwordForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const alertEl = container.querySelector('#password-alert');
    const btn = container.querySelector('#save-password-btn');
    alertEl.hidden = true;

    const currentPassword = passwordForm.currentPassword.value;
    const newPassword = passwordForm.newPassword.value;
    const confirmPassword = passwordForm.confirmPassword.value;

    const hasErrors = showFieldErrors(passwordForm, {
      currentPassword: currentPassword ? '' : 'Current password is required.',
      newPassword: validatePassword(newPassword, true),
      confirmPassword: newPassword === confirmPassword ? '' : 'Passwords do not match.',
    });
    if (hasErrors) return;

    setButtonLoading(btn, true);
    try {
      await api.patch('/api/v1/auth/password', { currentPassword, newPassword });
      passwordForm.reset();
      showToast('Password updated successfully.', 'success');
    } catch (err) {
      alertEl.textContent = err.message;
      alertEl.hidden = false;
    } finally {
      setButtonLoading(btn, false);
    }
  });
}
