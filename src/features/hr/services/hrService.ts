import { supabase } from '../../../lib/supabase';
import type { Employee, EmployeeProjectAssignment } from '../types';

export const hrService = {
  // --- EMPLOYEES ---
  async getEmployees(companyId: string) {
    const { data, error } = await supabase
      .from('employees')
      .select('*, assignments:employee_project_assignments(*, project:projects(name), phase:project_phases(name))')
      .eq('company_id', companyId)
      .order('full_name');
      
      
    if (error) throw error;
    return data as Employee[];
  },

  async getEmployee(id: string) {
    const { data, error } = await supabase
      .from('employees')
      .select('*')
      .eq('id', id)
      .single();
      
    if (error) throw error;
    return data as Employee;
  },

  async createEmployee(companyId: string, employeeData: Partial<Employee>) {
    const { data, error } = await supabase
      .from('employees')
      .insert([{ ...employeeData, company_id: companyId }])
      .select()
      .single();
      
    if (error) throw error;
    return data as Employee;
  },

  async updateEmployee(id: string, employeeData: Partial<Employee>) {
    const { data, error } = await supabase
      .from('employees')
      .update(employeeData)
      .eq('id', id)
      .select()
      .single();
      
    if (error) throw error;
    return data as Employee;
  },

  // --- ASSIGNMENTS ---
  async getEmployeeAssignments(employeeId: string) {
    const { data, error } = await supabase
      .from('employee_project_assignments')
      .select(`
        *,
        project:projects (id, name, status),
        phase:project_phases (id, name)
      `)
      .eq('employee_id', employeeId)
      .order('start_date', { ascending: false });
      
    if (error) throw error;
    return data as EmployeeProjectAssignment[];
  },

  async createAssignment(companyId: string, assignmentData: Partial<EmployeeProjectAssignment>) {
    const { data, error } = await supabase
      .from('employee_project_assignments')
      .insert([{ ...assignmentData, company_id: companyId }])
      .select(`
        *,
        project:projects (id, name, status),
        phase:project_phases (id, name)
      `)
      .single();
      
    if (error) throw error;
    return data as EmployeeProjectAssignment;
  },

  async updateAssignment(id: string, assignmentData: Partial<EmployeeProjectAssignment>) {
    const { data, error } = await supabase
      .from('employee_project_assignments')
      .update(assignmentData)
      .eq('id', id)
      .select(`
        *,
        project:projects (id, name, status),
        phase:project_phases (id, name)
      `)
      .single();
      
    if (error) throw error;
    return data as EmployeeProjectAssignment;
  },

  // Récupérer les projets accessibles
  async getActiveProjects(companyId: string) {
    const { data, error } = await supabase
      .from('projects')
      .select('id, name, status')
      .eq('company_id', companyId)
      .order('name');
      
    if (error) throw error;
    return data as { id: string; name: string; status: string }[];
  },

  // Récupérer les phases d'un projet
  async getProjectPhases(projectId: string) {
    const { data, error } = await supabase
      .from('project_phases')
      .select('id, name')
      .eq('project_id', projectId)
      .order('sort_order');
      
    if (error) throw error;
    return data as { id: string; name: string }[];
  }
};
