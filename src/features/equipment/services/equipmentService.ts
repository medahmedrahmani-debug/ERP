import { supabase } from '../../../lib/supabase';
import type { 
  Equipment, 
  EquipmentAssignment, 
  EquipmentUsageLog, 
  EquipmentDocument, 
  EquipmentMaintenance 
} from '../types';

export const equipmentService = {
  // ==========================================
  // EQUIPMENT (CRUD)
  // ==========================================
  async getEquipments(companyId: string): Promise<Equipment[]> {
    const { data, error } = await supabase
      .from('equipment')
      .select('*')
      .eq('company_id', companyId)
      .order('name');
    if (error) throw error;
    return data as Equipment[];
  },

  async getEquipmentById(id: string): Promise<Equipment> {
    const { data, error } = await supabase
      .from('equipment')
      .select('*')
      .eq('id', id)
      .single();
    if (error) throw error;
    return data as Equipment;
  },

  async createEquipment(equipment: Partial<Equipment>): Promise<Equipment> {
    const { data, error } = await supabase
      .from('equipment')
      .insert(equipment)
      .select()
      .single();
    if (error) throw error;
    return data as Equipment;
  },

  async updateEquipment(id: string, equipment: Partial<Equipment>): Promise<Equipment> {
    const { data, error } = await supabase
      .from('equipment')
      .update({ ...equipment, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data as Equipment;
  },

  async deleteEquipment(id: string): Promise<void> {
    const { error } = await supabase
      .from('equipment')
      .delete()
      .eq('id', id);
    if (error) throw error;
  },

  // ==========================================
  // ASSIGNMENTS
  // ==========================================
  async getAssignments(equipmentId: string): Promise<EquipmentAssignment[]> {
    const { data, error } = await supabase
      .from('equipment_assignments')
      .select(`
        *,
        project:projects(name),
        phase:project_phases(name),
        assigner:profiles!equipment_assignments_assigned_by_fkey(full_name)
      `)
      .eq('equipment_id', equipmentId)
      .order('start_date', { ascending: false });
    if (error) throw error;
    return data as EquipmentAssignment[];
  },

  async saveAssignment(assignment: Partial<EquipmentAssignment>): Promise<EquipmentAssignment> {
    if (assignment.id) {
      const { data, error } = await supabase
        .from('equipment_assignments')
        .update({ ...assignment, updated_at: new Date().toISOString() })
        .eq('id', assignment.id)
        .select()
        .single();
      if (error) throw error;
      return data as EquipmentAssignment;
    } else {
      const { data, error } = await supabase
        .from('equipment_assignments')
        .insert(assignment)
        .select()
        .single();
      if (error) throw error;
      return data as EquipmentAssignment;
    }
  },

  async deleteAssignment(id: string): Promise<void> {
    const { error } = await supabase
      .from('equipment_assignments')
      .delete()
      .eq('id', id);
    if (error) throw error;
  },

  // ==========================================
  // USAGE LOGS
  // ==========================================
  async getUsageLogs(equipmentId: string): Promise<EquipmentUsageLog[]> {
    const { data, error } = await supabase
      .from('equipment_usage_logs')
      .select(`
        *,
        project:projects(name),
        phase:project_phases(name),
        creator:profiles!equipment_usage_logs_created_by_fkey(full_name)
      `)
      .eq('equipment_id', equipmentId)
      .order('usage_date', { ascending: false });
    if (error) throw error;
    return data as EquipmentUsageLog[];
  },

  async saveUsageLog(log: Partial<EquipmentUsageLog>): Promise<EquipmentUsageLog> {
    if (log.id) {
      const { data, error } = await supabase
        .from('equipment_usage_logs')
        .update(log)
        .eq('id', log.id)
        .select()
        .single();
      if (error) throw error;
      return data as EquipmentUsageLog;
    } else {
      const { data, error } = await supabase
        .from('equipment_usage_logs')
        .insert(log)
        .select()
        .single();
      if (error) throw error;
      return data as EquipmentUsageLog;
    }
  },

  async deleteUsageLog(id: string): Promise<void> {
    const { error } = await supabase
      .from('equipment_usage_logs')
      .delete()
      .eq('id', id);
    if (error) throw error;
  },

  // ==========================================
  // MAINTENANCE
  // ==========================================
  async getMaintenance(equipmentId: string): Promise<EquipmentMaintenance[]> {
    const { data, error } = await supabase
      .from('equipment_maintenance')
      .select('*')
      .eq('equipment_id', equipmentId)
      .order('planned_date', { ascending: false });
    if (error) throw error;
    return data as EquipmentMaintenance[];
  },

  async getAllPlannedMaintenances(companyId: string): Promise<EquipmentMaintenance[]> {
    const { data, error } = await supabase
      .from('equipment_maintenance')
      .select('*, equipment(name)')
      .eq('company_id', companyId)
      .in('status', ['planned', 'due_soon'])
      .not('planned_date', 'is', null)
      .order('planned_date', { ascending: true });
    
    if (error) throw error;
    return data as EquipmentMaintenance[];
  },

  async saveMaintenance(maintenance: Partial<EquipmentMaintenance>): Promise<EquipmentMaintenance> {
    if (maintenance.id) {
      const { data, error } = await supabase
        .from('equipment_maintenance')
        .update({ ...maintenance, updated_at: new Date().toISOString() })
        .eq('id', maintenance.id)
        .select()
        .single();
      if (error) throw error;
      return data as EquipmentMaintenance;
    } else {
      const { data, error } = await supabase
        .from('equipment_maintenance')
        .insert(maintenance)
        .select()
        .single();
      if (error) throw error;
      return data as EquipmentMaintenance;
    }
  },

  async deleteMaintenance(id: string): Promise<void> {
    const { error } = await supabase
      .from('equipment_maintenance')
      .delete()
      .eq('id', id);
    if (error) throw error;
  },

  // ==========================================
  // DOCUMENTS
  // ==========================================
  async getDocuments(equipmentId: string): Promise<EquipmentDocument[]> {
    const { data, error } = await supabase
      .from('equipment_documents')
      .select('*')
      .eq('equipment_id', equipmentId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data as EquipmentDocument[];
  },

  async uploadDocument(
    companyId: string, 
    equipmentId: string, 
    file: File, 
    documentData: Partial<EquipmentDocument>
  ): Promise<EquipmentDocument> {
    // 1. Upload file
    const fileExt = file.name.split('.').pop();
    const fileName = `${companyId}/${equipmentId}/${Math.random().toString(36).substring(2)}_${Date.now()}.${fileExt}`;

    const { error: uploadError } = await supabase.storage
      .from('documents-equipements')
      .upload(fileName, file);

    if (uploadError) throw uploadError;

    // 2. Get public URL
    const { data: { publicUrl } } = supabase.storage
      .from('documents-equipements')
      .getPublicUrl(fileName);

    // 3. Save to database
    const { data, error } = await supabase
      .from('equipment_documents')
      .insert({
        company_id: companyId,
        equipment_id: equipmentId,
        document_url: publicUrl,
        ...documentData
      })
      .select()
      .single();

    if (error) throw error;
    return data as EquipmentDocument;
  },

  async deleteDocument(id: string, url: string): Promise<void> {
    // Attempt to delete from storage if it belongs to this bucket
    try {
      if (url.includes('documents-equipements')) {
        const path = url.split('documents-equipements/').pop();
        if (path) {
          await supabase.storage.from('documents-equipements').remove([path]);
        }
      }
    } catch (e) {
      console.warn("Storage deletion error", e);
    }
    
    // Delete from db
    const { error } = await supabase
      .from('equipment_documents')
      .delete()
      .eq('id', id);
    if (error) throw error;
  }
};
