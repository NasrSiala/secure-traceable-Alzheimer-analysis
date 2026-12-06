# Checklist de livraison v1.0.0

Cocher chaque élément après vérification sur le commit candidat à la livraison.
Les liens identifient les fichiers disponibles dans la pile backend et les
preuves amont à reprendre pendant l'intégration.

## Les dix livrables du cahier des charges

1. [ ] **Code source du pipeline.** Le graphe et le worker backend sont
   disponibles. Intégrer les agents réels et exécuter le test T3.17 sur cinq
   ECG PTB-XL du fold 10. [Worker](../saam/pipeline/worker.py) ·
   [Test T3.17](../tests/integration/test_pipeline.py)
2. [ ] **Modèle IA entraîné.** La branche IA contient le code d'entraînement
   et les fiches d'évaluation. Vérifier que le fichier de poids de la
   version livrée est disponible, enregistré sur Fabric et actif.
   [Branche IA](https://github.com/NasrSiala/secure-traceable-Alzheimer-analysis/tree/role-i-ai-data-processing/ml)
3. [ ] **Module de validation.** Intégrer l'agent et les règles T3.11,
   vérifier les issues attendues et confirmer que chaque cas garde la
   version de configuration choisie à sa création.
   [Plan T3.11](specs/08-implementation-plan.md#m3--parcours-principal-j-01)
4. [ ] **Configuration Hyperledger Fabric.** Démarrer le réseau de test,
   enrôler les identités et vérifier que la passerelle répond depuis la
   pile intégrée. [Configuration Fabric](../fabric/config/configtx.yaml)
5. [ ] **Chaincode d'enregistrement et de lecture.** Vérifier sur le réseau
   de livraison la soumission d'un artefact et la relecture de son historique
   avec ses reçus. [Chaincode](../chaincode/provenance/src/provenance.ts)
6. [ ] **Stockage hors chaîne sécurisé.** Vérifier le stockage AES-GCM et
   le rejeu d'un cas après restauration de PostgreSQL, Fabric et des volumes.
   [Implémentation](../saam/storage/store.py) ·
   [Tests de stockage](../tests/storage/)
7. [ ] **Fonction de vérification.** Sur un cas de la pile intégrée,
   lancer le vérificateur puis consulter le rapport et son historique par
   l'API. [Vérificateur](../saam/verification/service.py) ·
   [Tests API](../tests/api/test_verifications.py)
8. [ ] **Interface de démonstration.** Intégrer l'interface web et rejouer
   le parcours de démo en HTTPS sur le candidat.
   [Interface](../frontend/) · [Scénario](specs/06-app-flow.md)
9. [ ] **Cas de test d'intégrité valides et invalides.** Les six scénarios
   sont automatisés. Relancer les tests d'intégrité, dont l'absence de données
   identifiantes sur le registre, sur le candidat.
   [Scénarios](../tests/integrity/test_integrity_scenarios.py) ·
   [Test Fabric](../tests/integrity/test_no_phi_onchain.py)
10. [ ] **Rapport final court.** Ajouter le rapport relu, avec les résultats
    backend et les preuves de timing, ressources et co-vérification
    matérielle. [Critères du rapport](specs/01-prd.md#17-communication-et-support)

## Avant de publier le tag

- [ ] Consigner les résultats des critères P0 et des tests d'intégrité.
- [ ] Versionner les rapports de co-vérification identiques en simulation et sur carte.
- [ ] Consigner les deux répétitions T6.3 réussies à 9/9, étape carte comprise.
- [ ] Confirmer que les dix livrables sont présents sur le commit retenu et
  noter le SHA vérifié. Créer le tag `v1.0.0` sur ce commit après T6.3.

[Cahier des charges, §12](../Projet%201.md#12-livrables-attendus) ·
[Critères de lancement, PRD §16](specs/01-prd.md#16-critères-de-lancement-soutenance)
