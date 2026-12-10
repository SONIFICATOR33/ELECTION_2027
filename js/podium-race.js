import { P, SER, POD, POLL_DATE, PODIUM_DATE } from './data.js';
import { candidatePodium } from './candidate-podium.js';

// Same scenarios and fieldwork dates as the curves. Sondax is shown separately.
const history = P.map(([date, source, ...scores]) => ({
  date, source,
  rows: SER.map((id, i) => ({ id, value: scores[i] })).filter(row => Number.isFinite(row.value))
})).filter(poll => poll.rows.length >= 5).slice(-15);
const average = POD.map(([id, value]) => ({ id, value }));
const duration = 8000;
const dayInParis = new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' });
const shortDate = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'short' });

export function setupPodiumRace(panel, inBlackout) {
  const podium = panel.querySelector('#podium');
  const date = panel.querySelector('#podDate');
  const control = panel.querySelector('#podium-replay');
  const progress = panel.querySelector('.race-progress');
  const gap = panel.querySelector('#polls-podium-gap');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const storageKey = 'pdm-podium-day';
  let lastDay, frame, lastIndex, startedAt;
  try { lastDay = localStorage.getItem(storageKey); } catch {}

  function draw(rows, animate) {
    const previous = new Map();
    if (animate) {
      for (const step of podium.children) {
        previous.set(step.dataset.fiche, {
          left: step.offsetLeft,
          height: step.style.getPropertyValue('--step-height')
        });
      }
    }
    podium.innerHTML = candidatePodium(rows, { showPercent: true });
    if (!animate) return;
    const motion = { duration: 310, easing: 'cubic-bezier(.22,.7,.25,1)' };
    for (const step of podium.children) {
      const old = previous.get(step.dataset.fiche);
      if (!old) {
        step.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], motion);
        continue;
      }
      const dx = old.left - step.offsetLeft;
      if (dx) step.animate([{ transform: 'translateX(' + dx + 'px)' }, { transform: 'none' }], motion);
      step.querySelector('.step-bar').animate([{ height: old.height }, { height: step.style.getPropertyValue('--step-height') }], motion);
    }
  }

  function finish(highlight = false) {
    cancelAnimationFrame(frame);
    frame = null;
    control.textContent = '↻ Rejouer la course';
    progress.style.transform = 'scaleX(0)';
    gap.hidden = false;
    if (inBlackout()) {
      panel.hidden = true;
      return;
    }
    date.textContent = POLL_DATE + ' · au ' + PODIUM_DATE.toLocaleDateString('fr-FR', {
      day: 'numeric', month: 'long', timeZone: 'Europe/Paris'
    });
    draw(average, highlight);
    if (highlight) {
      podium.querySelector('.step-bar')?.animate([
        { boxShadow: 'inset 0 3px var(--orC), 0 0 18px #e6bc62aa' },
        { boxShadow: 'inset 0 3px var(--step-color)' }
      ], { duration: 850 });
    }
  }

  function tick(time) {
    if (document.hidden || panel.hidden || inBlackout()) return finish();
    const fraction = Math.max(0, time - startedAt) / duration;
    if (fraction >= 1) return finish(!reduced.matches);
    progress.style.transform = 'scaleX(' + fraction + ')';
    const index = Math.floor(fraction * history.length);
    if (index !== lastIndex) {
      const poll = history[index];
      const [institute, sponsor] = poll.source.split(' · ');
      const label = institute === 'OpinionWay' && sponsor ? institute + ' ' + sponsor : institute;
      date.textContent = shortDate.format(new Date('2026-' + poll.date + 'T12:00:00Z')) + ' · ' + label + ' · ' + (index + 1) + '/' + history.length;
      draw(poll.rows, index > 0 && !reduced.matches);
      lastIndex = index;
    }
    frame = requestAnimationFrame(tick);
  }

  function start() {
    if (!history.length || panel.hidden || document.hidden || inBlackout() || frame != null) return;
    lastDay = dayInParis.format(new Date());
    try { localStorage.setItem(storageKey, lastDay); } catch {}
    control.textContent = 'Voir la moyenne';
    gap.hidden = true;
    lastIndex = -1;
    startedAt = performance.now();
    tick(startedAt);
  }

  function stop() {
    if (frame != null) finish();
  }

  control.onclick = () => frame == null ? start() : stop();
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  reduced.addEventListener?.('change', stop);
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && entry.intersectionRatio >= 0.5 && !reduced.matches &&
          lastDay !== dayInParis.format(new Date()) && !panel.hidden) start();
    }, { threshold: 0.5 });
    observer.observe(podium);
  }
  finish();
  return stop;
}
