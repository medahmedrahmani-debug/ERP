import { supabase } from '../../../lib/supabase';
import type { Attendance, AttendanceItem, EmployeeForAttendance, EmployeeIndexItem, AttendanceReportItem } from '../types';

export const attendanceService = {
  /**
   * Récupère la liste des pointages
   */
  async getAttendances(companyId: string): Promise<Attendance[]> {
    const { data, error } = await supabase
      .from('attendance')
      .select(`
        *,
        project:projects(name)
      `)
      .eq('company_id', companyId)
      .order('attendance_date', { ascending: false });

    if (error) throw error;
    return data as Attendance[];
  },

  /**
   * Vérifie si un pointage existe déjà pour ce projet, phase et date
   */
  async checkExistingAttendance(companyId: string, projectId: string, date: string): Promise<Attendance | null> {
    const query = supabase
      .from('attendance')
      .select('*')
      .eq('company_id', companyId)
      .eq('project_id', projectId)
      .eq('attendance_date', date);

    const { data, error } = await query.maybeSingle();
    
    if (error) throw error;
    return data as Attendance | null;
  },

  /**
   * Récupère un pointage spécifique et ses lignes (items)
   */
  async getAttendanceById(id: string): Promise<{ attendance: Attendance, items: AttendanceItem[] }> {
    const { data: attendance, error: attError } = await supabase
      .from('attendance')
      .select(`
        *,
        project:projects(name)
      `)
      .eq('id', id)
      .single();

    if (attError) throw attError;

    const { data: items, error: itemsError } = await supabase
      .from('attendance_items')
      .select(`
        *,
        employee:employees(full_name, job_title)
      `)
      .eq('attendance_id', id);

    if (itemsError) throw itemsError;

    return { attendance: attendance as Attendance, items: items as AttendanceItem[] };
  },

  /**
   * Récupère les employés actifs et affectés à un projet à une date donnée
   */
  async getEmployeesForProjectAtDate(projectId: string, targetDate: string): Promise<EmployeeForAttendance[]> {
    // Étape 1 : Récupérer toutes les affectations du projet actives à cette date
    const { data: assignments, error: assignError } = await supabase
      .from('employee_project_assignments')
      .select(`
        employee_id,
        employees (
          id,
          full_name,
          job_title,
          is_active
        )
      `)
      .eq('project_id', projectId)
      .lte('start_date', targetDate);

    if (assignError) throw assignError;

    // Étape 2 : Filtrer les affectations dont end_date est NULL ou >= targetDate
    // et dont l'employé est is_active
    const validEmployees: EmployeeForAttendance[] = [];
    
    assignments?.forEach((assignment: { employees: { id: string; full_name: string; job_title: string | null; is_active: boolean } | { id: string; full_name: string; job_title: string | null; is_active: boolean }[] | null; end_date?: string | null }) => {
      // Supabase peut parfois renvoyer un tableau même pour une relation one-to-one si mal configuré
      const empData = Array.isArray(assignment.employees) ? assignment.employees[0] : assignment.employees;
      if (!empData || !empData.is_active) return;
      
      // La requête SQL lte/gte sur la date de fin est complexe si elle est null,
      // on le filtre en Javascript pour plus de sécurité et de propreté
      if (assignment.end_date && assignment.end_date < targetDate) {
        return;
      }

      // Eviter les doublons potentiels (si un employé a plusieurs affectations sur le même projet)
      if (!validEmployees.find(e => e.id === empData.id)) {
        validEmployees.push({
          id: empData.id,
          full_name: empData.full_name,
          job_title: empData.job_title
        });
      }
    });

    // Tri alphabétique
    return validEmployees.sort((a, b) => a.full_name.localeCompare(b.full_name));
  },

  /**
   * Enregistre le pointage (Création ou Mise à jour de l'en-tête et des lignes)
   */
  async saveAttendance(
    companyId: string, 
    userId: string,
    attendanceData: Partial<Attendance>, 
    itemsData: Partial<AttendanceItem>[]
  ): Promise<string> {
    
    let attendanceId = attendanceData.id;

    // 1. Gérer l'en-tête (attendance)
    if (attendanceId) {
      // Mise à jour
      const { error } = await supabase
        .from('attendance')
        .update({
          status: attendanceData.status,
          notes: attendanceData.notes,
          updated_at: new Date().toISOString()
        })
        .eq('id', attendanceId);
        
      if (error) throw error;
    } else {
      // Création
      const { data, error } = await supabase
        .from('attendance')
        .insert({
          company_id: companyId,
          project_id: attendanceData.project_id,
          phase_id: null,
          attendance_date: attendanceData.attendance_date,
          status: attendanceData.status || 'brouillon',
          notes: attendanceData.notes,
          created_by: userId
        })
        .select()
        .single();
        
      if (error) throw error;
      attendanceId = data.id;
    }

    // 2. Gérer les lignes (attendance_items)
    if (!attendanceId) throw new Error("ID du pointage non trouvé");

    // Pour éviter une suppression totale, nous allons utiliser upsert.
    // L'upsert sur attendance_items se basera sur la contrainte UNIQUE (attendance_id, employee_id)
    // Mais Supabase demande souvent de préciser la PK si on veut upsert. 
    // Sinon, on peut simplement récupérer les lignes existantes et mettre à jour / insérer.
    
    const { data: existingItems, error: fetchErr } = await supabase
      .from('attendance_items')
      .select('id, employee_id')
      .eq('attendance_id', attendanceId);
      
    if (fetchErr) throw fetchErr;
    
    const existingMap = new Map(existingItems?.map(i => [i.employee_id, i.id]));

    const itemsToUpsert = itemsData.map(item => {
      const existingId = existingMap.get(item.employee_id as string);
      return {
        ...(existingId ? { id: existingId } : {}), // Garder l'ID si ça existe déjà pour l'UPSERT
        company_id: companyId,
        attendance_id: attendanceId,
        employee_id: item.employee_id,
        presence_status: item.presence_status,
        hours_worked: item.hours_worked || 0,
        day_fraction: item.day_fraction || 0,
        calculated_cost: 0, // Strictement 0 comme demandé (pas de données financières)
        notes: item.notes || null
      };
    });

    if (itemsToUpsert.length > 0) {
      const { error: upsertErr } = await supabase
        .from('attendance_items')
        .upsert(itemsToUpsert, { onConflict: 'attendance_id, employee_id' }); // Supposant que cette contrainte fonctionne sur upsert
        
      if (upsertErr) {
        // Fallback sans utiliser onConflict explicite (parfois Supabase a besoin du nom exact de la contrainte)
        const { error: upsertFallbackErr } = await supabase
          .from('attendance_items')
          .upsert(itemsToUpsert);
        if (upsertFallbackErr) throw upsertFallbackErr;
      }
    }

    return attendanceId;
  },

  /**
   * Supprime physiquement une ligne de pointage enregistrée
   */
  async deleteAttendanceItem(itemId: string): Promise<void> {
    const { error } = await supabase
      .from('attendance_items')
      .delete()
      .eq('id', itemId);
      
    if (error) throw error;
  },

  /**
   * Récupère l'index des employés pour la vue rapide (Onglet 3)
   */
  async getEmployeeIndex(companyId: string): Promise<EmployeeIndexItem[]> {
    const today = new Date().toISOString().split('T')[0];
    
    // 1. Get employees
    const { data: emps, error: empError } = await supabase
      .from('employees')
      .select(`
        id, full_name, phone, cin, job_title, employee_type, remuneration_type, is_active,
        assignments:employee_project_assignments(project_id, start_date, end_date, project:projects(name))
      `)
      .eq('company_id', companyId)
      .order('full_name');
      
    if (empError) throw empError;
    
    // 2. Map and find current project
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (emps as any[]).map(emp => {
      let currentProjectName: string | null = null;
      if (emp.assignments && Array.isArray(emp.assignments)) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const activeAssig = emp.assignments.find((a: any) => 
          a.start_date <= today && (!a.end_date || a.end_date >= today)
        );
        if (activeAssig && activeAssig.project) {
          currentProjectName = activeAssig.project.name;
        }
      }
      
      return {
        id: emp.id,
        full_name: emp.full_name,
        phone: emp.phone,
        cin: emp.cin,
        job_title: emp.job_title,
        employee_type: emp.employee_type,
        remuneration_type: emp.remuneration_type,
        is_active: emp.is_active,
        current_project_name: currentProjectName
      };
    });
  },

  /**
   * Récupère les rapports de pointage sans données financières (Onglet 2)
   */
  async getAttendanceReports(
    companyId: string, 
    filters?: { 
      startDate?: string, 
      endDate?: string, 
      projectId?: string, 
      employeeId?: string, 
      status?: string 
    }
  ): Promise<AttendanceReportItem[]> {
    let query = supabase
      .from('attendance_items')
      .select(`
        id,
        employee_id,
        presence_status,
        hours_worked,
        day_fraction,
        notes,
        employee:employees(full_name, phone, employee_type),
        attendance!inner(attendance_date, project_id, company_id, project:projects(name))
      `)
      .eq('company_id', companyId)
      .eq('attendance.company_id', companyId);

    if (filters?.employeeId) {
      query = query.eq('employee_id', filters.employeeId);
    }
    if (filters?.status && filters.status !== 'tous') {
      query = query.eq('presence_status', filters.status);
    }
    if (filters?.startDate) {
      query = query.gte('attendance.attendance_date', filters.startDate);
    }
    if (filters?.endDate) {
      query = query.lte('attendance.attendance_date', filters.endDate);
    }
    if (filters?.projectId) {
      query = query.eq('attendance.project_id', filters.projectId);
    }

    const { data, error } = await query.order('created_at', { ascending: false });

    if (error) throw error;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (data as any[]).map(item => ({
      id: item.id,
      employee_id: item.employee_id,
      presence_status: item.presence_status,
      hours_worked: item.hours_worked,
      day_fraction: item.day_fraction,
      notes: item.notes,
      employee_name: item.employee?.full_name || 'Inconnu',
      employee_phone: item.employee?.phone || null,
      employee_type: item.employee?.employee_type || 'Inconnu',
      attendance_date: item.attendance.attendance_date,
      project_name: item.attendance.project?.name || 'Inconnu'
    })).sort((a, b) => new Date(b.attendance_date).getTime() - new Date(a.attendance_date).getTime());
  }
};
