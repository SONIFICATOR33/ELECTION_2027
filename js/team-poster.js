import { POSTES } from './data.js';
import { personKey, loadPersonPortraits } from './people-portraits.js';
import { drawTeamGauge, gaugeHeight, teamPosition } from './team-gauge.js';

export const castingTitle = pseudo => {
  const author = pseudo?.trim();
  return author ? 'Le gouve ' + (/^[aeiouyàâäéèêëîïôöùûü]/i.test(author) ? 'd’' : 'de ') + author : 'Mon gouve';
};

const imageCache = new Map();
function loadImage(src) {
  if (!imageCache.has(src)) {
    const pending = new Promise(resolve => {
      const image = new Image();
      const finish = value => {
        clearTimeout(timer);
        image.onload = image.onerror = null;
        resolve(value);
      };
      const timer = setTimeout(() => finish(null), 5000);
      image.onload = () => finish(image);
      image.onerror = () => finish(null);
      image.src = new URL('../' + src, import.meta.url).href;
    }).then(image => {
      if (!image) imageCache.delete(src); // A later visit may retry a failed portrait.
      return image;
    });
    imageCache.set(src, pending);
  }
  return imageCache.get(src);
}

export async function loadTeamPortraits(team) {
  let catalogue;
  try { catalogue = await loadPersonPortraits(); } catch { return new Map(); }
  const names = [team.coeur, team.pm, ...POSTES.map(post => team.min?.[post]), team.jn];
  const keys = [...new Set(names.filter(Boolean).map(personKey))];
  return new Map(await Promise.all(keys.map(async key => {
    const entry = catalogue.get(key);
    return [key, entry ? { ...entry, image: await loadImage(entry.src) } : null];
  })));
}

function fit(ctx, value, width) {
  let text = String(value);
  if (ctx.measureText(text).width <= width) return text;
  while (text.length > 1 && ctx.measureText(text + '…').width > width) text = text.slice(0, -1);
  return text + '…';
}

// Wrap names instead of shrinking long surnames to unreadable text.
export function textLines(ctx, value, width) {
  const lines = [];
  for (const word of String(value).trim().split(/\s+/)) {
    const last = lines.at(-1);
    if (last && ctx.measureText(last + ' ' + word).width <= width) lines[lines.length - 1] += ' ' + word;
    else lines.push(word);
  }
  return lines;
}

