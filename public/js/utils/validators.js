const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function validateEmail(email) {
  if (!email || !EMAIL_RE.test(email.trim())) {
    return 'Please enter a valid email address.';
  }
  return '';
}

export function validateRequired(value, label, min = 1, max = 200) {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (trimmed.length < min) {
    return `${label} must be at least ${min} character${min > 1 ? 's' : ''}.`;
  }
  if (trimmed.length > max) {
    return `${label} cannot exceed ${max} characters.`;
  }
  return '';
}

export function validatePassword(password, required = true) {
  if (!password) {
    return required ? 'Password is required.' : '';
  }
  if (password.length < 8 || password.length > 72) {
    return 'Password must be between 8 and 72 characters.';
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return 'Password must include at least one letter and one number.';
  }
  return '';
}

export function validateHexColor(color) {
  if (!color || !HEX_COLOR_RE.test(color.trim())) {
    return 'Enter a valid 6-digit hex color (e.g. #4f46e5).';
  }
  return '';
}

export function showFieldErrors(form, fieldErrors) {
  form.querySelectorAll('.form-error').forEach((el) => {
    el.textContent = '';
  });
  form.querySelectorAll('.is-invalid').forEach((el) => {
    el.classList.remove('is-invalid');
  });

  let hasErrors = false;
  for (const [name, message] of Object.entries(fieldErrors)) {
    if (!message) continue;
    hasErrors = true;
    const input = form.querySelector(`[name="${name}"]`);
    const errorEl = form.querySelector(`[data-error-for="${name}"]`);
    if (input) input.classList.add('is-invalid');
    if (errorEl) errorEl.textContent = message;
  }
  return hasErrors;
}
