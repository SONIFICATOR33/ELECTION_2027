# Les pronos des vieux boucs et autres craquettes 🇫🇷

## Simplification du 6 décembre 2026

Classements présente un seul sélecteur encadré « Choisir un groupe », les onglets Pronos/Gouves, le niveau actuel puis immédiatement les joueurs. Le prochain titre et les textes intermédiaires sont retirés. Les tris, le parcours de vote et la date du podium restent accessibles dans les blocs repliés après les listes.

Le bandeau **Fiches et programmes** est le premier bloc après le profil et le grand J−XXX. Les candidats déjà marqués retirés sont masqués dans l’annuaire et les nouveaux choix, toujours en ordre alphabétique. Leurs identifiants, fiches et anciens pronostics sont conservés ; un ancien choix reste affiché « (retiré) » pour pouvoir le remplacer sans effacer l’historique.

Sur décision du propriétaire du jeu le **6 décembre 2026**, **Qui monte, qui descend ?** est arrêté et **tous ses points, y compris passés, sont exclus du classement**. Les questions du jour restent le seul jeu bonus. L’accueil, les fiches joueurs et le barème ne proposent plus le jeu arrêté. Les choix et relevés antérieurs restent archivés, sans points. Le client et les règles Firestore refusent toute nouvelle écriture `weekly`, sans toucher à `weeks` (photos du Grand Prono), aux questions du jour ni aux gouves. Le workflow n’a plus de déclenchement planifié et le script de collecte est désactivé à son point d’entrée. Les contrôles programmés du dimanche et du vendredi sont suspendus. Les sections historiques ci-dessous décrivant l’ancien jeu ne sont plus les règles actives.

Les pronostics enregistrés restent accessibles aux joueurs inscrits, conformément au choix confirmé le même jour. Aucun changement de confidentialité.


