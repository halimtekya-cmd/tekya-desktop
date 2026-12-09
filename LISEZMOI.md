# TEKYA DIRECTION 2.1 — consultation (sans mot de passe)

## Google (à faire une fois pour cette version)
1. Apps Script : remplacer tout le fichier `Sync` par google-apps-script/Sync.gs.
2. Vérifier dans api.gs, dans API_FN : `apiPushAll: apiPushAll,` et `apiPullAll: apiPullAll,`.
3. Déployer > Gérer les déploiements > Modifier > Nouvelle version (accepter l'accès à Drive).

## Images et commandes
- Images : dossier Drive « SCHEMA », fichiers nommés par leur numéro (1.png, 35.jpeg…).
- Commandes : installer le nouveau gsync.js dans le programme principal puis « Mettre à jour Google Sheet ».
- Sans Google : ⚙ > Charger, choisir orders.json et/ou schema-lib.json du programme principal.

## Facturation (2.3)
Bouton « Facturation » : logements réalisés = REALISER de l'élément de référence ÷ quantité par logement (arrondi vers le bas) ;
valeur estimée = logements réalisés × valeur du logement du projet. Les montants des factures sont ceux enregistrés dans chaque situation.

## Rapport général de facturation (2.4)
Facturation > « Rapport général de facturation » : synthèse (valeur, facturé, reste, TVA, retenue de garantie, net) + liste des factures par projet + totaux généraux.
Les projets se cochent/décochent (aperçu en direct) ; boutons Imprimer (dialogue Windows) et PDF.

## Tableaux (2.5)
Éléments en colonnes (en haut), blocs en lignes (sur le côté), colonne ETAGE, ligne des dimensions et TOTAL en haut. PDF en bleu TEKYA (portrait ; paysage si beaucoup d'éléments), en-tête répété à chaque page.

## Projet spécial (2.6)
Si le projet est « spécial » (réglages de facturation du programme principal), la valeur = Σ (nombre × prix) de chaque type de logement ; logements réalisés par type = élément de référence ÷ quantité par logement (ou valeur manuelle ✎). Le moteur `app/gen/engine.js` a été régénéré en conséquence.

## Projet spécial dans les rapports (2.7)
Les types de logements (nombre, prix, réalisés) apparaissent dans : Rapport du projet (bloc facturation), Rapport tous projets, Rapport général de facturation, page Facturation du projet.
Les types voyagent avec les réglages de facturation : dans le programme principal, enregistrer les réglages puis « Mettre à jour Google Sheet » (aucun changement de script Google).

## Construire
Dépôt GitHub PRIVÉ obligatoire (main.js contient le lien et la clé de connexion).
Actions > « Build Windows exe » > Artifacts.

## Calculs et rapports
`app/gen/` est repris du programme principal. S'il change, ces fichiers doivent être régénérés.
