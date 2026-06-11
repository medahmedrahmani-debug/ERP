# ERP BTP — Guide de construction (prompts par module)

Ce document sert à **piloter Claude Code étape par étape**. Donnez **un seul bloc « Prompt à coller » à la fois**, en **mode plan**, validez le plan, puis laissez construire. Ne passez au module suivant qu'une fois le précédent testé.

> Référence figée : `docs/schema.sql` (47 tables) et `docs/cahier-de-cadrage.md`. **Aucune** table/colonne ne doit être créée ou modifiée. Les comportements financiers sont garantis par la base (triggers/RLS) ; l'app les **utilise**, ne les recopie pas. Tout le reste est rappelé dans `Antigravity.md`.

## Conventions transverses (rappel)

- Stack : React + Vite + TypeScript + Tailwind + Supabase (clé **anon** côté front, sécurité par RLS).
- UI française, LTR, devise TND. Types générés depuis Supabase, pas de `any`.
- `financial_transactions` = **lecture seule**. Numéros de documents = RPC `next_document_number()`. Totaux documents = calculés par la base.
- Création d'utilisateurs = **Edge Function `service_role`**.

---

## Phase 0 — Initialisation du projet

**Objectif :** squelette technique, connexion Supabase, schéma appliqué, authentification et layout.

**Prompt à coller :**
> En mode plan. Initialise le projet : Vite + React + TypeScript + Tailwind. Crée `src/lib/supabase.ts` (client Supabase avec clé anon depuis les variables d'environnement `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`). Mets en place la structure `src/features/`, `src/components/`, `src/hooks/`, `src/types/`. Ajoute un script `gen:types` pour générer les types Supabase dans `src/types/database.ts`. Crée le layout de base (barre latérale des 14 modules + en-tête) et une page de connexion Supabase Auth (pas d'inscription publique). Ne crée aucune table : le schéma `docs/schema.sql` est déjà appliqué côté Supabase. Propose le plan avant d'éditer.

---

## Phase 1 — Core (socle)

### Module 1 — Connexion / Login
- **Tables :** companies, profiles, roles, permissions, role_permissions, user_permissions, audit_logs.
- **Liaisons clés :** companies.id → profiles.company_id ; roles.id → profiles.role_id ; roles.id → role_permissions.role_id ; permissions.id → role_permissions.permission_id ; profiles.id → user_permissions.user_id ; profiles.id → audit_logs.user_id.
- **Règles :** login Supabase Auth uniquement ; premier Admin créé manuellement (service_role) ; un contexte société/profil est résolu à la connexion ; gestion actif/inactif.
- **Prompt :**
> En mode plan. Construis l'authentification : page de login, récupération du profil de l'utilisateur connecté (table profiles via RLS), contexte React (société, rôle, permissions effectives = role_permissions + user_permissions), garde de routes selon les permissions, déconnexion. N'autorise pas l'inscription publique. Respecte Antigravity.md.

### Module 4 — Tiers & Partenaires
- **Tables :** tiers, tier_types, tier_type_links, tier_contacts, tier_documents.
- **Liaisons clés :** companies.id → tiers.company_id ; tiers.id → tier_type_links.tier_id ; tier_types.id → tier_type_links.tier_type_id ; tiers.id → tier_contacts.tier_id ; tiers.id → tier_documents.tier_id.
- **Règles :** un tiers peut avoir plusieurs types ; page unique (clients, fournisseurs, sous-traitants, banques, administrations…) ; documents dans le bucket `documents-tiers`.
- **Prompt :**
> En mode plan. Construis le module Tiers & Partenaires : liste filtrable par type, fiche tiers (champs : raison sociale, types multiples, téléphone, email, adresse, matricule fiscal, contact, spécialité, notes, actif/inactif), contacts et documents (upload bucket documents-tiers). CRUD via Supabase. Respecte Antigravity.md.

---

## Phase 2 — Bases métier

