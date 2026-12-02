# PAR-11 — inspecteur d’interaction

- **État :** conception statique prête pour validation; audit visuel en navigateur non terminé.
- **Date :** 2 décembre 2026.
**Révision applicative examinée :** branche `dev`, commit `a79efeba5c46846a96379edaccec45bf30de982f`.

## Résumé

La lecture du code confirme que plusieurs bases demandées existent déjà : le récit se lit avant son édition Tiptap, les résumés d’effets et les libellés de conditions sont réutilisés entre certaines vues, le panneau Trigger conserve les références typées et l’édition des conditions, les commentaires sont accessibles depuis l’inspecteur, et la largeur du panneau peut être redimensionnée ou maximisée.

Le principal écart de présentation visible dans le code concerne les règles entrantes : l’inspecteur obtient une liste dédupliquée de sources, qui ne relie pas chaque source au Trigger ni à ses groupes. Selon la préférence fournie pour cette phase, la maquette B rend les règles lisibles par défaut et donne accès à l’édition du Trigger en un clic. Le formulaire de la maquette ouvre ensemble les conditions d’un Trigger, conserve sources, groupes, opérateurs et références, puis représente un enregistrement groupé.

La session ne fournit pas de contrôle du navigateur. Je n’ai donc pas démarré le parcours local ni capturé l’interface réelle. Les constats issus du code ne sont pas présentés comme des observations visuelles et l’audit visuel reste à faire. Les deux directions sont consultables dans [la maquette autonome](../mockups/par-11-interaction-inspector.html); elle ne modifie aucune donnée de production.

## Périmètre et preuves

J’ai consulté les consignes et les documents cités dans le brief, puis examiné les sections de l’inspecteur d’interaction, le panneau Trigger, les projections du graphe, les commentaires et la mise en page. Sur `dev`, l’inspecteur d’interaction est composé de plusieurs sections; les sources principales sont [InteractionInspector](../../apps/web/src/components/InteractionInspector.tsx), [InteractionInspectorTitleSection](../../apps/web/src/components/InteractionInspectorTitleSection.tsx), [InteractionInspectorContextSection](../../apps/web/src/components/InteractionInspectorContextSection.tsx), [InteractionInspectorEffectsSection](../../apps/web/src/components/InteractionInspectorEffectsSection.tsx), [TriggerInspector](../../apps/web/src/components/TriggerInspector.tsx), [TriggerInspectorConditionGroups](../../apps/web/src/components/TriggerInspectorConditionGroups.tsx), [TriggerInspectorConditionGroup](../../apps/web/src/components/TriggerInspectorConditionGroup.tsx), [TriggerConditionFields](../../apps/web/src/components/TriggerConditionFields.tsx), [TemporalTriggerConditionFields](../../apps/web/src/components/TemporalTriggerConditionFields.tsx), [InteractionInputs](../../apps/web/src/features/story-editor/inspectors/InteractionInputs.tsx), [le calcul des interactions sources](../../apps/web/src/features/story-editor/inspectors/interactionSources.ts), [InspectorResizeHandle](../../apps/web/src/features/story-editor/inspectors/InspectorResizeHandle.tsx) et [le hook de disposition](../../apps/web/src/features/story-editor/inspectors/useStoryEditorInspectorLayout.ts). J’ai aussi suivi les helpers de libellés de conditions et d’effets jusqu’au graphe et au lecteur/simulateur.

Je distingue deux niveaux de preuve :

- **Confirmé dans le code :** comportement ou structure directement identifiable dans la branche examinée.
- **À vérifier en situation réelle :** lisibilité, découvrabilité, confort et compréhension qui exigent un rendu navigateur ou un test auteur.

Le rendu, le parcours complet, les erreurs réseau et les performances d’une grande Story n’ont pas été observés dans un navigateur. Je n’ai pas démarré la stack locale : aucun `.env` local n’est présent, l’API dépend de PostgreSQL, et le `docker compose` standard réutiliserait le volume persistant `paralleax_postgres-data`. Sans navigateur contrôlable, démarrer uniquement le serveur n’aurait pas permis de fournir les captures demandées. Aucun test applicatif n’a été exécuté pendant cette phase de conception.

## Constat sur l’existant

