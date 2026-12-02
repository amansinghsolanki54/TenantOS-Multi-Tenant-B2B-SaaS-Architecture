import { escapeHtml } from '../utils/dom.js';

/**
 * Renders a lightweight SVG Donut Chart + Legend with zero external dependencies.
 * @param {Array<{ label: string, value: number, color: string }>} segments
 */
export function renderDonutChart(segments, centerLabel = 'Total') {
  const total = segments.reduce((sum, s) => sum + (s.value || 0), 0);
  const size = 148;
  const strokeWidth = 22;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  let offset = 0;
  const arcs = total
    ? segments
        .filter((s) => s.value > 0)
        .map((seg) => {
          const dash = (seg.value / total) * circumference;
          const arc = `<circle cx="${size / 2}" cy="${size / 2}" r="${radius}" fill="transparent"
            stroke="${escapeHtml(seg.color)}" stroke-width="${strokeWidth}"
            stroke-dasharray="${dash} ${circumference - dash}"
            stroke-dashoffset="${-offset}" transform="rotate(-90 ${size / 2} ${size / 2})" />`;
          offset += dash;
          return arc;
        })
        .join('')
    : `<circle cx="${size / 2}" cy="${size / 2}" r="${radius}" fill="transparent"
        stroke="#e2e8f0" stroke-width="${strokeWidth}" />`;

  const legend = segments
    .map(
      (seg) => `
      <div class="legend-item">
        <span class="legend-label">
          <span class="legend-dot" style="background: ${escapeHtml(seg.color)};"></span>
          ${escapeHtml(seg.label)}
        </span>
        <strong>${seg.value}</strong>
      </div>`
    )
    .join('');

  return `
    <div class="chart-wrap">
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${escapeHtml(centerLabel)} breakdown chart">
        ${arcs}
        <text x="50%" y="48%" text-anchor="middle" font-size="22" font-weight="800" fill="#0f172a">${total}</text>
        <text x="50%" y="63%" text-anchor="middle" font-size="11" font-weight="600" fill="#64748b">${escapeHtml(centerLabel)}</text>
      </svg>
      <div class="chart-legend">${legend}</div>
    </div>
  `;
}

/**
 * Renders horizontal metric bars for comparative breakdown.
 * @param {Array<{ label: string, value: number, max?: number, hint?: string }>} rows
 */
export function renderBarList(rows) {
  if (!rows.length) {
    return `<p class="text-muted" style="font-size: 0.875rem; margin: 0;">No data available yet.</p>`;
  }

  const maxVal = Math.max(1, ...rows.map((r) => r.max ?? r.value ?? 0));

  return `
    <div style="display: flex; flex-direction: column; gap: 0.875rem;">
      ${rows
        .map((row) => {
          const pct = Math.min(100, Math.round(((row.value || 0) / maxVal) * 100));
          return `
            <div>
              <div style="display: flex; justify-content: space-between; font-size: 0.8125rem; margin-bottom: 0.3rem;">
                <span style="font-weight: 600;">${escapeHtml(row.label)}</span>
                <span class="text-muted">${escapeHtml(row.hint ?? String(row.value))}</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill" style="width: ${pct}%;"></div>
              </div>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}
