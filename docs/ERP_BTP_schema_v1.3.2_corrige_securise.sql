-- ERP BTP V1 — Supabase PostgreSQL schema reference
-- Version: 1.3.2-corrige-homogene
-- Cible : société UNIQUE (mono-société). Pour du multi-société/SaaS, voir les notes
--         "MULTI-SOCIÉTÉ" (rôles globaux, intégrité inter-société) dans le cahier de cadrage.
-- Scope : 47 tables validées + moteur financier + corrections d'homogénéité v1.3.
--
-- Corrections v1.3 (par rapport à v1.2) :
--   [1] expenses.source_type aligné sur le cahier de cadrage :
--       purchase_reception | attendance | direct_expense | equipment_usage | manual_entry | stock_movement
--   [2] Séparation stricte COÛT vs TRÉSORERIE : une dépense ne crée un mouvement financier
--       QUE pour les saisies directes (direct_expense, manual_entry). Les coûts dérivés
--       (réception, sortie de stock, usage équipement) sont des dépenses réelles
--       SANS sortie de caisse — la trésorerie ne bouge que via les tables de paiement.
--   [3] financial_transactions = LECTURE SEULE pour les utilisateurs. Écriture uniquement
--       via les déclencheurs (paiements, transferts, dépenses) et la fonction d'ajustement
--       public.create_financial_adjustment().
--   [4] Numérotation des documents : table document_counters + fonction next_document_number()
--       (séquentielle, sans trou, par société/type/année — exigence fiscale TND).
--   [5] Totaux des documents commerciaux recalculés par déclencheur (ligne -> total HT,
--       en-tête -> sous-total/TVA/TTC) pour garantir la cohérence comptable.
--   [6] Automatisations "dépense réelle" (brouillon) : réception confirmée et sortie de stock
--       projet -> création/màj idempotente d'une dépense en brouillon (pointage exclu, voir [12]).
--   [7] initial_balance d'un compte devient immuable après création.
--   [8] Rôles système protégés (renommage/suppression interdits).
--   [9] GRANT explicites pour le rôle "authenticated" (évite les "permission denied" Supabase).
--   [10] SÉCURITÉ — anti-élévation de privilèges : un utilisateur non-administrateur ne peut
--        PAS modifier role_id, company_id, auth_user_id ni is_active sur un profil (y compris
--        le sien). Ces colonnes ne changent que via un administrateur (administration.manage_users)
--        ou une Edge Function service_role. Corrige une faille où un utilisateur pouvait se
--        promouvoir Admin/Directeur en éditant sa propre ligne via l'API.
--   [11] purchase_receptions.phase_id devient optionnel (le projet reste obligatoire) afin
--        d'autoriser une réception "projet sans phase" (dépense projet générale).
--
-- Notes :
--   1. À exécuter dans le SQL Editor de Supabase.
--   2. La création de la première société / du premier Admin reste une opération de setup
--      (clé service_role), car un client ne peut pas créer une ligne dans auth.users.
--      La création des utilisateurs suivants doit passer par une Edge Function (service_role)
--      qui crée le compte Auth puis insère le profil.
--   3. Aucune donnée métier de démonstration n'est insérée.

BEGIN;

-- =========================================================
-- PHASE 0 — EXTENSIONS
-- =========================================================
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- =========================================================
-- PHASE 1 — CORE AUTH, SECURITY, FINANCE BASE, TIERS
-- =========================================================

-- 1. companies
CREATE TABLE IF NOT EXISTS public.companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  matricule_fiscal TEXT,
  phone TEXT,
  email TEXT,
  address TEXT,
  logo_url TEXT,
  default_currency TEXT NOT NULL DEFAULT 'TND' CHECK (default_currency = 'TND'),
  pdf_header TEXT,
  pdf_footer TEXT,
  document_numbering JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. roles (created before profiles because profiles.role_id references it)
CREATE TABLE IF NOT EXISTS public.roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  is_system_role BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT roles_name_company_unique UNIQUE (company_id, name)
);
CREATE UNIQUE INDEX IF NOT EXISTS roles_global_name_unique ON public.roles(name) WHERE company_id IS NULL;

-- 2. profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  role_id UUID REFERENCES public.roles(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. permissions
CREATE TABLE IF NOT EXISTS public.permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  module TEXT NOT NULL,
  action TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. role_permissions
CREATE TABLE IF NOT EXISTS public.role_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role_id UUID NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
  permission_id UUID NOT NULL REFERENCES public.permissions(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT role_permissions_unique UNIQUE (role_id, permission_id)
);

-- 6. user_permissions
CREATE TABLE IF NOT EXISTS public.user_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  permission_id UUID NOT NULL REFERENCES public.permissions(id) ON DELETE CASCADE,
  is_allowed BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT user_permissions_unique UNIQUE (user_id, permission_id)
);

-- 7. audit_logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  table_name TEXT NOT NULL,
  record_id UUID,
  action TEXT NOT NULL CHECK (action IN ('INSERT','UPDATE','DELETE')),
  old_data JSONB,
  new_data JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Helper functions can be created now because core tables exist.
CREATE OR REPLACE FUNCTION public.get_current_profile_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id
  FROM public.profiles p
  WHERE p.auth_user_id = auth.uid()
    AND p.is_active = TRUE
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.get_current_company_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.company_id
  FROM public.profiles p
  WHERE p.auth_user_id = auth.uid()
    AND p.is_active = TRUE
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.get_current_role_name()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT r.name
  FROM public.profiles p
  JOIN public.roles r ON r.id = p.role_id
  WHERE p.auth_user_id = auth.uid()
    AND p.is_active = TRUE
  LIMIT 1;
$$;


-- Safe UUID parser for Storage path policies.
-- Returns NULL instead of throwing an error when the first folder is not a valid UUID.
CREATE OR REPLACE FUNCTION public.safe_uuid(value TEXT)
RETURNS UUID
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  RETURN value::uuid;
EXCEPTION WHEN others THEN
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_admin_or_director()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.get_current_role_name() IN ('Admin','Directeur'), FALSE);
$$;

CREATE OR REPLACE FUNCTION public.user_has_permission(permission_code TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH me AS (
    SELECT p.id AS profile_id, p.role_id
    FROM public.profiles p
    WHERE p.auth_user_id = auth.uid()
      AND p.is_active = TRUE
    LIMIT 1
  ), perm AS (
    SELECT id FROM public.permissions WHERE code = permission_code LIMIT 1
  ), explicit_deny AS (
    SELECT 1
    FROM public.user_permissions up
    JOIN me ON me.profile_id = up.user_id
    JOIN perm ON perm.id = up.permission_id
    WHERE up.is_allowed = FALSE
    LIMIT 1
  ), explicit_allow AS (
    SELECT 1
    FROM public.user_permissions up
    JOIN me ON me.profile_id = up.user_id
    JOIN perm ON perm.id = up.permission_id
    WHERE up.is_allowed = TRUE
    LIMIT 1
  ), role_allow AS (
    SELECT 1
    FROM public.role_permissions rp
    JOIN me ON me.role_id = rp.role_id
    JOIN perm ON perm.id = rp.permission_id
    LIMIT 1
  )
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM explicit_deny) THEN FALSE
    WHEN EXISTS (SELECT 1 FROM explicit_allow) THEN TRUE
    WHEN EXISTS (SELECT 1 FROM role_allow) THEN TRUE
    ELSE FALSE
  END;
$$;

-- Updated_at trigger function.
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 8. financial_accounts
CREATE TABLE IF NOT EXISTS public.financial_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  account_name TEXT NOT NULL,
  account_type TEXT NOT NULL CHECK (account_type IN ('banque','caisse_principale','caisse_chantier','autre')),
  initial_balance NUMERIC(15,3) NOT NULL DEFAULT 0,
  current_balance NUMERIC(15,3) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'TND' CHECK (currency = 'TND'),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT financial_accounts_name_company_unique UNIQUE (company_id, account_name)
);

-- On account creation, the operational balance starts from initial_balance.
-- Further changes are maintained by financial transaction triggers.
CREATE OR REPLACE FUNCTION public.set_financial_account_initial_current_balance()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.current_balance := NEW.initial_balance;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_financial_accounts_initial_balance ON public.financial_accounts;
CREATE TRIGGER trg_financial_accounts_initial_balance
BEFORE INSERT ON public.financial_accounts
FOR EACH ROW EXECUTE FUNCTION public.set_financial_account_initial_current_balance();


-- Protect current_balance from direct manual updates, and freeze initial_balance.
-- Only financial transaction triggers are allowed to change current_balance.
CREATE OR REPLACE FUNCTION public.protect_financial_account_current_balance()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.current_balance IS DISTINCT FROM OLD.current_balance
     AND COALESCE(current_setting('app.allow_balance_update', true), 'false') <> 'true' THEN
    RAISE EXCEPTION 'Direct update of financial_accounts.current_balance is forbidden. Use financial_transactions instead.';
  END IF;
  IF NEW.initial_balance IS DISTINCT FROM OLD.initial_balance THEN
    RAISE EXCEPTION 'financial_accounts.initial_balance is immutable after creation.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_financial_accounts_protect_balance ON public.financial_accounts;
CREATE TRIGGER trg_financial_accounts_protect_balance
BEFORE UPDATE ON public.financial_accounts
FOR EACH ROW EXECUTE FUNCTION public.protect_financial_account_current_balance();

-- 9. financial_transactions
CREATE TABLE IF NOT EXISTS public.financial_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  financial_account_id UUID NOT NULL REFERENCES public.financial_accounts(id) ON DELETE RESTRICT,
  transaction_type TEXT NOT NULL CHECK (transaction_type IN ('credit','debit')),
  amount NUMERIC(15,3) NOT NULL CHECK (amount > 0),
  transaction_date DATE NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN (
    'client_payment','supplier_payment','subcontractor_payment','employee_payment',
    'fixed_charge_payment','equipment_payment','tax_payment','expense',
    'internal_transfer','adjustment'
  )),
  source_id UUID,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT financial_transactions_adjustment_rule CHECK (
    (source_type = 'adjustment' AND source_id IS NULL AND notes IS NOT NULL AND created_by IS NOT NULL)
    OR
    (source_type <> 'adjustment' AND source_id IS NOT NULL)
  )
);

-- 10. internal_transfers
CREATE TABLE IF NOT EXISTS public.internal_transfers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  from_account_id UUID NOT NULL REFERENCES public.financial_accounts(id) ON DELETE RESTRICT,
  to_account_id UUID NOT NULL REFERENCES public.financial_accounts(id) ON DELETE RESTRICT,
  amount NUMERIC(15,3) NOT NULL CHECK (amount > 0),
  transfer_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL DEFAULT 'confirme' CHECK (status IN ('brouillon','confirme','annule')),
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT internal_transfers_different_accounts CHECK (from_account_id <> to_account_id)
);

