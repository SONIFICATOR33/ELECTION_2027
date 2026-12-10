import { P, SER, POD, POLL_DATE, PODIUM_DATE } from './data.js';
import { candidatePodium } from './candidate-podium.js';

// Same scenarios and fieldwork dates as the curves. Sondax is shown separately.
const history = P.map(([date, source, ...scores]) => ({
  date, source,
  rows: SER.map((id, i) => ({ id, value: scores[i] })).filter(row => Number.isFinite(row.value))
})).filter(poll => poll.rows.length >= 5).slice(-15);
const average = POD.map(([id, value]) => ({ id, value }));
// A shared scale lets the leader move too. Reserve 140 px for the tallest bar.
const scaleMax = Math.max(...average.map(row => row.value),
  ...history.flatMap(poll => poll.rows.map(row => row.value)));
const duration = 8000;
const interval = duration / (history.length + 1);
const fade = { duration: interval * 0.72, easing: 'ease-in-out', fill: 'forwards' };
const rise = { duration: interval, easing: 'cubic-bezier(.36,0,.64,1)', fill: 'both' };
const dayInParis = new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' });
const shortDate = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'short' });

export function setupPodiumRace(panel, inBlackout) {
  const scene = panel.querySelector('.race-scene');
  const podium = panel.querySelector('#podium');
  const date = panel.querySelector('#podDate');
  const control = panel.querySelector('#podium-replay');
  const progress = panel.querySelector('.race-progress');
  const gap = panel.querySelector('#polls-podium-gap');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const storageKey = 'pdm-podium-day';
  let lastDay, frame, lastIndex, startedAt;
  try { lastDay = localStorage.getItem(storageKey); } catch {}

  const averageCaption = POLL_DATE + ' · au ' + PODIUM_DATE.toLocaleDateString('fr-FR', {
    day: 'numeric', month: 'long', timeZone: 'Europe/Paris'
  });

  function draw(rows, caption, animate) {
    scene.getAnimations().forEach(animation => animation.cancel());
    panel.querySelector('.race-scene[inert]')?.remove();
    const moving = animate && !reduced.matches;
    const steps = moving ? [...podium.children] : [];
    const heights = steps.map(step => getComputedStyle(step.querySelector('.step-bar')).height);
    if (moving) {
      // Keep the loaded portraits in the outgoing layer until the fade ends.
      const previous = scene.cloneNode(false);
      previous.inert = true;
      previous.setAttribute('aria-hidden', 'true');
      const oldDate = date.cloneNode(true);
      const oldPodium = podium.cloneNode(false);
      oldDate.removeAttribute('id');
      oldPodium.removeAttribute('id');
      oldPodium.append(...podium.children);
      previous.append(oldDate, oldPodium);
      scene.after(previous);
      previous.animate([{ opacity: 1 }, { opacity: 0 }], fade).onfinish = () => previous.remove();
      scene.animate([{ opacity: 0 }, { opacity: 1 }], fade);
    }
    date.textContent = caption;
    podium.innerHTML = candidatePodium(rows, { showPercent: true, scaleMax });
    // Both layers follow the same vertical path while the labels dissolve.
    // Compensating above each portrait keeps the baseline and footer still.
    steps.forEach((previous, i) => {
      const current = podium.children[i];
      const from = heights[i];
      const to = current.style.getPropertyValue('--step-height');
      for (const step of [previous, current]) {
        step.getAnimations().forEach(animation => animation.cancel());
        const bar = step.querySelector('.step-bar');
        bar.getAnimations().forEach(animation => animation.cancel());
        bar.animate([{ height: from }, { height: to }], rise);
        step.animate([{ paddingTop: 'calc(140px - ' + from + ')' },
                      { paddingTop: 'calc(140px - ' + to + ')' }], rise);
      }
    });
  }

  function finish(animate = false) {
    cancelAnimationFrame(frame);
    frame = null;
    control.textContent = '↻ Rejouer la course';
    progress.style.transform = 'scaleX(0)';
    gap.hidden = false;
    if (inBlackout()) {
      panel.hidden = true;
      return;
    }
    if (lastIndex !== history.length) draw(average, averageCaption, animate);
  }

  function tick(time) {
    if (document.hidden || panel.hidden || inBlackout()) return finish();
    const fraction = Math.max(0, time - startedAt) / duration;
    if (fraction >= 1) return finish();
    progress.style.transform = 'scaleX(' + fraction + ')';
    const index = Math.floor(fraction * (history.length + 1));
    if (index !== lastIndex) {
      const poll = history[index];
      if (poll) {
        const [institute, sponsor] = poll.source.split(' · ');
        const label = institute === 'OpinionWay' && sponsor ? institute + ' ' + sponsor : institute;
        const caption = shortDate.format(new Date('2026-' + poll.date + 'T12:00:00Z')) + ' · ' + label + ' · ' + (index + 1) + '/' + history.length;
        draw(poll.rows, caption, true);
      } else {
        draw(average, averageCaption, true);
      }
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

  control.onclick = () => frame == null ? start() : finish(true);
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
