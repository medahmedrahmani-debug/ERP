# ERP BTP — Instructions projet (Antigravity.md)

> Source de vérité du projet. Claude Code lit ce fichier à chaque session.
> En cas de conflit, ces règles priment sur une demande ponctuelle ambiguë.

## 1. Contexte

- ERP de gestion pour une société de **BTP** (bâtiment), **mono-société**, Tunisie.
- Devise **TND**. Interface **français**, sens **LTR**.
- Stack imposé : **React + Vite + Tailwind CSS + Supabase** (PostgreSQL + Auth + Storage), en **TypeScript**.
- Objectif V1 : fiable et simple à exploiter. **Pas de sur-ingénierie.**

## 2. Règles d'or (NON négociables)

- **Le schéma de base de données est FIGÉ.** `docs/schema.sql` (47 tables validées) est l'unique source de vérité des tables, colonnes et relations. Tu ne crées, ne renommes, ne supprimes et ne modifies **aucune** table ni colonne.
- **N'invente aucune logique métier** absente de `docs/schema.sql` ou de `docs/cahier-de-cadrage.md`.
- **En cas de doute, d'ambiguïté ou d'information manquante : ARRÊTE-TOI et pose la question.** Ne devine pas, ne « complète » pas de ta propre initiative.
- **Ne touche jamais à `docs/`** (références en lecture seule) ni aux fichiers SQL / migrations **sans approbation explicite**.
- Avance **par petites étapes** : un écran / un module à la fois. **Propose un plan avant d'éditer**, puis attends la validation.
- Ne **jamais** désactiver la RLS ni contourner une policy de sécurité. Ne **jamais** mettre la clé `service_role` dans le code front.
- **N'ajoute aucune dépendance npm sans demander d'abord.**

## 3. Architecture & conventions

- Arborescence : `src/lib/supabase.ts` (client), `src/features/<module>/` (un dossier par module métier), `src/components/` (UI réutilisable), `src/hooks/`, `src/types/` (types générés Supabase).
- Utilise les **types générés** depuis le schéma Supabase. Pas de `any`.
- Accès données via le client Supabase avec la **clé anon** ; la sécurité repose sur la RLS et la session de l'utilisateur connecté.
- UI : **Tailwind uniquement**, composants simples et accessibles, libellés en **français**, format **TND** et dates locales.
- Nommage : composants `PascalCase`, hooks `useXxx`, fichiers en `kebab-case`.

## 4. Règles métier à respecter (cohérence avec la base)

Ces comportements sont **garantis par la base** (triggers / RLS). L'app les **respecte** et ne les réimplémente pas :

- **`financial_transactions` = lecture seule.** Jamais d'INSERT / UPDATE dessus. La trésorerie ne bouge que via les tables de paiement et la RPC `create_financial_adjustment()`.
- **Coût ≠ trésorerie.** Seules les dépenses `direct_expense` / `manual_entry` payées sortent de la caisse. Les dépenses dérivées (réception, sortie de stock) sont créées **automatiquement** par la base en `brouillon` — l'app **ne les crée pas**.
- **Pointage = présence uniquement.** Aucune dépense générée. Le salaire devient une dépense au **paiement employé** (`employee_payments`).
- **Numérotation des documents** : toujours via la RPC `next_document_number()`, dans la **même transaction** que la création. Jamais de numéro généré côté client.
- **Totaux des documents** (HT / TVA / TTC) : calculés par la base. L'app les **affiche**, ne les recalcule pas pour les écrire.
- **Utilisateurs & rôles** : création via **Edge Function `service_role`** (un client ne peut pas écrire dans `auth.users`). Un utilisateur standard ne peut pas changer son `role_id` (bloqué par la base) ; l'UI ne doit pas le proposer.
- **Storage** : fichiers dans les buckets validés (`documents-commerciaux`, `justificatifs-depenses`, `documents-tiers`, `documents-equipements`, `logos-societe`), reliés à `company_id`, `uploaded_by`, `source_table`, `source_id`, `document_type`.

## 5. Workflow attendu

- Démarre chaque tâche en **mode plan** : liste les fichiers que tu vas créer / modifier et pourquoi, puis attends « ok ».
- Après modification : lance `npm run build` et `npm run lint` (+ tests s'ils existent) ; corrige **avant** de dire que c'est terminé.
- Commits Git petits et atomiques, messages en français : `feat:`, `fix:`, `refactor:`… Pas de `git push --force`.
- Aucune commande destructive (`rm -rf`, reset de base) : propose-la et laisse-moi décider.

## 6. Commandes

- Dév : `npm run dev`
- Build : `npm run build`
- Lint : `npm run lint`
- Types Supabase : `npm run gen:types`
- Tests : `npm run test` (si configuré)

## 7. Limites de la V1

- Pas d'inscription publique : **login Supabase Auth uniquement**.
- **Mono-société** : si une évolution multi-société est demandée, **arrête-toi et demande** avant de toucher aux rôles ou à l'intégrité des données.
