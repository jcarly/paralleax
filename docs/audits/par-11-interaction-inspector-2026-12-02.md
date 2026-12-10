# PAR-11 — inspecteur d’interaction

- **État :** maquette révisée vérifiée dans Chromium; comparaison visuelle de l’application actuelle encore en attente.
- **Date :** 2 décembre 2026.
- **Révision applicative examinée :** branche dev, commit a79efeba5c46846a96379edaccec45bf30de982f.

## Résumé

Cette révision propose une seule évolution ciblée de l’inspecteur. Les interactions entrantes restent compactes : un marqueur de graphe par Trigger, ses sources propres en boutons de navigation, une infobulle accessible pour son résumé et un badge discret pour une probabilité ou un minuteur non par défaut. Cliquer le marqueur ouvre l’inspecteur Trigger existant; les groupes et leurs conditions restent lisibles, chaque condition s’ouvre individuellement et chaque champ suit la sauvegarde automatique actuelle.

La maquette garde l’édition directe du titre et du texte, les sections de contexte, d’effets et de suite, ainsi que l’en-tête, les actions, le pied d’état, les tailles et les marqueurs inspirés du design system de Paralleax. Aucun composant de production ni ticket PAR-28 n’est modifié. Les écarts intentionnels par rapport au code actuel sont limités à l’association visible source→Trigger, à l’opacité réduite du marqueur sans condition (demandée) et à l’affichage compact des valeurs non par défaut.

Le fichier autonome a été ouvert et parcouru avec Chromium headless. Les vérifications de défilement, maximisation/restauration, redimensionnement, navigation, infobulles, conditions successives, Triggers de départ/contextuels/liés, effets et mode lecture seule ont réussi. **Ce résultat porte sur la maquette seulement** : aucune capture ni comparaison de l’application actuelle n’a été faite. Les scénarios et le jeu synthétique ci-dessous permettent de refaire la comparaison en session avec navigateur et stack locale isolée.

## Sources et réutilisation

L’examen du code dev couvre notamment [InteractionInspector](../../apps/web/src/components/InteractionInspector.tsx), [InteractionInputs](../../apps/web/src/features/story-editor/inspectors/InteractionInputs.tsx), [TriggerInspector](../../apps/web/src/components/TriggerInspector.tsx), [TriggerInspectorConditionGroups](../../apps/web/src/components/TriggerInspectorConditionGroups.tsx), [TriggerInspectorConditionGroup](../../apps/web/src/components/TriggerInspectorConditionGroup.tsx), [TriggerNode](../../apps/web/src/components/TriggerNode.tsx), [InteractionNode](../../apps/web/src/components/InteractionNode.tsx), [InteractionEffectsSummary](../../apps/web/src/features/story/InteractionEffectsSummary.tsx), [la disposition du panneau](../../apps/web/src/features/story-editor/inspectors/useStoryEditorInspectorLayout.ts) et [le guide des Triggers](../triggers.md). La disposition suit l’inspecteur actuel : en-tête et pied fixes, zone centrale avec min-height: 0 et défilement vertical propre, poignée clavier/souris, largeur mémorisée et graphe masqué en mode maximisé.