-- 11. tiers
CREATE TABLE IF NOT EXISTS public.tiers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  address TEXT,
  tax_number TEXT,
  main_contact_name TEXT,
  specialty TEXT,
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 12. tier_types
CREATE TABLE IF NOT EXISTS public.tier_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 13. tier_type_links
CREATE TABLE IF NOT EXISTS public.tier_type_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  tier_id UUID NOT NULL REFERENCES public.tiers(id) ON DELETE CASCADE,
  tier_type_id UUID NOT NULL REFERENCES public.tier_types(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT tier_type_links_unique UNIQUE (tier_id, tier_type_id)
);

-- 14. tier_contacts
CREATE TABLE IF NOT EXISTS public.tier_contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  tier_id UUID NOT NULL REFERENCES public.tiers(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  position TEXT,
  phone TEXT,
  email TEXT,
  notes TEXT,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 15. tier_documents
CREATE TABLE IF NOT EXISTS public.tier_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  tier_id UUID NOT NULL REFERENCES public.tiers(id) ON DELETE CASCADE,
  document_name TEXT NOT NULL,
  document_url TEXT NOT NULL,
  document_type TEXT,
  uploaded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =========================================================
-- PHASE 2 — PROJETS / BASE CHANTIER / RH BASE / EQUIPMENT BASE / STOCK BASE
-- =========================================================

-- 16. projects
CREATE TABLE IF NOT EXISTS public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  client_tier_id UUID REFERENCES public.tiers(id) ON DELETE SET NULL,
  location TEXT,
  project_type TEXT,
  budget_planned NUMERIC(15,3) NOT NULL DEFAULT 0,
  start_date DATE,
  planned_end_date DATE,
  duration_days INTEGER CHECK (duration_days IS NULL OR duration_days >= 0),
  progress_auto NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (progress_auto BETWEEN 0 AND 100),
  progress_manual NUMERIC(5,2) CHECK (progress_manual IS NULL OR progress_manual BETWEEN 0 AND 100),
  progress_final NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (progress_final BETWEEN 0 AND 100),
  status TEXT NOT NULL DEFAULT 'brouillon' CHECK (status IN ('brouillon','en_preparation','en_cours','en_pause','termine','cloture','annule')),
  responsible_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  description TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT projects_code_company_unique UNIQUE (company_id, code)
);

-- 17. project_phases
CREATE TABLE IF NOT EXISTS public.project_phases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  budget_planned NUMERIC(15,3) NOT NULL DEFAULT 0,
  start_date DATE,
  planned_end_date DATE,
  progress_percent NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (progress_percent BETWEEN 0 AND 100),
  status TEXT NOT NULL DEFAULT 'brouillon' CHECK (status IN ('brouillon','en_preparation','en_cours','en_pause','termine','cloture','annule')),
  observation TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 18. project_progress_logs
CREATE TABLE IF NOT EXISTS public.project_progress_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  phase_id UUID REFERENCES public.project_phases(id) ON DELETE CASCADE,
  old_progress NUMERIC(5,2),
  new_progress NUMERIC(5,2) NOT NULL CHECK (new_progress BETWEEN 0 AND 100),
  note TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 39. employees
CREATE TABLE IF NOT EXISTS public.employees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  phone TEXT,
  cin TEXT,
  job_title TEXT,
  employee_type TEXT NOT NULL DEFAULT 'ouvrier' CHECK (employee_type IN ('ouvrier','employe_bureau','chef_chantier','chauffeur','conducteur_engin','autre')),
  payment_type TEXT NOT NULL DEFAULT 'journalier' CHECK (payment_type IN ('journalier','mensuel','horaire')),
  daily_rate NUMERIC(15,3),
  monthly_salary NUMERIC(15,3),
  hourly_rate NUMERIC(15,3),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 40. employee_project_assignments
CREATE TABLE IF NOT EXISTS public.employee_project_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  phase_id UUID REFERENCES public.project_phases(id) ON DELETE SET NULL,
  start_date DATE,
  end_date DATE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT employee_project_assignments_phase_requires_project CHECK (phase_id IS NULL OR project_id IS NOT NULL)
);

-- 43. equipment
CREATE TABLE IF NOT EXISTS public.equipment (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  equipment_type TEXT NOT NULL CHECK (equipment_type IN ('vehicule','engin','materiel_chantier','outil','autre')),
  ownership_type TEXT NOT NULL DEFAULT 'propriete' CHECK (ownership_type IN ('propriete','location','leasing','sous_traite')),
  registration_number TEXT,
  current_km NUMERIC(15,3),
  current_engine_hours NUMERIC(15,3),
  status TEXT NOT NULL DEFAULT 'disponible' CHECK (status IN ('disponible','affecte_projet','en_maintenance','en_panne','hors_service','vendu')),
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 44. equipment_assignments
CREATE TABLE IF NOT EXISTS public.equipment_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  equipment_id UUID NOT NULL REFERENCES public.equipment(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  phase_id UUID REFERENCES public.project_phases(id) ON DELETE SET NULL,
  start_date DATE,
  end_date DATE,
  assigned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT equipment_assignments_phase_requires_project CHECK (phase_id IS NULL OR project_id IS NOT NULL)
);

-- 36. stock_locations
CREATE TABLE IF NOT EXISTS public.stock_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'principal' CHECK (type IN ('principal','chantier','secondaire','autre')),
  location TEXT,
  is_main BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT stock_locations_name_company_unique UNIQUE (company_id, name)
);

-- 37. stock_items
CREATE TABLE IF NOT EXISTS public.stock_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT,
  unit TEXT NOT NULL,
  min_quantity NUMERIC(15,3) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT stock_items_name_company_unique UNIQUE (company_id, name)
);

-- =========================================================
-- PHASE 3 — OPERATIONS CHANTIER
-- =========================================================

-- 41. attendance
CREATE TABLE IF NOT EXISTS public.attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  phase_id UUID REFERENCES public.project_phases(id) ON DELETE SET NULL,
  attendance_date DATE NOT NULL,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'brouillon' CHECK (status IN ('brouillon','valide','annule')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT attendance_phase_requires_project CHECK (phase_id IS NULL OR project_id IS NOT NULL)
);

-- 42. attendance_items
CREATE TABLE IF NOT EXISTS public.attendance_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  attendance_id UUID NOT NULL REFERENCES public.attendance(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  presence_status TEXT NOT NULL CHECK (presence_status IN ('present','absent','demi_journee','heures','conge','maladie')),
  hours_worked NUMERIC(6,2) NOT NULL DEFAULT 0,
  day_fraction NUMERIC(4,2) NOT NULL DEFAULT 0,
  calculated_cost NUMERIC(15,3) NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT attendance_items_unique_employee UNIQUE (attendance_id, employee_id)
);

-- 34. expense_categories
CREATE TABLE IF NOT EXISTS public.expense_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT expense_categories_name_company_unique UNIQUE (company_id, name)
);

-- 35. expenses
CREATE TABLE IF NOT EXISTS public.expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  phase_id UUID REFERENCES public.project_phases(id) ON DELETE SET NULL,
  category_id UUID REFERENCES public.expense_categories(id) ON DELETE SET NULL,
  equipment_id UUID REFERENCES public.equipment(id) ON DELETE SET NULL,
  tier_id UUID REFERENCES public.tiers(id) ON DELETE SET NULL,
  financial_account_id UUID REFERENCES public.financial_accounts(id) ON DELETE SET NULL,
  amount NUMERIC(15,3) NOT NULL CHECK (amount >= 0),
  expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  payment_method TEXT CHECK (payment_method IN ('banque','caisse','non_paye','autre')),
  source_type TEXT NOT NULL DEFAULT 'manual_entry' CHECK (source_type IN (
    'purchase_reception','attendance','direct_expense','equipment_usage','manual_entry','stock_movement'
  )),
  source_id UUID,
  justificatif_url TEXT,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'brouillon' CHECK (status IN ('brouillon','en_attente_chef_chantier','en_attente_directeur','validee','rejetee','annulee')),
  chef_chantier_validated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  chef_chantier_validated_at TIMESTAMPTZ,
  chef_chantier_comment TEXT,
  director_validated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  director_validated_at TIMESTAMPTZ,
  director_comment TEXT,
  rejected_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  rejected_at TIMESTAMPTZ,
  rejection_reason TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT expenses_phase_requires_project CHECK (phase_id IS NULL OR project_id IS NOT NULL),
  CONSTRAINT expenses_validation_rule CHECK (
    status <> 'validee'
    OR (justificatif_url IS NOT NULL AND chef_chantier_validated_by IS NOT NULL AND director_validated_by IS NOT NULL)
  )
);

-- 21. purchase_requests
CREATE TABLE IF NOT EXISTS public.purchase_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  request_number TEXT NOT NULL,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  phase_id UUID REFERENCES public.project_phases(id) ON DELETE SET NULL,
  requested_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  request_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL DEFAULT 'brouillon' CHECK (status IN ('brouillon','en_attente_directeur','validee_directeur','rejetee','en_preparation_bon_commande','convertie_bon_commande','annulee')),
  total_estimated_amount NUMERIC(15,3) NOT NULL DEFAULT 0,
  reason TEXT,
  director_first_validated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  director_first_validated_at TIMESTAMPTZ,
  director_first_comment TEXT,
  rejected_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  rejected_at TIMESTAMPTZ,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT purchase_requests_phase_requires_project CHECK (phase_id IS NULL OR project_id IS NOT NULL),
  CONSTRAINT purchase_requests_number_unique UNIQUE (company_id, request_number)
);

-- 22. purchase_request_items
CREATE TABLE IF NOT EXISTS public.purchase_request_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  purchase_request_id UUID NOT NULL REFERENCES public.purchase_requests(id) ON DELETE CASCADE,
  item_name TEXT NOT NULL,
  quantity NUMERIC(15,3) NOT NULL CHECK (quantity > 0),
  unit TEXT NOT NULL,
  estimated_unit_price NUMERIC(15,3) NOT NULL DEFAULT 0,
  estimated_total NUMERIC(15,3) NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =========================================================
-- PHASE 4 — DOCUMENTS COMMERCIAUX & PAIEMENTS
-- =========================================================

