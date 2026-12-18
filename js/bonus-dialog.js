const cheers = ['El politico !', 'Trop trop fort !', 'Chapeau !', 'Bravo, énorme !', 'Trop bien !', 'po po pooooo !!'];
export const quizPraise = day => cheers[((day % cheers.length) + cheers.length) % cheers.length];
export const catchupButtonLabel = count => 'Répondre aux questions précédentes (' + count + (count === 1 ? ' restante)' : ' restantes)');
export function canShowCatchupReminder({showCatchupReminder, guest, practice, expired, answer, catchup}) {
  return Boolean(showCatchupReminder && !guest && !practice && !expired && !Number.isInteger(answer) && catchup());
}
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
const saves = new Map();
// Reopening a pending question reuses the same request; no second vote is sent.
export function saveBonusOnce(key, save) {
  if (saves.has(key)) return saves.get(key);
  const request = Promise.resolve().then(save).finally(() => saves.delete(key));
  saves.set(key, request);
  return request;
}
let dialog;
export function closeBonus() { if (dialog?.open) dialog.close(); }
export function showBonus({key, day, question, answer, save, next = () => {}, practice = false, reopen = false, groupName = '', guest = false, expired = false, catchup = () => null, showCatchupReminder = false, title = 'Question bonus du jour'}) {
  if (dialog?.open || !bonusEligible(question,answer,dismissed(key),reopen)) return false;
  dismissBonus(key);
  dialog?.remove();
  const box = document.createElement('dialog');
  dialog = box;
  box.id = 'bonus-dialog';
  box.setAttribute('aria-labelledby', 'bonus-question');
  box.innerHTML = `<div class="bonus-screen"><header><p data-title></p><button type="button" class="linkbtn" data-skip>Faire plus tard</button></header>
    <img class="bonus-marianne" src="img/marianne-filaire-v4.webp" width="480" height="643" alt="">
    <p data-invitation hidden></p><h1 id="bonus-question"></h1><form><button type="button" data-catchup-reminder hidden>Répondre aux questions précédentes</button><fieldset aria-labelledby="bonus-question"></fieldset><p data-status role="status" aria-live="polite"></p><p data-error role="alert" tabindex="-1"></p><button type="submit" class="big" disabled>Valider</button></form>
    <section data-result hidden><h2 tabindex="-1"></h2><p data-correct></p><details><summary>Pourquoi ?</summary><p data-explanation></p></details><p data-join-note hidden></p><p data-catchup-label hidden></p><button type="button" class="big" data-catchup hidden>Répondre aux questions précédentes</button><button type="button" class="linkbtn" data-next>Continuer</button></section>
    </div>`;
  box.querySelector('[data-title]').textContent = title;
  box.querySelector('h1').textContent = question.question;
  if (guest || practice) {
    const intro = document.querySelector('.access-card .game-intro');
    if (intro) box.querySelector('h1').before(intro.cloneNode(true));
  }
  if (guest) box.querySelector('[data-skip]').textContent='Passer';
  if (groupName) { const intro=box.querySelector('[data-invitation]'); intro.hidden=false; intro.textContent=groupName+' t’invite'; const note=box.querySelector('[data-join-note]'); note.hidden=false; note.textContent='Crée ton compte pour garder ta réponse et rejoindre '+groupName+'.'; }
  const form = box.querySelector('form'), button = form.querySelector('button[type="submit"]');
  const reminder = form.querySelector('[data-catchup-reminder]');
  reminder.hidden = !canShowCatchupReminder({showCatchupReminder, guest, practice, expired, answer, catchup});
  reminder.onclick = () => {
    const offer = catchup();
    if (offer) { box.close(); offer.open(); }
  };
  question.options.forEach((text, value) => {
    const label = document.createElement('label'), input = document.createElement('input');
    input.type = 'radio'; input.name = 'answer'; input.value = String(value); input.required = true;
    const span = document.createElement('span'); span.textContent = text;
    label.append(input, span); form.querySelector('fieldset').append(label);
  });
  function showResult(value, justAnswered = false) {
      form.hidden = true;
      box.querySelector('[data-result]').hidden = false;
      const heading = box.querySelector('[data-result] h2');
      heading.textContent = !Number.isInteger(value) ? 'Question terminée' : value === question.correct ? quizPraise(day) : 'Bien tenté !';
      if (value === question.correct && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        // « For sure », GIF partagé via Tenor, converti en MP4 pour limiter les lectures.
        // https://media.tenor.com/Sf3hVcpbRHoAAAAM/macron-french.gif
        const clip = document.createElement('video');
        clip.width = 176;
        clip.height = 132;
        clip.muted = true;
        clip.playsInline = true;
        clip.setAttribute('aria-hidden', 'true');
        clip.src = 'img/for-sure.mp4';
        heading.after(clip);
        const playClip = () => clip.play().catch(() => clip.remove());
        if (justAnswered) {
          clip.addEventListener('ended', () => {
            if (box.open) playClip();
          }, { once: true });
        }
        playClip();
      }
      box.querySelector('[data-correct]').textContent = (value === question.correct && !practice ? '+1 point · ' : '') + 'Bonne réponse : ' + question.options[question.correct];
      box.querySelector('[data-explanation]').textContent = question.explanation;
      box.querySelector('[data-skip]').hidden = true;
      box.querySelector('[data-next]').textContent = guest || practice ? 'Continuer' : 'Retour à l’accueil';
      const offer = !guest && !practice && catchup();
      const catchupButton = box.querySelector('[data-catchup]'), catchupText = box.querySelector('[data-catchup-label]');
      catchupButton.hidden = catchupText.hidden = !offer;
      if (offer) {
        catchupText.textContent = offer.label;
        catchupButton.textContent = catchupButtonLabel(offer.count);
        catchupButton.onclick = () => { box.close(); offer.open(); };
      }
      box.querySelector('[data-next]').className = offer ? 'linkbtn' : 'big';
      heading.focus();
  }
  let pending = false, blocked = false;
  const finish = () => { box.close(); next(); };
  box.querySelector('[data-skip]').onclick = finish;
  box.querySelector('[data-next]').onclick = finish;
  box.addEventListener('cancel', event => { event.preventDefault(); finish(); });
  form.onchange = () => { button.disabled = pending || blocked || !form.querySelector('input:checked'); };
  form.onsubmit = async event => {
    event.preventDefault();
    const input = form.querySelector('input:checked');
    if (!input || pending || blocked) return;
    pending = true; reminder.disabled = true; button.disabled = true; form.querySelector('fieldset').disabled = true;
    button.textContent = 'Enregistrement…';
    box.querySelector('[data-skip]').textContent = 'Fermer';
    form.setAttribute('aria-busy','true');
    const status = box.querySelector('[data-status]');
    status.textContent = 'Enregistrement de ta réponse…';
    const slow = setTimeout(() => { if (pending) status.textContent = 'La connexion prend du temps. Ta réponse est en cours d’enregistrement ; tu peux fermer cette fenêtre.'; }, 8000);
    box.querySelector('[data-error]').textContent = '';
    try {
      const value = Number(input.value);
      const result = await saveBonusOnce(key, () => save(value));
      if (!box.open) return;
      showResult(Number.isInteger(result?.answer) ? result.answer : value, true);
    } catch (error) {
      if (!box.open) return;
      const failure = bonusSaveError(error);
      blocked = !failure.retry;
      const errorNote = box.querySelector('[data-error]');
      errorNote.textContent = failure.message;
      errorNote.focus();
      form.querySelector('fieldset').disabled = button.disabled = reminder.disabled = blocked;
      button.textContent = blocked ? 'Enregistrement impossible' : 'Réessayer';
    } finally { clearTimeout(slow); pending = false; form.removeAttribute('aria-busy'); status.textContent = ''; }
  };
  document.body.append(box); box.showModal();
  if (Number.isInteger(answer) || expired) showResult(answer);
  return true;
}