| Représentation       | Surfaces actuelles confirmées                                                                                                                                                                                                                                          | Conséquence pour PAR-11                                                                                                                                                                                                                                               |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Condition            | describeTriggerCondition dans apps/web/src/triggerConditionPresentation.ts sert l’inspecteur Trigger, les résumés des nœuds du graphe, la disponibilité des choix dans Reader/Simulation, les diagnostics de texte conditionnel et les vues rich-text conditionnelles. | Le libellé et la résolution de références ont une réutilisation réelle. En production, la nouvelle infobulle doit appeler ce helper; la maquette ne porte qu’un équivalent statique sur ses données de démonstration. Ne pas dupliquer l’évaluation de disponibilité. |
| Édition de condition | TriggerConditionFields et AddConditionControl sont employés dans l’inspecteur Trigger. Les conditions gardent leur groupe, type, opérateur, identifiants de référence et callback de sauvegarde. Chaque champ sauvegarde au changement.                                | Garder les règles et leur édition dans l’inspecteur Trigger existant. Les conditions successives s’ouvrent dans ce même inspecteur, sans bouton de sauvegarde groupée ni nouveau contrat d’historique. Aucun éditeur partagé supplémentaire n’est proposé.            |
| Effet                | getInteractionEffectSummaries alimente les résumés de l’inspecteur et InteractionEffectsSummary dans le corps d’interaction Simulation.                                                                                                                                | Réutilisation existante entre auteur et Simulation pour la lecture des effets. Conserver cette représentation; ne pas ajouter un éditeur ou un usage dans le graphe sans besoin distinct.                                                                             |
| Contexte             | InteractionContext est utilisé par le graphe et PlayerScene; l’inspecteur présente déjà lieu, personnages et durée.                                                                                                                                                    | Garder les mêmes icônes, avatars, noms accessibles et libellés de durée. Pas de nouveau modèle de contexte.                                                                                                                                                           |
| Sources entrantes    | getInteractionSources déduplique les interactions entrantes pour la surface de l’interaction, tandis que le graphe conserve l’association avec le Trigger.                                                                                                             | Montrer les sources sous chaque marqueur sans fusionner les Triggers. Chaque source reste navigable; cela corrige la perte de provenance dans cette vue sans modifier le modèle.                                                                                      |

Le catalogue actuel accessible sur /design-system est construit dans apps/web/src/pages/DesignSystemPage.tsx et DesignSystemPagePatterns.tsx. La maquette reprend la grille de l’éditeur, l’en-tête et le pied fixes, les boutons compacts, le marqueur carré ambre tourné, les puces de source, les icônes Δ/◇, le contexte en icônes/avatars, la typographie d’interface et de récit, les surfaces neutres, les contrôles arrondis, l’infobulle hover/focus et l’état de sauvegarde. Les seules variations proposées sont motivées dans la table suivante.

Le modèle garde un Trigger par interaction de sortie, zéro ou plusieurs sources alternatives, des groupes OR et des conditions AND, une probabilité (100 % par défaut) et un minuteur facultatif. Un Trigger sans source ni condition est un départ; sans source mais avec condition, il est contextuel. Plusieurs Triggers vers une même interaction restent distincts. Aucune proposition ne change ces invariants ni n’anticipe PAR-28.

## Écarts visuels motivés

| Écart ciblé                                                                                  | Motif UX                                                                                                                                   |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Sources affichées dans la ligne de leur Trigger                                              | Associer immédiatement une provenance à ses propres conditions et permettre d’ouvrir chaque source depuis la même ligne.                   |
| Marqueur à opacité réduite quand il n’y a pas de condition                                   | Demande explicite de la revue. L’opacité décrit seulement la présence de conditions; elle n’affirme pas que l’accès est garanti.           |
| Probabilité et minuteur visibles seulement s’ils diffèrent des valeurs par défaut            | Montrer une contrainte effective sans répéter 100 % et aucun minuteur sur chaque ligne. L’inspecteur Trigger conserve les champs complets. |
| Règles détaillées dans l’inspecteur Trigger, accessibles depuis son icône                    | Réutiliser la navigation et l’édition actuelles du graphe; éviter une deuxième représentation éditable dans l’inspecteur d’interaction.    |
| Grille explicite, ligne minmax(0, 1fr), contenu avec min-height: 0 et défilement indépendant | Empêcher la croissance du panneau au-delà du canevas et garder l’accès au pied d’état et aux sections longues.                             |
| Maximisation sur la colonne du canevas, graphe masqué, largeur précédente restaurée          | Donner toute la zone d’édition au texte long et garder le redimensionnement réversible.                                                    |

## Maquette et état de validation

La [maquette HTML autonome](../mockups/par-11-interaction-inspector.html) contient une seule proposition, sans sélecteur A/B. Les contrôles de cas, largeur et lecture seule font partie du harnais de revue, pas du produit. Le HTML et ses données sont autonomes; aucun appel réseau ni chargement de dépendance n’est requis.

**Vérification réelle de la maquette avec Chromium :**