-- 19. commercial_documents
CREATE TABLE IF NOT EXISTS public.commercial_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  document_type TEXT NOT NULL CHECK (document_type IN ('devis_client','facture_client','bon_commande_fournisseur')),
  document_number TEXT NOT NULL,
  client_tier_id UUID REFERENCES public.tiers(id) ON DELETE SET NULL,
  supplier_tier_id UUID REFERENCES public.tiers(id) ON DELETE SET NULL,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  phase_id UUID REFERENCES public.project_phases(id) ON DELETE SET NULL,
  source_document_id UUID REFERENCES public.commercial_documents(id) ON DELETE SET NULL,
  source_purchase_request_id UUID REFERENCES public.purchase_requests(id) ON DELETE SET NULL,
  document_date DATE NOT NULL DEFAULT CURRENT_DATE,
  valid_until DATE,
  due_date DATE,
  document_status TEXT NOT NULL DEFAULT 'brouillon',
  payment_status TEXT,
  reception_status TEXT,
  supplier_followup_status TEXT,
  subtotal_ht NUMERIC(15,3) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(15,3) NOT NULL DEFAULT 0,
  tax_amount NUMERIC(15,3) NOT NULL DEFAULT 0,
  total_ttc NUMERIC(15,3) NOT NULL DEFAULT 0,
  notes TEXT,
  conditions TEXT,
  pdf_url TEXT,
  pdf_generated_at TIMESTAMPTZ,
  director_second_validated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  director_second_validated_at TIMESTAMPTZ,
  director_second_comment TEXT,
  sent_to_supplier_at TIMESTAMPTZ,
  expected_delivery_date DATE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT commercial_documents_number_unique UNIQUE (company_id, document_type, document_number),
  CONSTRAINT commercial_documents_phase_requires_project CHECK (phase_id IS NULL OR project_id IS NOT NULL),
  CONSTRAINT commercial_documents_devis_status CHECK (
    document_type <> 'devis_client'
    OR document_status IN ('brouillon','envoye','accepte','refuse','expire','annule','converti_en_facture')
  ),
  CONSTRAINT commercial_documents_facture_status CHECK (
    document_type <> 'facture_client'
    OR document_status IN ('brouillon','en_attente','acceptee','en_retard','annulee')
  ),
  CONSTRAINT commercial_documents_facture_payment_status CHECK (
    document_type <> 'facture_client'
    OR payment_status IS NULL
    OR payment_status IN ('non_payee','payee')
  ),
  CONSTRAINT commercial_documents_bcf_document_status CHECK (
    document_type <> 'bon_commande_fournisseur'
    OR document_status IN ('brouillon','en_attente_validation_directeur','valide_directeur','envoye_fournisseur','confirme_fournisseur','annule')
  ),
  CONSTRAINT commercial_documents_bcf_payment_status CHECK (
    document_type <> 'bon_commande_fournisseur'
    OR payment_status IS NULL
    OR payment_status IN ('non_paye','paye')
  ),
  CONSTRAINT commercial_documents_bcf_reception_status CHECK (
    document_type <> 'bon_commande_fournisseur'
    OR reception_status IS NULL
    OR reception_status IN ('non_recu','recu_partiellement','recu_totalement')
  ),
  CONSTRAINT commercial_documents_bcf_followup_status CHECK (
    document_type <> 'bon_commande_fournisseur'
    OR supplier_followup_status IS NULL
    OR supplier_followup_status IN ('a_contacter','contacte','en_negociation','confirme_fournisseur','livraison_prevue','livre_partiellement','livre_totalement','probleme_fournisseur')
  )
);

-- 20. commercial_document_items
CREATE TABLE IF NOT EXISTS public.commercial_document_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  commercial_document_id UUID NOT NULL REFERENCES public.commercial_documents(id) ON DELETE CASCADE,
  designation TEXT NOT NULL,
  description TEXT,
  quantity NUMERIC(15,3) NOT NULL DEFAULT 0,
  requested_quantity NUMERIC(15,3),
  final_quantity NUMERIC(15,3),
  unit TEXT,
  unit_price_ht NUMERIC(15,3) NOT NULL DEFAULT 0,
  discount_percent NUMERIC(5,2) NOT NULL DEFAULT 0,
  tax_rate NUMERIC(5,2) NOT NULL DEFAULT 0,
  total_ht NUMERIC(15,3) NOT NULL DEFAULT 0,
  modification_reason TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 23. purchase_receptions
CREATE TABLE IF NOT EXISTS public.purchase_receptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  purchase_request_id UUID REFERENCES public.purchase_requests(id) ON DELETE SET NULL,
  bon_commande_id UUID REFERENCES public.commercial_documents(id) ON DELETE SET NULL,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  -- phase_id optionnel (correction v1.3.1) : permet une réception "projet sans phase"
  -- (= dépense projet générale). Le projet reste obligatoire.
  phase_id UUID REFERENCES public.project_phases(id) ON DELETE SET NULL,
  received_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reception_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL DEFAULT 'brouillon' CHECK (status IN ('brouillon','recu_partiellement','recu_totalement','annule')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 24. purchase_reception_items
CREATE TABLE IF NOT EXISTS public.purchase_reception_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  reception_id UUID NOT NULL REFERENCES public.purchase_receptions(id) ON DELETE CASCADE,
  item_name TEXT NOT NULL,
  quantity_received NUMERIC(15,3) NOT NULL CHECK (quantity_received > 0),
  unit TEXT NOT NULL,
  unit_price NUMERIC(15,3) NOT NULL DEFAULT 0,
  total_amount NUMERIC(15,3) NOT NULL DEFAULT 0,
  stock_item_id UUID REFERENCES public.stock_items(id) ON DELETE SET NULL,
  creates_expense BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 25. client_payments
CREATE TABLE IF NOT EXISTS public.client_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  client_tier_id UUID REFERENCES public.tiers(id) ON DELETE SET NULL,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  commercial_document_id UUID REFERENCES public.commercial_documents(id) ON DELETE SET NULL,
  financial_account_id UUID NOT NULL REFERENCES public.financial_accounts(id) ON DELETE RESTRICT,
  amount NUMERIC(15,3) NOT NULL CHECK (amount > 0),
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  payment_method TEXT,
  reference TEXT,
  status TEXT NOT NULL DEFAULT 'confirme' CHECK (status IN ('brouillon','confirme','annule')),
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 26. supplier_payments
CREATE TABLE IF NOT EXISTS public.supplier_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  supplier_tier_id UUID REFERENCES public.tiers(id) ON DELETE SET NULL,
  commercial_document_id UUID REFERENCES public.commercial_documents(id) ON DELETE SET NULL,
  financial_account_id UUID NOT NULL REFERENCES public.financial_accounts(id) ON DELETE RESTRICT,
  amount NUMERIC(15,3) NOT NULL CHECK (amount > 0),
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  payment_method TEXT,
  reference TEXT,
  status TEXT NOT NULL DEFAULT 'confirme' CHECK (status IN ('brouillon','confirme','annule')),
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 27. subcontractor_contracts
CREATE TABLE IF NOT EXISTS public.subcontractor_contracts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  subcontractor_tier_id UUID NOT NULL REFERENCES public.tiers(id) ON DELETE RESTRICT,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  phase_id UUID REFERENCES public.project_phases(id) ON DELETE SET NULL,
  contract_number TEXT,
  contract_amount NUMERIC(15,3) NOT NULL DEFAULT 0,
  start_date DATE,
  end_date DATE,
  status TEXT NOT NULL DEFAULT 'actif' CHECK (status IN ('brouillon','actif','termine','annule')),
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT subcontractor_contracts_phase_requires_project CHECK (phase_id IS NULL OR project_id IS NOT NULL)
);

-- 28. subcontractor_payments
CREATE TABLE IF NOT EXISTS public.subcontractor_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  subcontractor_tier_id UUID NOT NULL REFERENCES public.tiers(id) ON DELETE RESTRICT,
  contract_id UUID REFERENCES public.subcontractor_contracts(id) ON DELETE SET NULL,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  phase_id UUID REFERENCES public.project_phases(id) ON DELETE SET NULL,
  financial_account_id UUID NOT NULL REFERENCES public.financial_accounts(id) ON DELETE RESTRICT,
  amount NUMERIC(15,3) NOT NULL CHECK (amount > 0),
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  payment_method TEXT,
  reference TEXT,
  status TEXT NOT NULL DEFAULT 'confirme' CHECK (status IN ('brouillon','confirme','annule')),
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT subcontractor_payments_phase_requires_project CHECK (phase_id IS NULL OR project_id IS NOT NULL)
);

-- 29. employee_payments
CREATE TABLE IF NOT EXISTS public.employee_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  phase_id UUID REFERENCES public.project_phases(id) ON DELETE SET NULL,
  financial_account_id UUID NOT NULL REFERENCES public.financial_accounts(id) ON DELETE RESTRICT,
  amount NUMERIC(15,3) NOT NULL CHECK (amount > 0),
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  payment_method TEXT,
  reference TEXT,
  status TEXT NOT NULL DEFAULT 'confirme' CHECK (status IN ('brouillon','confirme','annule')),
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT employee_payments_phase_requires_project CHECK (phase_id IS NULL OR project_id IS NOT NULL)
);

-- 30. fixed_charges
CREATE TABLE IF NOT EXISTS public.fixed_charges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  charge_type TEXT NOT NULL DEFAULT 'recurrente' CHECK (charge_type IN ('recurrente','manuelle')),
  estimated_amount NUMERIC(15,3) NOT NULL DEFAULT 0,
  frequency TEXT CHECK (frequency IN ('mensuelle','trimestrielle','annuelle','autre')),
  next_due_date DATE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 31. fixed_charge_payments
CREATE TABLE IF NOT EXISTS public.fixed_charge_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  fixed_charge_id UUID REFERENCES public.fixed_charges(id) ON DELETE SET NULL,
  financial_account_id UUID NOT NULL REFERENCES public.financial_accounts(id) ON DELETE RESTRICT,
  amount NUMERIC(15,3) NOT NULL CHECK (amount > 0),
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  payment_method TEXT,
  reference TEXT,
  status TEXT NOT NULL DEFAULT 'confirme' CHECK (status IN ('brouillon','confirme','annule')),
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 32. equipment_payments
CREATE TABLE IF NOT EXISTS public.equipment_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  equipment_id UUID REFERENCES public.equipment(id) ON DELETE SET NULL,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  phase_id UUID REFERENCES public.project_phases(id) ON DELETE SET NULL,
  financial_account_id UUID NOT NULL REFERENCES public.financial_accounts(id) ON DELETE RESTRICT,
  amount NUMERIC(15,3) NOT NULL CHECK (amount > 0),
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  payment_method TEXT,
  payment_type TEXT,
  reference TEXT,
  status TEXT NOT NULL DEFAULT 'confirme' CHECK (status IN ('brouillon','confirme','annule')),
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT equipment_payments_phase_requires_project CHECK (phase_id IS NULL OR project_id IS NOT NULL)
);

-- 33. tax_payments
CREATE TABLE IF NOT EXISTS public.tax_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  administration_tier_id UUID REFERENCES public.tiers(id) ON DELETE SET NULL,
  financial_account_id UUID NOT NULL REFERENCES public.financial_accounts(id) ON DELETE RESTRICT,
  tax_type TEXT,
  amount NUMERIC(15,3) NOT NULL CHECK (amount > 0),
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  payment_method TEXT,
  reference TEXT,
  status TEXT NOT NULL DEFAULT 'confirme' CHECK (status IN ('brouillon','confirme','annule')),
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =========================================================
-- PHASE 5 — STOCK MOVEMENTS / EQUIPMENT DETAILS
-- =========================================================

