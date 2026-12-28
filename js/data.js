/* =====================================================================
   DONNÉES DU JEU — le seul fichier à mettre à jour chaque semaine
   (candidats, sondages, résultats officiels). Dernière mise à jour : 28/12/2026
   ===================================================================== */

/* Heure de Paris -> Date (CET jusqu'au 28 mars 2027 2h, CEST ensuite) */
export function paris(y, m, d, h = 0, mi = 0) {
  const utc = Date.UTC(y, m - 1, d, h, mi);
  const off = utc >= Date.UTC(2027, 2, 28, 1) + 3600e3 ? 2 : 1;
  return new Date(utc - off * 3600e3);
}

/* ---------- Calendrier du jeu ---------- */
export const T0 = paris(2026, 11, 23);            // lundi de la semaine 0 des photos
export const WEEK = 7 * 864e5;
export const LOCK1 = paris(2026, 12, 11, 23, 59); // étape 1 : qui sera là au 31 décembre
export const RES1 = paris(2026, 12, 31, 23, 59);
export const LOCK2 = paris(2027, 2, 5, 23, 59);   // étape 2 : provisoire, calé avant la 1re publication des parrainages
export const LOCK2_PROVISOIRE = true;
// Calendrier électoral du 23 décembre 2026 : https://www.elysee.fr/emmanuel-macron/2026/12/23/communique-de-presse-1
export const DEPOT500 = paris(2027, 3, 5, 18);
export const RES2 = paris(2027, 3, 19, 12);
export const LOCKGP = paris(2027, 4, 17, 23, 59); // Grand Prono (1er tour + finale)
export const TOUR1 = paris(2027, 4, 11, 20);
export const TOUR2 = paris(2027, 4, 25, 20);
export const NWEEKS = 21;                          // semaines 0 à 20 (23 nov. -> 18 avril)
export const mult = w => Math.round((2 - w / (NWEEKS - 1)) * 100) / 100;

export const MILESTONES = [
  { at: LOCK2, short: '5 févr.', label: 'Clôture du prono « 500 parrainages »' + (LOCK2_PROVISOIRE ? ' (date provisoire)' : ''), kind: 'lock' },
  { at: DEPOT500, short: '5 mars', label: 'Dépôt des 500 parrainages, 18 h', kind: 'off' },
  { at: RES2, short: '19 mars', label: 'Liste officielle attendue au plus tard', kind: 'res' },
  { at: TOUR1, short: '11 avril', label: '1er tour', kind: 'tour' },
  { at: TOUR2, short: '25 avril', label: '2nd tour', kind: 'tour' }
];

/* Article 11 de la loi du 19 juillet 1977 (https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000032454547) : aucune nouvelle publication
   à partir du samedi à 0 h jusqu’à la fermeture du dernier bureau en métropole. */
export const BLACKOUT = [[paris(2027, 4, 10), TOUR1], [paris(2027, 4, 24), TOUR2]];

/* ---------- Candidats ----------
   Déclarés au 23/11/2026 (Toute l'Europe, recoupé avec France-Vote le 24/11), sans les candidatures confidentielles (retirées le 24/11 à la demande du club), rangés de gauche à droite.
   main = testé dans les sondages ; und = pas (encore) déclaré ; off = hors axe gauche-droite ; poll = repère % */
