import { api } from './api/client.js';
import { setButtonLoading } from './utils/dom.js';
import { showFieldErrors, validateEmail } from './utils/validators.js';

const form = document.getElementById('login-form');
const alertBox = document.getElementById('login-alert');
const submitBtn = document.getElementById('login-submit');
const emailInput = document.getElementById('email');
const passwordInput = document.getElementById('password');
const togglePasswordBtn = document.getElementById('toggle-password');

function showErrorBanner(message) {
  alertBox.textContent = message;
  alertBox.hidden = false;
}

function clearErrorBanner() {
  alertBox.textContent = '';
  alertBox.hidden = true;
}

// Redirect immediately if already authenticated
(async function checkExistingSession() {
  try {
    const res = await api.get('/api/v1/auth/me', { skipAuthRedirect: true });
    if (res?.data?.user) {
      window.location.replace('/');
    }
  } catch {
    // Not signed in; stay on login page
  }
})();

togglePasswordBtn.addEventListener('click', () => {
  const isHidden = passwordInput.type === 'password';
  passwordInput.type = isHidden ? 'text' : 'password';
  togglePasswordBtn.textContent = isHidden ? 'Hide' : 'Show';
});

document.querySelectorAll('.demo-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    emailInput.value = btn.dataset.demoEmail || '';
    passwordInput.value = btn.dataset.demoPass || '';
    clearErrorBanner();
    showFieldErrors(form, {});
    emailInput.focus();
  });
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearErrorBanner();

  const email = emailInput.value.trim();
  const password = passwordInput.value;

  const hasErrors = showFieldErrors(form, {
    email: validateEmail(email),
    password: password ? '' : 'Password is required.',
  });

  if (hasErrors) return;

  setButtonLoading(submitBtn, true);
  try {
    await api.post(
      '/api/v1/auth/login',
      { email, password },
      { skipAuthRedirect: true }
    );
    window.location.replace('/');
  } catch (err) {
    showErrorBanner(err.message || 'Unable to sign in. Please try again.');
  } finally {
    setButtonLoading(submitBtn, false);
  }
});