-- 38. stock_movements
CREATE TABLE IF NOT EXISTS public.stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  stock_location_id UUID NOT NULL REFERENCES public.stock_locations(id) ON DELETE RESTRICT,
  destination_stock_location_id UUID REFERENCES public.stock_locations(id) ON DELETE RESTRICT,
  stock_item_id UUID NOT NULL REFERENCES public.stock_items(id) ON DELETE RESTRICT,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  phase_id UUID REFERENCES public.project_phases(id) ON DELETE SET NULL,
  movement_type TEXT NOT NULL CHECK (movement_type IN ('in','out','adjustment','transfer')),
  quantity NUMERIC(15,3) NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(15,3) NOT NULL DEFAULT 0,
  movement_date DATE NOT NULL DEFAULT CURRENT_DATE,
  source_type TEXT,
  source_id UUID,
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT stock_movements_phase_requires_project CHECK (phase_id IS NULL OR project_id IS NOT NULL),
  CONSTRAINT stock_movements_transfer_destination_rule CHECK (
    (movement_type = 'transfer' AND destination_stock_location_id IS NOT NULL AND destination_stock_location_id <> stock_location_id)
    OR
    (movement_type <> 'transfer' AND destination_stock_location_id IS NULL)
  )
);

CREATE OR REPLACE VIEW public.v_stock_balances WITH (security_invoker=on) AS
WITH stock_effects AS (
  -- Normal movements and the source side of transfers.
  SELECT
    sm.company_id,
    sm.stock_location_id,
    sm.stock_item_id,
    CASE
      WHEN sm.movement_type = 'in' THEN sm.quantity
      WHEN sm.movement_type = 'out' THEN -sm.quantity
      WHEN sm.movement_type = 'adjustment' THEN sm.quantity
      WHEN sm.movement_type = 'transfer' THEN -sm.quantity
      ELSE 0
    END AS quantity_delta
  FROM public.stock_movements sm

  UNION ALL

  -- Destination side of transfers.
  SELECT
    sm.company_id,
    sm.destination_stock_location_id AS stock_location_id,
    sm.stock_item_id,
    sm.quantity AS quantity_delta
  FROM public.stock_movements sm
  WHERE sm.movement_type = 'transfer'
    AND sm.destination_stock_location_id IS NOT NULL
)
SELECT
  company_id,
  stock_location_id,
  stock_item_id,
  COALESCE(SUM(quantity_delta),0) AS current_quantity
FROM stock_effects
GROUP BY company_id, stock_location_id, stock_item_id;

-- 45. equipment_usage_logs
CREATE TABLE IF NOT EXISTS public.equipment_usage_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  equipment_id UUID NOT NULL REFERENCES public.equipment(id) ON DELETE CASCADE,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  phase_id UUID REFERENCES public.project_phases(id) ON DELETE SET NULL,
  usage_date DATE NOT NULL DEFAULT CURRENT_DATE,
  km_start NUMERIC(15,3),
  km_end NUMERIC(15,3),
  hours_start NUMERIC(15,3),
  hours_end NUMERIC(15,3),
  fuel_quantity NUMERIC(15,3),
  fuel_cost NUMERIC(15,3),
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT equipment_usage_phase_requires_project CHECK (phase_id IS NULL OR project_id IS NOT NULL)
);

-- 46. equipment_documents
CREATE TABLE IF NOT EXISTS public.equipment_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  equipment_id UUID NOT NULL REFERENCES public.equipment(id) ON DELETE CASCADE,
  document_type TEXT,
  document_name TEXT NOT NULL,
  document_url TEXT NOT NULL,
  expiry_date DATE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 47. equipment_maintenance
CREATE TABLE IF NOT EXISTS public.equipment_maintenance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  equipment_id UUID NOT NULL REFERENCES public.equipment(id) ON DELETE CASCADE,
  maintenance_type TEXT NOT NULL,
  planned_date DATE,
  planned_km NUMERIC(15,3),
  planned_engine_hours NUMERIC(15,3),
  done_date DATE,
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','due_soon','done','cancelled')),
  cost NUMERIC(15,3) NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =========================================================
-- PHASE 6 — TRIGGERS: UPDATED_AT, FINANCE, AUDIT
-- =========================================================

-- Attach updated_at triggers.
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'companies','roles','profiles','user_permissions','financial_accounts','financial_transactions','internal_transfers',
    'tiers','tier_type_links','tier_contacts','tier_documents','projects','project_phases','project_progress_logs','employees','employee_project_assignments',
    'equipment','equipment_assignments','stock_locations','stock_items','attendance','expense_categories',
    'expenses','purchase_requests','commercial_documents','purchase_receptions','client_payments','supplier_payments',
    'subcontractor_contracts','subcontractor_payments','employee_payments','fixed_charges','fixed_charge_payments',
    'equipment_payments','tax_payments','equipment_maintenance'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_set_updated_at ON public.%I', t, t);
    EXECUTE format('CREATE TRIGGER trg_%I_set_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()', t, t);
  END LOOP;
END $$;

-- Balance maintenance through financial_transactions.
CREATE OR REPLACE FUNCTION public.apply_financial_transaction_balance()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  old_delta NUMERIC(15,3) := 0;
  new_delta NUMERIC(15,3) := 0;
BEGIN
  IF TG_OP IN ('UPDATE','DELETE') THEN
    old_delta := CASE WHEN OLD.transaction_type = 'credit' THEN OLD.amount ELSE -OLD.amount END;
    PERFORM set_config('app.allow_balance_update', 'true', true);
    UPDATE public.financial_accounts
    SET current_balance = current_balance - old_delta,
        updated_at = now()
    WHERE id = OLD.financial_account_id;
    PERFORM set_config('app.allow_balance_update', 'false', true);
  END IF;

  IF TG_OP IN ('INSERT','UPDATE') THEN
    new_delta := CASE WHEN NEW.transaction_type = 'credit' THEN NEW.amount ELSE -NEW.amount END;
    PERFORM set_config('app.allow_balance_update', 'true', true);
    UPDATE public.financial_accounts
    SET current_balance = current_balance + new_delta,
        updated_at = now()
    WHERE id = NEW.financial_account_id;
    PERFORM set_config('app.allow_balance_update', 'false', true);
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_financial_transactions_balance ON public.financial_transactions;
CREATE TRIGGER trg_financial_transactions_balance
AFTER INSERT OR UPDATE OR DELETE ON public.financial_transactions
FOR EACH ROW EXECUTE FUNCTION public.apply_financial_transaction_balance();