| Sujet | Confirmé dans le code | À vérifier en navigateur |
| --- | --- | --- |
| Récit et titre | Le titre et le contenu sont lisibles avant édition; le contenu passe par Tiptap. Le comportement actuel permet d’ouvrir l’édition depuis le contenu. | La facilité à découvrir le clic, le maintien de la typographie et le confort d’un long texte à 300, 340, 480 px et en panneau maximisé. |
| Titres facultatifs | Sur `dev`, le titre auteur vide utilise encore un placeholder distinct pour l’interaction de départ et les autres interactions (`interactionTitlePresentation`). La PR #277, toujours ouverte et non fusionnée, propose un hint facultatif générique et une autre représentation des interactions sans titre. | Le libellé et la navigation d’une branche linéaire sans titre, puis d’un choix parmi plusieurs destinations sans titre; comparer au comportement proposé par #277 sans le présenter comme déjà livré. |
| Contexte | Le panneau expose lieu, personnages et durée à travers des contrôles compacts; les valeurs visibles sont en partie portées par des icônes ou avatars dont le nom peut être une infobulle. La zone montre également des contrôles vides. | Si les noms et la signification des contrôles sont compris sans survol et si les champs vides ajoutent du bruit. |
| Accès entrant | `getInteractionSources` déduplique les interactions d’entrée. Cette liste ne conserve pas le regroupement par Trigger ni les groupes de conditions. | Si l’auteur comprend les raisons d’accès sans ouvrir le graphe et le panneau Trigger. |
| Trigger | Le panneau Trigger présente les groupes OR et conditions AND. Un résumé ouvre une condition à la fois; chaque changement de champ met à jour le groupe via le callback de sauvegarde. Le modèle distingue les sources, groupes, conditions, probabilité et minuteur. | Le coût de changements successifs entre l’interaction, le marqueur du graphe et les conditions du Trigger. |
| Effets | Les résumés existants donnent une cible, une opération et une valeur; l’édition détaillée reste séparée. Le modèle prend en charge les effets de statistiques/variables et d’inventaire. | La lecture des chemins d’objets imbriqués et des propriétaires lorsque plusieurs effets sont présents. |
| Choix | L’ajout de choix et le lien vers une interaction existante sont des opérations distinctes. Dans le code examiné, l’accès d’ajout de choix est un bouton « + » dont le nom accessible et l’infobulle sont plus explicites que son rendu visuel. | Si l’auteur trouve l’ajout, distingue création, liaison et édition du Trigger, puis comprend que le libellé visible vient du titre de la destination. |
| Commentaires | Le panneau global de commentaires, les commentaires contextuels et l’action liée au contenu existent. | Leur accès dans les deux organisations, en lecture seule et lorsque l’inspecteur est maximisé. |
| Largeur | Largeur par défaut 340 px, minimum 280 px, redimensionnement à la souris/clavier et maximisation/restauration existent. Sur écran large, l’agrandissement automatique intervient à environ 70 % de la zone d’éditeur. | Le texte long et la répartition graphe/inspecteur aux résolutions 1280×720, 1440×900 et 1920×1080. |

### Réutilisation des représentations

| Représentation | Surfaces actuelles confirmées | Conséquence pour cette proposition |
| --- | --- | --- |
| Libellé de condition | `describeTriggerCondition` (`apps/web/src/triggerConditionPresentation.ts`) est utilisé par `TriggerInspectorConditionGroup`, les résumés de nœuds du graphe (`useStoryEditorNarrativeProjection`), les résumés de disponibilité des choix (`storyPlayerPresentation`/`PlayerChoices`), les diagnostics de texte conditionnel du lecteur et du simulateur (`useStoryPlayerConditionalTextState`) et les vues rich-text conditionnelles (`RichTextNodeViews`). | Réutiliser le helper pour le résumé B. Il résout les références typées et garde un fallback si une référence manque. Son rendu temporel actuel est générique, alors que le modèle contient dates, plages, jours et créneaux; B devra nommer ces valeurs à partir du modèle existant pour rester lisible. Ne pas reconstruire les libellés à partir du texte libre. |
| Édition de condition | `TriggerConditionFields` et `AddConditionControl` sont utilisés dans `TriggerInspectorConditionGroup`; ils manipulent le modèle typé, les groupes et les callbacks de sauvegarde du Trigger. Une seule condition peut être ouverte à la fois et les champs sauvegardent au changement. | Garder l’édition dans l’inspecteur du Trigger. La maquette propose une vue groupée pour explorer plusieurs changements successifs et un enregistrement; ce contrat est une hypothèse et ne doit pas être repris sans confirmer sauvegarde, historique et synchronisation. |
| Résumé d’effet | `getInteractionEffectSummaries` (`features/story/interactionEffectSummaries.ts`) sert les sections d’effets de l’inspecteur et `InteractionEffectsSummary`, rendu par `PlayerInteractionBody` en Simulation. | Réutiliser cette présentation et ses cibles référencées entre inspecteur et Simulation. Je n’ai pas trouvé d’usage de ce résumé dans le graphe ni dans la vue Reader; ne pas en ajouter sans besoin produit validé. |
| Évaluation | Le moteur dans `packages/shared/src/triggers/evaluation.ts` détermine disponibilité et échecs. Le lecteur/simulateur l’utilise pour expliquer l’état courant et les choix disponibles. | Garder l’évaluation visuellement distincte des règles écrites; un libellé de condition partagé ne signifie pas que l’état simulé est un champ éditable. |

