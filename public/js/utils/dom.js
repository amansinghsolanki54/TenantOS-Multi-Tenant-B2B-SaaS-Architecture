export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatDate(isoDate, includeTime = false) {
  if (!isoDate) return '—';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    ...(includeTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
}

export function formatRole(role) {
  const map = {
    super_admin: 'Super Admin',
    company_admin: 'Company Admin',
    employee: 'Employee',
  };
  return map[role] || role;
}

export function getStatusBadgeClass(status) {
  switch (status) {
    case 'active':
    case 'completed':
      return 'badge-success';
    case 'trial':
    case 'invited':
    case 'review':
    case 'medium':
      return 'badge-warning';
    case 'suspended':
    case 'disabled':
    case 'critical':
      return 'badge-danger';
    case 'in_progress':
    case 'high':
      return 'badge-info';
    case 'growth':
    case 'enterprise':
      return 'badge-brand';
    default:
      return 'badge-neutral';
  }
}

export function renderBadge(label, statusKey = label) {
  const safeText = escapeHtml(String(label || '').replace(/_/g, ' '));
  return `<span class="badge ${getStatusBadgeClass(statusKey)}">${safeText}</span>`;
}

export function debounce(fn, delayMs = 280) {
  let timerId = null;
  return (...args) => {
    clearTimeout(timerId);
    timerId = setTimeout(() => fn(...args), delayMs);
  };
}

export function getInitials(name = '') {
  return String(name)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || 'U';
}

export function setButtonLoading(button, isLoading) {
  if (!button) return;
  button.disabled = isLoading;
  button.classList.toggle('is-loading', isLoading);
}
