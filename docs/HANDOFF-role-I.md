# Passation — rôle I

Guide de démarrage et de vérification pour la personne qui reprend la pile sans le membre I. Toutes les vérifications ci-dessous restent **à exécuter** : ce document ne constitue pas une preuve qu'elles ont été faites.

## Prérequis

- Docker Desktop démarré, en mode conteneurs Linux.
- Git Bash, `uv`, Python 3.11 et Node.js 20.
- PTB-XL v1.0.3 disponible localement, sans être ajouté au dépôt. Le dossier doit contenir `ptbxl_database.csv` et `records500/`; renseigner `PTBXL_ROOT` avec son chemin absolu.
- Pour les étapes matérielles : Zybo Z7-10, bitstream et application PS préparés, câble série, `SAAM_ZYBO_PORT` et export de vecteurs d'un cas terminé.
- Le premier démarrage crée des secrets locaux avec [`scripts/prepare-stack.py`](../scripts/prepare-stack.py). Ne pas partager `.env`, wallet Fabric, jetons, `ARTIFACT_KEY` ni données de cas.

## Démarrer la pile

Depuis la racine du dépôt, initialiser les dépendances :

```powershell
uv sync --locked
```

Commandes de démarrage du [README](../README.md), pour un réseau Fabric neuf et vide :

```powershell
uv run --locked python scripts/prepare-stack.py
bash fabric/network.sh start
bash fabric/enroll-identities.sh
docker compose up -d --build --wait --wait-timeout 180
curl.exe --insecure --fail https://localhost/api/v1/health
```

Résultat attendu : `/api/v1/health` répond HTTP 200 avec `status: "ok"`. Pour un réseau déjà présent, commencer par `bash fabric/network.sh status`. La commande `start` peut reconstruire les ressources du réseau Fabric si elles ne sont pas saines : ne pas la lancer sur un réseau dont les données doivent être conservées sans avoir vérifié son état.

## Checklist ordonnée

Pour chaque ligne, ajouter dans [PROGRESS.md](../PROGRESS.md) la date, le commit, la commande exacte, le code de sortie, les comptes de tests ou mesures observés, et le chemin des journaux pertinents. Ne jamais inscrire une ligne comme validée avant d'avoir exécuté et vérifié la commande.

- [ ] **À exécuter — tests généraux.** Commandes, dans l'ordre :
  ```bash
  bash scripts/test-l.sh
  uv run pytest tests/arch tests/pipeline tests/api -q
  ```
  Attendu : code 0 et tous les tests sélectionnés passent. Consigner séparément les résultats des deux commandes et toute erreur de harnais Windows dans `PROGRESS.md`.

- [ ] **À exécuter — modèle actif.** Commande : `uv run python scripts/register_model.py --check`. Attendu : le modèle actif est retrouvé et possède un `registered_tx_id` non vide. Consigner le résultat sans copier de poids ni de secret dans `PROGRESS.md`.

- [ ] **À exécuter — poids altérés.** Commande :
  `uv run pytest tests/agents/test_prediction.py::test_registration_is_idempotent_and_modified_weights_are_rejected -m fabric -q`.
  Attendu : le test modifie uniquement un fichier temporaire et constate le rejet avec le message « modèle non vérifiable »; le modèle actif n'est pas altéré. Consigner le code de sortie et le résultat dans `PROGRESS.md`.

- [ ] **À exécuter — pipeline réel.** Définir d'abord `PTBXL_ROOT` vers le dataset local, puis lancer :
  ```bash
  export PTBXL_ROOT=/chemin/local/ptb-xl/1.0.3
  SAAM_TEST_PIPELINE=1 uv run pytest tests/integration/test_pipeline.py -q
  ```
  Attendu : cinq ECG du fold 10 sont traités et le p95 est inférieur ou égal à 60 s. Consigner les durées, le p95, les comptes et les erreurs dans `PROGRESS.md`.

- [ ] **À exécuter — charge.** Commande : `uv run python scripts/bench.py`. Attendu : le rapport JSON expose les mesures et leur comparaison aux budgets DF-01 à DF-05; noter les valeurs observées et toute cible non tenue, sans fabriquer de métrique, dans `PROGRESS.md`.