Cette vérification s’arrête aux composants et helpers déjà présents dans la révision `dev` indiquée plus haut. Aucun composant de production n’est modifié et aucune proposition n’anticipe PAR-28.

### Corrections déjà en cours

- **PAR-7 / Lot A :** PAR-7 est indiqué comme terminé. La PR [#275](https://github.com/jcarly/paralleax/pull/275) (confirmation de suppression d’une Story) et la PR [#277](https://github.com/jcarly/paralleax/pull/277) (interactions sans titre généré) sont encore ouvertes, non fusionnées, et ciblent `dev`. Elles ne sont pas incluses dans la révision `dev` examinée ici.
- Le troisième sujet du Lot A concerne la découvrabilité des choix. Je n’ai pas trouvé de PR ou de ticket séparé qui en confirme l’achèvement. Dans le code de `dev`, l’action d’ajout reste visuellement compacte et mérite le test navigateur demandé.
- **PAR-8 :** le ticket de vérification des parcours critiques en navigateur reste distinct de PAR-11. Il doit couvrir notamment création, graphe, Tiptap, conditions/effets, lecteur/simulation et sauvegarde/rechargement.

La maquette suit la proposition du Lot A sur les titres : aucun titre artificiel n’est persisté. Pour une transition linéaire sans titre, elle montre « Continuer » comme hypothèse d’affichage; une destination sans titre parmi plusieurs choix affiche « Libellé à compléter » et une référence courte. La PR #277 étant encore ouverte, comparer ces conventions avec son rendu avant de les considérer comme le comportement attendu.

Le modèle n’a pas d’effet autonome de relation ni d’effet générique de modification d’un personnage. `characterIds` décrit les personnages présents; les changements de statistiques d’un personnage et d’inventaire restent les effets disponibles montrés par la maquette.

## Directions proposées

La maquette présente les deux directions avec les mêmes cas A–H afin que la comparaison porte sur la structure et les gestes, pas seulement la palette.

| Critère | A — évolution minimale | B — compréhension d’abord |
| --- | --- | --- |
| Organisation | Conserve l’ordre courant : récit, contexte, accès, effets, suite. Les sections vides restent discrètes. | Organise autour de « ce que raconte cette interaction », « quand elle est accessible », « ce qu’elle modifie », puis « que peut faire le lecteur ensuite ? ». |
| Édition fréquente | Le titre et le texte s’ouvrent directement au clic; contexte et résumés d’effets gardent une action dédiée. | Des actions « Modifier » explicites rendent l’intention visible; les valeurs restent en lecture par défaut. |
| Accès | Sources visibles; groupes de conditions repliés. | Chaque Trigger a sa propre carte; les sources alternatives sont marquées « OU », les groupes restent distincts et les conditions d’un groupe sont marquées « ET ». Un bouton mène à l’édition de ce Trigger. |
| Lisibilité | Plus compacte et familière; l’auteur doit ouvrir les règles pour en connaître le détail. | Donne davantage de contexte sans quitter l’interaction; occupe plus de hauteur sur les cas complexes. |
| Cohérence et risque | Adaptation moindre de la structure actuelle. | Ajoute une projection lisible des règles Trigger dans l’inspecteur d’interaction; le bouton ouvre les conditions éditables dans l’inspecteur de Trigger. Réutiliser le helper de libellé et ne pas dupliquer la logique d’évaluation. |
| Accessibilité | Le clic direct est rapide mais doit être découvert et annoncé clairement au clavier/lecteur d’écran. | Les actions nommées sont plus explicites; les cartes, groupes, contrôles de largeur et commentaires doivent garder un ordre clavier net. |
| Coût estimé | Faible à moyen : présentation et divulgation progressive. | Moyen : hiérarchie, résumés par Trigger et vérification de densité/réponse. |

### Recommandation

La direction B suit la préférence donnée pour la validation : règles lisibles par défaut et accès immédiat à leur édition. La maquette montre un passage en un clic depuis la carte du Trigger, puis l’ensemble de ses conditions dans la même vue. Elle propose une seule action d’enregistrement après des modifications successives. Ces gestes décrivent une hypothèse d’interface; le navigateur doit confirmer la densité, et l’implémentation devra conserver le contrat de sauvegarde existant.

Garde-fous de cette proposition :

1. Une carte par Trigger réel. Ne pas fusionner plusieurs Triggers qui mènent à la même interaction.
2. Afficher les sources, les groupes et leurs opérateurs dans l’inspecteur d’interaction. Le bouton ouvre le Trigger dans l’inspecteur de Trigger; toute modification reste attachée au Trigger.
3. Séparer visuellement les règles d’auteur de leur évaluation dans le simulateur. La simulation ne réécrit pas les règles.
4. Conserver les identifiants de sources et de références typées, l’ordre des groupes, les opérateurs, les références de variables ou d’objets et les propriétés secondaires. Une modification groupée doit produire un seul état d’annulation cohérent.

Cette direction répond directement à la question « pourquoi cette interaction peut-elle être accessible ? ». La préférence actuelle tranche la présentation par défaut; la comparaison navigateur doit encore vérifier que l’accès direct depuis chaque carte reste compréhensible et ne brouille pas les invariants de source/Trigger.

Réutiliser `InteractionLabel`, `InteractionEffectsSummary` et `describeTriggerCondition` là où leurs représentations servent déjà. `InteractionContext` est partagé par le graphe et `PlayerScene`; il peut être réutilisé si ces surfaces doivent afficher le même contexte. Ne pas ajouter un éditeur commun sans usage confirmé; un résumé d’accès éventuel doit garder son lien vers le Trigger propriétaire et ne pas imposer le même éditeur au graphe, à l’inspecteur, au lecteur et à la simulation.

## Cas et interactions de la maquette

La maquette est un fichier HTML autonome avec CSS et JavaScript intégrés, sans bibliothèque ni dépendance externe. Le sélecteur permet de passer entre A et B, les huit données synthétiques, plusieurs largeurs, édition/lecture seule, les statuts enregistré/en cours/erreur, les commentaires et un état de simulation distinct.

| Cas | Contenu représenté |
| --- | --- |
| A | Interaction sans titre, texte, contexte ni effet; Trigger de départ. |
| B | Court récit linéaire, transition unique, commentaires. |
| C | Lieu, personnages et durée renseignés. |
| D | Plusieurs choix conditionnels vers des destinations distinctes; un Trigger a deux conditions AND, un second groupe OR et des références typées. Le bouton B ouvre l’édition de toutes ces lignes en un clic. |
| E | Deux Triggers entrants, plusieurs sources alternatives, groupes OR/AND distincts et évaluations de simulation différentes; les identifiants de sources et de références restent attachés aux règles. |
| F | Effets de personnage et d’histoire, variable sur chemin d’objet imbriqué, gain d’objet. Aucun effet de relation n’est inventé. |
| G | Récit long avec transition linéaire sans titre. |
| H | Référence d’effet invalide et choix sans titre parmi plusieurs destinations. |

Gestes montrés : lecture puis édition du texte/titre, édition du contexte, ajout d’une condition depuis le Trigger, édition groupée de plusieurs conditions successives avec un seul enregistrement dans B, ajout d’un effet et d’un choix, navigation vers une interaction liée, accès aux propriétés secondaires, annulation via le contrôle d’historique, lecture seule, commentaires, erreur et réessai, états de sauvegarde, simulation, redimensionnement souris/clavier et maximisation/restauration.

La cible de support `U` fournit aux cas G et H une destination sans titre cohérente, reliée à deux Triggers distincts. Elle permet d’observer le libellé de continuation et l’avertissement de choix sans inventer un titre.

Les champs éditables et statuts de sauvegarde sont des démonstrations locales. La maquette ne reproduit ni la persistance, ni la synchronisation, ni les permissions ou l’historique réels; ces mécanismes doivent être conservés à l’implémentation.

### Préparer une stack de test entièrement isolée

Cette procédure est écrite pour une future session Bash avec Docker Compose. Elle n’a pas été exécutée dans cette session. Elle crée un worktree source propre, un projet Compose avec nom unique, un volume PostgreSQL et un volume `node-modules` jetables, puis publie les trois services sur des ports différents. Le compose standard du dépôt ne doit pas être lancé pour ce test.

Prérequis : Bash, Git et Docker Compose disponibles; exécuter depuis la racine d’un clone local de Paralleax. Garder le même terminal ouvert jusqu’au nettoyage pour conserver les variables et fonctions ci-dessous.

```bash
set -eu

PAR11_REPO="$(pwd)"
PAR11_PROJECT="par11-$(date -u +%Y%m%d%H%M%S)-$$"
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
git -C "$PAR11_REPO" worktree add --detach "$PAR11_SOURCE" HEAD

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
docker_local volume ls --filter "label=com.docker.compose.project=$PAR11_PROJECT"
git -C "$PAR11_REPO" worktree remove "$PAR11_SOURCE"
rm -rf "$PAR11_TMP"
```

La première commande supprime les conteneurs, le réseau et les volumes de ce seul projet. Vérifier que la liste des volumes est vide avant de retirer le worktree temporaire. Ne pas remplacer ces commandes par `docker compose down` sans les mêmes options et le même projet; ne pas lancer `docker volume prune` ou `docker system prune`.

### Jeu de données synthétique reproductible

Dans la Story `PAR-11 · Le Fil d’obsidienne`, créer les interactions et entités via l’interface de test. L’application générera ses propres identifiants; utiliser les noms ci-dessous pour retrouver chaque cas.

| Entité | Valeurs à créer |
| --- | --- |
| Personnages | Mira, Jonas, Élise, Néra. |
| Lieux | Cour intérieure, Galerie nord, Observatoire, Crypte, Bibliothèque, Loge de garde. |
| Objets | Sceau de cire, Clé d’obsidienne, Fragment d’obsidienne. |
| Statistiques | Mira · Autorité = 2, Mira · Perspicacité = 3, Mira · Confiance = 0, variable d’histoire « Jours avant l’éclipse » = 4, variable d’objet « Charges » = 1. |
| Date de départ | 14 novembre 2026 à 08:00; reprendre la date dans T-12. |
| Interactions | « Le courrier brûlé », « La cour intérieure », « La gardienne hésite », « La porte sans serrure », « Le pacte scellé », « Le journal derrière la pierre », « Sortie de service », « Sans titre · cible ». Ajouter également « L’escalier noyé » et « Le quai aux lanternes » comme sources de T-11 et T-12. |
| Contexte | « La cour intérieure » : lieu Cour intérieure, Mira/Jonas/Élise, 12 min. « La porte sans serrure » : Observatoire, Mira, 2 min. « Le pacte scellé » : Crypte, Mira/Jonas, 7 min. « Le journal derrière la pierre » : Bibliothèque, Mira/Jonas, 28 min. |
| Récit long | Reprendre le texte du cas G dans la maquette pour comparer les retours à la ligne et le défilement. |

Relier les interactions par des choix synthétiques : Courrier brûlé → Cour intérieure; Cour intérieure → Gardienne hésite et Porte sans serrure; Escalier noyé → Porte sans serrure; Quai aux lanternes → Porte sans serrure; Gardienne hésite → Pacte scellé, Sortie de service et Courrier brûlé; Porte sans serrure → Pacte scellé; Pacte scellé → Journal derrière la pierre → Sans titre · cible; Sortie de service → Cour intérieure et Sans titre · cible. Utiliser un Trigger distinct pour T-04, T-11, T-12 et les autres paires source/destination.

Configurer les règles sans modifier le modèle : T-04, source Cour intérieure; groupe 1 = Autorité de Mira ≥ 3 **ET** Sceau de cire possédé; groupe 2 = Élise présente. T-11, sources Cour intérieure **OU** Escalier noyé; groupe 1 = Perspicacité de Mira ≥ 4 **ET** Clé d’obsidienne possédée; groupe 2 = lieu courant Observatoire. T-12, source Quai aux lanternes; date autorisée 2026-11-14; probabilité 72 %. Garder les Triggers distincts. Pour les effets de « Le pacte scellé », ajouter +2 Confiance de Mira, −1 Jours avant l’éclipse, une modification de Charges dans un objet imbriqué et l’obtention d’un Fragment d’obsidienne. Les conditions d’objet du modèle portent sur la possession du lecteur; ne pas les associer artificiellement à un personnage.

La configuration des conditions suit les opérateurs et références disponibles dans la Story; les libellés visuels restent résolus depuis les identifiants. Si un contrôle de l’interface ne permet pas de créer une donnée dans le navigateur, noter l’écart et ne pas contourner les validations par une écriture SQL.

### Scénarios de comparaison navigateur

Pour chaque scénario, comparer d’abord l’inspecteur actuel dans la stack locale, puis les directions A et B de la maquette autonome. Garder la même Story, la même résolution, la même largeur de panneau et le même état de sauvegarde. Les scénarios ci-dessous sont préparés, pas exécutés.

| Scénario | Parcours dans l’application actuelle | Maquette A | Maquette B | À relever |
| --- | --- | --- | --- | --- |
| Accès avec alternatives | Sélectionner « La porte sans serrure », relever ses sources, choisir chaque Trigger T-11/T-12 sur le graphe et ouvrir ses règles. | Sélectionner E; les groupes sont repliés; ouvrir le Trigger, puis choisir une condition pour l’éditer. | Sélectionner E; lire deux cartes Trigger et leurs sources/groupes; « Modifier les règles » ouvre directement les lignes de T-11. | Compréhension de la source associée à chaque règle, nombre de gestes, clarté ET/OU et distinction entre les deux Triggers. |
| Modifications successives | Dans T-04, modifier Autorité, puis le sceau, puis Élise; noter l’ouverture et le retour à l’édition de chaque condition et chaque sauvegarde. | Sélectionner D; ouvrir le Trigger; éditer et enregistrer chaque condition une par une. | Sélectionner D; depuis la carte T-04, ouvrir en un clic; modifier la référence ou valeur d’Autorité, puis l’opérateur/référence du sceau et la présence d’Élise sans quitter la vue; enregistrer une fois. | Clics, changements de contexte, temps perçu, conservation du groupe 1 AND, groupe 2 OR, de l’ordre et des identifiants de référence. Capturer avant/après enregistrement et annulation. |
| État auteur et simulation | Comparer les règles écrites à l’explication de disponibilité dans Simulation; utiliser les valeurs de départ Mira Autorité 2 / Perspicacité 3. | Activer « Voir l’état de simulation » après avoir ouvert les groupes. | Lire l’évaluation de T-11/T-12 séparée des règles, puis masquer l’état de simulation. | Aucun texte d’évaluation n’est pris pour une condition à éditer; source non atteinte et règle valide restent distinguées. |
| Effets et contexte | Ouvrir « Le pacte scellé », relire le contexte et les quatre effets; ouvrir une édition puis revenir au résumé. | Sélectionner F à 480 px. | Sélectionner F à 480 px. | Noms propriétaire/cible/opération/valeur et chemin imbriqué; densité et défilement. Vérifier l’absence de catégories non prises en charge. |
| Texte et titre facultatifs | Comparer B, G, A et H avec commentaire ouvert; essayer le titre vide, la transition unique et plusieurs choix vers une destination sans titre. | Rejouer les cas B/G/A/H. | Rejouer les mêmes cas et chemins. | Conservation de la règle de titre facultatif, libellé « Continuer », avertissement d’ambiguïté, mise en page en lecture/édition. |
| Largeur et erreurs | Tester 300/340/480 px et maximiser/restaurer. Pour une erreur locale, arrêter uniquement le service API de ce projet avec `compose stop api`, faire un changement synthétique, puis rétablir avec `compose start api`. | Utiliser les sélecteurs de largeur, état, sauvegarde et commentaires. | Refaire aux mêmes dimensions et états. | Débordement, défilement, ordre clavier, nom accessible du redimensionnement, lisibilité du statut. |

Pour le scénario « Modifications successives », l’objectif spécifique de B est de changer plusieurs valeurs dans plusieurs conditions d’un même Trigger sans revenir à l’inspecteur entre elles, tout en conservant la structure. C’est une proposition de maquette. La sauvegarde groupée et l’annulation montrées par le HTML sont simulées et ne décrivent pas le contrat actuel de persistance.

Le cas H avec une référence d’effet brisée est un état statique de la maquette. Ne pas altérer la base par SQL pour le reproduire; comparer dans l’application le titre facultatif et le choix sans titre. Pour l’erreur de sauvegarde, utiliser uniquement l’arrêt temporaire du service API de cette stack jetable, puis le redémarrer.

### Captures à réaliser

Aucune capture de l’application actuelle n’a été prise dans cette session. Dans la session avec navigateur, régler la fenêtre (viewport CSS) aux dimensions ci-dessous et nommer les captures avec le préfixe `app-current`, `mockup-A` ou `mockup-B`; inclure cas, largeur et dimensions, par exemple `mockup-B-D-340-1440x900.png`.

| Cas | Viewport / panneau | États à capturer |
| --- | --- | --- |
| B — récit linéaire | 1280×720 / 340 px | Lecture, édition Tiptap, commentaires visibles. |
| C — contexte | 1440×900 / 300 et 480 px | Valeurs renseignées puis contexte vide. |
| D/E — règles | 1440×900 / 340 px | Vue par défaut; édition une condition à la fois (A/actuel); vue groupée B; simulation distincte. |
| F — effets | 1920×1080 / 480 px | Quatre effets, chemin imbriqué, édition ouverte. |
| G — texte long | 1280×720 puis 1920×1080 / maximisé et restauré | Lecture, édition et commentaires. |
| A/H — vides et erreurs | 1440×900 / 300 puis 340 px | Titre/contenu absents, choix sans titre et états de sauvegarde. |

Noter pour chaque image : parcours app ou maquette, A/B, résolution, largeur, interaction sélectionnée, état d’édition/simulation, résultat observé et question à valider. Ne pas annoter une hypothèse comme constat réel.

## Décisions à valider après comparaison

1. Confirmer dans le navigateur la densité du résumé par Trigger, la lisibilité ET/OU et l’accès en un clic à l’édition demandés pour B.
2. Choisir le geste pour titre et récit entre clic direct (A) et action nommée visible (B); garder si nécessaire un geste adapté à chaque champ.
3. Valider « Continuer » pour une transition linéaire sans titre et la référence courte avec avertissement pour un choix sans titre parmi plusieurs.
4. Valider l’ordre et la densité de B avec plusieurs Triggers, un grand nombre d’effets et un récit long.
5. Confirmer quelles propriétés secondaires (probabilité, minuteur) restent repliées et comment l’état de simulation se place sans ressembler à une règle d’auteur.
6. Vérifier si les actions créer, relier, modifier un Trigger et modifier un libellé doivent apparaître dans un même menu ou à proximité de la liste des chemins.

## Mise à jour proposée pour PAR-11

Le ticket Linear **PAR-11** porte encore l’ancien titre « Prototyper un inspecteur lisible et une écriture linéaire fluide » et couvre un périmètre plus large : écriture linéaire, notes de production/lore, presets et autres explorations. La tâche 11 de `docs/roadmap.md` et `docs/roadmap-history.md` décrit désormais la conception d’un inspecteur avant l’alpha, avec validation de maquette. Ce brief demande explicitement de traiter les sujets historiques hors périmètre sans les effacer.

**Titre proposé :** `Concevoir et valider l’inspecteur d’interaction avant l’alpha`

**Description proposée :**

> Auditer l’inspecteur actuel dans l’application, produire et comparer deux directions HTML/CSS autonomes, couvrir les cas A–H et les états de lecture/édition/commentaire/sauvegarde/erreur, puis faire valider la direction et les décisions d’accès avant toute modification des composants de production. L’implémentation sera planifiée en PR après validation de l’auteur. Préserver les invariants Interaction/Trigger, Tiptap, commentaires, permissions, sauvegarde, historique, synchronisation, traductions et performances.
>
> Hors périmètre de cette livraison : éditeur d’écriture linéaire complet, éditeur scripté, nouvelles fonctions de lore/notes de production, presets, PAR-27, PAR-28, refonte du graphe et refonte du modèle Trigger. Conserver ces demandes historiques dans le ticket comme éléments différés, ou les déplacer vers une tâche de découverte séparée après validation du propriétaire; ne pas les supprimer silencieusement. Garder les régressions Tiptap dans PAR-10 et la vérification des parcours navigateur dans PAR-8.

Cette proposition n’a pas été appliquée à Linear.

## Découpage proposé après validation

1. **PR 1 — Résumés lisibles.** Adapter la présentation du contexte, des effets et des destinations à partir des sections/helpers existants; inclure une action d’ajout de choix lisible. Aucun changement de modèle/API.
2. **PR 2 — Structure et divulgation progressive.** Mettre en place la direction validée, les états vides/lecture seule, les gestes d’édition appropriés par champ et les accès clavier. Préserver le comportement Tiptap et les commentaires.
3. **PR 3 — Résumé d’accès et accès direct à l’édition (si validé).** Présenter les Triggers distinctement, leurs sources alternatives et leurs groupes OR/AND; relier au Trigger d’origine. Donner accès en un clic à l’inspecteur de ce Trigger. La maquette B explore des modifications groupées; toute évolution de sauvegarde, historique ou synchronisation reste conditionnée à la validation du contrat technique.
4. **PR 4 — Réponse et finition.** Vérifier les largeurs, maximisation/restauration, textes longs, erreurs de référence/sauvegarde, traductions FR/EN/IT, permissions, synchronisation et performances sur grande Story.

## Critères d’acceptation et tests de non-régression prévus

Ces critères sont un plan; ils n’ont pas été exécutés pendant cette phase.

- Les cas A–H restent compréhensibles avec titre facultatif; aucun titre artificiel n’est persisté. Une branche linéaire sans titre et plusieurs destinations sans titre restent distinguables selon la convention validée.
- Les valeurs de lieu, personnages et durée renseignées sont lisibles sans ouvrir un formulaire; les propriétés absentes ne créent pas une pile de champs vides. Ajouter/modifier le contexte demeure possible.
- Chaque Trigger garde ses sources alternatives distinctes; les groupes restent OR entre eux et AND à l’intérieur. Plusieurs Triggers vers une destination restent plusieurs règles, et toute route d’édition mène au Trigger dans le graphe.
- La direction B ouvre l’édition du Trigger depuis sa carte en un clic et montre toutes les conditions ensemble; une série de modifications laisse intacts les sources, identifiants référencés, groupes, opérateurs et ordre, puis suit le contrat de sauvegarde validé.
- La simulation expose une évaluation séparée des règles d’auteur; aucune action de présentation ne modifie l’état simulé ou le modèle de règle.
- Les résumés d’effets nomment propriétaire, cible, opération, valeur et chemins d’objets imbriqués. Aucun effet de relation ou catégorie non supportée n’est ajouté.
- La création d’une interaction, la liaison d’une interaction existante, l’édition d’un Trigger et le changement de titre/libellé de destination sont quatre opérations claires. Une destination reste unique dans les listes dédupliquées.
- Le contenu Tiptap conserve sa typographie en lecture et édition; texte long, curseur, annulation et commentaires restent fonctionnels.
- Le panneau reste utilisable à 280/300/340/480 px, en maximisé puis restauré, et aux vues desktop 1280×720, 1440×900, 1920×1080. Le curseur clavier annonce largeur min/max/valeur et prend en charge flèches, Home et End.
- Les états enregistré, en cours, erreur et réessai n’annoncent pas une sauvegarde réussie avant confirmation serveur. Undo/redo reste l’historique global existant.
- Les commentaires globaux et contextuels sont accessibles dans les deux directions, en lecture seule et avec un texte long.
- Les libellés sont localisés en français, anglais et italien; les contrôles sont utilisables au clavier et leur nom accessible reflète leur action.
- Aucun nouveau fetch de Story, aucune régression de permissions, synchronisation ou performance n’est introduit.

**Suites à couvrir à l’implémentation :** tests existants d’`InteractionInspector`, `TriggerInspector`, du modèle d’inspecteur Story, de l’historique et des commentaires; tests lecteur/simulation pour les résumés partagés; parcours E2E navigateur sur création/liaison, Tiptap, conditions, effets, sauvegarde/rechargement/erreur et captures aux dimensions ci-dessus.

## Limites de ce livrable

- L’audit visuel demandé et ses captures de l’existant restent à faire faute d’accès au navigateur dans cette session.
- Les conclusions de densité, compréhension et découvrabilité restent des hypothèses jusqu’à l’observation des parcours et à une validation auteur.
- Aucun composant de production ni ticket Linear n’est modifié. La PR de livrables vers `dev` reste un brouillon; l’audit navigateur et ses captures restent à faire. Le seul livrable visuel est la maquette statique consultable.