### Module 3 — Projets
- **Tables :** projects, project_phases, project_progress_logs.
- **Liaisons clés :** companies.id → projects.company_id ; tiers.id → projects.client_tier_id ; profiles.id → projects.responsible_user_id ; projects.id → project_phases.project_id ; projects.id → project_progress_logs.project_id ; project_phases.id → project_progress_logs.phase_id.
- **Règles :** code projet unique ; statuts (Brouillon → … → Clôturé/Annulé) ; chaque projet a un dashboard + des phases ; avancement calculé depuis les phases, correction manuelle possible.
- **Prompt :**
> En mode plan. Construis le module Projets : liste, création/édition (code unique, client, localisation, type, budget, dates, responsable, statut), gestion des phases, dashboard projet (budget vs dépenses, avancement). Avancement dérivé des phases avec correction manuelle. Respecte Antigravity.md.

### Module 10 — RH / Personnel
- **Tables :** employees, employee_project_assignments, employee_payments.
- **Liaisons clés :** companies.id → employees.company_id ; employees.id → employee_project_assignments.employee_id ; projects.id → employee_project_assignments.project_id ; employees.id → employee_payments.employee_id.
- **Règles :** types de salaire (journalier, mensuel, horaire) ; affectations multi-projets ; le paiement employé est séparé du pointage.
- **Prompt :**
> En mode plan. Construis le module RH : liste des employés/ouvriers, fiche (type de salaire, taux), affectations aux projets/phases. N'inclus PAS encore les paiements (module Paiements). Respecte Antigravity.md.

### Module 12 — Équipements (base)
- **Tables :** equipment, equipment_assignments, equipment_usage_logs, equipment_documents, equipment_maintenance, equipment_payments.
- **Liaisons clés :** companies.id → equipment.company_id ; equipment.id → equipment_assignments/_usage_logs/_documents/_maintenance/_payments.
- **Règles :** maintenance intégrée (pas de page séparée) ; statuts (Disponible, Affecté, En maintenance…) ; documents dans `documents-equipements`.
- **Prompt :**
> En mode plan. Construis le module Équipements : liste, fiche (véhicule/engin/matériel, statut), affectations projet/phase, journaux d'usage, maintenance et documents (bucket documents-equipements). Les paiements équipements seront traités dans le module Paiements. Respecte Antigravity.md.

### Module 9a — Stock (base : emplacements & articles)
- **Tables :** stock_locations, stock_items (mouvements en Phase 3).
- **Liaisons clés :** companies.id → stock_locations.company_id ; companies.id → stock_items.company_id.
- **Règles :** stock principal par défaut ; possibilité d'ajouter d'autres stocks ; alerte si quantité ≤ minimale.
- **Prompt :**
> En mode plan. Construis la base Stock : gestion des emplacements (stock principal + autres) et des articles (nom, unité, quantité minimale). Pas encore les mouvements. Respecte Antigravity.md.

---

## Phase 3 — Opérations chantier

### Module 11 — Pointage
- **Tables :** attendance, attendance_items.
- **Liaisons clés :** companies.id → attendance.company_id ; projects.id → attendance.project_id ; project_phases.id → attendance.phase_id ; attendance.id → attendance_items.attendance_id ; employees.id → attendance_items.employee_id.
- **Règles :** **suivi de présence uniquement** ; lié à Projet + Phase ; présent/absent, demi-journée, heures ; **ne génère AUCUNE dépense** (le salaire devient une dépense au paiement employé). Ne pas afficher de coût/dépense sur cette page.
- **Prompt :**
> En mode plan. Construis le module Pointage : saisie journalière par projet/phase (employé, présent/absent, demi-journée, heures, remarque, validation). C'est du suivi de présence pur : n'affiche ni coût ni dépense, et ne crée aucune dépense. Respecte Antigravity.md.

