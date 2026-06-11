export type EquipmentType = 'vehicule' | 'engin' | 'materiel_chantier' | 'outil' | 'autre';
export type OwnershipType = 'propriete' | 'location' | 'leasing' | 'sous_traite';
export type EquipmentStatus = 'disponible' | 'affecte_projet' | 'en_maintenance' | 'en_panne' | 'hors_service' | 'vendu';
export type MaintenanceStatus = 'planned' | 'due_soon' | 'done' | 'cancelled';

export interface Equipment {
  id: string;
  company_id: string;
  name: string;
  equipment_type: EquipmentType;
  ownership_type: OwnershipType;
  registration_number: string | null;
  current_km: number | null;
  current_engine_hours: number | null;
  status: EquipmentStatus;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface EquipmentAssignment {
  id: string;
  company_id: string;
  equipment_id: string;
  project_id: string;
  phase_id: string | null;
  start_date: string | null;
  end_date: string | null;
  assigned_by: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  
  // Joins
  project?: { name: string };
  phase?: { name: string };
  assigner?: { full_name: string };
}

export interface EquipmentUsageLog {
  id: string;
  company_id: string;
  equipment_id: string;
  project_id: string | null;
  phase_id: string | null;
  usage_date: string;
  km_start: number | null;
  km_end: number | null;
  hours_start: number | null;
  hours_end: number | null;
  fuel_quantity: number | null;
  fuel_cost: number | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;

  // Joins
  project?: { name: string };
  phase?: { name: string };
  creator?: { full_name: string };
}

export interface EquipmentDocument {
  id: string;
  company_id: string;
  equipment_id: string;
  document_type: string | null;
  document_name: string;
  document_url: string;
  expiry_date: string | null;
  notes: string | null;
  created_at: string;
}

export interface EquipmentMaintenance {
  id: string;
  company_id: string;
  equipment_id: string;
  maintenance_type: string;
  planned_date: string | null;
  planned_km: number | null;
  planned_engine_hours: number | null;
  done_date: string | null;
  status: MaintenanceStatus;
  cost: number;
  notes: string | null;
  created_at: string;
  updated_at: string;

  // Joins
  equipment?: { name: string };
}