CREATE OR REPLACE FUNCTION public.payment_source_type_for_table(table_name TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  RETURN CASE table_name
    WHEN 'client_payments' THEN 'client_payment'
    WHEN 'supplier_payments' THEN 'supplier_payment'
    WHEN 'subcontractor_payments' THEN 'subcontractor_payment'
    WHEN 'employee_payments' THEN 'employee_payment'
    WHEN 'fixed_charge_payments' THEN 'fixed_charge_payment'
    WHEN 'equipment_payments' THEN 'equipment_payment'
    WHEN 'tax_payments' THEN 'tax_payment'
    ELSE NULL
  END;
END;
$$;

CREATE OR REPLACE FUNCTION public.transaction_type_for_payment_table(table_name TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  IF table_name = 'client_payments' THEN
    RETURN 'credit';
  END IF;
  RETURN 'debit';
END;
$$;

CREATE OR REPLACE FUNCTION public.sync_payment_financial_transaction()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_source_type TEXT := public.payment_source_type_for_table(TG_TABLE_NAME);
  v_transaction_type TEXT := public.transaction_type_for_payment_table(TG_TABLE_NAME);
  v_source_id UUID;
BEGIN
  IF v_source_type IS NULL THEN
    RAISE EXCEPTION 'Unsupported payment table for financial sync: %', TG_TABLE_NAME;
  END IF;

  v_source_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.id ELSE NEW.id END;

  -- Remove any previous transaction for this payment; balance trigger will reverse it.
  DELETE FROM public.financial_transactions
  WHERE source_type = v_source_type
    AND source_id = v_source_id;

  IF TG_OP <> 'DELETE' AND NEW.status = 'confirme' THEN
    INSERT INTO public.financial_transactions (
      company_id, financial_account_id, transaction_type, amount,
      transaction_date, source_type, source_id, created_by, notes
    ) VALUES (
      NEW.company_id, NEW.financial_account_id, v_transaction_type, NEW.amount,
      NEW.payment_date, v_source_type, NEW.id, NEW.created_by, NEW.notes
    );
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'client_payments','supplier_payments','subcontractor_payments','employee_payments',
    'fixed_charge_payments','equipment_payments','tax_payments'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_sync_financial_transaction ON public.%I', t, t);
    EXECUTE format('CREATE TRIGGER trg_%I_sync_financial_transaction AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.sync_payment_financial_transaction()', t, t);
  END LOOP;
END $$;


-- COÛT vs TRÉSORERIE.
-- Une dépense ne génère un mouvement financier (sortie de caisse) QUE si elle est une
-- saisie directe payée (direct_expense / manual_entry), validée, avec un compte et un mode
-- de paiement réel. Les coûts dérivés (réception, sortie de stock, usage
-- équipement) sont des dépenses RÉELLES mais SANS sortie de caisse : la trésorerie ne bouge
-- que via les tables de paiement (supplier_payments, employee_payments, ...). Cela évite
-- tout double comptage de la trésorerie.
CREATE OR REPLACE FUNCTION public.sync_expense_financial_transaction()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_source_id UUID;
BEGIN
  v_source_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.id ELSE NEW.id END;

  DELETE FROM public.financial_transactions
  WHERE source_type = 'expense'
    AND source_id = v_source_id;

  IF TG_OP <> 'DELETE'
     AND NEW.status = 'validee'
     AND NEW.source_type IN ('direct_expense','manual_entry')
     AND NEW.financial_account_id IS NOT NULL
     AND COALESCE(NEW.payment_method, 'non_paye') <> 'non_paye'
     AND NEW.amount > 0 THEN
    INSERT INTO public.financial_transactions (
      company_id, financial_account_id, transaction_type, amount,
      transaction_date, source_type, source_id, created_by, notes
    ) VALUES (
      NEW.company_id, NEW.financial_account_id, 'debit', NEW.amount,
      NEW.expense_date, 'expense', NEW.id, NEW.created_by, NEW.description
    );
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_expenses_sync_financial_transaction ON public.expenses;
CREATE TRIGGER trg_expenses_sync_financial_transaction
AFTER INSERT OR UPDATE OR DELETE ON public.expenses
FOR EACH ROW EXECUTE FUNCTION public.sync_expense_financial_transaction();

CREATE OR REPLACE FUNCTION public.sync_internal_transfer_transactions()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_source_id UUID;
BEGIN
  v_source_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.id ELSE NEW.id END;

  DELETE FROM public.financial_transactions
  WHERE source_type = 'internal_transfer'
    AND source_id = v_source_id;

  IF TG_OP <> 'DELETE' AND NEW.status = 'confirme' THEN
    INSERT INTO public.financial_transactions (
      company_id, financial_account_id, transaction_type, amount,
      transaction_date, source_type, source_id, created_by, notes
    ) VALUES
      (NEW.company_id, NEW.from_account_id, 'debit', NEW.amount, NEW.transfer_date, 'internal_transfer', NEW.id, NEW.created_by, NEW.notes),
      (NEW.company_id, NEW.to_account_id, 'credit', NEW.amount, NEW.transfer_date, 'internal_transfer', NEW.id, NEW.created_by, NEW.notes);
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_internal_transfers_sync_financial_transactions ON public.internal_transfers;
CREATE TRIGGER trg_internal_transfers_sync_financial_transactions
AFTER INSERT OR UPDATE OR DELETE ON public.internal_transfers
FOR EACH ROW EXECUTE FUNCTION public.sync_internal_transfer_transactions();

-- Audit trigger.
CREATE OR REPLACE FUNCTION public.audit_table_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_company_id UUID;
  v_record_id UUID;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_company_id := OLD.company_id;
    v_record_id := OLD.id;
    INSERT INTO public.audit_logs(company_id, user_id, table_name, record_id, action, old_data, new_data)
    VALUES (v_company_id, public.get_current_profile_id(), TG_TABLE_NAME, v_record_id, TG_OP, to_jsonb(OLD), NULL);
    RETURN OLD;
  ELSE
    v_company_id := NEW.company_id;
    v_record_id := NEW.id;
    INSERT INTO public.audit_logs(company_id, user_id, table_name, record_id, action, old_data, new_data)
    VALUES (v_company_id, public.get_current_profile_id(), TG_TABLE_NAME, v_record_id, TG_OP, CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD) ELSE NULL END, to_jsonb(NEW));
    RETURN NEW;
  END IF;
END;
$$;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'projects','commercial_documents','financial_transactions','expenses','purchase_requests',
    'purchase_receptions','stock_movements','attendance','equipment'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_audit ON public.%I', t, t);
    EXECUTE format('CREATE TRIGGER trg_%I_audit AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.audit_table_changes()', t, t);
  END LOOP;
END $$;

-- =========================================================
-- PHASE 6B — CORRECTIONS v1.3 : TOTAUX, AUTOMATISATIONS, AJUSTEMENTS, NUMÉROTATION
-- =========================================================

-- ---------------------------------------------------------
-- [5] Totaux des documents commerciaux (cohérence comptable)
-- ---------------------------------------------------------
-- Total HT par ligne = quantité * prix unitaire HT * (1 - remise %).
CREATE OR REPLACE FUNCTION public.compute_commercial_item_total()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.total_ht := round(
    COALESCE(NEW.quantity,0) * COALESCE(NEW.unit_price_ht,0)
    * (1 - COALESCE(NEW.discount_percent,0) / 100.0)
  , 3);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_commercial_document_items_compute_total ON public.commercial_document_items;
CREATE TRIGGER trg_commercial_document_items_compute_total
BEFORE INSERT OR UPDATE ON public.commercial_document_items
FOR EACH ROW EXECUTE FUNCTION public.compute_commercial_item_total();

-- En-tête : sous-total HT, TVA et TTC recalculés depuis les lignes.
CREATE OR REPLACE FUNCTION public.recompute_commercial_document_totals()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_doc UUID := CASE WHEN TG_OP = 'DELETE' THEN OLD.commercial_document_id ELSE NEW.commercial_document_id END;
  v_subtotal NUMERIC(15,3);
  v_tax NUMERIC(15,3);
BEGIN
  SELECT COALESCE(SUM(total_ht),0),
         COALESCE(SUM(round(total_ht * COALESCE(tax_rate,0) / 100.0, 3)),0)
  INTO v_subtotal, v_tax
  FROM public.commercial_document_items
  WHERE commercial_document_id = v_doc;

  UPDATE public.commercial_documents
  SET subtotal_ht = v_subtotal,
      tax_amount  = v_tax,
      total_ttc   = v_subtotal - COALESCE(discount_amount,0) + v_tax,
      updated_at  = now()
  WHERE id = v_doc;

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_commercial_document_items_recompute ON public.commercial_document_items;
CREATE TRIGGER trg_commercial_document_items_recompute
AFTER INSERT OR UPDATE OR DELETE ON public.commercial_document_items
FOR EACH ROW EXECUTE FUNCTION public.recompute_commercial_document_totals();

-- TTC de l'en-tête toujours cohérent (couvre aussi une modification directe de discount_amount).
CREATE OR REPLACE FUNCTION public.recompute_commercial_document_ttc_header()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.total_ttc := COALESCE(NEW.subtotal_ht,0) - COALESCE(NEW.discount_amount,0) + COALESCE(NEW.tax_amount,0);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_commercial_documents_recompute_ttc ON public.commercial_documents;
CREATE TRIGGER trg_commercial_documents_recompute_ttc
BEFORE INSERT OR UPDATE ON public.commercial_documents
FOR EACH ROW EXECUTE FUNCTION public.recompute_commercial_document_ttc_header();

-- ---------------------------------------------------------
-- [6] Automatisations "dépense réelle" (en BROUILLON, idempotentes)
--     Réception confirmée / sortie de stock projet (le pointage NE crée plus de dépense)
--     => dépense réelle. Aucune sortie de caisse (payment_method = non_paye)
--     car la trésorerie ne bouge que via les tables de paiement.
-- ---------------------------------------------------------

-- Total par ligne de réception = quantité reçue * prix unitaire.
CREATE OR REPLACE FUNCTION public.compute_reception_item_total()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.total_amount := round(COALESCE(NEW.quantity_received,0) * COALESCE(NEW.unit_price,0), 3);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_purchase_reception_items_compute_total ON public.purchase_reception_items;
CREATE TRIGGER trg_purchase_reception_items_compute_total
BEFORE INSERT OR UPDATE ON public.purchase_reception_items
FOR EACH ROW EXECUTE FUNCTION public.compute_reception_item_total();

-- Recalcul idempotent de la dépense dérivée d'une réception.
CREATE OR REPLACE FUNCTION public.recompute_reception_expense(p_reception UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r public.purchase_receptions%ROWTYPE;
  v_total NUMERIC(15,3);
BEGIN
  DELETE FROM public.expenses
  WHERE source_type = 'purchase_reception' AND source_id = p_reception;

  SELECT * INTO r FROM public.purchase_receptions WHERE id = p_reception;
  IF NOT FOUND THEN RETURN; END IF;

  IF r.status IN ('recu_partiellement','recu_totalement') THEN
    SELECT COALESCE(SUM(total_amount),0) INTO v_total
    FROM public.purchase_reception_items
    WHERE reception_id = p_reception AND creates_expense = TRUE;

    IF v_total > 0 THEN
      INSERT INTO public.expenses (
        company_id, project_id, phase_id, amount, expense_date,
        source_type, source_id, payment_method, status, description, created_by
      ) VALUES (
        r.company_id, r.project_id, r.phase_id, v_total, r.reception_date,
        'purchase_reception', r.id, 'non_paye', 'brouillon',
        'Dépense réelle générée depuis la réception', r.received_by
      );
    END IF;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_reception_header_expense()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM public.recompute_reception_expense(OLD.id);
    RETURN OLD;
  END IF;
  PERFORM public.recompute_reception_expense(NEW.id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_purchase_receptions_sync_expense ON public.purchase_receptions;
CREATE TRIGGER trg_purchase_receptions_sync_expense
AFTER INSERT OR UPDATE OR DELETE ON public.purchase_receptions
FOR EACH ROW EXECUTE FUNCTION public.trg_reception_header_expense();

CREATE OR REPLACE FUNCTION public.trg_reception_item_expense()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM public.recompute_reception_expense(OLD.reception_id);
    RETURN OLD;
  END IF;
  PERFORM public.recompute_reception_expense(NEW.reception_id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_purchase_reception_items_sync_expense ON public.purchase_reception_items;
CREATE TRIGGER trg_purchase_reception_items_sync_expense
AFTER INSERT OR UPDATE OR DELETE ON public.purchase_reception_items
FOR EACH ROW EXECUTE FUNCTION public.trg_reception_item_expense();

-- [12] DÉCISION V1 — Le pointage (attendance) ne génère AUCUNE dépense.
-- Le pointage sert uniquement au suivi de présence : il n'impacte ni les coûts projet,
-- ni la trésorerie. Le salaire devient une dépense / sortie financière UNIQUEMENT au
-- paiement employé (employee_payments -> financial_transaction). Les anciens déclencheurs
-- attendance -> dépense (recompute_attendance_expense, trg_attendance_*_expense) ont été
-- retirés. La valeur source_type = 'attendance' reste dans la contrainte CHECK de expenses
-- (réservée), mais aucune dépense de ce type n'est créée automatiquement.

-- Sortie de stock affectée à un projet => dépense réelle (valorisée au prix unitaire).
CREATE OR REPLACE FUNCTION public.sync_stock_out_expense()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id UUID := CASE WHEN TG_OP = 'DELETE' THEN OLD.id ELSE NEW.id END;
  v_amount NUMERIC(15,3);
BEGIN
  DELETE FROM public.expenses
  WHERE source_type = 'stock_movement' AND source_id = v_id;

  IF TG_OP <> 'DELETE'
     AND NEW.movement_type = 'out'
     AND NEW.project_id IS NOT NULL THEN
    v_amount := round(COALESCE(NEW.quantity,0) * COALESCE(NEW.unit_price,0), 3);
    IF v_amount > 0 THEN
      INSERT INTO public.expenses (
        company_id, project_id, phase_id, amount, expense_date,
        source_type, source_id, payment_method, status, description, created_by
      ) VALUES (
        NEW.company_id, NEW.project_id, NEW.phase_id, v_amount, NEW.movement_date,
        'stock_movement', NEW.id, 'non_paye', 'brouillon',
        'Consommation de stock sur projet', NEW.created_by
      );
    END IF;
  END IF;

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_stock_movements_sync_expense ON public.stock_movements;
CREATE TRIGGER trg_stock_movements_sync_expense
AFTER INSERT OR UPDATE OR DELETE ON public.stock_movements
FOR EACH ROW EXECUTE FUNCTION public.sync_stock_out_expense();

-- ---------------------------------------------------------
-- [3] Ajustement financier manuel (seul moyen d'écrire directement une transaction)
-- ---------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_financial_adjustment(
  p_financial_account_id UUID,
  p_transaction_type TEXT,   -- 'credit' | 'debit'
  p_amount NUMERIC,
  p_transaction_date DATE,
  p_notes TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_company UUID := public.get_current_company_id();
  v_profile UUID := public.get_current_profile_id();
  v_id UUID;
BEGIN
  IF v_company IS NULL OR v_profile IS NULL THEN
    RAISE EXCEPTION 'Aucun contexte société/profil authentifié.';
  END IF;
  IF NOT (public.is_admin_or_director() OR public.user_has_permission('payments.manage')) THEN
    RAISE EXCEPTION 'Permission refusée : payments.manage requis pour un ajustement.';
  END IF;
  IF p_transaction_type NOT IN ('credit','debit') THEN
    RAISE EXCEPTION 'transaction_type doit être credit ou debit.';
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Le montant doit être strictement positif.';
  END IF;
  IF p_notes IS NULL OR length(btrim(p_notes)) = 0 THEN
    RAISE EXCEPTION 'Une note justificative est obligatoire pour un ajustement.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.financial_accounts fa
    WHERE fa.id = p_financial_account_id AND fa.company_id = v_company
  ) THEN
    RAISE EXCEPTION 'Compte financier introuvable dans la société courante.';
  END IF;

  INSERT INTO public.financial_transactions (
    company_id, financial_account_id, transaction_type, amount,
    transaction_date, source_type, source_id, created_by, notes
  ) VALUES (
    v_company, p_financial_account_id, p_transaction_type, p_amount,
    COALESCE(p_transaction_date, CURRENT_DATE), 'adjustment', NULL, v_profile, p_notes
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_financial_adjustment(UUID,TEXT,NUMERIC,DATE,TEXT) FROM PUBLIC;

-- ---------------------------------------------------------
-- [8] Protection des rôles système (renommage / suppression interdits)
-- ---------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_system_roles()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.is_system_role THEN
      RAISE EXCEPTION 'Un rôle système ne peut pas être supprimé (%).', OLD.name;
    END IF;
    RETURN OLD;
  ELSE
    IF OLD.is_system_role THEN
      IF NEW.name IS DISTINCT FROM OLD.name THEN
        RAISE EXCEPTION 'Le nom d''un rôle système est immuable (%).', OLD.name;
      END IF;
      IF NEW.is_system_role IS DISTINCT FROM OLD.is_system_role THEN
        RAISE EXCEPTION 'Le drapeau is_system_role ne peut pas être modifié.';
      END IF;
    END IF;
    RETURN NEW;
  END IF;
END;
$$;

DROP TRIGGER IF EXISTS trg_roles_protect_system ON public.roles;
CREATE TRIGGER trg_roles_protect_system
BEFORE UPDATE OR DELETE ON public.roles
FOR EACH ROW EXECUTE FUNCTION public.protect_system_roles();

-- ---------------------------------------------------------
-- [10] SÉCURITÉ — anti-élévation de privilèges sur profiles
-- RLS contrôle QUELLES lignes sont modifiables ; ce déclencheur contrôle QUELLES colonnes.
-- Un utilisateur non-administrateur ne peut pas changer role_id, company_id, auth_user_id
-- ni is_active (même sur son propre profil). Ces champs ne changent que via un administrateur
-- (administration.manage_users) ou une Edge Function service_role.
-- NB : fonction en SECURITY INVOKER volontairement, pour que current_user reflète le rôle réel
--      (authenticated / service_role) ; les fonctions d'aide appelées sont SECURITY DEFINER.
-- ---------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_profile_privileged_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- Contexte privilégié : setup / Edge Function service_role.
  IF current_user = 'service_role' THEN
    RETURN NEW;
  END IF;
  -- Administrateur applicatif (gère les utilisateurs).
  IF public.is_admin_or_director() OR public.user_has_permission('administration.manage_users') THEN
    RETURN NEW;
  END IF;
  -- Utilisateur standard (ex. édition de son propre profil) : colonnes sensibles verrouillées.
  IF NEW.role_id      IS DISTINCT FROM OLD.role_id
  OR NEW.company_id   IS DISTINCT FROM OLD.company_id
  OR NEW.auth_user_id IS DISTINCT FROM OLD.auth_user_id
  OR NEW.is_active    IS DISTINCT FROM OLD.is_active THEN
    RAISE EXCEPTION 'Modification non autorisée : role_id, company_id, auth_user_id et is_active ne peuvent être changés que par un administrateur (administration.manage_users).';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_protect_privileged ON public.profiles;
CREATE TRIGGER trg_profiles_protect_privileged
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.protect_profile_privileged_columns();

-- ---------------------------------------------------------
-- [4] Numérotation séquentielle des documents (sans trou, par société/type/année)
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.document_counters (
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  document_type TEXT NOT NULL,
  year INTEGER NOT NULL,
  last_number INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT document_counters_pk PRIMARY KEY (company_id, document_type, year)
);

ALTER TABLE public.document_counters ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS document_counters_select ON public.document_counters;
CREATE POLICY document_counters_select ON public.document_counters
FOR SELECT TO authenticated
USING (company_id = public.get_current_company_id());
-- Écriture uniquement via next_document_number() (SECURITY DEFINER).

CREATE OR REPLACE FUNCTION public.next_document_number(
  p_document_type TEXT,
  p_date DATE DEFAULT CURRENT_DATE
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_company UUID := public.get_current_company_id();
  v_year INTEGER := EXTRACT(YEAR FROM COALESCE(p_date, CURRENT_DATE))::int;
  v_n INTEGER;
  v_prefix TEXT;
BEGIN
  IF v_company IS NULL THEN
    RAISE EXCEPTION 'Aucun contexte société authentifié.';
  END IF;
  v_prefix := CASE p_document_type
    WHEN 'devis_client' THEN 'DEV'
    WHEN 'facture_client' THEN 'FAC'
    WHEN 'bon_commande_fournisseur' THEN 'BC'
    ELSE 'DOC'
  END;

  INSERT INTO public.document_counters AS dc (company_id, document_type, year, last_number)
  VALUES (v_company, p_document_type, v_year, 1)
  ON CONFLICT (company_id, document_type, year)
  DO UPDATE SET last_number = dc.last_number + 1, updated_at = now()
  RETURNING last_number INTO v_n;

  RETURN v_prefix || '-' || v_year::text || '-' || lpad(v_n::text, 5, '0');
END;
$$;

REVOKE EXECUTE ON FUNCTION public.next_document_number(TEXT, DATE) FROM PUBLIC;

-- =========================================================
-- PHASE 7 — INDEXES
-- =========================================================

-- Core indexes
CREATE INDEX IF NOT EXISTS idx_profiles_auth_user_id ON public.profiles(auth_user_id);
CREATE INDEX IF NOT EXISTS idx_profiles_company_id ON public.profiles(company_id);
CREATE INDEX IF NOT EXISTS idx_profiles_role_id ON public.profiles(role_id);
CREATE INDEX IF NOT EXISTS idx_roles_company_id ON public.roles(company_id);
CREATE INDEX IF NOT EXISTS idx_user_permissions_company_id ON public.user_permissions(company_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_company_table_created ON public.audit_logs(company_id, table_name, created_at DESC);

-- Finance indexes
CREATE INDEX IF NOT EXISTS idx_financial_accounts_company_id ON public.financial_accounts(company_id);
CREATE INDEX IF NOT EXISTS idx_financial_transactions_company_id ON public.financial_transactions(company_id);
CREATE INDEX IF NOT EXISTS idx_financial_transactions_account_date ON public.financial_transactions(financial_account_id, transaction_date DESC);
CREATE INDEX IF NOT EXISTS idx_financial_transactions_source ON public.financial_transactions(source_type, source_id);
CREATE INDEX IF NOT EXISTS idx_internal_transfers_company_id ON public.internal_transfers(company_id);

-- Tiers / projects
CREATE INDEX IF NOT EXISTS idx_tiers_company_id ON public.tiers(company_id);
CREATE INDEX IF NOT EXISTS idx_tier_type_links_company_id ON public.tier_type_links(company_id);
CREATE INDEX IF NOT EXISTS idx_projects_company_status ON public.projects(company_id, status);
CREATE INDEX IF NOT EXISTS idx_projects_code ON public.projects(company_id, code);
CREATE INDEX IF NOT EXISTS idx_project_phases_project_id ON public.project_phases(project_id);
CREATE INDEX IF NOT EXISTS idx_project_progress_logs_project_id ON public.project_progress_logs(project_id);

-- Documents / purchases
CREATE INDEX IF NOT EXISTS idx_commercial_documents_company_type_status ON public.commercial_documents(company_id, document_type, document_status);
CREATE INDEX IF NOT EXISTS idx_commercial_documents_number ON public.commercial_documents(company_id, document_number);
CREATE INDEX IF NOT EXISTS idx_commercial_documents_project_phase ON public.commercial_documents(project_id, phase_id);
CREATE INDEX IF NOT EXISTS idx_commercial_document_items_document ON public.commercial_document_items(commercial_document_id);
CREATE INDEX IF NOT EXISTS idx_purchase_requests_company_status ON public.purchase_requests(company_id, status);
CREATE INDEX IF NOT EXISTS idx_purchase_requests_project_phase ON public.purchase_requests(project_id, phase_id);
CREATE INDEX IF NOT EXISTS idx_purchase_receptions_project_phase ON public.purchase_receptions(project_id, phase_id);

-- Payments
CREATE INDEX IF NOT EXISTS idx_client_payments_company_date ON public.client_payments(company_id, payment_date DESC);
CREATE INDEX IF NOT EXISTS idx_supplier_payments_company_date ON public.supplier_payments(company_id, payment_date DESC);
CREATE INDEX IF NOT EXISTS idx_subcontractor_payments_company_date ON public.subcontractor_payments(company_id, payment_date DESC);
CREATE INDEX IF NOT EXISTS idx_employee_payments_company_date ON public.employee_payments(company_id, payment_date DESC);
CREATE INDEX IF NOT EXISTS idx_fixed_charge_payments_company_date ON public.fixed_charge_payments(company_id, payment_date DESC);
CREATE INDEX IF NOT EXISTS idx_equipment_payments_company_date ON public.equipment_payments(company_id, payment_date DESC);
CREATE INDEX IF NOT EXISTS idx_tax_payments_company_date ON public.tax_payments(company_id, payment_date DESC);

-- Expenses / stock / HR / equipment
CREATE INDEX IF NOT EXISTS idx_expenses_company_status ON public.expenses(company_id, status);
CREATE INDEX IF NOT EXISTS idx_expenses_project_phase ON public.expenses(project_id, phase_id);
CREATE INDEX IF NOT EXISTS idx_expenses_source ON public.expenses(source_type, source_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_company_item ON public.stock_movements(company_id, stock_item_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_destination_location ON public.stock_movements(destination_stock_location_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_project_phase ON public.stock_movements(project_id, phase_id);
CREATE INDEX IF NOT EXISTS idx_employees_company_active ON public.employees(company_id, is_active);
CREATE INDEX IF NOT EXISTS idx_attendance_project_phase_date ON public.attendance(project_id, phase_id, attendance_date DESC);
CREATE INDEX IF NOT EXISTS idx_equipment_company_status ON public.equipment(company_id, status);
CREATE INDEX IF NOT EXISTS idx_equipment_usage_project_phase ON public.equipment_usage_logs(project_id, phase_id);
CREATE INDEX IF NOT EXISTS idx_equipment_maintenance_company_status ON public.equipment_maintenance(company_id, status);

-- =========================================================
-- PHASE 8 — RLS POLICIES
-- =========================================================

-- Enable RLS on all relevant tables.
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'companies','roles','profiles','permissions','role_permissions','user_permissions','audit_logs',
    'financial_accounts','financial_transactions','internal_transfers',
    'tiers','tier_type_links','tier_contacts','tier_documents',
    'projects','project_phases','project_progress_logs','employees','employee_project_assignments',
    'equipment','equipment_assignments','stock_locations','stock_items','attendance','attendance_items',
    'expense_categories','expenses','purchase_requests','purchase_request_items',
    'commercial_documents','commercial_document_items','purchase_receptions','purchase_reception_items',
    'client_payments','supplier_payments','subcontractor_contracts','subcontractor_payments',
    'employee_payments','fixed_charges','fixed_charge_payments','equipment_payments','tax_payments',
    'stock_movements','equipment_usage_logs','equipment_documents','equipment_maintenance'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
  END LOOP;
END $$;

-- Global lookup table: tier_types readable by authenticated users.
ALTER TABLE public.tier_types ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tier_types_select_authenticated ON public.tier_types;
CREATE POLICY tier_types_select_authenticated ON public.tier_types
FOR SELECT TO authenticated
USING (TRUE);

-- Permissions readable by authenticated users; modifications should be service/admin through secure flows.
DROP POLICY IF EXISTS permissions_select_authenticated ON public.permissions;
CREATE POLICY permissions_select_authenticated ON public.permissions
FOR SELECT TO authenticated
USING (TRUE);

-- Companies: current company only.
DROP POLICY IF EXISTS companies_select_own ON public.companies;
CREATE POLICY companies_select_own ON public.companies
FOR SELECT TO authenticated
USING (id = public.get_current_company_id());

DROP POLICY IF EXISTS companies_update_admin ON public.companies;
CREATE POLICY companies_update_admin ON public.companies
FOR UPDATE TO authenticated
USING (id = public.get_current_company_id() AND public.user_has_permission('administration.manage_company'))
WITH CHECK (id = public.get_current_company_id() AND public.user_has_permission('administration.manage_company'));

-- Profiles: own/company users; user management permission for inserts/updates.
DROP POLICY IF EXISTS profiles_select_company ON public.profiles;
CREATE POLICY profiles_select_company ON public.profiles
FOR SELECT TO authenticated
USING (company_id = public.get_current_company_id());

DROP POLICY IF EXISTS profiles_insert_manage_users ON public.profiles;
CREATE POLICY profiles_insert_manage_users ON public.profiles
FOR INSERT TO authenticated
WITH CHECK (company_id = public.get_current_company_id() AND public.user_has_permission('administration.manage_users'));

DROP POLICY IF EXISTS profiles_update_manage_users_or_self ON public.profiles;
CREATE POLICY profiles_update_manage_users_or_self ON public.profiles
FOR UPDATE TO authenticated
USING (company_id = public.get_current_company_id() AND (public.user_has_permission('administration.manage_users') OR id = public.get_current_profile_id()))
WITH CHECK (company_id = public.get_current_company_id());

-- Roles / role_permissions: global or company roles selectable; management requires administration.manage_roles.
DROP POLICY IF EXISTS roles_select ON public.roles;
CREATE POLICY roles_select ON public.roles
FOR SELECT TO authenticated
USING (company_id IS NULL OR company_id = public.get_current_company_id());

DROP POLICY IF EXISTS roles_manage ON public.roles;
CREATE POLICY roles_manage ON public.roles
FOR ALL TO authenticated
USING ((company_id IS NULL OR company_id = public.get_current_company_id()) AND public.user_has_permission('administration.manage_roles'))
WITH CHECK ((company_id IS NULL OR company_id = public.get_current_company_id()) AND public.user_has_permission('administration.manage_roles'));

DROP POLICY IF EXISTS role_permissions_select ON public.role_permissions;
CREATE POLICY role_permissions_select ON public.role_permissions
FOR SELECT TO authenticated
USING (TRUE);

DROP POLICY IF EXISTS role_permissions_manage ON public.role_permissions;
CREATE POLICY role_permissions_manage ON public.role_permissions
FOR ALL TO authenticated
USING (public.user_has_permission('administration.manage_roles'))
WITH CHECK (public.user_has_permission('administration.manage_roles'));

-- user_permissions tenant isolation.
DROP POLICY IF EXISTS user_permissions_select ON public.user_permissions;
CREATE POLICY user_permissions_select ON public.user_permissions
FOR SELECT TO authenticated
USING (company_id = public.get_current_company_id());

DROP POLICY IF EXISTS user_permissions_manage ON public.user_permissions;
CREATE POLICY user_permissions_manage ON public.user_permissions
FOR ALL TO authenticated
USING (company_id = public.get_current_company_id() AND public.user_has_permission('administration.manage_users'))
WITH CHECK (company_id = public.get_current_company_id() AND public.user_has_permission('administration.manage_users'));

-- Generic module policies for company tables.
CREATE OR REPLACE FUNCTION public.apply_company_module_policies(table_name TEXT, view_perm TEXT, create_perm TEXT, update_perm TEXT, delete_perm TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  EXECUTE format('DROP POLICY IF EXISTS %I_select ON public.%I', table_name || '_tenant', table_name);
  EXECUTE format('DROP POLICY IF EXISTS %I_insert ON public.%I', table_name || '_tenant', table_name);
  EXECUTE format('DROP POLICY IF EXISTS %I_update ON public.%I', table_name || '_tenant', table_name);
  EXECUTE format('DROP POLICY IF EXISTS %I_delete ON public.%I', table_name || '_tenant', table_name);

  EXECUTE format('CREATE POLICY %I_select ON public.%I FOR SELECT TO authenticated USING (company_id = public.get_current_company_id() AND (public.is_admin_or_director() OR public.user_has_permission(%L)))', table_name || '_tenant', table_name, view_perm);
  EXECUTE format('CREATE POLICY %I_insert ON public.%I FOR INSERT TO authenticated WITH CHECK (company_id = public.get_current_company_id() AND (public.is_admin_or_director() OR public.user_has_permission(%L)))', table_name || '_tenant', table_name, create_perm);
  EXECUTE format('CREATE POLICY %I_update ON public.%I FOR UPDATE TO authenticated USING (company_id = public.get_current_company_id() AND (public.is_admin_or_director() OR public.user_has_permission(%L))) WITH CHECK (company_id = public.get_current_company_id() AND (public.is_admin_or_director() OR public.user_has_permission(%L)))', table_name || '_tenant', table_name, update_perm, update_perm);
  EXECUTE format('CREATE POLICY %I_delete ON public.%I FOR DELETE TO authenticated USING (company_id = public.get_current_company_id() AND (public.is_admin_or_director() OR public.user_has_permission(%L)))', table_name || '_tenant', table_name, delete_perm);
END;
$$;

-- Apply policies by module.
SELECT public.apply_company_module_policies('financial_accounts','payments.view','payments.manage','payments.manage','payments.manage');

-- [3] financial_transactions : LECTURE SEULE pour les utilisateurs.
-- Toute écriture passe par les déclencheurs (paiements / transferts / dépenses) qui sont
-- SECURITY DEFINER, et par public.create_financial_adjustment() pour les ajustements.
-- Aucune politique INSERT/UPDATE/DELETE => écriture directe refusée par RLS.
DROP POLICY IF EXISTS financial_transactions_tenant_select ON public.financial_transactions;
DROP POLICY IF EXISTS financial_transactions_tenant_insert ON public.financial_transactions;
DROP POLICY IF EXISTS financial_transactions_tenant_update ON public.financial_transactions;
DROP POLICY IF EXISTS financial_transactions_tenant_delete ON public.financial_transactions;
CREATE POLICY financial_transactions_tenant_select ON public.financial_transactions
FOR SELECT TO authenticated
USING (company_id = public.get_current_company_id() AND (public.is_admin_or_director() OR public.user_has_permission('payments.view')));

SELECT public.apply_company_module_policies('internal_transfers','payments.view','payments.manage','payments.manage','payments.manage');

SELECT public.apply_company_module_policies('tiers','tiers.view','tiers.create','tiers.update','tiers.delete');
SELECT public.apply_company_module_policies('tier_type_links','tiers.view','tiers.create','tiers.update','tiers.delete');
SELECT public.apply_company_module_policies('tier_contacts','tiers.view','tiers.create','tiers.update','tiers.delete');
SELECT public.apply_company_module_policies('tier_documents','tiers.view','tiers.create','tiers.update','tiers.delete');

SELECT public.apply_company_module_policies('projects','projects.view','projects.create','projects.update','projects.delete');
SELECT public.apply_company_module_policies('project_phases','projects.view','projects.manage_phases','projects.manage_phases','projects.manage_phases');
SELECT public.apply_company_module_policies('project_progress_logs','projects.view','projects.update','projects.update','projects.delete');

SELECT public.apply_company_module_policies('commercial_documents','documents.view','documents.create','documents.update','documents.update');
SELECT public.apply_company_module_policies('commercial_document_items','documents.view','documents.create','documents.update','documents.update');

SELECT public.apply_company_module_policies('purchase_requests','achats.view','achats.create_request','achats.validate_director_first','achats.validate_director_first');
SELECT public.apply_company_module_policies('purchase_request_items','achats.view','achats.create_request','achats.create_request','achats.create_request');
SELECT public.apply_company_module_policies('purchase_receptions','achats.view','achats.confirm_reception','achats.confirm_reception','achats.confirm_reception');
SELECT public.apply_company_module_policies('purchase_reception_items','achats.view','achats.confirm_reception','achats.confirm_reception','achats.confirm_reception');

SELECT public.apply_company_module_policies('client_payments','payments.view','payments.create','payments.manage','payments.manage');
SELECT public.apply_company_module_policies('supplier_payments','payments.view','payments.create','payments.manage','payments.manage');
SELECT public.apply_company_module_policies('subcontractor_contracts','payments.view','payments.create','payments.manage','payments.manage');
SELECT public.apply_company_module_policies('subcontractor_payments','payments.view','payments.create','payments.manage','payments.manage');
SELECT public.apply_company_module_policies('employee_payments','payments.view','payments.create','payments.manage','payments.manage');
SELECT public.apply_company_module_policies('fixed_charges','payments.view','payments.create','payments.manage','payments.manage');
SELECT public.apply_company_module_policies('fixed_charge_payments','payments.view','payments.create','payments.manage','payments.manage');
SELECT public.apply_company_module_policies('equipment_payments','payments.view','payments.create','payments.manage','payments.manage');
SELECT public.apply_company_module_policies('tax_payments','payments.view','payments.create','payments.manage','payments.manage');

SELECT public.apply_company_module_policies('expense_categories','expenses.view','expenses.create','expenses.manage','expenses.manage');
SELECT public.apply_company_module_policies('expenses','expenses.view','expenses.create','expenses.manage','expenses.manage');

SELECT public.apply_company_module_policies('stock_locations','stock.view','stock.manage','stock.manage','stock.manage');
SELECT public.apply_company_module_policies('stock_items','stock.view','stock.manage','stock.manage','stock.manage');
SELECT public.apply_company_module_policies('stock_movements','stock.view','stock.create_movement','stock.manage','stock.manage');

SELECT public.apply_company_module_policies('employees','rh.view','rh.manage','rh.manage','rh.manage');
SELECT public.apply_company_module_policies('employee_project_assignments','rh.view','rh.manage','rh.manage','rh.manage');
SELECT public.apply_company_module_policies('attendance','pointage.view','pointage.create','pointage.manage','pointage.manage');
SELECT public.apply_company_module_policies('attendance_items','pointage.view','pointage.create','pointage.manage','pointage.manage');

SELECT public.apply_company_module_policies('equipment','equipment.view','equipment.manage','equipment.manage','equipment.manage');
SELECT public.apply_company_module_policies('equipment_assignments','equipment.view','equipment.manage','equipment.manage','equipment.manage');
SELECT public.apply_company_module_policies('equipment_usage_logs','equipment.view','equipment.manage','equipment.manage','equipment.manage');
SELECT public.apply_company_module_policies('equipment_documents','equipment.view','equipment.manage','equipment.manage','equipment.manage');
SELECT public.apply_company_module_policies('equipment_maintenance','equipment.view','equipment.manage','equipment.manage','equipment.manage');

REVOKE EXECUTE ON FUNCTION public.apply_company_module_policies(TEXT,TEXT,TEXT,TEXT,TEXT) FROM PUBLIC;

-- Audit logs: selectable by admin/director; immutable for normal users.
DROP POLICY IF EXISTS audit_logs_select_admin ON public.audit_logs;
CREATE POLICY audit_logs_select_admin ON public.audit_logs
FOR SELECT TO authenticated
USING (company_id = public.get_current_company_id() AND public.is_admin_or_director());

-- =========================================================
-- PHASE 9 — STORAGE BUCKETS AND POLICIES
-- =========================================================

INSERT INTO storage.buckets (id, name, public)
VALUES
  ('documents-commerciaux','documents-commerciaux',FALSE),
  ('justificatifs-depenses','justificatifs-depenses',FALSE),
  ('documents-tiers','documents-tiers',FALSE),
  ('documents-equipements','documents-equipements',FALSE),
  ('logos-societe','logos-societe',FALSE)
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;

DROP POLICY IF EXISTS storage_select_company_files ON storage.objects;
CREATE POLICY storage_select_company_files ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id IN ('documents-commerciaux','justificatifs-depenses','documents-tiers','documents-equipements','logos-societe')
  AND public.safe_uuid((storage.foldername(name))[1]) = public.get_current_company_id()
);

DROP POLICY IF EXISTS storage_insert_company_files ON storage.objects;
CREATE POLICY storage_insert_company_files ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
  bucket_id IN ('documents-commerciaux','justificatifs-depenses','documents-tiers','documents-equipements','logos-societe')
  AND public.safe_uuid((storage.foldername(name))[1]) = public.get_current_company_id()
);

DROP POLICY IF EXISTS storage_update_company_files ON storage.objects;
CREATE POLICY storage_update_company_files ON storage.objects
FOR UPDATE TO authenticated
USING (
  bucket_id IN ('documents-commerciaux','justificatifs-depenses','documents-tiers','documents-equipements','logos-societe')
  AND public.safe_uuid((storage.foldername(name))[1]) = public.get_current_company_id()
)
WITH CHECK (
  bucket_id IN ('documents-commerciaux','justificatifs-depenses','documents-tiers','documents-equipements','logos-societe')
  AND public.safe_uuid((storage.foldername(name))[1]) = public.get_current_company_id()
);

DROP POLICY IF EXISTS storage_delete_company_files ON storage.objects;
CREATE POLICY storage_delete_company_files ON storage.objects
FOR DELETE TO authenticated
USING (
  bucket_id IN ('documents-commerciaux','justificatifs-depenses','documents-tiers','documents-equipements','logos-societe')
  AND public.safe_uuid((storage.foldername(name))[1]) = public.get_current_company_id()
  AND (public.is_admin_or_director() OR public.user_has_permission('administration.manage_company'))
);

-- =========================================================
-- PHASE 10 — MINIMAL SEEDS: ROLES, PERMISSIONS, TIER TYPES
-- =========================================================

INSERT INTO public.roles (company_id, name, description, is_system_role)
VALUES
  (NULL, 'Admin', 'Administrateur système et société', TRUE),
  (NULL, 'Directeur', 'Direction générale', TRUE),
  (NULL, 'Comptable', 'Comptabilité et paiements', TRUE),
  (NULL, 'Chef Chantier', 'Gestion chantier', TRUE),
  (NULL, 'RH', 'Ressources humaines', TRUE),
  (NULL, 'Service Achat', 'Achats et suivi fournisseurs', TRUE)
ON CONFLICT DO NOTHING;

INSERT INTO public.permissions (code, label, module, action)
VALUES
  ('dashboard.view','Voir dashboard','dashboard','view'),
  ('projects.view','Voir projets','projects','view'),
  ('projects.create','Créer projets','projects','create'),
  ('projects.update','Modifier projets','projects','update'),
  ('projects.delete','Supprimer projets','projects','delete'),
  ('projects.manage_phases','Gérer phases projet','projects','manage_phases'),
  ('tiers.view','Voir tiers','tiers','view'),
  ('tiers.create','Créer tiers','tiers','create'),
  ('tiers.update','Modifier tiers','tiers','update'),
  ('tiers.delete','Supprimer tiers','tiers','delete'),
  ('documents.view','Voir documents','documents','view'),
  ('documents.create','Créer documents','documents','create'),
  ('documents.update','Modifier documents','documents','update'),
  ('documents.validate','Valider documents','documents','validate'),
  ('documents.export_pdf','Exporter PDF','documents','export_pdf'),
  ('payments.view','Voir paiements','payments','view'),
  ('payments.create','Créer paiements','payments','create'),
  ('payments.validate','Valider paiements','payments','validate'),
  ('payments.manage','Gérer paiements','payments','manage'),
  ('expenses.view','Voir dépenses','expenses','view'),
  ('expenses.create','Créer dépenses','expenses','create'),
  ('expenses.validate_chef','Validation chef chantier','expenses','validate_chef'),
  ('expenses.validate_director','Validation directeur','expenses','validate_director'),
  ('expenses.manage','Gérer dépenses','expenses','manage'),
  ('achats.view','Voir achats','achats','view'),
  ('achats.create_request','Créer demande achat','achats','create_request'),
  ('achats.validate_director_first','Validation directeur 1','achats','validate_director_first'),
  ('achats.convert_to_bon_commande','Convertir en bon commande','achats','convert_to_bon_commande'),
  ('achats.manage_supplier_followup','Suivi fournisseur','achats','manage_supplier_followup'),
  ('achats.validate_director_second','Validation directeur 2','achats','validate_director_second'),
  ('achats.confirm_reception','Confirmer réception','achats','confirm_reception'),
  ('stock.view','Voir stock','stock','view'),
  ('stock.manage','Gérer stock','stock','manage'),
  ('stock.create_movement','Créer mouvement stock','stock','create_movement'),
  ('rh.view','Voir RH','rh','view'),
  ('rh.manage','Gérer RH','rh','manage'),
  ('pointage.view','Voir pointage','pointage','view'),
  ('pointage.create','Créer pointage','pointage','create'),
  ('pointage.manage','Gérer pointage','pointage','manage'),
  ('equipment.view','Voir équipements','equipment','view'),
  ('equipment.manage','Gérer équipements','equipment','manage'),
  ('administration.view','Voir administration','administration','view'),
  ('administration.manage_users','Gérer utilisateurs','administration','manage_users'),
  ('administration.manage_roles','Gérer rôles','administration','manage_roles'),
  ('administration.manage_company','Gérer société','administration','manage_company'),
  ('rapports.view','Voir rapports','rapports','view'),
  ('rapports.export','Exporter rapports','rapports','export')
ON CONFLICT (code) DO UPDATE SET label = EXCLUDED.label, module = EXCLUDED.module, action = EXCLUDED.action;

-- Admin receives all permissions.
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.name = 'Admin'
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Directeur receives broad operational permissions except low-level role management by default.
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.code IN (
  'dashboard.view','projects.view','projects.create','projects.update','projects.manage_phases',
  'tiers.view','tiers.create','tiers.update','documents.view','documents.create','documents.update','documents.validate','documents.export_pdf',
  'payments.view','payments.validate','payments.manage','expenses.view','expenses.create','expenses.validate_director','expenses.manage',
  'achats.view','achats.validate_director_first','achats.validate_director_second','stock.view','stock.manage',
  'rh.view','pointage.view','pointage.manage','equipment.view','equipment.manage','administration.view','administration.manage_company',
  'rapports.view','rapports.export'
)
WHERE r.name = 'Directeur'
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Comptable.
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.code IN (
  'dashboard.view','tiers.view','documents.view','documents.create','documents.update','documents.export_pdf',
  'payments.view','payments.create','payments.manage','expenses.view','rapports.view','rapports.export'
)
WHERE r.name = 'Comptable'
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Chef Chantier.
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.code IN (
  'dashboard.view','projects.view','expenses.view','expenses.create','expenses.validate_chef',
  'achats.view','achats.create_request','achats.confirm_reception','stock.view','pointage.view','pointage.create','equipment.view'
)
WHERE r.name = 'Chef Chantier'
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- RH.
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.code IN ('dashboard.view','rh.view','rh.manage','pointage.view','rapports.view')
WHERE r.name = 'RH'
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Service Achat.
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.code IN (
  'dashboard.view','tiers.view','tiers.create','tiers.update','achats.view','achats.convert_to_bon_commande',
  'achats.manage_supplier_followup','achats.create_request','documents.view','documents.create','documents.update','stock.view'
)
WHERE r.name = 'Service Achat'
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO public.tier_types (code, label)
VALUES
  ('client','Client'),
  ('fournisseur','Fournisseur'),
  ('sous_traitant','Sous-traitant'),
  ('transporteur','Transporteur'),
  ('bureau_etudes','Bureau d''études'),
  ('architecte','Architecte'),
  ('ingenieur_conseil','Ingénieur conseil'),
  ('administration','Administration'),
  ('banque','Banque'),
  ('assurance','Assurance'),
  ('autre','Autre')
ON CONFLICT (code) DO UPDATE SET label = EXCLUDED.label;

-- Company bootstrap helper for creating a main stock after a company exists.
CREATE OR REPLACE FUNCTION public.create_main_stock_for_company(p_company_id UUID, p_created_by UUID DEFAULT NULL)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_stock_id UUID;
BEGIN
  INSERT INTO public.stock_locations (company_id, name, type, is_main, is_active, created_by)
  VALUES (p_company_id, 'Stock principal', 'principal', TRUE, TRUE, p_created_by)
  ON CONFLICT (company_id, name) DO UPDATE
    SET is_main = TRUE, is_active = TRUE, updated_at = now()
  RETURNING id INTO v_stock_id;

  RETURN v_stock_id;
END;
$$;

-- =========================================================
-- PHASE 11 — GRANTS (rôle Supabase "authenticated")
-- RLS reste la barrière de sécurité : ces GRANT donnent seulement le privilège
-- de table ; chaque ligne reste filtrée par les policies. Indispensable pour éviter
-- les erreurs "permission denied for table ..." malgré des policies correctes.
-- =========================================================
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- Fonctions exposées à l'application (RPC).
GRANT EXECUTE ON FUNCTION public.create_financial_adjustment(UUID,TEXT,NUMERIC,DATE,TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.next_document_number(TEXT, DATE) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_main_stock_for_company(UUID, UUID) TO authenticated;

-- Tables/fonctions créées ultérieurement héritent des mêmes privilèges.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO authenticated;

COMMIT;

-- END ERP BTP V1 schema reference