export const C = [
  { id: 'arthaud', p: 'Nathalie', n: 'Arthaud', party: 'Lutte ouvrière', col: '#8E1B1B', main: 1, poll: 1 },
  { id: 'melenchon', p: 'Jean-Luc', n: 'Mélenchon', party: 'La France insoumise', col: 'var(--c-jlm)', main: 1, poll: 17.8 },
  { id: 'branco', p: 'Juan', n: 'Branco', party: 'Les Ruches', col: '#AC4545', note: 'Déclaré le 19 décembre 2025' },
  { id: 'roussel', p: 'Fabien', n: 'Roussel', party: 'PCF', col: '#B0101C', main: 1, poll: 1 },
  { id: 'tondelier', p: 'Marine', n: 'Tondelier', party: 'Les Écologistes · candidature retirée', col: '#2E9E4F', main: 1, poll: 2.5, note: 'Retrait le 13 déc. 2026 · soutien à Jean-Luc Mélenchon' },
  { id: 'batho', p: 'Delphine', n: 'Batho', party: 'Génération écologie', col: '#5E9A2E' },
  { id: 'hollande', p: 'François', n: 'Hollande', party: 'PS', col: '#C24F86', main: 1, poll: 7, und: 1, note: 'Candidature éventuelle évoquée pour fin janvier ou février 2027' },
  { id: 'bouamrane', p: 'Karim', n: 'Bouamrane', party: 'PS · candidature retirée', col: '#C7608F', note: 'Retrait le 3 déc. 2026 · soutien à Raphaël Glucksmann' },
  { id: 'cazeneuve', p: 'Bernard', n: 'Cazeneuve', party: 'La Convention', col: '#A85C80', note: 'Soutient Raphaël Glucksmann depuis le 18 décembre 2026' },
  { id: 'glucksmann', p: 'Raphaël', n: 'Glucksmann', party: 'Place publique', col: 'var(--c-rg)', main: 1, poll: 9.8 },
  { id: 'polony', p: 'Natacha', n: 'Polony', party: 'Nous sommes la France', col: 'var(--c-rg)' },
  { id: 'attal', p: 'Gabriel', n: 'Attal', party: 'Renaissance', col: '#C99700', main: 1, poll: 5 },
  { id: 'becht', p: 'Olivier', n: 'Becht', party: 'Apparenté Ensemble pour la République', col: '#B8932A' },
  { id: 'philippe', p: 'Édouard', n: 'Philippe', party: 'Horizons', col: 'var(--c-ep)', main: 1, poll: 9 },
  { id: 'bertrand', p: 'Xavier', n: 'Bertrand', party: 'Nous France', col: '#2F6FB0' },
  { id: 'villepin', p: 'Dominique', n: 'de Villepin', party: 'La France humaniste', col: '#6C63B5', main: 1, poll: 1.5 },
  { id: 'retailleau', p: 'Bruno', n: 'Retailleau', party: 'Les Républicains', col: 'var(--c-br)', main: 1, poll: 6 },
  { id: 'lisnard', p: 'David', n: 'Lisnard', party: 'Nouvelle Énergie', col: 'var(--c-dl)', main: 1, poll: 10 },
  { id: 'nda', p: 'Nicolas', n: 'Dupont-Aignan', party: 'Debout la France', col: '#34427E', main: 1, poll: 1 },
  { id: 'asselineau', p: 'François', n: 'Asselineau', party: 'UPR', col: '#2C6E7F' },
  { id: 'philippot', p: 'Florian', n: 'Philippot', party: 'Les Patriotes', col: '#B99070' },
  { id: 'lepen', p: 'Marine', n: 'Le Pen', party: 'Rassemblement national', col: 'var(--c-lp)', main: 1, poll: 31.6 },
  { id: 'zemmour', p: 'Éric', n: 'Zemmour', party: 'Reconquête', col: '#AB7455', main: 1, poll: 3.5 },
  { id: 'lassalle', p: 'Jean', n: 'Lassalle', party: 'Résistons !', col: '#7A6A3A', off: 1, und: 1, note: 'Attendu' },
  { id: 'riner', p: 'Teddy', n: 'Riner', party: 'Sans étiquette', col: '#64748B', off: 1, main: 1, poll: 3.5 },
];
export const by = Object.fromEntries(C.map(c => [c.id, c]));

/* Candidats sur lesquels on parie dans les étapes 1 et 2.
   À FIGER à la clôture de chaque étape : un candidat ajouté ensuite ne compte pas. */
export const U1 = ['arthaud', 'melenchon', 'roussel', 'tondelier', 'batho', 'glucksmann', 'hollande', 'bouamrane', 'cazeneuve', 'attal', 'becht', 'philippe', 'bertrand', 'riner', 'villepin', 'retailleau', 'lisnard', 'nda', 'asselineau', 'philippot', 'lepen', 'zemmour', 'lassalle', 'polony'];
// Juan Branco rejoint les pronos de campagne ; l'ancien prono de janvier reste inchangé.
export const U2 = [...U1, 'branco'];

/* Retirés depuis le début du jeu (affichés barrés dans « Qui sera là ? ») */
// Retrait annoncé par François Ruffin le 21 novembre, communiqué relayé par LCP.
// https://lcp.fr/actualites/francois-ruffin-se-retire-de-la-presidentielle-2027-sans-soutenir-aucun-des-candidats-de
export const RETIRES = [
  { nom: 'François Ruffin', quand: '21 nov. 2026' },
  // https://lcp.fr/actualites/presidentielle-2027-karim-bouamrane-le-maire-ps-de-saint-ouen-retire-sa-candidature-et
  { nom: 'Karim Bouamrane', quand: '3 déc. 2026' },
  // https://lesecologistes.fr/posts/548xK1CZVif6lgjPDXeTBP/les-ecologistes-approuvent-l-accord-de-coalition-avec-la-france-insoumise
  { nom: 'Marine Tondelier', quand: '13 déc. 2026' },
  // https://www.sudradio.fr/societe/presidentielle-matthieu-pigasse-prone-une-coalition-autour-de-melenchon
  { nom: 'Matthieu Pigasse', quand: '20 déc. 2026' }
];

