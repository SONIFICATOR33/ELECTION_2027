import { by } from './data.js';
import { portraitThumb } from './fiches.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[ch]);

// Both podiums share a zero baseline. No minimum bar height distorts the ratios.
export function candidatePodium(rows, { showPercent = false, scaleMax } = {}) {
  const sorted = rows.filter(({ id, value }) => by[id] && Number.isFinite(value) && value >= 0)
    .slice().sort((a, b) => b.value - a.value);
  const max = scaleMax || sorted[0]?.value || 1;
  return sorted.slice(0, 5).map(({ id, value }, index) => {
    const candidate = by[id], name = candidate.p + ' ' + candidate.n;
    const breaks = { melenchon:'Mélen­chon', glucksmann:'Glucks­mann', asselineau:'Asseli­neau', retailleau:'Retail­leau', bouamrane:'Bouam­rane', cazeneuve:'Caze­neuve', philippot:'Philip­pot' };
    const rank = sorted.findIndex(row => row.value === value) + 1;
    const tied = sorted.some((row, i) => i !== index && row.value === value);
    const position = (rank === 1 ? '1er' : rank + 'e') + (tied ? ' ex æquo' : '');
    const score = value.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
    const label = `${candidate.n} · ${name}, ${position}, ${score}${showPercent ? ' %' : ' points de classement'}, ouvrir la fiche`;
    return `<button type="button" class="podium-step" data-fiche="${esc(id)}" aria-label="${esc(label)}" title="${esc(name)}" style="--step-height:${140 * value / max}px;--step-color:${candidate.col}">
      <span class="av" style="--s:38px;--c:${candidate.col}" aria-hidden="true">${portraitThumb(candidate)}</span>
      <span class="step-name" aria-hidden="true">${esc(breaks[id] || candidate.n)}</span>
      ${showPercent ? `<strong class="step-value" aria-hidden="true">${score} %</strong>` : ''}
      <span class="step-bar" aria-hidden="true"></span>
      <span class="step-rank" aria-hidden="true">${rank === 1 ? '1er' : rank + 'e'}${tied ? '<small>ex æquo</small>' : ''}</span>
    </button>`;
  }).join('');
}
