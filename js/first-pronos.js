import { C, by, LOCK2, LOCKGP, RETIRES } from './data.js';
import { current } from './scoring.js';

export function firstPronoStep(prono, president, now = Date.now(), opponent) {
  if (now < +LOCKGP && !current(prono)) return by[president] ? by[opponent] && opponent !== president ? 'top' : 'opponent' : 'president';
  if (now < +LOCK2 && !prono.l2?.length) return 'signatures';
  return '';
}

export function candidateOptionLabel(candidate) {
  const name = candidate.p + ' ' + candidate.n;
  return name + (RETIRES.some(person => person.nom === name) ? ' (retiré)' : '');
}

export function presidentOptions(select) {
  select.replaceChildren(
    new Option('Choisir un candidat', ''),
    ...[...C].sort((a, b) => a.n.localeCompare(b.n, 'fr'))
      .map(candidate => new Option(candidateOptionLabel(candidate), candidate.id)),
  );
}