/* ---------- Personnalités pour Matignon et les ministères (menus déroulants) ----------
   Liste « réaliste » : candidats sérieux et personnalités gouvernementales, par famille. */
export const PEOPLE_GROUPS = [
  ['Gauche gauche', ['Jean-Luc Mélenchon', 'Manuel Bompard', 'Mathilde Panot', 'David Guiraud', 'Manon Aubry', 'Clémence Guetté', 'Nathalie Arthaud', 'Philippe Poutou', 'Olivier Besancenot']],
  ['Gauche', ['Juan Branco', 'Fabien Roussel', 'Fabien Gay', 'Marine Tondelier', 'Sandrine Rousseau', 'François Hollande', 'Anne Hidalgo', 'Lucie Castets', 'Bernard Cazeneuve', 'Karim Bouamrane', 'Olivier Faure', 'Boris Vallaud', 'Carole Delga', 'Ségolène Royal', 'Clémentine Autain', 'François Ruffin', 'Yannick Jadot', 'Benoît Hamon', 'Arnaud Montebourg', 'Christiane Taubira', 'Najat Vallaud-Belkacem']],
  ['Centre gauche', ['Raphaël Glucksmann', 'Natacha Polony', 'Alain Bauer']],
  ['Centre', ['Thierry Breton', 'Gabriel Attal', 'Édouard Philippe', 'Jean-Louis Borloo', 'Jean Lassalle', 'François Bayrou', 'Dominique de Villepin', 'Gérald Darmanin', 'Élisabeth Borne', 'Bruno Le Maire', 'Sébastien Lecornu', 'Yaël Braun-Pivet', 'Jean-Noël Barrot', 'Christophe Béchu', 'Christelle Morançais', 'Jean Castex', 'Édouard Geffray', 'Marc Fesneau', 'Olivier Véran', 'Amélie de Montchalin', 'Éric Dupond-Moretti', 'Laurent Nuñez']],
  ['Centre droit', ['Roselyne Bachelot']],
  ['Droite', ['Christine Lagarde', 'Bruno Retailleau', 'David Lisnard', 'Xavier Bertrand', 'Laurent Wauquiez', 'Valérie Pécresse', 'Michel Barnier', 'Rachida Dati', 'François Baroin', 'Annie Genevard', 'Othman Nasrou', 'Philippe Juvin', 'Michèle Tabarot', 'Patrick Hetzel', 'Robert Ménard', 'Gérard Larcher', 'François-Xavier Bellamy', 'Jean-François Copé']],
  ['Droite droite', ['Marine Le Pen', 'Jordan Bardella', 'Sébastien Chenu', 'Éric Ciotti', 'Éric Zemmour', 'Sarah Knafo', 'Jean-Philippe Tanguy', 'Laure Lavalette', 'Edwige Diaz', 'Thomas Ménagé', 'Marion Maréchal', 'Thierry Mariani', 'Louis Aliot']],
  ['Candidatures hors axe', ['Teddy Riner']],
  ['Société civile · Économistes', ['Gabriel Zucman', 'Thomas Piketty', 'Nicolas Bouzou', 'Jean-Marc Daniel', 'Philippe Aghion', 'Esther Duflo']],
  ['Société civile · Autres personnalités', ['Pierre de Villiers', 'Michel-Édouard Leclerc', 'Stéphane Bern']],
  ['Syndicalisme', ['Laurent Berger', 'Sophie Binet', 'Marylise Léon']]
];
export const POSTES = ['Intérieur', 'Économie et Finances', 'Affaires étrangères', 'Armées', 'Justice', 'Éducation nationale', 'Santé', 'Travail et Emploi', 'Écologie et Énergie', 'Agriculture', 'Culture'];

