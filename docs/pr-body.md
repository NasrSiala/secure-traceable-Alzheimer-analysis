## Résumé par tâche

- **T1.6** — chargement et contrôle PTB-XL v1.0.3 à 500 Hz, avec folds et superclasses.
- **T2.10–T2.12** — génération FIR Q1.15 et oracle bit-exact, vecteurs publics du fold 10, préparation signal partagée par ML et pipeline.
- **T3.6–T3.7** — ingestion WFDB/CSV, pseudonymisation et préparation des signaux/rapports qualité.
- **T3.8a–T3.12** — outils d'entraînement/évaluation et artefacts modèle, enregistrement, prédiction, validation multilingue et finalisation explicative.
- **T4.13** — outils hôte de co-vérification et étape de démo; `PsModel` couvre l'absence de carte et le code 2 sans verdict « identique ».
- **T5.4** — banc de charge avec calculs de percentiles et lecture de configuration; aucune mesure de pile réelle revendiquée.
- **T5.9** — scripts de reprise `reanchor`/`requeue` et tests de résilience opt-in.

## Vérifications

- `uv run ruff check .` et `uv run lint-imports` : passent.
- Palier 2 : 209 tests passés, aucun échec, aucune erreur, aucun ignoré.
- Suites ciblées hors harnais : 403 passés, 10 ignorés, 28 désélectionnés.
- `uv run --python 3.11 --group dev pytest tests/api -q` : 200 passés.
- `tsc --noEmit` sur la branche et `origin/main` : code 0, aucune sortie.
- Un premier passage pipeline/API avait 232 tests passés et 2 erreurs d'initialisation TypeScript. Seule la suite API a été relancée ensuite; la suite combinée n'a pas été rejouée.

## Non exécuté / limites

- Tests de `tests/resilience/` nécessitant l'infrastructure Fabric/PostgreSQL/worker, banc complet `scripts/bench.py` sur la pile réelle et co-vérification sur Zybo : non exécutés.
- `scripts/test-l.sh` n'a pas été relancé après ces changements. Le [test du harnais](../tests/scripts/test_test_l.py) a passé isolément (13 tests avec `TEMP/TMP/TMPDIR` configurés), mais une exécution complète antérieure a rencontré des erreurs de sous-processus/timeout; le harnais complet n'est donc pas déclaré validé.
- L'étape matérielle ≤ 15 s et les mesures de performance sur la machine de démo ne sont pas prouvées.

## Points ouverts

- **NFR-21** : le RSB de référence reste à 55,825458 dB, sous la cible de 60 dB. L'expérience ×2 n'est pas adoptée en production et ne clôt pas l'exigence.
- **AC-02.3** : la détection exhaustive des noms propres dans les textes libres n'est pas démontrée.
- **Harnais `test_test_l.py`** : exécution complète à revalider avec un répertoire temporaire Windows accessible.

## À exécuter par la personne qui démarre la pile

Toutes les vérifications ci-dessous sont **à exécuter**; aucune n'est déclarée validée. La procédure complète, y compris le démarrage de la pile, les attentes et le retour des journaux, est dans [docs/HANDOFF-role-I.md](HANDOFF-role-I.md).

- [ ] **À exécuter — tests généraux :** `bash scripts/test-l.sh`, puis `uv run pytest tests/arch tests/pipeline tests/api -q`; tous les tests sélectionnés doivent passer.
- [ ] **À exécuter — registre :** `uv run python scripts/register_model.py --check`; le modèle actif doit avoir un `registered_tx_id`.
- [ ] **À exécuter — poids altérés :** lancer le test d'altération de poids décrit dans le guide; il doit produire « modèle non vérifiable » sans modifier le modèle actif.
- [ ] **À exécuter — pipeline :** avec PTB-XL local, `SAAM_TEST_PIPELINE=1 uv run pytest tests/integration/test_pipeline.py -q`; cinq ECG du fold 10, p95 ≤ 60 s.
- [ ] **À exécuter — charge :** `uv run python scripts/bench.py`; comparer les résultats réels aux budgets DF-01 à DF-05.
- [ ] **À exécuter — résilience :** `uv run pytest tests/resilience -q`, puis interruptions réelles et contrôlées d'un service à la fois sur la pile de démonstration; vérifier les messages, la reprise et l'absence de double ancrage.
- [ ] **À exécuter — Zybo :** `uv run python hw/host/demo_step.py --case CASE-… --artifact prediction --lead II` et `uv run python hw/host/coverify.py --case CASE-… --target board`; avec la carte débranchée, le code doit être 2 et aucun verdict « IDENTIQUE » ne doit apparaître.
