import { C, by, LOCK2, LOCKGP } from './data.js';
import { current } from './scoring.js';

export function firstPronoStep(prono, president, now = Date.now()) {
  if (now < +LOCKGP && !current(prono)) return by[president] ? 'top' : 'president';
  if (now < +LOCK2 && !prono.l2?.length) return 'signatures';
  return '';
}

export function presidentOptions(select) {
  select.replaceChildren(
    new Option('Choisir un candidat', ''),
    ...[...C].sort((a, b) => a.n.localeCompare(b.n, 'fr'))
      .map(candidate => new Option(candidate.p + ' ' + candidate.n, candidate.id)),
  );
}
