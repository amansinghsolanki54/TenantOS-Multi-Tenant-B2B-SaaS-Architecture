import { escapeHtml, setButtonLoading } from '../utils/dom.js';

let previousFocusEl = null;

function getElements() {
  return {
    backdrop: document.getElementById('modal-backdrop'),
    title: document.getElementById('modal-title'),
    body: document.getElementById('modal-body'),
    footer: document.getElementById('modal-footer'),
    closeBtn: document.getElementById('modal-close-btn'),
  };
}

export function closeModal() {
  const { backdrop, body, footer } = getElements();
  if (!backdrop) return;
  backdrop.classList.remove('is-open');
  backdrop.hidden = true;
  body.innerHTML = '';
  footer.innerHTML = '';
  if (previousFocusEl && typeof previousFocusEl.focus === 'function') {
    previousFocusEl.focus();
  }
  previousFocusEl = null;
}

export function initModalHandlers() {
  const { backdrop, closeBtn } = getElements();
  if (!backdrop) return;

  closeBtn.addEventListener('click', closeModal);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !backdrop.hidden) {
      closeModal();
    }
  });
}

/**
 * Opens an accessible modal dialog.
 * @param {{ title: string, bodyHtml: string, footerButtons?: Array<{ label: string, variant?: string, onClick: (ctx: { close: Function, button: HTMLButtonElement }) => void | Promise<void> }>, onMount?: (bodyEl: HTMLElement) => void }} options
 */
export function openModal({ title, bodyHtml, footerButtons = [], onMount = null }) {
  const { backdrop, title: titleEl, body, footer } = getElements();
  previousFocusEl = document.activeElement;

  titleEl.textContent = title;
  body.innerHTML = bodyHtml;
  footer.innerHTML = '';

  for (const cfg of footerButtons) {
    const btn = document.createElement('button');
    btn.type = cfg.type || 'button';
    btn.className = `btn ${cfg.variant || 'btn-secondary'}`;
    btn.textContent = cfg.label;
    btn.addEventListener('click', async () => {
      if (cfg.onClick) {
        await cfg.onClick({ close: closeModal, button: btn });
      }
    });
    footer.appendChild(btn);
  }

  backdrop.hidden = false;
  backdrop.classList.add('is-open');

  if (typeof onMount === 'function') {
    onMount(body);
  }

  const firstInput = body.querySelector('input, select, textarea, button');
  if (firstInput) {
    firstInput.focus();
  } else {
    getElements().closeBtn.focus();
  }
}

export function openConfirmModal({
  title,
  message,
  confirmLabel = 'Confirm',
  confirmVariant = 'btn-danger',
  onConfirm,
}) {
  openModal({
    title,
    bodyHtml: `<p style="margin: 0; color: var(--text-secondary);">${escapeHtml(message)}</p>`,
    footerButtons: [
      {
        label: 'Cancel',
        variant: 'btn-secondary',
        onClick: ({ close }) => close(),
      },
      {
        label: confirmLabel,
        variant: confirmVariant,
        onClick: async ({ close, button }) => {
          setButtonLoading(button, true);
          try {
            await onConfirm();
            close();
          } finally {
            setButtonLoading(button, false);
          }
        },
      },
    ],
  });
}