- 1440×900 : inspecteur aligné sur la hauteur disponible; le contenu ne déborde pas sous le canevas.
- 1280×720, largeur 300 px, récit long : zone défilante 774 px pour 568 px visibles; après défilement interne de 206 px, le défilement du graphe reste à 0.
- Maximisation : canevas masqué, inspecteur sur toute la largeur utile; restauration de 480 px à exactement 480 px.
- Redimensionnement clavier : 480→496 px; poignée souris : largeur mesurée 390 px.
- Sources de T-11/T-12 naviguées vers trois interactions synthétiques; marqueur du Trigger ouvert au focus montre son infobulle.
- T-11 : deux groupes, trois conditions; modification successive de la valeur de statistique puis de l’opérateur d’objet. Les groupes restent en place, aucune action Enregistrer n’apparaît et aucun identifiant de Trigger n’est affiché.
- Départ sans condition, Trigger lié sans condition, Trigger lié avec condition et Trigger contextuel testés; l’opacité ne sert pas à déduire une garantie d’accès. Probabilité 45 % et minuteur 30 s visibles pour le cas contextuel.
- Édition directe du titre et du récit, contexte, effets complexes, choix sans titre, commentaires et mode lecture seule consultés; aucune erreur JavaScript de page.

La capture réelle de l’application actuelle, l’observation des comportements de production et la comparaison avec la maquette restent **en attente**. Les essais ci-dessus ne valident ni la densité en situation auteur, ni les permissions, ni la persistance réelle.

## Procédure de stack locale isolée

Cette procédure documentée n’a pas été exécutée. Elle crée un worktree propre de dev (ou de PAR11_BASE_REF), un projet Compose au nom unique, un volume PostgreSQL et un volume node-modules jetables. Elle ne lance pas le Compose standard du dépôt et ne monte aucun volume existant. Les services applicatifs utilisent uniquement le réseau interne du projet; seul le conteneur temporaire de dépendances rejoint un réseau de téléchargement lors de npm ci / build.

Prérequis : Bash, Git et Docker Compose disponibles; exécuter depuis la racine d’un clone local de Paralleax. Garder le même terminal ouvert jusqu’au nettoyage pour conserver les variables et fonctions ci-dessous.

```bash
set -eu

PAR11_REPO="$(pwd)"
PAR11_PROJECT="par11-$(date -u +%Y%m%d%H%M%S)-$$"
PAR11_BASE_REF="${PAR11_BASE_REF:-dev}"
PAR11_DOCKER_CONTEXT="$(docker context show)"
PAR11_DOCKER_ENDPOINT="$(docker context inspect "$PAR11_DOCKER_CONTEXT" --format '{{(index .Endpoints "docker").Host}}')"
PAR11_DOCKER_CONFIG="${DOCKER_CONFIG:-$HOME/.docker}"

case "$PAR11_DOCKER_ENDPOINT" in
  unix://*|npipe://*) ;;
  *) printf 'Arrêt : le contexte Docker n’est pas local (%s).\n' "$PAR11_DOCKER_ENDPOINT" >&2; exit 1 ;;
esac

docker_local() {
  env -i PATH="$PATH" HOME="$HOME" DOCKER_CONFIG="$PAR11_DOCKER_CONFIG" \
    DOCKER_CONTEXT="$PAR11_DOCKER_CONTEXT" docker "$@"
}

for PAR11_VOLUME in "${PAR11_PROJECT}_postgres-data" "${PAR11_PROJECT}_node-modules"; do
  if docker_local volume inspect "$PAR11_VOLUME" >/dev/null 2>&1; then
    printf 'Arrêt : le volume jetable existe déjà (%s).\n' "$PAR11_VOLUME" >&2
    exit 1
  fi
done

PAR11_TMP="$(mktemp -d "${TMPDIR:-/tmp}/par11.XXXXXX")"
PAR11_SOURCE="$PAR11_TMP/source"
git -C "$PAR11_REPO" rev-parse --verify "$PAR11_BASE_REF^{commit}" >/dev/null
git -C "$PAR11_REPO" worktree add --detach "$PAR11_SOURCE" "$PAR11_BASE_REF"

sed \
  -e "s|'127.0.0.1:5432:5432'|'127.0.0.1:15432:5432'|" \
  -e "s|'127.0.0.1:5173:5173'|'127.0.0.1:15173:5173'|" \
  "$PAR11_SOURCE/compose.yaml" > "$PAR11_TMP/compose.yaml"

cat > "$PAR11_TMP/compose.override.yaml" <<'EOF'
services:
  dependencies:
    networks:
      - default
      - package-download
networks:
  default:
    internal: true
  package-download:
    driver: bridge
EOF

cat > "$PAR11_TMP/env" <<'EOF'
HTTP_PROXY=
HTTPS_PROXY=
POSTGRES_USER=par11
POSTGRES_PASSWORD=par11
POSTGRES_DB=par11
COMPOSE_DATABASE_URL=postgres://par11:par11@db:5432/par11
POSTGRES_SSL=false
NODE_ENV=development
API_PORT=13300
CORS_ORIGIN=http://127.0.0.1:15173
REGISTRATION_MODE=open
DEV_SKIP_EMAIL_VERIFICATION=true
BREVO_API_KEY=
EMAIL_FROM=
EMAIL_REPLY_TO=
VITE_POSTHOG_PROJECT_TOKEN=
VITE_POSTHOG_API_HOST=
VITE_POSTHOG_FEEDBACK_SURVEY_ID=
EOF

compose() {
  env -i PATH="$PATH" HOME="$HOME" DOCKER_CONFIG="$PAR11_DOCKER_CONFIG" \
    DOCKER_CONTEXT="$PAR11_DOCKER_CONTEXT" docker compose \
    --project-directory "$PAR11_SOURCE" \
    --project-name "$PAR11_PROJECT" \
    --env-file "$PAR11_TMP/env" \
    -f "$PAR11_TMP/compose.yaml" \
    -f "$PAR11_TMP/compose.override.yaml" "$@"
}

compose config >/dev/null
compose up --build -d
compose ps
```

