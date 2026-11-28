import { POSTES } from './data.js?v=136';
import { normalizeTeam } from './team-state.js?v=125';
import { politicalProfile } from './team-gauge.js?v=144';

const roles = [
  { key:'coeur', label:'Président', read:team => team.coeur },
  { key:'pm', label:'Premier ministre', read:team => team.pm },
  ...POSTES.map(label => ({ key:label, label, read:team => team.min[label] }))
];

// Une seule composition par joueur, déjà résolue par visibleGameData.
// Les choix se comptent poste par poste, sans pondération par les pouces reçus.
export function collectiveGovernments(teams = {}) {
  const counts = { left:roles.map(() => new Map()), right:roles.map(() => new Map()) };
  let participants = 0;
  for (const value of Object.values(teams || {})) {
    const team = normalizeTeam(value);
    if (!roles.some(role => role.read(team)?.trim())) continue;
    participants++;
    roles.forEach((role, index) => {
      const profile = politicalProfile(role.read(team));
      if (!profile || profile.position === 0) return;
      const count = counts[profile.position < 0 ? 'left' : 'right'][index];
      const entry = count.get(profile.key) || { name:profile.name, count:0 };
      entry.count++;
      count.set(profile.key, entry);
    });
  }
  const result = { participants };
  for (const side of ['left','right']) {
    result[side] = roles.map(({ key, label }, index) => {
      const entries = [...counts[side][index].values()];
      const best = Math.max(0, ...entries.map(entry => entry.count));
      return { key, label,
        winners:entries.filter(entry => entry.count === best).sort((a,b) => a.name.localeCompare(b.name,'fr'))
      };
    });
  }
  return result;
}