/* ---------- Sondages (repris à la main chaque semaine) ---------- */
export const POLL_UPDATE_DATE = new Date('2026-12-20T21:15:00Z');
export const LAST_POLL_DATE = new Date('2026-12-20'); // date de publication RTL
export const PODIUM_DATE = new Date('2026-12-20T12:00:00Z');
export const POLL_DATE = 'Moyenne Sondax · 15 sondages';
// Moyennes pondérées au dixième, relevées sur https://sondax.fr/ et les
// fiches individuelles du premier tour le 20/12/2026 (15 enquêtes).
export const POD = [["lepen", 31.3], ["melenchon", 18.0], ["lisnard", 16.4], ["glucksmann", 11.1], ["philippe", 6.3]];
// Moyennes dans la configuration de référence, à 28 jours exactement.
export const FOUR_WEEK_TREND = {
  "start": "2026-11-18",
  "end": "2026-12-16",
  "series": {
    "lepen": [
      31.77,
      31.54
    ],
    "melenchon": [
      17.7,
      18.41
    ],
    "glucksmann": [
      9.41,
      11.33
    ],
    "philippe": [
      9.91,
      6.73
    ]
  }
}; // https://sondax.fr/data/derived/series-t1.json
const HARRIS_23 = 'https://www.commission-des-sondages.fr/notices/files/notices/2026/novembre/10393-pres-iv-vague-10-toluna-harris-interactive-23-novembre.pdf';
const IFOP_20 = 'https://www.commission-des-sondages.fr/notices/files/notices/2026/novembre/10392-pres-iv-ifop-sud-radio-20-novembre.pdf';
const YOUGOV_19 = 'https://www.commission-des-sondages.fr/notices/files/notices/2026/novembre/10382-pres-iv-yougov-le-huffpost-19-novembre.pdf';
const IFOP_18 = 'https://www.commission-des-sondages.fr/notices/files/notices/2026/novembre/10384-pres-iv-ifop-18-novembre.pdf';
const HARRIS_9 = 'https://www.commission-des-sondages.fr/notices/files/notices/2026/novembre/10362-pres-iv-toluna-harris-interactive-9-novembre.pdf';
const OPINIONWAY_12 = 'https://www.commission-des-sondages.fr/notices/files/notices/2026/novembre/10371-pres-iv-opinionway-cnews-12-novembre.pdf';
const PRESITRACK_12 = 'https://www.opinion-way.com/wp-content/uploads/2026/11/OpinionWay-pour-Les-Echos-et-Radio-Classique-Barometre-Presitrack-2027-Vague-4-Novembre-2026.pdf';
const ELABE_14 = 'https://www.commission-des-sondages.fr/notices/files/notices/2026/novembre/10375-pres-iv-elabe-14-novembre.pdf';