- [ ] **À exécuter — résilience.** Commande : `uv run pytest tests/resilience -q`. Attendu : messages App Flow conformes, reprise après rétablissement et aucun double ancrage. La suite actuelle vérifie surtout la logique de reprise avec des fixtures; elle ne provoque pas à elle seule de vraies coupures des conteneurs. Pour les pannes réelles, utiliser une pile de démonstration isolée, un service à la fois, et vérifier la dégradation avant de le redémarrer :
  1. Passerelle : `docker compose stop ledger-gateway`; pendant l'arrêt, `curl.exe --insecure --include https://localhost/api/v1/health` doit montrer HTTP 503 et `status: "degraded"`. Puis `docker compose start ledger-gateway` et répéter la sonde jusqu'au retour HTTP 200.
  2. PostgreSQL : répéter la même séquence avec `docker compose stop postgres` / `docker compose start postgres`; la sonde doit signaler `postgres` indisponible, puis revenir à HTTP 200.
  3. Worker : `docker compose stop worker`; vérifier `worker` dégradé et soumettre un seul cas de test depuis l'interface. Exécuter `docker compose start worker`; attendre la reprise du job et la fin du cas.
  4. Orderer : `docker stop saam-medtrace-orderer`; pendant l'arrêt, soumettre un cas de test et vérifier l'erreur d'ancrage attendue (la sonde de santé peut rester à 200, car les lectures Fabric peuvent encore répondre). Restaurer avec `docker start saam-medtrace-orderer`; pour un cas en `erreur_ancrage`, exécuter `uv run python scripts/reanchor.py --case CASE-…`, puis vérifier sa fin et l'absence de double ancrage.
  Attendu : chaque panne produit le message prévu, le service revient sain, les jobs reprennent et les ancrages restent uniques. Vérifier `docker compose ps` et `bash fabric/network.sh status`; consigner chaque panne, observation, reprise et journal dans `PROGRESS.md`. Ne pas utiliser `fabric/network.sh stop` pour ces essais : il supprime les ressources du réseau de démonstration.

- [ ] **À exécuter — Zybo.** Sur un cas terminé dont les vecteurs ont été exportés :
  ```bash
  uv run python hw/host/demo_step.py --case CASE-… --artifact prediction --lead II
  uv run python hw/host/coverify.py --case CASE-… --target board
  ```
  Attendu avec la carte : mêmes empreintes/FIR, rapport dans `hw/reports/`, et étape 9 en 15 s ou moins. Carte débranchée : code 2 et aucun verdict « IDENTIQUE ». Consigner codes, durée, résultat et chemin du rapport dans `PROGRESS.md`.

## Points connus

- Deux tests échouaient déjà sur `main` : `test_detail_p95_under_300ms_with_five_concurrent_readers` (sensible à la charge) et `test_board_flag_runs_no_board_tests_and_does_not_open_a_device` (timeout du sous-processus de suite). Ne pas les modifier ni les masquer; séparer clairement les résultats de base et ceux de la passation.
- Le harnais [test_test_l.py](../tests/scripts/test_test_l.py) est fragile sous Windows lorsque ses sous-processus choisissent un répertoire temporaire non accessible. Pour son diagnostic isolé, créer un répertoire temporaire local accessible et définir `TEMP`, `TMP` et `TMPDIR` avant d'exécuter le test; ne pas désactiver le test.
- **NFR-21 reste ouvert** : RSB global de référence 55,825 dB, inférieur à la cible de 60 dB. Ne pas modifier les coefficients ou le contrat arithmétique sans décision du responsable matériel.
- **AC-02.3 reste ouvert** : la détection exhaustive des noms propres dans les textes libres n'est pas démontrée.

## En cas d'échec

1. Relever le commit (`git rev-parse HEAD`), la commande complète, le répertoire courant, les versions Docker/uv/Python/Node, le code de sortie et les comptes de tests.
2. Pour la pile SAAM, joindre les sorties ciblées de `docker compose ps` et `docker compose logs --no-color --timestamps --tail=300 api worker ledger-gateway postgres frontend`. Pour Fabric, joindre les journaux ciblés, par exemple `docker logs --tail 300 saam-medtrace-orderer` ou `docker logs --tail 300 saam-medtrace-peer0-org1`. Pour la carte, joindre le rapport `.md`/`.json` produit sous [`hw/reports/`](../hw/reports/).
3. Ajouter le résumé et les chemins des journaux dans `PROGRESS.md`, puis transmettre à Nasr et au membre I les commandes, sorties pertinentes et rapports expurgés.

Ne jamais transmettre de secret, wallet, jeton, clé, dataset PTB-XL complet, poids privés, contenu médical ou identifiant de cas réel. N'envoyer que des journaux expurgés et des rapports sans échantillons.
