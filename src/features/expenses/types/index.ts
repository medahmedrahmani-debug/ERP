export type ExpenseStatus = 
  | 'brouillon'
  | 'en_attente_chef_chantier'
  | 'en_attente_directeur'
  | 'validee'
  | 'rejetee'
  | 'annulee';

export type ExpenseSourceType = 
  | 'purchase_reception'
  | 'attendance'
  | 'direct_expense'
  | 'equipment_usage'
  | 'manual_entry'
  | 'stock_movement';

export type PaymentMethod = 
  | 'banque'
  | 'caisse'
  | 'non_paye'
  | 'autre';

export interface ExpenseCategory {
  id: string;
  company_id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Project {
  id: string;
  name: string;
  status: string;
}

export interface ProjectPhase {
  id: string;
  name: string;
  sort_order: number;
}


export interface Expense {
  id: string;
  company_id: string;
  project_id: string | null;
  phase_id: string | null;
  category_id: string | null;
  equipment_id: string | null;
  tier_id: string | null;
  financial_account_id: string | null;
  amount: number;
  expense_date: string;
  payment_method: PaymentMethod | null;
  source_type: ExpenseSourceType;
  source_id: string | null;
  justificatif_url: string | null;
  description: string | null;
  status: ExpenseStatus;
  chef_chantier_validated_by: string | null;
  chef_chantier_validated_at: string | null;
  chef_chantier_comment: string | null;
  director_validated_by: string | null;
  director_validated_at: string | null;
  director_comment: string | null;
  rejected_by: string | null;
  rejected_at: string | null;
  rejection_reason: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;

  // Joined fields for display
  project?: { name: string };
  phase?: { name: string };
  category?: { name: string };
  equipment?: { name: string };
  tier?: { name: string };
  creator?: { full_name: string };
}