const OPINIONWAY_26 = 'https://www.commission-des-sondages.fr/notices/files/notices/2026/novembre/10400-pres-iv-vague-5-opinionway-26-novembre.pdf';
const OPINIONWAY_LABEL = 'OpinionWay pour CNews';
const CLUSTER17_30 = 'https://www.commission-des-sondages.fr/notices/files/notices/2026/novembre/10404-pres-iv-cluster17-politico-30-novembre.pdf';
const IFOP_01 = 'https://www.commission-des-sondages.fr/notices/files/notices/2026/decembre/10405-pres-iv-ifop-1er-decembre.pdf';
const OPINIONWAY_02 = 'https://www.commission-des-sondages.fr/notices/files/notices/2026/decembre/10406-pres-barometre-de-l-election-vague-1-opinionway-2-decembre.pdf';
const HARRIS_06 = 'https://tolunacorporate.com/wp-content/uploads/2026/12/Rapport-Toluna-Harris-Interactive-Barometre-Presidentielle-2027-Vague-11-M6-RTL-LExpress-7-decembre-2026.pdf';
const HARRIS_LABEL = 'Toluna Harris Interactive pour M6, RTL et L’Express';
const HARRIS_DATES = 'publié le 6 déc. 2026 · terrain du 2 au 3 déc.';
const IPSOS_LABEL = 'Ipsos BVA–CESI pour Le Monde, le CEVIPOF, la Fondation Jean-Jaurès et l’Institut Montaigne';
const IPSOS_DATES = 'publié le 6 déc. 2026 · terrain du 26 nov. au 3 déc.';
const ODOXA_08 = 'https://www.publicsenat.fr/actualites/politique/sondage-la-fusee-lisnard-bouscule-le-jeu-a-droite-et-fait-chuter-edouard-philippe';
const ODOXA_TABLE = 'https://www.odoxa.fr/wp-content/uploads/2026/12/Odoxa-pour-la-Presse-Regionale-Public-Senat-et-le-Nouvel-Obs-Intentions-de-vote-a-lelection-presidentielle-de-2027.pdf';
const ODOXA_LABEL = 'Odoxa pour Public Sénat, la presse régionale et Le Nouvel Obs';
const ODOXA_DATES = 'publié le 8 déc. 2026 · terrain du 2 au 3 déc.';
// Publication du 10/12 à 18 h 56 : https://www.sudradio.fr/ifop/exclu-presidentielle-2027-david-lisnard-toujours-plus-haut
const IFOP_10 = 'https://commission-des-sondages.fr/files/notices/2026/decembre/10423-pres-iv-ifop-lci-10-decembre.pdf';
const IFOP_LABEL = 'Ifop-Fiducial pour LCI et Sud Radio';
const IFOP_DATES = 'publié le 10 déc. 2026 · terrain du 7 au 9 déc.';
const ELABE_12 = 'https://elabe.fr/fichier-pdf/13479-20261212_elabe_bfmtv_la-tribune-dimanche_les-francais-et-lelection-presidentielle-2027/';
const ELABE_LABEL = 'Elabe pour BFMTV et La Tribune Dimanche';
const ELABE_DATES = 'publié le 12 déc. 2026 · terrain du 10 au 11 déc.';
const IFOP_16 = 'https://www.ifopgroup.com/wp-content/uploads/2026/12/123025-resultats-ensemble.pdf';
const IFOP_16_LABEL = 'Ifop-Fiducial pour LCI, Le Figaro et Sud Radio';
const IFOP_16_DATES = 'publié le 16 déc. 2026 · terrain du 14 au 16 déc.';
const YOUGOV_17 = 'https://www.commission-des-sondages.fr/files/notices/2026/decembre/10436-pres-iv-yougov-le-huffpost-17-decembre.pdf';
const YOUGOV_17_LABEL = 'YouGov pour Le HuffPost';
const YOUGOV_17_DATES = 'publié le 17 déc. 2026 · terrain du 9 au 15 déc.';
const YOUGOV_17_SOURCE = YOUGOV_17_LABEL + ' · ' + YOUGOV_17_DATES + ' · marge indicative sur l’ensemble : ±1,4 à 3,1 points';
const HARRIS_20 = 'https://www.rtl.fr/actu/politique/sondage-rtl-presidentielle-2027-melenchon-en-legere-progression-et-lisnard-solide-les-candidats-au-coude-a-coude-pour-le-second-tour-7900709381';
const HARRIS_20_LABEL = 'Toluna Harris Interactive pour RTL, M6 et L’Express';
const HARRIS_20_DATES = 'publié le 20 déc. 2026 · terrain du 15 au 17 déc.';
const HARRIS_20_SOURCE = HARRIS_20_LABEL + ' · ' + HARRIS_20_DATES;
const HARRIS_20_DUELS = 'https://www.loupepolitique.fr/tableau-de-bord/sondages/harris-2026-12-17';
export const LAST_SRC = HARRIS_20_SOURCE + ' · enquête en ligne, 2 059 inscrits parmi 2 388 adultes';
export const LAST_QUESTION = 'Intentions de vote au premier tour, hypothèse avec Gabriel Attal et Édouard Philippe. Trois configurations ont été testées.';
export const LAST_LINK = HARRIS_20;
export const LAST = [["lepen",31],["melenchon",19],["lisnard",17],["glucksmann",10],["philippe",6],["attal",5],["retailleau",3],["zemmour",3],["villepin",2],["arthaud",1],["roussel",1],["nda",1],["riner",1]];
export const DUEL_QUESTION = 'Pour lequel des deux candidats voteriez-vous dans ce scénario de second tour ?';

export const SER = ['lepen', 'melenchon', 'philippe', 'glucksmann', 'lisnard', 'retailleau'];
export const CV = { lepen: '--c-lp', melenchon: '--c-jlm', philippe: '--c-ep', glucksmann: '--c-rg', lisnard: '--c-dl', retailleau: '--c-br' };
/* [fin de terrain, institut, Le Pen, Mélenchon, Philippe, Glucksmann, Lisnard, Retailleau]
   Un seul scénario cohérent par enquête ; les scénarios sont précisés dans NOV. */
