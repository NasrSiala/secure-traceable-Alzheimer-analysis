# Issue GitHub — NFR-21 : décider de la cible RSB du FIR fixe

**Type :** décision technique requise
**Responsable de la décision :** rôle L (matériel)
**État :** ouvert — aucune modification du filtre de production demandée dans cette issue.

## Contexte

NFR-21 demande un rapport signal/bruit (RSB) d'au moins 60 dB entre le FIR à virgule fixe et le même filtre en flottant, sur les cinq enregistrements PTB-XL publics du fold 10. Le filtre de référence utilise 111 coefficients Q1.15 et doit rester bit-exact entre `saam/dsp/prepare.py`, l'oracle logiciel et le RTL. Le résultat actuel est sous la cible.

## Mesures disponibles

- Référence de production, cinq ECG du fold 10 : RSB global **55,825458 dB**.
- Gabarit des coefficients quantifiés : ondulation **0,3793 dB** et atténuation de bande coupée **52,4227 dB**. L'atténuation dépasse le minimum de conception de 40 dB, mais ne satisfait pas à elle seule le critère RSB de NFR-21.
- Expérience isolée d'échelle ×2, mêmes cinq vecteurs : RSB global **61,812804 dB**. Le minimum individuel par dérivation dans ce groupe est **51,373611 dB**.
- Échantillon élargi distinct de 55 ECG : le minimum individuel ECG/dérivation après ×2 est **47,277943 dB** (arrondi à 47,3 dB). Ce minimum ne provient pas des cinq vecteurs officiels; il ne faut pas l'associer au RSB global ×2 de 61,8 dB mesuré sur ces cinq vecteurs.

Ces nombres proviennent des résultats archivés dans [PROGRESS.md](../PROGRESS.md) et des rapports d'expérience FIR ×2. L'expérience ×2 est exploratoire et n'est pas utilisée par le chemin de production.

## Options

1. **Garder le filtre actuel et documenter l'écart.** Préserver la référence logicielle/matérielle, consigner que NFR-21 n'est pas atteint et décider si la cible ou la méthode d'agrégation doit être révisée.
2. **Étudier l'échelle ×2.** Le résultat global sur cinq ECG dépasse 60 dB, mais l'échantillon élargi montre une dérivation à 47,3 dB. Définir d'abord si NFR-21 est vérifié globalement ou par dérivation, puis faire une validation représentative; ne pas présenter le résultat global comme une garantie par dérivation.
3. **Rechercher d'autres coefficients.** Concevoir et mesurer un candidat dans les contraintes du filtre, puis établir une nouvelle référence. Aucun candidat n'est proposé ni mesuré par cette issue.

## Impacts à évaluer avant tout changement

- **[`saam/dsp/prepare.py`](../../saam/dsp/prepare.py) :** toute nouvelle échelle ou tout nouveau jeu de coefficients modifie la préparation bit-exacte et doit rester cohérent avec les artefacts `fir_input`/`fir_stage`.
- **CNN :** si la distribution du signal change, réentraîner et réévaluer le modèle sur la préparation retenue; les métriques du CNN existant ne démontrent pas la compatibilité avec une nouvelle préparation.
- **RTL du rôle L :** synchroniser le contrat d'échelle, d'arrondi, de saturation et les vecteurs de co-vérification, puis reprendre la validation bit à bit.
- **`fir_coef_id` :** un jeu de coefficients différent exige un nouvel identifiant et la mise à jour coordonnée des paquets logiciels/RTL et des manifestes. Si les taps restent inchangés et que seule l'échelle du signal change, décider explicitement comment versionner ce changement de contrat sans réutiliser un identifiant trompeur.

## Recommandation

Conserver la référence de production actuelle jusqu'à la décision du rôle L. Ne pas adopter l'échelle ×2 sur la seule base du RSB global des cinq vecteurs : le résultat du jeu élargi montre une valeur par dérivation inférieure à 60 dB. Comparer les options sur les mêmes vecteurs et selon un critère d'acceptation explicite avant toute modification protégée.

## Décision demandée au rôle L

1. La cible de 60 dB s'applique-t-elle au RSB global, au minimum par dérivation, ou aux deux?
2. Faut-il garder le filtre actuel avec l'écart documenté, autoriser une expérience d'échelle ×2, ou demander une nouvelle conception des coefficients?
3. Si une modification est autorisée, confirmer le contrat d'arrondi/saturation, la portée du `fir_coef_id`, les essais requis sur le CNN et le RTL, et le jeu de vecteurs de référence.
