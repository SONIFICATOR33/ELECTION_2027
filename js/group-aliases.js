// Doublons vérifiés le 6 décembre 2026 : tous les membres sont déjà dans
// le groupe conservé. Les anciens documents restent archivés, leurs liens
// rejoignent le groupe actif. Aucun pronostic ni vote n'est déplacé.
export const GROUP_ALIASES = Object.freeze({
  '25e0480fee954f4cbee250ba9db147a2': '36f05711c8464aa080720059ff5277ce', // Les membrés → LesMembrés
  '8c5e3174f18b4461a55898c93148841d': 'f7963b56cc0b42e89771b4fab0ce64a7', // Madrague → LaMadrague
});
export const activeGroupCode = code => GROUP_ALIASES[code] || code;
export const activeGroups = groups => groups.filter(group => !Object.hasOwn(GROUP_ALIASES, group.code));

export function canonicalGroupName(name) {
  const key = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '').toLowerCase();
  return key === 'lesmembres' ? 'LesMembrés' : ['madrague','lamadrague'].includes(key) ? 'LaMadrague' : name.trim();
}

export function canonicalGroupCode(name) {
  return ({LesMembrés:'36f05711c8464aa080720059ff5277ce',LaMadrague:'f7963b56cc0b42e89771b4fab0ce64a7'})[canonicalGroupName(name)] || '';
}