export const P = [
  ['07-08', 'Harris', 35, 16, 14, 10, null, 7], ['07-08', 'Ifop', 36, 15, null, 12, null, 10], ['07-09', 'OpinionWay', 35, 13, 18, 9, null, 8], ['07-10', 'Elabe', 35, 16, 16.5, 10.5, null, 8], ['07-10', 'Verian', 37, 15, 17, 11, null, 7], ['07-24', 'Cluster17', 30, 18, 18, 10, null, 8],
  ['08-19', 'Harris', 35, 16, 14, 10, null, 6], ['08-25', 'Ifop', 33, 16, 14.5, 11, null, 6], ['08-28', 'Elabe', 34, 14, 17, 11.5, null, 6.5],
  ['09-01', 'Cluster17', 30, 18, 18, 11.5, null, 7.5], ['09-02', 'Ipsos', 34, 15, 14.5, 11.5, null, 6], ['09-03', 'OpinionWay', 35, 17, null, 13, null, 11], ['09-09', 'OpinionWay', 34, 15, 15, 9, null, 8], ['09-09', 'Ipsos', 33, 15.5, 14, 11.5, null, 7], ['09-10', 'OpinionWay', 32, 16, 16, null, 2, 7], ['09-10', 'Harris', 33, 16, 14, 9, null, 7], ['09-16', 'Cluster17', 31, 19, 19, 12, null, 7.5], ['09-21', 'YouGov', 34, 17, 12, 8, null, 8], ['09-24', 'Harris', 35, 17, 13, 10, null, 7], ['09-29', 'Ifop', 32, 15, 16, 11, null, 7],
  ['10-07', 'Odoxa', 37, 18, 17, 9.5, null, 6.5], ['10-08', 'Harris', 35, 18, 13, 10, null, 7], ['10-14', 'Ifop', 32, 16, 13, 11.5, 6, 5], ['10-14', 'OpinionWay', 35, 15, 12, 13, 4, 6], ['10-15', 'YouGov', 36, 15, 10, 12, null, 6], ['10-15', 'Cluster17', 31, 18, 17, 11, 7, 7], ['10-16', 'Elabe', 32.5, 15, 16.5, 15.5, null, 7],
  ['11-05', 'Harris', 36, 18, 11, 11, null, 7],
  ['11-10', 'OpinionWay · PrésiTrack', 34, 17, 11, 11, 10, 4],
  ['11-12', 'OpinionWay · CNews', 31, 16, 12, 10, 9, 4],
  ['11-13', 'Elabe', 31, 17, 9.5, 10.5, 8, 4],
  ['11-16', 'Ifop', 32, 17, 10, 8, 8, 4], ['11-17', 'YouGov', 32, 19, 8, 9, 9, 6], ['11-19', 'Harris', 31, 18, 9, 11, 11, 4],
  ['11-26', 'OpinionWay', 33, 16, 8, 10, 12, 4],
  ['11-26', 'OpinionWay · RCF–La Vie', 33, 16, 7, 10, 11, 4],
  ['11-26', 'Cluster17 · hypothèse 1', 28.5, 20, 8, 9, 10, 5],
  ['11-30', 'Ifop · offre élargie', 34, 17, 8, 8, 15, 3],
  ['12-03', 'Harris · Attal, Philippe et Tondelier', 31, 17, 6, 9, 16, 4],
  ['12-03', 'Ipsos · offre élargie', 29.5, 17.5, 7.5, 11, 13.5, 3],
  ['12-03', 'Odoxa · Philippe et Lisnard', 30.5, 19.5, 9, 11.5, 17.5, null],
  ['12-09', 'OpinionWay · PrésiTrack', 34, 18, 7, 12, 16, 3],
  ['12-09', 'Ifop · offre élargie', 31, 18, 7, 10, 17, 2],
  ['12-11', 'Elabe · configuration 1', 30, 17, 6.5, 11.5, 14.5, 2.5],
  ['12-15', 'OpinionWay · CNews', 32, 19, 7, 12, 18, 3],
  ['12-15', 'YouGov · hypothèse 1', 31, 15, 5, 12, 15, 4],
  ['12-16', 'Ifop · offre élargie', 31.5, 19, 6, 11.5, 17, 2.5],
  ['12-17', 'Toluna Harris · Attal et Philippe', 31, 19, 6, 10, 17, 3]
];
export const MO = ['07', '08', '09', '10', '11', '12'], ML = ['juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
export const NOV = [
  [HARRIS_20_LABEL, HARRIS_20_DATES, 'Avec Attal et Philippe : Le Pen 31, Mélenchon 19, Lisnard 17, Glucksmann 10, Philippe 6. Avec Attal seul au centre, Mélenchon et Lisnard sont à 18 chacun.', HARRIS_20],
  [YOUGOV_17_LABEL, YOUGOV_17_DATES, 'Hypothèse 1 : Le Pen 31, Mélenchon et Lisnard 15, Glucksmann 12, Philippe 5. Marge indicative sur l’ensemble : ±1,4 à 3,1 points.', YOUGOV_17 + '#page=21'],
  [IFOP_16_LABEL, IFOP_16_DATES, 'Offre élargie : Le Pen 31,5, Mélenchon 19, Lisnard 17, Glucksmann 11,5 et Philippe 6.', IFOP_16 + '#page=8'],
  [OPINIONWAY_LABEL, 'notice du 15 déc. 2026 · terrain du 14 au 15 déc.', 'Premier tour, 703 intentions exprimées : Le Pen 32, Mélenchon 19, Lisnard 18, Glucksmann 12, Philippe 7.', 'https://www.commission-des-sondages.fr/files/notices/2026/decembre/10433-pres-iv-opinionway-cnews-15-decembre.pdf#page=12'],
  [ELABE_LABEL, ELABE_DATES, 'Configuration 1 : Le Pen 30, Mélenchon 17, Lisnard 14,5, Glucksmann 11,5, Philippe 6,5. Les cinq configurations sont détaillées dans le rapport.', ELABE_12 + '#page=7'],
  [IFOP_LABEL, IFOP_DATES, 'Offre élargie : Le Pen 31, Mélenchon 18, Lisnard 17, Glucksmann 10, Philippe 7, Retailleau 2.', IFOP_10 + '#page=2'],
  ['OpinionWay pour Les Échos et Radio Classique · PrésiTrack', 'notice du 10 déc. 2026 · terrain du 8 au 9 déc. · 944 inscrits interrogés', 'Hypothèse 1 avec Attal, Retailleau et Tondelier : Le Pen 34, Mélenchon 18, Lisnard 16, Glucksmann 12, Philippe 7, Retailleau 3.', 'https://www.commission-des-sondages.fr/files/notices/2026/decembre/10424-pres-presitrack-vague-5-opinionway-10-decembre.pdf#page=13'],
  [ODOXA_LABEL, ODOXA_DATES, 'Avec Philippe et Lisnard : Le Pen 30,5 ; Mélenchon 19,5 ; Lisnard 17,5 ; Glucksmann 11,5 ; Philippe 9.', ODOXA_TABLE],
  [ODOXA_LABEL, ODOXA_DATES, 'Philippe seul à droite et au centre : Le Pen 37 ; Mélenchon 21 ; Philippe 15,5 ; Glucksmann 13 ; Zemmour 5.', ODOXA_08],
  [ODOXA_LABEL, ODOXA_DATES, 'Lisnard seul à droite et au centre : Le Pen 31,5 ; Mélenchon 21 ; Lisnard 20 ; Glucksmann 14 ; Zemmour 4,5.', ODOXA_08],
  [IPSOS_LABEL, IPSOS_DATES, 'Avec Attal, Philippe, Retailleau et Lisnard : Le Pen 29,5, Mélenchon 17,5, Lisnard 13,5, Glucksmann 11 et Philippe 7,5. Marges de ±0,5 à ±0,9 point pour ces cinq candidats.', 'https://www.ipsos.com/sites/default/files/ct/news/documents/2026-12/enquete-electorale-francaise-2026-vague-4-rapport-complet-web.pdf#page=28'],
  [HARRIS_LABEL, HARRIS_DATES, 'Avec Attal, Philippe et Tondelier : Le Pen 31, Mélenchon 17, Lisnard 16, Glucksmann 9, Philippe 6', HARRIS_06 + '#page=13'],
  ['OpinionWay pour RCF–La Vie', 'notice du 2 déc., terrain du 25 au 26 nov.', 'Scénario à 14 candidats : Le Pen 33, Mélenchon 16, Lisnard 11, Glucksmann 10, Philippe 7 · colonne « Publié », 578 choix exprimés', OPINIONWAY_02 + '#page=10'],
  ['Ifop-Fiducial pour LCI, Le Figaro et Sud Radio', 'publié le 1er déc., terrain du 27 au 30 nov.', 'Offre élargie : Le Pen 34, Mélenchon 17, Lisnard 15, Glucksmann et Philippe 8, Attal et Retailleau 3 · marge ±1,3 à 2,7 points', IFOP_01 + '#page=9'],
  ['Cluster17 pour Politico', 'publié le 30 nov., terrain du 24 au 26 nov.', 'Hypothèse 1 à 16 candidats : Le Pen 28,5, Mélenchon 20, Lisnard 10, Glucksmann 9, Philippe 8, Retailleau 5 · marge maximale ±3 points', CLUSTER17_30 + '#page=15'],
  [OPINIONWAY_LABEL, 'notice du 26 nov., terrain du 25 au 26 nov.', 'Le Pen 33, Mélenchon 16, Lisnard 12, Glucksmann 10, Philippe 8, Attal et Retailleau 4', OPINIONWAY_26 + '#page=12'],
  ['Toluna Harris Interactive pour M6, RTL et L’Express', 'publié le 23 nov., terrain du 18 au 19 nov.', 'Scénario Attal et Philippe : Le Pen 31, Mélenchon 18, Glucksmann et Lisnard 11, Philippe 9, Attal, Retailleau et Riner 4', HARRIS_23 + '#page=38'],
  ['Ifop-Fiducial pour Sud Radio', 'publié le 20 nov., terrain du 2 au 4 nov.', 'Scénario Philippe seul à droite et au centre : Le Pen 37, Philippe 19, Mélenchon 18, Glucksmann 13', IFOP_20 + '#page=8'],
  ['YouGov pour Le HuffPost', 'publié le 19 nov., terrain du 12 au 17 nov.', 'Hypothèse 1 : Le Pen 32, Mélenchon 19, Glucksmann et Lisnard 9, Philippe 8, Retailleau 6, Tondelier 4', YOUGOV_19 + '#page=20'],
  ['Ifop-Fiducial pour TF1-LCI, Le Figaro et Sud Radio', 'publié le 18 nov., terrain du 13 au 16 nov.', 'Scénario élargi avec Riner : Le Pen 32, Mélenchon 17, Philippe 10, Glucksmann et Lisnard 8, Retailleau et Riner 4', IFOP_18 + '#page=9'],
  ['Elabe pour BFMTV et La Tribune Dimanche', 'publié le 14 nov., terrain du 12 au 13 nov.', 'Scénario élargi avec Philippe, Attal, Riner et Polony (Q8) : Le Pen 31, Mélenchon 17, Glucksmann 10,5, Philippe 9,5, Lisnard 8, Riner 4,5, Attal et Retailleau 4. Lisnard varie de 8 à 10,5 selon les scénarios où il est testé', ELABE_14 + '#page=9'],
  ['OpinionWay pour CNews', 'notice du 12 nov., terrain du 10 au 12 nov.', 'Hypothèse 1 avec Riner : Le Pen 31, Mélenchon 16, Philippe 12, Glucksmann 10, Lisnard 9, Riner et Retailleau 4, Attal 3', OPINIONWAY_12 + '#page=13'],
  ['OpinionWay pour Les Échos et Radio Classique · PrésiTrack', 'rapport du 12 nov., terrain du 9 au 10 nov.', 'Hypothèse 1 avec Philippe et Attal : Le Pen 34, Mélenchon 17, Philippe et Glucksmann 11, Lisnard 10, Attal et Retailleau 4. Lisnard varie de 10 à 12 selon les trois hypothèses', PRESITRACK_12 + '#page=21'],
  ['Cluster17', 'terrain du 9 au 10 nov.', 'Riner 2 (score partiel relevé)'],
  ['Toluna Harris Interactive pour M6 et RTL', 'publié le 9 nov., terrain du 3 au 5 nov.', 'Le Pen 36, Mélenchon 18, Glucksmann 11, Philippe 11, Retailleau 7, Attal 6, Zemmour 4', HARRIS_9]
];
const IFOP_DUEL = 'Ifop-Fiducial pour LCI, Le Figaro et Sud Radio · publié le 1er déc. 2026 · terrain du 27 au 30 nov.';
export const DUELS = [
  ['lepen', 50, 'lisnard', HARRIS_20_SOURCE, HARRIS_20_DUELS],
  ['lepen', 66, 'melenchon', HARRIS_20_SOURCE, HARRIS_20_DUELS],
  ['lepen', 58, 'philippe', YOUGOV_17_SOURCE, YOUGOV_17],
  ['lepen', 56, 'glucksmann', YOUGOV_17_SOURCE, YOUGOV_17],
  ['lepen', 60, 'attal', YOUGOV_17_SOURCE, YOUGOV_17],
  ['philippe', 62, 'melenchon', YOUGOV_17_SOURCE, YOUGOV_17],
  ['lepen', 59, 'hollande', 'Ifop, 19 oct.'],
  ['lepen', 61, 'retailleau', IFOP_DUEL + ' · marge ±3,2 points', IFOP_01 + '#page=21']
];

/* ---------- Résultats officiels (null tant qu'ils ne sont pas connus) ----------
   etape1 : ancienne étape janvier, archivée sans points ; ne plus renseigner
   etape2 : ids de la liste officielle du Conseil constitutionnel
   tour1  : [{id, pct}] dans l'ordre, au moins les 5 premiers
   tour2  : {win: id, pct: score du vainqueur} */
export const RESULTS = { etape1: null, etape2: null, tour1: null, tour2: null };
