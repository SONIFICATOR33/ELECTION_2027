import { C, by, LOCK2, LOCKGP, RETIRES } from './data.js';
import { current } from './scoring.js';

export function firstPronoStep(prono, president, now = Date.now(), opponent) {
  if (now < +LOCKGP && !current(prono)) return by[president] ? by[opponent] && opponent !== president ? 'top' : 'opponent' : 'president';
  if (now < +LOCK2 && !prono.l2?.length) return 'signatures';
  return '';
}

export const candidateAlphabetical = (a,b) => a.n.localeCompare(b.n,'fr') || a.p.localeCompare(b.p,'fr');
export const candidateRetired = candidate => RETIRES.some(person => person.nom === candidate.p+' '+candidate.n);
export const canChooseCandidate = (candidate, existingId='') => Boolean(candidate) && (!candidateRetired(candidate) || candidate.id === existingId);
export const scoreLabel = name => 'Score '+(/^[aàâeéèêëiîïoôuùûüh]/i.test(name) ? 'd’' : 'de ')+name;

export function presidentialDraftNotice(g, hasSaved=false) {
  const missing=5-new Set((g?.top || []).filter(t=>by[t.id]).map(t=>t.id)).size;
  return hasSaved ? 'Modifications en brouillon. Ton dernier prono enregistré reste celui qui compte.'
    : missing>0 ? `Finalistes en brouillon · encore ${missing} nom${missing>1?'s':''} à choisir pour que ton prono compte.`
    : 'Brouillon · complète la finale pour que ton prono compte.';
}

export function candidateOptionLabel(candidate) {
  const name = candidate.p + ' ' + candidate.n;
  return name + (candidateRetired(candidate) ? ' (retiré)' : '');
}

export function presidentOptions(select, existingId='') {
  select.replaceChildren(
    new Option('Choisir un candidat', ''),
    ...C.filter(candidate => canChooseCandidate(candidate,existingId)).sort(candidateAlphabetical)
      .map(candidate => { const o=new Option(candidateOptionLabel(candidate), candidate.id); o.disabled=!canChooseCandidate(candidate,existingId); return o; }),
  );
}
