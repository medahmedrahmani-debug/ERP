export type AttendanceStatus = 'brouillon' | 'valide' | 'annule';
export type PresenceStatus = 'present' | 'absent' | 'demi_journee' | 'heures' | 'conge' | 'maladie';

export interface Attendance {
  id: string;
  company_id: string;
  project_id: string;
  phase_id: string | null;
  attendance_date: string;
  created_by: string | null;
  status: AttendanceStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
  
  // Joints optionnels (relations)
  project?: { name: string };
  phase?: { name: string } | null;
  created_by_user?: { full_name: string };
}

export interface AttendanceItem {
  id: string;
  company_id: string;
  attendance_id: string;
  employee_id: string;
  presence_status: PresenceStatus;
  hours_worked: number;
  day_fraction: number;
  calculated_cost: number;
  notes: string | null;
  created_at: string;
  
  // Joint optionnel
  employee?: { full_name: string; job_title: string | null };
}

export interface EmployeeForAttendance {
  id: string;
  full_name: string;
  job_title: string | null;
}

export interface AttendanceReportItem {
  id: string;
  employee_id: string;
  presence_status: PresenceStatus;
  hours_worked: number;
  day_fraction: number;
  notes: string | null;
  employee_name: string;
  employee_phone: string | null;
  employee_type: string;
  attendance_date: string;
  project_name: string;
}

export interface EmployeeIndexItem {
  id: string;
  full_name: string;
  phone: string | null;
  cin: string | null;
  job_title: string | null;
  employee_type: string;
  remuneration_type: string | null;
  is_active: boolean;
  current_project_name: string | null;
}
