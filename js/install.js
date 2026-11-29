const help = document.querySelector('#shortcut-help');
const guide = document.querySelector('#shortcut-guide');
const standalone = matchMedia('(display-mode: standalone)');
const isAppleMobile = /iPhone|iPad|iPod/.test(navigator.userAgent)
  || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const platform = isAppleMobile ? 'ios' : /Android/.test(navigator.userAgent) ? 'android' : null;
let installed = false;

if (platform) {
  for (const steps of guide.querySelectorAll('[data-shortcut-platform]')) {
    steps.hidden = steps.dataset.shortcutPlatform !== platform;
    if (!steps.hidden) {
      document.querySelector('#shortcut-instruction').textContent = steps.querySelector('p').textContent;
    }
  }
}

function updateHelp() {
  const hide = installed || standalone.matches || !!navigator.standalone;
  help.hidden = guide.hidden = hide;
}
window.addEventListener('appinstalled', () => { installed = true; updateHelp(); });
standalone.addEventListener?.('change', updateHelp);
updateHelp();