export async function drawTeamPoster(team, pseudo = '') {
  // Freeze this rendering only; never save or alter the player's composition.
  const t = { ...team, min: { ...team.min } };
  const [portraits] = await Promise.all([
    loadTeamPortraits(t),
    Promise.all([document.fonts.load('600 54px "Manrope"'), document.fonts.load('700 40px "Manrope"')]).catch(() => {})
  ]);
  const position = teamPosition(t);
  const W = 1080, margin = 44, gap = 18, cardWidth = (W - 2 * margin - gap) / 2;
  const leadersTop = 150, leadersHeight = 350, ministersTop = leadersTop + leadersHeight + 24;
  const rowHeight = 118, rowGap = 12;
  const ministersBottom = ministersTop + Math.ceil(POSTES.length / 2) * (rowHeight + rowGap) - rowGap;
  const hasJoker = Boolean(t.jl && t.jn);
  const gaugeTop = ministersBottom + (hasJoker ? 150 : 24), gaugeWidth = 640;
  const gaugeBottom = gaugeTop + 62 + gaugeHeight(position) * gaugeWidth / 640;
  const cv = document.createElement('canvas');
  cv.width = W;
  const x = cv.getContext('2d'), font = '"Manrope", system-ui, sans-serif';
  const colors = ['#F4D078', '#F5AE96', '#C9D9FF', '#9ED8D2', '#D9BBFF'];
  const ink = '#E8E8E8', muted = '#B5B5B5';
  // Credits travel with the downloaded image; full sources and licences stay in the catalogue.
  const credits = [...new Map([...portraits.values()].filter(entry => entry?.image).map(entry => [entry.name, entry])).values()];
  x.font = '400 18px ' + font;
  const creditLines = credits.length ? textLines(x, 'Photos · ' + credits.map(entry => `${entry.name} : ${entry.author} (${entry.license})`).join(' · '), W - 2 * margin) : [];
  cv.height = Math.ceil(gaugeBottom + 118 + (creditLines.length ? creditLines.length * 24 + 70 : 0));
  x.fillStyle = '#0A0A0A';
  x.fillRect(0, 0, W, cv.height);

  function box(left, top, width, height, stroke = '#333333', fill = '#121212') {
    x.fillStyle = fill;
    x.strokeStyle = stroke;
    x.lineWidth = 2;
    x.beginPath(); x.roundRect(left, top, width, height, 20); x.fill(); x.stroke();
  }
  function portrait(name, left, top, size, accent) {
    x.save();
    x.beginPath(); x.roundRect(left, top, size, size, size > 100 ? 22 : 14); x.clip();
    x.fillStyle = '#242424'; x.fillRect(left, top, size, size);
    const image = portraits.get(personKey(name))?.image;
    if (image) {
      const side = Math.min(image.naturalWidth, image.naturalHeight);
      x.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, left, top, size, size);
    } else {
      const words = String(name || '').trim().split(/[\s-]+/).filter(Boolean);
      const initials = words.length ? words[0][0] + (words.length > 1 ? words.at(-1)[0] : '') : '—';
      x.fillStyle = accent; x.font = '600 ' + Math.round(size * .35) + 'px ' + font;
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(initials, left + size / 2, top + size / 2);
    }
    x.restore();
  }
  function nameLines(name, left, top, width, size, lineHeight, align = 'left') {
    x.fillStyle = ink; x.font = '700 ' + size + 'px ' + font; x.textAlign = align;
    const lines = textLines(x, name || 'Poste libre', width);
    const visible = lines.length > 2 ? [lines[0], fit(x, lines.slice(1).join(' '), width)] : lines;
    visible.forEach((line, i) => x.fillText(fit(x, line, width), left, top + i * lineHeight));
    x.textAlign = 'left';
  }
  function leader(label, name, left, accent) {
    box(left, leadersTop, cardWidth, leadersHeight, accent);
    x.textAlign = 'center'; x.fillStyle = accent; x.font = '700 29px ' + font;
    x.fillText(label, left + cardWidth / 2, leadersTop + 42);
    portrait(name, left + (cardWidth - 200) / 2, leadersTop + 58, 200, accent);
    nameLines(name, left + cardWidth / 2, leadersTop + 294, cardWidth - 44, 40, 43, 'center');
  }
  x.fillStyle = colors[0]; x.fillRect(margin, 38, 60, 5);
  x.fillStyle = ink; x.font = '600 54px ' + font;
  x.fillText(fit(x, castingTitle(pseudo), W - 2 * margin), margin, 111);
  leader('Président', t.coeur, margin, colors[0]);
  leader('Premier ministre', t.pm, margin + cardWidth + gap, colors[3]);
  POSTES.forEach((post, index) => {
    const left = margin + (index % 2) * (cardWidth + gap), top = ministersTop + Math.floor(index / 2) * (rowHeight + rowGap);
    const accent = colors[index % colors.length], name = t.min?.[post];
    box(left, top, cardWidth, rowHeight);
    portrait(name, left + 14, top + 15, 88, accent);
    x.fillStyle = accent; x.font = '600 28px ' + font;
    x.fillText(fit(x, post, cardWidth - 130), left + 118, top + 33);
    nameLines(name, left + 118, top + 70, cardWidth - 132, 36, 36);
  });
  if (hasJoker) {
    const top = ministersBottom + 18;
    box(margin, top, W - 2 * margin, 114, '#51452D');
    portrait(t.jn, margin + 14, top + 13, 88, colors[0]);
    x.fillStyle = colors[0]; x.font = '600 25px ' + font;
    x.fillText(fit(x, 'Joker · ' + t.jl, W - 2 * margin - 134), margin + 118, top + 38);
    nameLines(t.jn, margin + 118, top + 83, W - 2 * margin - 134, 34, 36);
  }
  box(margin, gaugeTop, W - 2 * margin, gaugeBottom - gaugeTop + 16, '#333333', '#0A0A0A');
  x.fillStyle = ink; x.font = '600 34px ' + font; x.textAlign = 'center';
  x.fillText('Polarité politique', W / 2, gaugeTop + 44);
  drawTeamGauge(x, (W - gaugeWidth) / 2, gaugeTop + 62, gaugeWidth, position);
  x.fillStyle = colors[0]; x.font = '600 26px ' + font;
  x.fillText('Prône ton Président · Just for fun', W / 2, gaugeBottom + 74);
  if (creditLines.length) {
    x.fillStyle = muted; x.textAlign = 'left'; x.font = '400 18px ' + font;
    creditLines.forEach((line, i) => x.fillText(line, margin, gaugeBottom + 126 + i * 24));
    x.font = '400 17px ' + font;
    x.fillText('Portraits recadrés · Sources et licences : sonificator33.github.io/ELECTION_2027/data/people-portraits.json', margin, cv.height - 28);
  }
  return new Promise(resolve => cv.toBlob(resolve, 'image/png'));
}
