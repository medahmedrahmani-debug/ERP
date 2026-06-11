import { supabase } from '../../../lib/supabase';
import type { Project, ProjectPhase, ProjectDashboardInfo } from '../types';

export const projectsService = {
  // --- PROJETS ---
  async getProjects(companyId: string) {
    const { data, error } = await supabase
      .from('projects')
      .select('*')
      .eq('company_id', companyId)
      .order('created_at', { ascending: false });
      
    if (error) throw error;
    return data as Project[];
  },

  async getProject(id: string) {
    const { data, error } = await supabase
      .from('projects')
      .select('*')
      .eq('id', id)
      .single();
      
    if (error) throw error;
    return data as Project;
  },

  async createProject(companyId: string, projectData: Partial<Project>) {
    const { data, error } = await supabase
      .from('projects')
      .insert([{ ...projectData, company_id: companyId }])
      .select()
      .single();
      
    if (error) throw error;
    return data as Project;
  },

  async updateProject(id: string, projectData: Partial<Project>) {
    const { data, error } = await supabase
      .from('projects')
      .update(projectData)
      .eq('id', id)
      .select()
      .single();
      
    if (error) throw error;
    return data as Project;
  },

  // --- PHASES ---
  async getPhases(projectId: string) {
    const { data, error } = await supabase
      .from('project_phases')
      .select('*')
      .eq('project_id', projectId)
      .order('sort_order', { ascending: true });
      
    if (error) throw error;
    return data as ProjectPhase[];
  },

  async createPhase(companyId: string, projectId: string, phaseData: Partial<ProjectPhase>) {
    const { data, error } = await supabase
      .from('project_phases')
      .insert([{ ...phaseData, company_id: companyId, project_id: projectId }])
      .select()
      .single();
      
    if (error) throw error;
    return data as ProjectPhase;
  },

  async updatePhase(id: string, phaseData: Partial<ProjectPhase>) {
    const { data, error } = await supabase
      .from('project_phases')
      .update(phaseData)
      .eq('id', id)
      .select()
      .single();
      
    if (error) throw error;
    return data as ProjectPhase;
  },

  // --- REFERENTIELS ---
  async getClients(companyId: string) {
    const { data, error } = await supabase
      .from('tiers')
      .select(`
        id, 
        name, 
        tax_number, 
        is_active, 
        tier_type_links (
          tier_types (
            code, 
            label
          )
        )
      `)
      .eq('company_id', companyId)
      .order('name');
      
    if (error) throw error;
    console.log("RAW TIERS QUERY:", data);
    
    type TierTypeResult = { code: string; label: string };
    type TierTypeLinkResult = { tier_types: TierTypeResult | TierTypeResult[] | null };
    type TierQueryResult = { id: string; name: string; tax_number: string | null; is_active: boolean; tier_type_links: TierTypeLinkResult[] | null };
    
    const clients = (data as unknown as TierQueryResult[])
      .filter(t => {
        if (!t.tier_type_links || !Array.isArray(t.tier_type_links)) return false;
        
        return t.tier_type_links.some(link => {
          const type = Array.isArray(link.tier_types) ? link.tier_types[0] : link.tier_types;
          if (!type) return false;
          
          const codeMatch = type.code && String(type.code).trim().toLowerCase() === 'client';
          const labelMatch = type.label && String(type.label).trim().toLowerCase() === 'client';
          return codeMatch || labelMatch;
        });
      })
      .map(t => ({ id: t.id, name: t.name, tax_number: t.tax_number, is_active: t.is_active }));

    console.log("CLIENTS LOADED:", clients);
    return clients;
  },

  async getProfiles(companyId: string) {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, is_active')
      .eq('company_id', companyId)
      .order('full_name');
      
    if (error) throw error;
    return data as { id: string; full_name: string; is_active: boolean }[];
  },

  // --- DASHBOARD ---
  async getDashboardInfo(projectId: string): Promise<ProjectDashboardInfo> {
    const [projectRes, phasesRes, expensesRes] = await Promise.all([
      supabase.from('projects').select('budget_planned, progress_final').eq('id', projectId).single(),
      supabase.from('project_phases').select('id, budget_planned').eq('project_id', projectId),
      supabase.from('expenses').select('amount').eq('project_id', projectId)
    ]);

    const totalBudget = projectRes.data?.budget_planned || 0;
    const overallProgress = projectRes.data?.progress_final || 0;
    const phaseCount = phasesRes.data?.length || 0;
    
    // Somme basique des dépenses sans logique complexe (tous statuts)
    const totalExpenses = (expensesRes.data || []).reduce((sum, exp) => sum + Number(exp.amount || 0), 0);

    return {
      totalBudget: Number(totalBudget),
      totalExpenses,
      phaseCount,
      overallProgress: Number(overallProgress)
    };
  }
};