### Module 7 — Dépenses
- **Tables :** expense_categories, expenses (+ refs : projects, project_phases, equipment, tiers, financial_accounts, profiles).
- **Liaisons clés :** companies.id → expenses.company_id ; projects.id → expenses.project_id (nullable) ; project_phases.id → expenses.phase_id (nullable) ; expense_categories.id → expenses.category_id ; profiles.id → expenses.chef_chantier_validated_by / director_validated_by.
- **Règles :** 3 niveaux (projet+phase / projet seul / entreprise) ; phase impossible sans projet ; validation Chef Chantier puis Directeur + justificatif (bucket `justificatifs-depenses`) ; **coût ≠ trésorerie** : seules `direct_expense` / `manual_entry` payées sortent de la caisse ; les dépenses dérivées (réception, sortie de stock) sont créées **par la base** — ne pas les créer côté app.
- **Prompt :**
> En mode plan. Construis le module Dépenses : saisie d'une dépense directe (catégorie, projet/phase optionnels, montant, justificatif obligatoire avant validation), workflow de validation Chef Chantier puis Directeur, liste/filtre. Affiche aussi les dépenses dérivées (réception, stock) en lecture, sans les créer côté app. Respecte la séparation coût/trésorerie de Antigravity.md.

### Module 8 — Achats
- **Tables :** purchase_requests, purchase_request_items, commercial_documents, commercial_document_items, purchase_receptions, purchase_reception_items, supplier_payments, expenses.
- **Liaisons clés :** purchase_requests.id → purchase_request_items ; purchase_requests.id → commercial_documents.source_purchase_request_id ; commercial_documents.id → purchase_receptions.bon_commande_id ; purchase_receptions.id → purchase_reception_items ; purchase_receptions.id → expenses.source_id (source_type = purchase_reception).
- **Règles :** workflow demande → validation Directeur 1 → B. Commande (Service Achat) → validation Directeur 2 → envoi → réception ; **la réception confirmée crée automatiquement une dépense réelle (brouillon) côté base** ; la phase est optionnelle sur une réception.
- **Prompt :**
> En mode plan. Construis le module Achats suivant le workflow validé (demande d'achat, double validation Directeur, bon de commande par le Service Achat, réception). À la confirmation de réception, n'écris PAS de dépense côté app : la base la génère. Affiche la dépense réelle générée. Respecte Antigravity.md.

### Module 9b — Stock (mouvements)
- **Tables :** stock_movements (+ stock_locations, stock_items).
- **Liaisons clés :** stock_locations.id → stock_movements.stock_location_id ; stock_items.id → stock_movements.stock_item_id ; projects.id → stock_movements.project_id (nullable) ; stock_movements.id → expenses.source_id (source_type = stock_movement).
- **Règles :** entrées/sorties/transferts ; sortie vers Projet/Phase ; quantité actuelle via la vue `v_stock_balances` ; **une sortie affectée à un projet crée automatiquement une dépense côté base**.
- **Prompt :**
> En mode plan. Construis les mouvements de stock : entrée, sortie (vers projet/phase), transfert. Affiche les soldes via la vue v_stock_balances et les alertes de stock faible. Ne crée pas de dépense côté app pour les sorties projet (la base s'en charge). Respecte Antigravity.md.

---

## Phase 4 — Finance

### Module 5 — Documents Commerciaux
- **Tables :** commercial_documents, commercial_document_items, client_payments, supplier_payments.
- **Liaisons clés :** projects/tiers → commercial_documents ; commercial_documents.id → commercial_document_items ; commercial_documents.id → client_payments/supplier_payments.commercial_document_id.
- **Règles :** Devis / B. Commande / Facture ; statuts séparés (document/paiement/réception) ; **numéro via RPC `next_document_number()`** (même transaction que la création) ; **totaux HT/TVA/TTC calculés par la base** (afficher, ne pas recalculer) ; pas de statut « payé partiellement ».
- **Prompt :**
> En mode plan. Construis les Documents Commerciaux (devis, bon de commande, facture) avec lignes d'articles. Génère le numéro officiel via la RPC next_document_number() au moment de la création (jamais côté client). N'affiche que les totaux fournis par la base ; ne les recalcule pas pour les écrire. Respecte Antigravity.md.

### Module 6 — Paiements
- **Tables :** financial_accounts, financial_transactions, internal_transfers, client_payments, supplier_payments, subcontractor_contracts, subcontractor_payments, employee_payments, fixed_charges, fixed_charge_payments, equipment_payments, tax_payments.
- **Liaisons clés :** chaque table de paiement → financial_transactions.source_id (avec son source_type) ; financial_accounts.id → internal_transfers.from/to_account_id.
- **Règles :** chaque paiement crée une `financial_transaction` **par trigger** — l'app insère seulement dans la table de paiement ; `financial_transactions` est **lecture seule** ; paiement partiel = vraie ligne ; transfert interne = 2 transactions équilibrées ; régularisations via la RPC `create_financial_adjustment()`.
- **Prompt :**
> En mode plan. Construis le module Paiements (clients, fournisseurs, sous-traitants, employés, charges fixes, taxes, équipements, transferts internes). L'app écrit uniquement dans les tables de paiement ; ne touche jamais financial_transactions (lecture seule). Utilise create_financial_adjustment() pour les régularisations. Affiche le solde des comptes (jamais modifié à la main). Respecte Antigravity.md.

---

## Phase 5 — Administration, Rapports & Dashboard

### Module 13 — Administration
- **Tables :** companies, profiles, roles, permissions, role_permissions, user_permissions, audit_logs, document_counters.
- **Règles :** paramètres société (logo bucket `logos-societe`, matricule, infos PDF, numérotation) ; gestion utilisateurs **via Edge Function service_role** ; un utilisateur standard ne peut pas changer son rôle (bloqué par la base) ; rôles système protégés.
- **Prompt :**
> En mode plan. Construis l'Administration : paramètres société, gestion des utilisateurs (création via Edge Function service_role), affectation des rôles et permissions manuelles, paramètres PDF/numérotation. L'UI ne doit pas proposer à un utilisateur de changer son propre rôle. Respecte Antigravity.md.

### Module 14 — Rapports
- **Tables :** lecture seule (SELECT/vues), dont `v_stock_balances` ; pas de table de rapport dédiée.
- **Règles :** tableaux + filtres + export PDF/Excel ; rapports Projets, Dépenses, Achats, Paiements, Stock, Pointage, Équipements, Global.
- **Prompt :**
> En mode plan. Construis les Rapports : tableaux filtrables (période, projet, phase, tiers, employé, équipement, catégorie) basés sur des requêtes/vues en lecture seule, avec export PDF/Excel. Respecte Antigravity.md.

### Module 2 — Dashboard (en dernier, car il agrège tout)
- **Tables :** lecture seule (financial_accounts, financial_transactions, commercial_documents, projects, expenses, purchase_requests, stock, equipment…).
- **Règles :** solde financier (solde initial + entrées - sorties), factures, projets en cours, budget vs dépenses, achats en attente, alertes, dernières dépenses.
- **Prompt :**
> En mode plan. Construis le Dashboard : indicateurs en lecture seule (solde financier, factures clients, projets en cours, budget vs dépenses, achats en attente, alertes stock, dernières dépenses). Aucune écriture. Respecte Antigravity.md.

---

## Storage — buckets à utiliser
`documents-commerciaux`, `justificatifs-depenses`, `documents-tiers`, `documents-equipements`, `logos-societe`. Chaque fichier relié à `company_id`, `uploaded_by`, `source_table`, `source_id`, `document_type`, avec les policies d'isolation par société.

## Rappel d'ordre
Phase 0 (init) → Phase 1 (Login, Tiers) → Phase 2 (Projets, RH, Équipements, Stock base) → Phase 3 (Pointage, Dépenses, Achats, Mouvements stock) → Phase 4 (Documents, Paiements) → Phase 5 (Administration, Rapports, Dashboard).
