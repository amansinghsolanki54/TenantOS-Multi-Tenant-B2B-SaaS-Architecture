import { escapeHtml } from '../utils/dom.js';

const container = () => document.getElementById('toast-container');

export function showToast(message, type = 'info', durationMs = 4000) {
  const root = container();
  if (!root) return;

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
  toast.innerHTML = `
    <span>${escapeHtml(message)}</span>
    <button type="button" class="toast-close" aria-label="Dismiss notification">&times;</button>
  `;

  const remove = () => {
    toast.remove();
  };

  toast.querySelector('.toast-close').addEventListener('click', remove);
  root.appendChild(toast);

  if (durationMs > 0) {
    setTimeout(remove, durationMs);
  }
}