Le nom `-p` remplace le `name: paralleax` déclaré dans `compose.yaml`. Le contrôle préalable arrête la procédure si le nom unique tombe sur un volume existant. `--project-directory` garde les chemins de build et le bind mount sur le worktree temporaire; ce worktree ne contient pas de `.env` local. Le `--env-file` explicite et `env -i` empêchent Compose de reprendre les valeurs du `.env` racine ou de l’environnement du shell. PostgreSQL, l’API et le web utilisent le réseau Compose interne; seul le conteneur temporaire `dependencies` a accès au réseau de téléchargement des paquets, et l’image Docker peut télécharger ses dépendances pendant le build. L’API pointe uniquement sur `db:5432`; aucune URL ou donnée de production n’est injectée. Le port PostgreSQL hôte est `15432`, l’API `13300`, le web `15173`. Si l’un est déjà occupé, choisir d’autres ports dans les deux lignes `sed`, `API_PORT` et `CORS_ORIGIN` avant `compose config`.

Ouvrir uniquement [l’application locale](http://127.0.0.1:15173) et [la documentation API locale](http://127.0.0.1:13300/api/docs). Créer un compte de revue synthétique tel que `par11-review@example.test`; l’e-mail de vérification est désactivé et aucun fournisseur d’e-mail, Sentry ou d’analytics n’est configuré. Ne charger ni exporter des données réelles dans cette Story.

**Nettoyage à exécuter dans le même terminal :**

```bash
compose down --volumes --remove-orphans
PAR11_LEFTOVER_VOLUMES="$(docker_local volume ls --quiet --filter "label=com.docker.compose.project=$PAR11_PROJECT")"
if [ -n "$PAR11_LEFTOVER_VOLUMES" ]; then
  printf 'Arrêt : volumes encore présents pour %s : %s\n' "$PAR11_PROJECT" "$PAR11_LEFTOVER_VOLUMES" >&2
  exit 1
fi
git -C "$PAR11_REPO" worktree remove "$PAR11_SOURCE"
rm -rf "$PAR11_TMP"
```

La commande de nettoyage supprime les conteneurs, le réseau et uniquement les volumes étiquetés avec le nom unique du projet. Si un volume subsiste, le script s’arrête avant le retrait du worktree. Ne pas remplacer ces commandes par docker compose down sans le même projet et les mêmes options; ne pas lancer docker volume prune ou docker system prune.

## Données synthétiques reproductibles

Dans une Story locale nommée « PAR-11 · Le Fil d’obsidienne », créer les données par l’interface. Les identifiants sont ceux générés par l’application; retrouver les enregistrements à partir des noms.

| Entité       | Valeurs                                                                                                                                                                                                                           |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Personnages  | Mira, Jonas, Élise, Néra                                                                                                                                                                                                          |
| Lieux        | Cour intérieure, Galerie nord, Observatoire, Crypte, Bibliothèque, Loge de garde                                                                                                                                                  |
| Objets       | Sceau de cire, Clé d’obsidienne, Fragment d’obsidienne                                                                                                                                                                            |
| Statistiques | Mira · Autorité = 2; Mira · Perspicacité = 3; Mira · Confiance = 0; histoire · Jours avant l’éclipse = 4; objet · Charges = 1                                                                                                     |
| Calendrier   | 14 novembre 2026 à 08:00                                                                                                                                                                                                          |
| Interactions | Le courrier brûlé; La cour intérieure; La gardienne hésite; La porte sans serrure; Le pacte scellé; Le journal derrière la pierre; Sortie de service; L’escalier noyé; Le quai aux lanternes; une interaction cible sans titre    |
| Contexte     | La cour intérieure : Cour intérieure, Mira/Jonas/Élise, 12 min. La porte sans serrure : Observatoire, Mira, 2 min. Le pacte scellé : Crypte, Mira/Jonas, 7 min. Le journal derrière la pierre : Bibliothèque, Mira/Jonas, 28 min. |
| Récit long   | Reprendre le texte du cas G de la maquette.                                                                                                                                                                                       |

Relier les scènes par des choix synthétiques : Courrier brûlé → Cour intérieure; Cour intérieure → Gardienne hésite et Porte sans serrure; Escalier noyé → Porte sans serrure; Quai aux lanternes → Porte sans serrure; Gardienne hésite → Pacte scellé, Sortie de service et Courrier brûlé; Porte sans serrure → Pacte scellé; Pacte scellé → Journal derrière la pierre → cible sans titre; Sortie de service → Cour intérieure et cible sans titre. Garder un Trigger distinct pour chaque route et pour chaque source alternative.

Règles à saisir : T-04, Cour intérieure; groupe 1 = Autorité de Mira ≥ 3 ET Sceau de cire possédé; groupe 2 = Élise présente. T-11, sources Cour intérieure ou Escalier noyé; groupe 1 = Perspicacité de Mira ≥ 4 ET Clé d’obsidienne possédée; groupe 2 = lieu courant Observatoire. T-12, source Quai aux lanternes; date 2026-11-14; probabilité 72 %. Pour le cas lié/contextuel U, T-16 est lié sans condition, T-17 est lié avec condition Clé d’obsidienne possédée, T-18 est contextuel (aucune source) avec date 2026-11-14, probabilité 45 % et minuteur 30 s.

Pour « Le pacte scellé », ajouter +2 Confiance de Mira, −1 Jours avant l’éclipse, une modification de Charges dans un objet imbriqué et l’obtention d’un Fragment d’obsidienne. Les conditions d’objet portent sur la possession du lecteur; ne pas les associer à un personnage. Si un contrôle ne permet pas de saisir une valeur, noter l’écart et ne pas contourner les validations par SQL.

## Scénarios de comparaison navigateur

Dans l’application locale puis dans la maquette autonome, garder le même viewport, la même largeur d’inspecteur, le même cas et un état de sauvegarde comparable. Les parcours « application actuelle » ci-dessous sont préparés; seul le parcours de la maquette a été exécuté dans cette révision.

| Scénario                         | Application actuelle                                                                                                                                      | Maquette révisée                                                                                                                                         | À observer                                                                                                                                                                                 |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Provenance d’accès               | Ouvrir « La porte sans serrure », relever ses sources; cliquer T-11 puis T-12 sur le graphe pour consulter leurs sources et règles.                       | Sélectionner E; lire les lignes T-11 et T-12; ouvrir les infobulles au survol et au focus clavier; naviguer depuis les sources; cliquer chaque marqueur. | La source reste associée à son Trigger et à sa règle; les alternatives restent distinctes; les identifiants de Trigger restent cachés.                                                     |
| Modifications successives        | Sur « La gardienne hésite », ouvrir T-04; changer Autorité, puis l’opérateur/référence du sceau, puis la présence d’Élise en gardant l’inspecteur ouvert. | Sur E/T-11, ouvrir une ligne, changer la valeur de Perspicacité, passer à la condition d’objet et changer son opérateur; répéter aussi sur D/T-04.       | Nombre de gestes et changements de contexte; sauvegarde automatique de chaque champ; groupes ET/OU, ordre, type et références préservés; aucune action de sauvegarde groupée.              |
| Départ, lié et contextuel        | Ouvrir une interaction de départ, une interaction à Trigger lié sans condition et une cible ayant un Trigger contextuel.                                  | Voir A pour le départ; U pour T-16, T-17 et T-18. Focus/ouvrir chaque marqueur.                                                                          | Distinction de départ, contexte et lien; opacité réduite uniquement pour un Trigger sans condition; probabilité/minuteur visibles sans suggérer qu’une condition absente garantit l’accès. |
| Contexte et effets               | Ouvrir « Le pacte scellé »; relire lieu, personnages, durée et quatre effets, dont le chemin imbriqué.                                                    | Sélectionner F et faire défiler jusqu’aux effets et à la suite.                                                                                          | Icônes, avatars, propriétaire, cible, opération, valeur et chemin; absence de catégorie d’effet non supportée.                                                                             |
| Texte long et panneau            | Sélectionner une interaction au texte long; essayer 300, 340 et 480 px; maximiser puis restaurer; redimensionner souris/clavier.                          | Sélectionner G aux mêmes largeurs et viewports; faire défiler le contenu, maximiser et restaurer.                                                        | Défilement interne indépendant, pied d’état accessible, pas de panneau coupé, largeur restaurée, interaction clavier de la poignée.                                                        |
| Titre facultatif et commentaires | Comparer un récit linéaire sans titre et une destination sans titre parmi plusieurs choix; ouvrir les commentaires.                                       | Comparer B, G et H; ouvrir le bouton de commentaires sur B.                                                                                              | Édition directe du titre et du texte conservée; « Continuer » pour une transition linéaire; « Libellé à compléter » pour un choix ambigu; accès aux commentaires.                          |

### Captures à réaliser dans la session de comparaison

Nommer les images avec le parcours, le cas, la largeur et le viewport. Exemple : app-current-E-340-1440x900.png et mockup-E-340-1440x900.png.

| Cas                        | Viewports / largeur                                 | Captures                                                         |
| -------------------------- | --------------------------------------------------- | ---------------------------------------------------------------- |
| B — récit/commentaires     | 1280×720 / 340 px                                   | Lecture, édition directe, commentaires ouverts                   |
| E — accès                  | 1440×900 / 340 px                                   | Interaction entrante; inspecteur T-11 ouvert; infobulle au focus |
| U — types de Trigger       | 1440×900 / 340 px                                   | Départ, lié sans condition, lié avec condition, contextuel       |
| F — effets                 | 1920×1080 / 480 px                                  | Contexte, quatre effets et suite                                 |
| G — texte long             | 1280×720 / 300 px; 1920×1080 / maximisé et restauré | Haut/bas du contenu, panneau maximisé/restauré                   |
| H — destination sans titre | 1440×900 / 340 px                                   | Choix ambigu et libellé à compléter                              |

Garder les captures de l’application et de la maquette distinctes. Noter pour chacune le viewport, la largeur, l’interaction, le Trigger ouvert, l’état d’édition, le défilement et l’observation. Ne pas noter une hypothèse comme constat réel.

## Limites

- La stack Compose isolée n’a pas été lancée; cette procédure prépare une future exécution, avec compte, données et volume jetables.
- La comparaison visuelle de l’application actuelle et la prise de ses captures restent à faire dans une session de navigateur avec la stack locale.
- Les interactions d’édition et la sauvegarde de la maquette sont locales à la page; elles ne prouvent ni la persistance, ni la synchronisation, ni les permissions réelles.
- La maquette et l’audit n’éditent aucun composant de production, ne modifient pas Linear et ne fusionnent pas la PR. PAR-11 reste ouvert jusqu’à validation de la maquette.
