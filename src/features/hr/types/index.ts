export type EmployeeType = 'ouvrier' | 'employe_bureau' | 'chef_chantier' | 'chauffeur' | 'conducteur_engin' | 'autre';
export type PaymentType = 'journalier' | 'mensuel' | 'horaire';

export interface Employee {
  id: string;
  company_id: string;
  full_name: string;
  phone: string | null;
  cin: string | null;
  job_title: string | null;
  employee_type: EmployeeType;
  payment_type: PaymentType;
  daily_rate: number | null;
  monthly_salary: number | null;
  hourly_rate: number | null;
  is_active: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
  assignments?: EmployeeProjectAssignment[];
}

export interface EmployeeProjectAssignment {
  id: string;
  company_id: string;
  employee_id: string;
  project_id: string;
  phase_id: string | null;
  start_date: string | null;
  end_date: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  // Relations:
  project?: {
    id: string;
    name: string;
    status: string;
  };
  phase?: {
    id: string;
    name: string;
  };
}
