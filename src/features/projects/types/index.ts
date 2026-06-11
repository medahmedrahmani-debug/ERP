export type ProjectStatus = 'brouillon' | 'en_preparation' | 'en_cours' | 'en_pause' | 'termine' | 'cloture' | 'annule';

export interface Project {
  id: string;
  company_id: string;
  code: string;
  name: string;
  client_tier_id?: string;
  location?: string;
  project_type?: string;
  budget_planned: number;
  start_date?: string;
  planned_end_date?: string;
  duration_days?: number;
  progress_auto: number;
  progress_manual?: number;
  progress_final: number;
  status: ProjectStatus;
  responsible_user_id?: string;
  description?: string;
  created_by?: string;
  created_at?: string;
  updated_at?: string;

  // Relations
  client?: { id: string; name: string; is_active: boolean };
  responsible?: { id: string; full_name: string; is_active: boolean };
}

export interface ProjectPhase {
  id: string;
  company_id: string;
  project_id: string;
  name: string;
  description?: string;
  budget_planned: number;
  start_date?: string;
  planned_end_date?: string;
  progress_percent: number;
  status: ProjectStatus;
  observation?: string;
  sort_order: number;
  created_at?: string;
  updated_at?: string;
}

export interface ProjectDashboardInfo {
  totalBudget: number;
  totalExpenses: number;
  phaseCount: number;
  overallProgress: number;
}
