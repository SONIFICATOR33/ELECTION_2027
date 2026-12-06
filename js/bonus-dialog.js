const cheers = ['El politico !', 'Trop trop fort !', 'Chapeau !', 'Bravo, énorme !', 'Trop bien !'];
export const quizPraise = day => cheers[((day % cheers.length) + cheers.length) % cheers.length];
const seen = new Set();
const storageKey = key => 'pdm-bonus-seen:' + key;
export function bonusEligible(question, answer, dismissed, reopen=false) {
  return Boolean(question) && (reopen || !Number.isInteger(answer) && !dismissed);
}
export function bonusSaveError(error) {
  const code = error?.code || '';
  if (code === 'bonus/session-expired' || code === 'unauthenticated' || ['auth/user-token-expired','auth/invalid-user-token','auth/user-disabled','auth/requires-recent-login'].includes(code) || error?.message === 'Session expirée')
    return { retry:false, message:'Session expirée. Ferme cette fenêtre et reconnecte-toi pour jouer.' };
  if (code === 'bonus/closed')
    return { retry:false, message:'Cette question est terminée. Retrouve la question du jour sur l’accueil.' };
  if (code === 'permission-denied')
    return { retry:false, message:'Enregistrement refusé. Ferme cette fenêtre et recharge le jeu pour vérifier ton accès.' };
  return { retry:true, message:'Réessaie : ta réponse n’a pas été enregistrée.' };
}
function dismissed(key) {
  try { return seen.has(key) || sessionStorage.getItem(storageKey(key)) === '1'; }
  catch { return seen.has(key); }
}
export function dismissBonus(key) {
  seen.add(key);
  try { sessionStorage.setItem(storageKey(key), '1'); } catch {}
}
let dialog;
export function closeBonus() { if (dialog?.open) dialog.close(); }
export function showBonus({key, day, question, answer, save, next = () => {}, practice = false, reopen = false, groupName = '', guest = false}) {
  if (dialog?.open || !bonusEligible(question,answer,dismissed(key),reopen)) return false;
  dismissBonus(key);
  dialog?.remove();
  const box = document.createElement('dialog');
  dialog = box;
  box.id = 'bonus-dialog';
  box.setAttribute('aria-labelledby', 'bonus-question');
  box.innerHTML = `<div class="bonus-screen"><header><p>Question bonus du jour</p><button type="button" class="linkbtn" data-skip>Faire plus tard</button></header>
    <img class="bonus-marianne" src="img/marianne-filaire-v4.webp" width="480" height="643" alt="">
    <p data-invitation hidden></p><h1 id="bonus-question"></h1><form><fieldset aria-labelledby="bonus-question"></fieldset><button class="big" disabled>Valider</button></form>
    <section data-result hidden><h2 role="status"></h2><p data-correct></p><details><summary>Pourquoi ?</summary><p data-explanation></p></details><a data-source target="_blank" rel="noopener noreferrer">Source</a><p data-join-note hidden></p><button type="button" class="big" data-next>Continuer</button></section>
    <p data-error role="alert"></p></div>`;
  box.querySelector('h1').textContent = question.question;
  if (guest) box.querySelector('[data-skip]').textContent='Passer';
  if (groupName) { const intro=box.querySelector('[data-invitation]'); intro.hidden=false; intro.textContent=groupName+' t’invite'; const note=box.querySelector('[data-join-note]'); note.hidden=false; note.textContent='Crée ton compte pour garder ta réponse et rejoindre '+groupName+'.'; }
  const form = box.querySelector('form'), button = form.querySelector('button');
  question.options.forEach((text, value) => {
    const label = document.createElement('label'), input = document.createElement('input');
    input.type = 'radio'; input.name = 'answer'; input.value = String(value); input.required = true;
    const span = document.createElement('span'); span.textContent = text;
    label.append(input, span); form.querySelector('fieldset').append(label);
  });
  function showResult(value) {
      form.hidden = true;
      box.querySelector('[data-result]').hidden = false;
      box.querySelector('[role=status]').textContent = value === question.correct ? quizPraise(day) : 'Bien tenté !';
      box.querySelector('[data-correct]').textContent = (value === question.correct && !practice ? '+1 point · ' : '') + 'Bonne réponse : ' + question.options[question.correct];
      box.querySelector('[data-explanation]').textContent = question.explanation;
      box.querySelector('[data-source]').href = question.source;
      box.querySelector('[data-skip]').hidden = true;
      box.querySelector('[data-next]').focus();
  }
  let pending = false, blocked = false;
  const finish = () => { if (!pending) { box.close(); next(); } };
  box.querySelector('[data-skip]').onclick = finish;
  box.querySelector('[data-next]').onclick = finish;
  box.addEventListener('cancel', event => { event.preventDefault(); finish(); });
  form.onchange = () => { button.disabled = pending || blocked || !form.querySelector('input:checked'); };
  form.onsubmit = async event => {
    event.preventDefault();
    const input = form.querySelector('input:checked');
    if (!input || pending || blocked) return;
    pending = true; button.disabled = true; form.querySelector('fieldset').disabled = true;
    box.querySelector('[data-skip]').disabled = true;
    box.querySelector('[data-error]').textContent = '';
    try {
      const value = Number(input.value);
      await save(value);
      if (!box.open) return;
      showResult(value);
    } catch (error) {
      if (!box.open) return;
      const failure = bonusSaveError(error);
      blocked = !failure.retry;
      box.querySelector('[data-error]').textContent = failure.message;
      form.querySelector('fieldset').disabled = button.disabled = blocked;
      if (blocked) box.querySelector('[data-skip]').textContent = 'Fermer';
    } finally { pending = false; box.querySelector('[data-skip]').disabled = false; }
  };
  document.body.append(box); box.showModal();
  if (Number.isInteger(answer)) showResult(answer);
  return true;
}
