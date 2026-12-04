const cheers = ['El politico !', 'Trop trop fort !', 'Chapeau !', 'Bravo, énorme !', 'Trop bien !'];
export const quizPraise = day => cheers[((day % cheers.length) + cheers.length) % cheers.length];
const seen = new Set();
const storageKey = key => 'pdm-bonus-seen:' + key;
export function bonusEligible(question, answer, dismissed) {
  return Boolean(question) && !Number.isInteger(answer) && !dismissed;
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
export function showBonus({key, day, question, answer, save, next = () => {}}) {
  if (dialog?.open || !bonusEligible(question, answer, dismissed(key))) return false;
  dismissBonus(key);
  dialog?.remove();
  const box = document.createElement('dialog');
  dialog = box;
  box.id = 'bonus-dialog';
  box.setAttribute('aria-labelledby', 'bonus-question');
  box.innerHTML = `<div class="bonus-screen"><header><p>Question bonus du jour</p><button type="button" class="linkbtn" data-skip>Faire plus tard</button></header>
    <img class="bonus-marianne" src="img/marianne-filaire-v4.webp" width="480" height="643" alt="">
    <h1 id="bonus-question"></h1><form><fieldset aria-labelledby="bonus-question"></fieldset><button class="big" disabled>Valider</button></form>
    <section data-result hidden><h2 role="status"></h2><p data-correct></p><details><summary>Pourquoi ?</summary><p data-explanation></p></details><a data-source target="_blank" rel="noopener noreferrer">Source</a><button type="button" class="big" data-next>Continuer</button></section>
    <p data-error role="alert"></p></div>`;
  box.querySelector('h1').textContent = question.question;
  const form = box.querySelector('form'), button = form.querySelector('button');
  question.options.forEach((text, value) => {
    const label = document.createElement('label'), input = document.createElement('input');
    input.type = 'radio'; input.name = 'answer'; input.value = String(value); input.required = true;
    const span = document.createElement('span'); span.textContent = text;
    label.append(input, span); form.querySelector('fieldset').append(label);
  });
  let pending = false;
  const finish = () => { if (!pending) { box.close(); next(); } };
  box.querySelector('[data-skip]').onclick = finish;
  box.querySelector('[data-next]').onclick = finish;
  box.addEventListener('cancel', event => { event.preventDefault(); finish(); });
  form.onchange = () => { button.disabled = pending || !form.querySelector('input:checked'); };
  form.onsubmit = async event => {
    event.preventDefault();
    const input = form.querySelector('input:checked');
    if (!input || pending) return;
    pending = true; button.disabled = true; form.querySelector('fieldset').disabled = true;
    box.querySelector('[data-skip]').disabled = true;
    box.querySelector('[data-error]').textContent = '';
    try {
      const value = Number(input.value);
      await save(value);
      if (!box.open) return;
      form.hidden = true;
      box.querySelector('[data-result]').hidden = false;
      box.querySelector('[role=status]').textContent = value === question.correct ? quizPraise(day) : 'Bien tenté !';
      box.querySelector('[data-correct]').textContent = (value === question.correct ? '+1 point · ' : '') + question.options[question.correct];
      box.querySelector('[data-explanation]').textContent = question.explanation;
      box.querySelector('[data-source]').href = question.source;
      box.querySelector('[data-skip]').hidden = true;
      box.querySelector('[data-next]').focus();
    } catch {
      box.querySelector('[data-error]').textContent = 'Réessaie : ta réponse n’a pas été enregistrée.';
      form.querySelector('fieldset').disabled = false; button.disabled = false;
    } finally { pending = false; box.querySelector('[data-skip]').disabled = false; }
  };
  document.body.append(box); box.showModal();
  return true;
}
