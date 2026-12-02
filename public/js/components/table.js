import { escapeHtml } from '../utils/dom.js';

export function renderTableSkeleton(colCount = 5, rowCount = 5) {
  const rows = Array.from({ length: rowCount })
    .map(
      () =>
        `<tr>${Array.from({ length: colCount })
          .map(() => `<td><div class="skeleton skeleton-line" style="margin: 0; width: 80%;"></div></td>`)
          .join('')}</tr>`
    )
    .join('');

  return `
    <div class="table-wrap">
      <table class="data-table">
        <tbody>${rows}</tbody>
      </table>
    </div>
  `;
}

export function renderEmptyState({ title, description, actionHtml = '' }) {
  return `
    <div class="card empty-state">
      <div class="empty-state-icon" aria-hidden="true">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <rect x="3" y="4" width="18" height="16" rx="2"></rect>
          <path d="M3 10h18"></path>
        </svg>
      </div>
      <h3>${escapeHtml(title)}</h3>
      <p>${escapeHtml(description)}</p>
      ${actionHtml}
    </div>
  `;
}

export function renderPaginationBar(pagination, onPageChange) {
  const wrap = document.createElement('div');
  wrap.className = 'pagination';

  const start = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const end = Math.min(pagination.total, pagination.page * pagination.limit);

  wrap.innerHTML = `
    <span>Showing <strong>${start}-${end}</strong> of <strong>${pagination.total}</strong> results</span>
    <div class="pagination-controls">
      <button type="button" class="btn btn-secondary btn-sm" data-page-action="prev" ${pagination.hasPrevPage ? '' : 'disabled'}>
        Previous
      </button>
      <span>Page ${pagination.page} of ${pagination.totalPages}</span>
      <button type="button" class="btn btn-secondary btn-sm" data-page-action="next" ${pagination.hasNextPage ? '' : 'disabled'}>
        Next
      </button>
    </div>
  `;

  wrap.querySelector('[data-page-action="prev"]').addEventListener('click', () => {
    if (pagination.hasPrevPage) onPageChange(pagination.page - 1);
  });
  wrap.querySelector('[data-page-action="next"]').addEventListener('click', () => {
    if (pagination.hasNextPage) onPageChange(pagination.page + 1);
  });

  return wrap;
}