Jeu de pronostics sans argent sur la présidentielle 2027.
[Ouvrir le jeu](https://sonificator33.github.io/ELECTION_2027/)

Le logo de l’accueil, ajouté le 30 novembre 2026, est une Marianne imaginaire en filaire générée pour le jeu, au visage doux, au regard tourné vers la droite avec une cocarde tricolore et un drapé sur les épaules (`img/marianne-filaire-v4.webp`). Le fond noir et or de l’accueil reprend le guilloché d’origine, du bandeau « Présidentielle 2027 » aux cartes du joueur. Le motif transparent est répété en arrière-plan. À droite, le buste mesure jusqu’à 188 px de large et commence juste sous la ligne du pseudo. Le profil et le compte à rebours restent à gauche. Le mode clair conserve un contraste adapté.

## Le prono de la semaine

Depuis le 6 décembre, Mes pronos suit l’ordre **Président / Top 5 / 500 parrainages**. Le jeu de la semaine reste sur l’accueil. Le premier passage demande seulement le président et son adversaire avant de revenir à l’accueil ; le joueur complète le reste à son rythme. Le Top 5 se classe par rangs, sans pourcentages de premier tour, avec des flèches pour déplacer un candidat et sans doublons. Le score du second tour reste modifiable.

Un pronostic complet et valide s’enregistre automatiquement après une courte pause. Un choix incomplet reste un brouillon ; une erreur conserve les choix et affiche une action pour réessayer. Les écritures sont sérialisées pour qu’un ancien enregistrement lent ne remplace pas une modification récente. L’ordre du Top 5 utilise le format existant `{id, pct:0}`, déjà accepté par les règles et le calcul des points. Les anciennes semaines et les anciens pourcentages enregistrés ne sont pas réécrits.

L’accueil conserve Marianne, le grand **J−XXX**, les couleurs, la photo, le profil et les cinq onglets. « Le jeu en ce moment » distingue les points personnels, le périmètre du classement et les joueurs en tête, avec une action prioritaire et la prochaine échéance de points. Les titres actuels et suivants sont visibles dans Classements ; l’échelle complète, les règles, l’installation et les détails du dernier sondage restent accessibles dans des blocs repliables. La polarité du gouve reste ouverte et sa validation reste sous le joker. Les règles, compositions et calculs de points ne changent pas.

### Premier parcours et visibilité

Le retour d’audit du 6 décembre a conduit à rafraîchir immédiatement la carte d’action après une réponse ou une inscription invitée. Le bouton de l’accueil ouvre le même quiz plein écran ; les questions précédentes restent dans un accordéon. L’invitation nomme le groupe avant le quiz, après la réponse et dans le formulaire ; « Passer » conduit explicitement à la création du compte. L’échéance du jeu de la semaine remonte à moins de 48 heures, indépendamment de la date de résultat.

Deux finalistes seuls restent un **brouillon** : aucun candidat n’est ajouté automatiquement et le message indique combien de noms manquent pour que le pronostic compte. Accueil et profil emploient les mêmes rubriques « Président + Top 5 » et « 500 parrainages », sans compteurs incompatibles. Les listes de pronostics sont alphabétiques ; les personnes de `RETIRES` ne peuvent plus être de nouveaux choix dans l’interface, mais les choix déjà présents restent conservables et les anciennes semaines intactes. Les règles Firebase et les calculs restent inchangés.

La notice d’interface décrit les droits existants : les pronostics enregistrés et les points sont accessibles aux joueurs inscrits ; le gouve publié est associé au pseudo pour les membres d’un groupe commun, et à un alias anonyme pour les autres joueurs. Il ne faut pas présenter les pronostics comme privés : restreindre cette lecture demanderait une évolution distincte des règles et des données publiées.

### Courbes des sondages

Depuis le 6 décembre, les courbes du premier tour sont affichées directement à la place de « Ça bouge » ; les trois raccourcis du haut ont été retirés. Les bascules Sondages / Joueurs restent dans le podium. Le dernier sondage et les notices restent dans un bloc repliable distinct.

`js/poll-periods.js` regroupe les enquêtes de `P` depuis le **1er septembre 2026**, en deux quinzaines par mois (1–15, puis 16–fin de mois). Chaque candidat est moyenné uniquement sur les enquêtes qui le testent ; une absence n’est pas un zéro. Les points sont placés à la fin de leur période. Une période sans valeur coupe la ligne ; la période finale s’arrête au dernier terrain disponible et est marquée provisoire si elle est incomplète. Les info-bulles et le tableau donnent les effectifs d’enquêtes par candidat. Les scénarios demeurent variables : il s’agit d’un résumé des enquêtes déjà retenues, pas d’une nouvelle série d’un institut ni d’un historique exhaustif. Les données sources, le podium et le calcul des points des joueurs ne sont pas modifiés.

### Doublons de groupes

Le contrôle administratif du 6 décembre a confirmé que tous les membres de « Les membrés » étaient déjà dans **LesMembrés**, et ceux de « Madrague » dans **LaMadrague**. `js/group-aliases.js` retire les deux anciens groupes des listes et redirige leurs invitations vers les groupes conservés. Une tentative de recréation de ces noms réutilise le groupe conservé. Les anciens documents de groupes sont gardés comme archives techniques ; aucune règle Firebase, aucun pronostic ni vote n’est modifié par cette redirection.

Choisir deux candidats différents parmi les dix proposés : celui qui montera le
plus et celui qui descendra le plus. Les choix restent modifiables jusqu’au
**dimanche à 23 h 59, heure de Paris**. La référence PrésiTracker est figée le
dimanche soir ; les évolutions sont comparées au relevé du **vendredi suivant à
20 h**. Une bonne réponse vaut 2 points, les deux valent 5 points ; les ex æquo
comptent. Les points s’ajoutent automatiquement aux points de pronos.

La première manche conserve les choix déjà enregistrés sous la clé `0` : clôture
le 29 novembre 2026, résultats le 4 décembre. Une nouvelle manche commence chaque
lundi, pour le vendredi suivant sa clôture du dimanche. Mes pronos distingue la
date visée par le prono en cours des prochains résultats d’un prono déjà joué.
Dernière clôture : 11 avril 2027 ; derniers résultats : 16 avril.

`scripts/weekly-poll.py` archive deux relevés par manche dans
`data/weekly-polls.json` : `opening` le dimanche à 23 h 59, `closing` le vendredi à
20 h. Le premier relevé prépare aussi la liste de la manche suivante. La liste
des dix candidats reste fixe pour chaque manche, même si leur classement change.
Les relevés existants ne sont jamais écrasés ; chaque relevé garde sa source,
son horaire prévu et son horaire réel de collecte. Une référence incomplète ou
collectée avec plus d’une heure de retard nécessite une archive vérifiable :
on ne la remplace pas par les chiffres du jour. Sans les deux relevés, les points
restent en attente. La page vérifie leur publication toutes les minutes lorsqu’elle
est visible. Publier aussi `firestore.rules` pour appliquer le verrouillage du
dimanche côté serveur. Vérifications : `node --test tests/*.test.mjs` et
`python -m unittest discover -s tests -p 'test_weekly_poll.py'`.

### Collecte automatique et preuves

Le workflow [Relevés hebdomadaires](.github/workflows/weekly-polls.yml) exécute le
collecteur depuis `main`. Les horaires sont exprimés en `Europe/Paris` : dimanche
23 h 59, puis lundi de 0 h 02 à 0 h 57 toutes les cinq minutes ; vendredi 20 h,
puis de 20 h 02 à 20 h 57 toutes les cinq minutes. Deux contrôles supplémentaires,
lundi 1 h 07 et vendredi 21 h 07, détectent un relevé manqué sans télécharger de
chiffres tardifs. **Run workflow** dans Actions permet un lancement manuel soumis
aux mêmes limites. Les tâches ChatGPT contrôlent aussi le dépôt et Pages à 0 h 15
le lundi et 20 h 15 le vendredi, avec secours dans la fenêtre autorisée.

GitHub peut retarder ou abandonner une tâche planifiée ; les tentatives multiples
et le contrôle indépendant réduisent ce risque sans garantir une heure exacte.
La limite d’une heure s’applique à la fin effective du téléchargement, pas seulement
au lancement. Aucune référence existante n’est remplacée, même si deux collecteurs
se croisent. Le workflow sérialise ses exécutions ; le script de publication recharge
`main`, préserve le premier relevé déjà publié et refuse un changement de liste figée.
Il ne pousse que `data/weekly-polls.json` et les nouvelles preuves, sans forcer la branche.

Chaque tentative de collecte conserve l’accueil et les fiches effectivement lus dans
`data/weekly-archives/<manche>-<phase>/<tentative>/`. Les fichiers `.html.gz` contiennent
les octets HTML reçus, sans modification. `manifest.json` consigne l’URL, les heures
réelles de demande et de collecte, la taille, l’empreinte SHA-256 des octets décompressés,
et l’échec éventuel. Le champ `evidence` du relevé validé relie sa preuve. Une page
illisible reste archivée, mais ne produit aucun score. L’heure du téléchargement et
la date de la moyenne (`asOf`) restent deux informations distinctes. La référence
reste la moyenne de premier tour des **fiches**, sans mélange avec l’accueil.

Les preuves sont conservées dans Git ; le workflow les dépose aussi en artefact pendant
90 jours, y compris si les tests ou la publication échouent. Il utilise les permissions
`contents: write` pour les seules données et `pages: write` pour demander explicitement
une construction Pages si le fichier public est en retard. Les commits du
`GITHUB_TOKEN` ne déclenchent pas eux-mêmes cette construction. Le contrôle final compare
le relevé, les listes et le manifeste publiés à ceux du dépôt. En cas d’échec, une issue
GitHub dédiée à la manche est ouverte ou actualisée ; sa notification dépend des réglages
GitHub du compte. Le contrôle ChatGPT signale également les anomalies.

Les tests couvrent les changements d’heure, les tentatives tardives, les preuves après
une panne ou un changement HTML, la conservation des anciens relevés, les publications
concurrentes et une version Pages absente ou dépassée :
`python -m unittest discover -s tests -p 'test_weekly*.py'`.

Cette sécurisation ne change ni le barème, ni les identifiants, ni les listes déjà
proposées, ni les règles Firestore. Le filtre des candidatures, un éventuel seuil de
fraîcheur et le traitement d’un demi-pari annulé restent des décisions séparées.

Références techniques : [planification GitHub Actions](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule),
[publication Pages et GITHUB_TOKEN](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site#troubleshooting-publishing-from-a-branch).

## Classements et niveaux

Les onglets Gouves et Pronos n'affichent qu'un classement à la fois. Le tri reste « Dernier modifié » par défaut ; le joueur connecté reste épinglé en tête et le rang affiché suit les points ou les pouces, quel que soit le tri. Sans point attribué, aucun rang n'est annoncé. Les lignes des gouves affichent uniquement le rang, le joueur, les postes pourvus et les pouces reçus. Le vote de 0 à 3 reste dans la fiche du joueur ou le parcours « Noter le suivant », avec la transaction existante qui vérifie la composition et le minimum de 10 postes. Le vote sur soi est absent, un zéro reste un bulletin et un échec n'ajoute pas de points. La fiche permet toujours d'annuler sa note. Les collectifs et les règles sont repliés.

La carte « Ton niveau » affiche les six niveaux dans les deux onglets de Classements. Le niveau du joueur apparaît en gras avec un 🇫🇷. Le bouton d’information ouvre le barème. Le joueur commence Militant, puis devient Attaché de presse à deux grilles validées. Les quatre grilles (500 parrainages, Top 5, Président, Gouve publié complet à 13/13) valent chacune 2 points de participation. Les pronos déjà enregistrés comptent, y compris les photos antérieures. Le Gouve est évalué sur sa composition publiée. Une correction ou une nouvelle photo ne double pas le crédit. Les points de niveau additionnent participation et points de pronos, dont le bonus hebdomadaire. Après deux grilles, Porte-parole s’obtient à 20 points de niveau, Ministre à 50. À partir du seuil de Ministre, le rang 2 donne Conseiller spécial du Président et le rang 1 Secrétaire général de l’Élysée. Le rang est calculé uniquement sur les points de pronos, et les ex æquo qui atteignent le seuil partagent le même niveau. Les lignes de Pronos et les fiches joueurs utilisent le même calcul. Le choix Chatoune active les formes féminines. Une photo personnelle utilise le choix d’avatar par défaut du compte.

Pronos possède un sélecteur de date et un podium replié, calculés avec les mêmes semaines conservées que l'historique de Sondages. Aucune nouvelle photo ni aucun prono n'est écrit. L'accordéon des points réutilise le contenu de Mes pronos, sans seconde copie du barème. Les tests couvrent les seuils de points, le bonus hebdomadaire, les changements de rang, les ex æquo et les formes féminines.

## Sondages et tendances

Trois ancres mènent aux podiums, aux courbes du premier tour et aux duels du second tour. Une bascule affiche soit les sondages, soit les pronostics des joueurs ; leur méthode est repliée. « Ça bouge » conserve l’évolution sur quatre semaines, suivie des photos hebdomadaires des joueurs (auparavant dans Classements). L’historique utilise toujours les semaines enregistrées, sans écriture supplémentaire.

Le dernier sondage montre ses cinq premiers scores ; le détail complet, les moyennes et les autres enquêtes restent dans « Voir tous les sondages et les chiffres ». Un sélecteur affiche un seul duel à la fois, avec sa date et sa source. Calendrier, fiches et sources sont repliés en bas. Les données et les calculs ne changent pas. Les périodes de restriction masquent le podium sondages, les évolutions, courbes, détails et duels ; le masquage est réévalué aux bornes de ces périodes et au retour sur la page.

## Composition de Mon gouve

La page affiche la progression sur 13 postes et l’état « Brouillon local » ou « Publié ». Président et Premier ministre sont réunis dans « L’exécutif » ; les 11 ministères existants restent en lignes compactes, avec une coche non cliquable pour chaque nom identique à la version publiée. La coche disparaît pour un poste modifié et revient après validation ; Président, Premier ministre et joker suivent le même principe. On peut toujours libérer un poste depuis son sélecteur. Le sélecteur commun garde la recherche et le filtre politique en tête pendant le défilement des noms. Le joker conserve ses deux champs libres. Les actions de validation et d’affiche sont placées juste sous le joker, avant la polarité qui reste toujours dépliée. Les crédits restent en pied de page.

Un rappel sous l’exécutif annonce que changer le Président ou le Premier ministre remet les votes et les pouces à zéro. Seul ce changement par rapport au gouve publié déclenche la confirmation de remise à zéro des pouces. Les ministères et le joker gardent une validation simple. Aucun poste, bulletin ou calcul de vote ne change.

## Jouer entre amis

Inscris-toi avec un pseudo et un code à quatre chiffres. Choisis **Se reconnecter**
sur un autre appareil pour retrouver le même compte. Sur un appareil déjà connecté,
le jeu s’ouvre sur **Accueil**. Le profil est accessible depuis l’accueil. La barre du bas donne accès aux pronos et au gouve. Le vrai nom dans le profil est facultatif. Il est stocké séparément et
seuls le joueur concerné et Vince peuvent le consulter.

**Classements → Voir tous les joueurs** réunit les pronostics et gouvernements
enregistrés, même partiels. Chacun participe aux rubriques de son choix.
Les points et le bonus de rareté sont calculés sur l’ensemble des joueurs.

Une **photo mensuelle** dans la fiche de chaque joueur reprend le dernier
prono enregistré pour chaque étape à la fin du mois, ou le prono précédent
s’il est inchangé. Les photos mensuelles restent consultables après l’élection.
Pour les pronos antérieurs à cette version, seul l’historique conservé peut
être affiché.

Le **Podium des joueurs**, dans **Classements → Pronos**, affiche les cinq candidats en tête de
la combinaison des top 5 enregistrés. Chaque place contribue de 5 points pour le premier
à 1 point pour le cinquième. Le sélecteur permet de consulter **Aujourd’hui**
ou une **photo hebdomadaire** : chaque lundi à minuit, heure de Paris, la semaine
précédente est clôturée. Première photo : **30 novembre 2026** ; dernière photo :
19 avril 2027. Chaque joueur compte une fois, avec son dernier prono connu à cette
date ; les nouveaux joueurs ne sont pas ajoutés aux anciennes photos. Les pronos
inchangés sont reconduits. Les semaines passées sont déjà protégées en écriture
par les règles Firestore : l’historique se calcule à partir des données conservées,
sans nouvelle collection, lecture réseau supplémentaire ni tâche serveur.

Le gouvernement est sauvegardé avec le compte et retrouvé sur les autres
appareils. Le brouillon reste sur l’appareil. Chaque nouvelle composition est publiée avec « Valider mon gouve ». Une ancienne composition est partagée avec tous
quand son auteur rouvre le jeu en ligne. Pour les compositions restées
uniquement sur un téléphone, leur auteur doit rouvrir le jeu une fois sur ce
téléphone. Les gouvernements disponibles apparaissent automatiquement dans
la liste des membres, sans recharger la page.

Dans Mes pronos, le Top 5 conserve ses couleurs sans répéter la famille sous chaque nom. Le second tour affiche le gagnant choisi en premier, avec un portrait et un score agrandis, puis le perdant. Cet ordre est uniquement visuel : le Top 5 enregistré, le pourcentage et le barème restent inchangés.

La fiche et l’image à partager du gouve montrent de grands portraits du président et du Premier ministre, les vignettes des ministres et du joker, puis une jauge compacte. `js/team-poster.js` réutilise les photos locales et les crédits de `data/people-portraits.json`. Un nom libre ou une photo indisponible garde ses initiales ; les échecs de chargement peuvent être retentés. La génération de cette image ne modifie aucune composition, aucun vote ni le calcul de polarité.

Le bouton **Voir l’image de mon gouve** ouvre l’aperçu. Les références ne sont pas imprimées dans le visuel ; les auteurs, sources et licences restent consultables dans **Crédits des photos** sur Mon gouve et dans le catalogue.

Sur iPhone, ouvre le site dans Safari et utilise **Partager → Sur l’écran
d’accueil → Ouvrir comme app web**. Sur Android, utilise **Installer l’app**
dans Mon profil ou le menu du navigateur.

## Le jeu

1. **500 parrainages.** Fait foi la liste officielle du Conseil
   constitutionnel, attendue au plus tard le 26 mars. Clôture provisoire le
   5 février 2027 à 23 h 59.
2. **Top 5 du 1er tour et Président.** Classe les cinq premiers du premier tour avec cinq menus
   déroulants, puis choisis le vainqueur de ta finale et son pourcentage au second tour. Un prono enregistré continue de compter après le
   lundi suivant. Les semaines avant ton premier prono valent zéro et le
   coefficient descend de ×2 à ×1.
3. **Mon gouve.** Compose ton équipe et vote de 0 à 3 👍 pour les autres gouvernements. Le classement additionne tous les pouces reçus, séparément des points de pronostics.

### Votes des gouvernements

Dans Classements → Gouves, **Noter le suivant** ouvre directement un gouvernement non encore
noté, choisi dans l’ordre aléatoire propre au joueur. Son propre gouvernement et
les compositions vides sont exclus. Le total des pouces n’est révélé qu’après le
vote enregistré, y compris une note de zéro. **Gouve suivant** permet de continuer
sans revenir au classement. Quand tous les gouvernements disponibles ont été
notés, un message le précise. Les états de chargement et d’échec restent explicites.

La page **Classements** présente deux onglets. **Gouves** s’ouvre en premier. Dans les deux onglets, le tri visible au-dessus des joueurs est **Dernier modifié** par défaut, du plus récent au plus ancien. Il utilise la date existante du dernier enregistrement de jeu (gouve ou prono) ; les comptes sans date connue viennent ensuite. Le nombre sur l’onglet indique combien de gouves complets d’autres joueurs il te reste à noter. **Noter le suivant** ouvre l’un d’eux. Un gouve en cours reste consultable. Un vote de zéro compte dans ta progression. Touche la ligne pour consulter la composition, puis choisis une note sous l’image pour voter. Tu peux rouvrir la fiche pour modifier ou annuler ta note.

**Gouves** propose aussi **Nombre de 👍** (décroissant) et **Couleur politique** (de gauche à droite, sans repère à la fin). **Pronos** conserve les tris par points et par ordre alphabétique et donne accès aux pronostics. Ta ligne reste en tête de chaque liste et ouvre ton propre jeu. Les tris ne changent ni les scores ni les données enregistrées.

Le Gouve est gardé en brouillon par compte sur l’appareil. « Valider mon gouve » publie la composition. Les ministres et le joker peuvent changer en conservant les pouces. Un changement validé de président ou de Premier ministre démarre une nouvelle période de votes. La date serveur `teamResetAt` dans le prono du joueur exclut les anciens bulletins, même s’il revient à un duo précédent. Les scores existants sont conservés jusqu’au premier changement du duo. Le vote exige dix postes pourvus, la création de l’image treize.


## Repères politiques

Le 30 novembre 2026, à la demande du responsable du jeu, la catégorie « Sans repère » est renommée **« Sans étiquettes »** et placée en premier dans les listes de choix et le filtre, avant « Gauche gauche ». Les six économistes **Gabriel Zucman, Thomas Piketty, Nicolas Bouzou, Jean-Marc Daniel, Philippe Aghion et Esther Duflo** y sont réunis. Il s'agit d'un choix éditorial du jeu, pas d'une affirmation sur leurs opinions ou affiliations. Ils restent sélectionnables et ne contribuent plus aux effectifs gauche/droite de la jauge ni aux gouves collectifs de gauche/droite. Les compositions enregistrées, les identifiants et les votes ne sont pas modifiés. L'ordre des menus est séparé des indices numériques de la jauge afin de conserver ses couleurs et ses calculs.

Le 30 novembre 2026, à la demande du responsable du jeu, **Alain Bauer** passe de « Gauche » à « Centre gauche », dans le menu et les repères de polarité. Ce classement est un choix éditorial du jeu. **Marine Le Pen** dispose du repère visuel bleu marine `#243E80`, y compris dans le Top 5 ; sa famille politique est inchangée.

L’aiguille du cadran indique la différence entre les effectifs de droite et de gauche, divisée par le nombre de profils classés. À égalité, elle pointe au milieu. Elle est masquée si aucun profil ou moins de la moitié des personnes nommées ont un repère.
Le président, le Premier ministre et les dix ministres ont le même poids.
Une personne nommée deux fois compte une fois, le joker est exclu et les postes
vides ne comptent pas. La légende indique en gris les profils sans repère.
La légende donne l’effectif de chaque sensibilité. Le détail dans le jeu associe
chaque nom à ses fonctions et au repère retenu.

Le décompte regroupe les trois sensibilités de gauche et les trois de droite.
Une majorité demande plus de la moitié de toutes les personnes nommées, profils
sans repère compris. Six ministres de gauche, quatre de droite et les deux têtes de
l’exécutif à droite donnent donc six voix de chaque côté.

- **Raphaël Glucksmann** figure au centre gauche. Son parti est Place publique et il siège au groupe des Socialistes et Démocrates. [Parlement européen](https://www.europarl.europa.eu/meps/fr/197694/RAPHAEL_GLUCKSMANN/home) · [Le Monde sur Place publique](https://www.lemonde.fr/politique/article/2025/07/04/raphael-glucksmann-accuse-de-rejouer-le-macron-de-2017_6617878_823448.html)
- **Robert Ménard** figure dans « Droite » : sa liste municipale de Béziers est enregistrée sous la nuance « divers droite » (LDVD) en 2026. Ce choix de menu et de jauge ne signifie pas une appartenance à un parti. [Ministère de l’Intérieur](https://www.resultats-elections.interieur.gouv.fr/municipales2026/ensemble_geographique/76/34/34032/)
- **Christine Lagarde** figure à droite au titre de son parcours politique français, notamment au sein de l’opposition municipale UMP à Paris. [Archives de Bercy](https://www.economie.gouv.fr/saef/christine-lagarde) · [Le Parisien](https://www.leparisien.fr/paris-75/paris-75009/ce-ne-sont-pas-les-pauvres-petits-socialistes-qui-portent-les-parisiens-29-05-2009-529827.php)
- **Thierry Breton** figure au centre en raison de son parcours européen d’indépendant proche de Renew. Il a auparavant été ministre des gouvernements Raffarin et de Villepin. [Toute l’Europe](https://www.touteleurope.eu/institutions/qui-sont-les-27-commissaires-europeens-2019-2024/) · [Archives de Bercy](https://www.economie.gouv.fr/saef/thierry-breton)
- **Laurent Berger** figure dans « Syndicalisme » pour son parcours à la CFDT. **Teddy Riner** et **Natacha Polony** figurent dans « Candidatures hors axe ». Le jeu laisse ces trois profils sans repère sur la jauge. [CFDT](https://www.cfdt.fr/histoire-de-la-cfdt) · [Candidature de Teddy Riner](https://www.lemonde.fr/politique/article/2026/11/10/teddy-riner-une-candidature-inattendue-qui-vient-bousculer-un-peu-plus-la-campagne-presidentielle_6808802_823448.html) · [Candidature de Natacha Polony](https://www.lemonde.fr/politique/article/2026/10/14/presidentielle-2027-natacha-polony-se-declare-candidate_6793497_823448.html)

Ces repères sont des choix éditoriaux du jeu. Ils distinguent notamment le
centre droit d’Horizons et de l’UDI, les ministres issus de la droite et l’aile
gauche de la majorité présidentielle. Voir le [comité de campagne d’Édouard
Philippe](https://www.edouardphilippe.fr/actualites/le-comite-de-campagne-est-lance),
l’[histoire de l’UDI](https://parti-udi.fr/histoire), [l’appel des ministres
issus de la droite](https://www.leparisien.fr/elections/legislatives/legislatives-lappel-des-ministres-de-droite-a-leurs-anciens-collegues-de-lr-12-06-2024-JD73JLHTONEFDOGBLJBTCSQ2EE.php)
et le [parcours d’Élisabeth Borne](https://www.lemonde.fr/politique/article/2023/10/06/elisabeth-borne-tisse-ses-reseaux-aupres-de-l-aile-droite-de-la-majorite_6192866_823448.html).

## Déploiement

Le front est servi par GitHub Pages. La base du projet Firebase
« pronoselection2027 » utilise les règles de `firestore.rules`.

Publier `firestore.rules` dans la console Firebase du projet, sous
Firestore Database puis Règles. La collection `privateProfiles` permet la
lecture du vrai nom par son auteur et par le compte Vince. L’écriture et
la suppression sont réservées à l’auteur. Le nom ne figure jamais dans
la liste publique des joueurs.

Les règles `/teamVotes` vérifient l’auteur, la composition et le barème de 0 à 3
pouces. Les bulletins ont un identifiant unique `gouvernement~votant`. Les anciens
likes sans barème conservent un pouce. Les anciens documents de groupe restent
disponibles pour les sauvegardes antérieures.

- `js/data.js` contient les échéances, les candidats, les sondages et les résultats.
  En cas de changement de date, mettre aussi à jour les échéances de
  `firestore.rules`. Pour une modification de l’univers des pronostics, mettre
  à jour la liste autorisée par les règles et conserver les identifiants utilisés
  par les pronos existants.
- Le [communiqué de l’Élysée du 23 décembre 2026](https://www.elysee.fr/emmanuel-macron/2026/12/23/communique-de-presse-1) annonce les scrutins des 11 et 25 avril. Le [recueil des parrainages](https://www.vie-publique.fr/eclairage/23872-parrainage-des-candidats-la-presidentielle-les-500-signatures) se termine le 5 mars à 18 h. La publication de la liste est attendue au plus tard le 19 mars. Les résultats des deux tours saisis pour le classement sont ceux proclamés par le Conseil constitutionnel.
- `js/scoring.js` calcule les points, les classements et les titres.
- `js/store.js` et `js/groups.js` gèrent le stockage et la synchronisation.
- `manifest.webmanifest` et `icons/` définissent l’installation mobile.

- `fiches/fiches.json` contient les biographies, sources et crédits photo. Voir
  [les fiches](fiches/README.md).
- Le visuel d’accueil `img/habit.jpg` est une image générée pour le jeu. La police
  [Manrope](https://github.com/googlefonts/manrope) est hébergée dans le dépôt sous licence SIL OFL 1.1.

### Ouverture et versions des fichiers

Un joueur déjà connecté retrouve d’abord son dernier état confirmé dans
`pdm-session-v1` : pseudo, pronos personnels, références hebdomadaires et scores.
Le PIN, les noms privés et les pronos des autres joueurs ne sont pas conservés
dans ce cache. Firebase vérifie ensuite la session et actualise les données.
Pendant cette vérification, le jeu reste consultable mais les saisies ne sont
pas validables. Une panne ne bascule jamais un compte partagé en mode essai.
La déconnexion efface ce cache ; une réponse tardive ne peut pas rouvrir le compte.

Les versions des modules locaux se règlent uniquement dans l’`importmap` de
`index.html`. Pour modifier un module, incrémenter sa valeur `?v=` dans cette
table ; conserver les imports JavaScript relatifs **sans numéro de version**.
Les trois points d’entrée passent eux aussi par cette table. CSS, thème et
manifest gardent leur référence unique dans le même fichier HTML.

Les connexions Google sont préparées depuis le `<head>`. L’illustration
d’inscription n’est préchargée qu’en l’absence d’un joueur mémorisé. Les avatars
par défaut affichés sont les versions WebP (16,4 et 12,5 ko).

Contrôles : `node --test tests/*.test.mjs`. Les tests du démarrage couvrent le
cache absent/corrompu/indisponible, les scores à zéro, la panne réseau, le délai
maximum, la reconnexion, la déconnexion et la résolution unique des modules.
Le cache de données ne remplace pas un service worker : une première ouverture
complètement hors connexion ne peut pas télécharger l’application. La mise en
cache complète des fichiers et sa stratégie de mise à jour restent à prévoir.

Le thème sombre utilise un fond `#0a0a0a`, un texte principal blanc à 87 %,
et Manrope variable en graisse 400, interligne 1,55 et espacement nul.
La typographie utilise trois tailles, 14 px pour le texte courant, 16 px pour
les sous-titres et commandes, 20 px pour les titres.
La police est distribuée localement dans `fonts/manrope-variable.woff2`,
avec sa licence dans `fonts/OFL-Manrope.txt`.

## Parcours et sauvegarde

### Compte Vince (30 novembre 2026)

Vince utilise le bouton « Admin » pour sa connexion Google. Son identifiant de joueur
reste `vince` : aucun prono, gouvernement, pouce ou profil n’est migré ou effacé.
Les autres joueurs gardent leur connexion habituelle.

Les privilèges dépendent du fournisseur `google.com`, d’un e-mail vérifié et du
seul UID configuré dans le document Firestore `admin/access` (champ `uid`, chaîne).
Ce document est modifiable uniquement depuis la console ou un outil administrateur :
aucun client, même Vince, ne peut s’y attribuer des droits. Le PIN et les anciens
documents `devices` de Vince ne donnent plus accès à son compte ni aux noms privés.
Le cache local ne donne aucun droit administrateur.

Déploiement : activer Google dans Authentication, autoriser le domaine
`sonificator33.github.io`, puis utiliser le bouton Google avec le compte de Vince.
Vérifier ce compte et son fournisseur dans Authentication avant de copier son UID
dans `admin/access`. Publier `firestore.rules` depuis la console Firestore et vérifier
la reconnexion Google. Sans UID configuré, l’accès administrateur reste fermé.
Ne jamais choisir un UID anonyme obtenu par le PIN pour cette configuration.

Tests : `npm ci --ignore-scripts`, `npm test`, puis `npm run test:rules` (Java 21).
Les tests de règles tournent uniquement sur l’émulateur du projet fictif
`demo-election2027`, sans données de production. Ils vérifient notamment le refus
des anciens accès PIN de Vince, l’UID Google, l’interdiction d’auto-attribution des
droits et la conservation immuable de l’archive janvier. GitHub Actions exécute
ces contrôles sur les PR et les modifications pertinentes de `main`.

Correction du 2 décembre 2026 : les écritures de `/pronos/{pid}` vérifient une seule
fois le propriétaire et l'horodatage, puis sélectionnent le contrôle adapté
(question du jour, bonus hebdomadaire ou pronos de campagne). Les cinq identifiants
du Top 5 sont comparés ensemble à la même liste de candidats. Cela évite de dépasser
la [limite de 1 000 expressions par requête](https://firebase.google.com/docs/firestore/security/rules-structure#security_rule_limits)
sans retirer de protection ni changer les dates ou le barème.
Les 17 tests de règles couvrent aussi la sauvegarde dans cinq groupes, les grilles
invalides, les anciennes semaines et photos mensuelles, les écritures mixtes et
les échéances. Les scénarios calendaires utilisent une horloge figée uniquement
dans l'émulateur ; les règles publiées utilisent toujours l'heure du serveur.
Publier `firestore.rules` dans Firebase est nécessaire : GitHub Pages ne déploie
pas les règles de la base.

« Mon profil » propose « Gérer les comptes » à Vince connecté avec Google.
La recherche affiche pseudo, nom privé, inscription et participation. La suppression
demande de recopier le pseudo et retire profil, pronos et historique, gouvernement,
copies dans les groupes, commentaires, votes donnés/reçus et sessions des appareils.
Les comptes anonymes Firebase servant aux appareils restent gérés par Authentication.

Pour un code oublié, ouvrir **Mon profil → Gérer les comptes**, rechercher le joueur,
puis choisir **Réinitialiser le code**. Après vérification du joueur, saisir un
nouveau code de quatre chiffres et le lui communiquer en privé. La réinitialisation
conserve le même compte, ses pronos, ses points, son gouve et ses groupes.
Les anciens appareils doivent saisir le nouveau code. Cette action est réservée
au compte Google administrateur et nécessite la publication des règles Firestore.

Le champ `players/{pid}.deleting` bloque les connexions et écritures pendant le nettoyage.
Une opération interrompue se reprend depuis la liste. Chaque lot vérifie l’identité
du compte dans une transaction pour protéger un compte recréé avec le même pseudo.
Le compte Vince est protégé par l’application et les règles. Publier `firestore.rules`
avec cette version pour activer la suppression. Les tests de l’émulateur couvrent les
droits, la reprise, les anciens appareils, les inscriptions et plus de 500 votes.

Références techniques : [connexion Google](https://firebase.google.com/docs/auth/web/google-signin),
[authentification dans les règles](https://firebase.google.com/docs/rules/rules-and-auth),
[tests de règles](https://firebase.google.com/docs/rules/unit-tests) (consultées le 30/11/2026).

### Étapes conservées

Les pronos de campagne sont « 500 parrainages », « Top 5 du 1er tour » et « Président ». Le top 5 et la finale sont validés ensemble. Un brouillon local par joueur conserve les choix de parrainages et le prono présidentiel en cours. Seul le prono présidentiel enregistré entre dans la photo du lundi. L’ancienne étape janvier (`l1`) est définitivement hors classement, même si `RESULTS.etape1` est renseigné par erreur. Ses pronos et photos mensuelles restent consultables en archive, sans points ; les règles refusent leur création, modification et suppression. Un brouillon dont la base serveur a changé est ignoré.
Le premier tour utilise uniquement les rangs, y compris pour les anciens pronos.
Le champ technique `pct` reste à zéro dans les nouveaux enregistrements pour respecter
le format Firestore existant. Il ne contribue plus aux points du premier tour.

L’accueil résume les pronos à compléter et donne accès au bonus hebdomadaire. Dans les règles (« Calcul des points de pronos »), le potentiel affiché correspond
aux poids des photos déjà enregistrées et encore possibles, rapportés au maximum du jeu ;
il ne prédit pas le score et ne change pas le barème. Les anciens pouces sont conservés.

Les votes s’ouvrent à 10 postes validés sur 13. Publier l’évolution de `firestore.rules` pour enregistrer atomiquement la date de remise à zéro des pouces lors d’un changement de président ou de Premier ministre.

## Portraits des joueurs

Les portraits partagés sont stockés séparément dans `portraits/{pid}` : avatar
`bouc` / `chatte`, ou JPEG réduit à 240 × 240 pixels et au plus 120 000 caractères.
Les joueurs connectés peuvent lire un portrait ; seul son propriétaire peut le
modifier. La lecture de la collection entière est interdite. Les photos sont
actualisées pendant que les lignes du classement (pagination de 50), les leaders ou la fiche du gouve sont affichés.
La ligne du joueur reprend immédiatement la photo de son profil. Les autres joueurs voient la nouvelle photo après son enregistrement dans Firebase.

Un portrait préexistant conservé uniquement sur un téléphone n’est pas publié
sans action du joueur : « Partager ce portrait » permet de le synchroniser.
Un échec de synchronisation conserve la prévisualisation locale et un état en attente.
Au retour dans le jeu, une photo dont le partage a déjà été demandé est envoyée
à nouveau si elle manque encore sur le serveur. Une tentative est faite par session.
Le choix Chatoune / Vieux bouc est proposé à l’inscription et dans Mon profil ;
aucun genre n’est déduit du pseudo ou de la photo.

**Firebase : republier les règles** pour autoriser la collection `portraits`.
Sans cette publication, la photo peut s’afficher localement, mais le partage affiche
une erreur explicite. Les photos déjà partagées sont retrouvées sur les autres appareils.

### Ouverture des groupes du 5 décembre

Le site peut recevoir cette version avant l’ouverture. Sans configuration de lancement, les joueurs continuent d’utiliser leur parcours habituel.

1. Sauvegarder la base et relever les effectifs, pronos et votes avant la répétition. Exécuter `npm test` et `npm run test:rules`, puis publier `firestore.rules` dans le projet Firebase du jeu.
2. Connecté comme Vince, ouvrir **Mon profil → Gérer les groupes → Préparer le lancement**. La protection des compositions entre en service. Les invitations publiques restent fermées. Dans **Importer la liste des groupes**, coller une ligne par groupe au format `Nom / Capitaine / Pseudos séparés par des virgules`. Les comptes reconnus sont rattachés, les pseudos encore inconnus sont listés pour invitation. Réimporter la même liste réutilise les groupes et appartenances. Les liens se copient depuis cet écran. Garder la liste et les liens en dehors du dépôt.
3. Pour la répétition, ajouter `&beta=1` au lien de test du groupe. Avant le 5 décembre, le premier quiz est un aperçu sans point. Tester également une reconnexion depuis un raccourci et vérifier les scores et les droits en changeant de groupe.
4. Samedi, utiliser **Ouvrir les invitations**, puis ouvrir un lien avec un compte de test. Vérifier la réponse, la source et le point avant la diffusion. Le tableau **Suivi du lancement** distingue invités et joueurs et utilise les dates réelles de participation pour les retours du lendemain.

Le document `gameConfig/launch` pilote les deux étapes. Pour suspendre l’ouverture, remettre seulement `open` à `false` et conserver `secure: true`. La confidentialité doit rester active. Le choix du quiz figure dans `quizPrivate`. Le classement lit son total dans `pronos`. Les compositions réservées et les bulletins détaillés sont protégés ; les justificatifs de vote publics contiennent uniquement la note, les identifiants et la date de remise à zéro.
