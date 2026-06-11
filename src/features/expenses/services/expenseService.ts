import { supabase } from '../../../lib/supabase';
import type { Expense, ExpenseCategory, ExpenseStatus, Project, ProjectPhase } from '../types';

export const expenseService = {
  async getProjects(companyId: string): Promise<Project[]> {
    const { data, error } = await supabase
      .from('projects')
      .select('id, name, status')
      .eq('company_id', companyId)
      .neq('status', 'annule')
      .order('name');
    if (error) throw error;
    return data as Project[];
  },

  async getProjectPhases(projectId: string): Promise<ProjectPhase[]> {
    const { data, error } = await supabase
      .from('project_phases')
      .select('id, name, sort_order')
      .eq('project_id', projectId)
      .order('sort_order');
    if (error) throw error;
    return data as ProjectPhase[];
  },

  async getCategories(companyId: string): Promise<ExpenseCategory[]> {
    const { data, error } = await supabase
      .from('expense_categories')
      .select('*')
      .eq('company_id', companyId)
      .eq('is_active', true)
      .order('name');
    if (error) throw error;
    return data as ExpenseCategory[];
  },

  async getAllCategories(companyId: string): Promise<ExpenseCategory[]> {
    const { data, error } = await supabase
      .from('expense_categories')
      .select('*')
      .eq('company_id', companyId)
      .order('name');
    if (error) throw error;
    return data as ExpenseCategory[];
  },

  async saveCategory(category: Partial<ExpenseCategory>): Promise<ExpenseCategory> {
    if (category.id) {
      const { data, error } = await supabase
        .from('expense_categories')
        .update({
          name: category.name,
          description: category.description,
          is_active: category.is_active,
          updated_at: new Date().toISOString()
        })
        .eq('id', category.id)
        .select()
        .single();
      
      if (error) throw error;
      return data as ExpenseCategory;
    } else {
      const { data, error } = await supabase
        .from('expense_categories')
        .insert({
          company_id: category.company_id,
          name: category.name,
          description: category.description,
          is_active: category.is_active !== false // Par défaut true
        })
        .select()
        .single();
        
      if (error) throw error;
      return data as ExpenseCategory;
    }
  },

  async getExpenses(companyId: string): Promise<Expense[]> {
    const { data, error } = await supabase
      .from('expenses')
      .select(`
        *,
        project:projects(name),
        phase:project_phases(name),
        category:expense_categories(name),
        equipment:equipment(name),
        tier:tiers(name),
        creator:profiles!expenses_created_by_fkey(full_name)
      `)
      .eq('company_id', companyId)
      .order('created_at', { ascending: false });
    
    if (error) throw error;
    return data as Expense[];
  },

  async saveExpense(expense: Partial<Expense>): Promise<Expense> {
    // Forcer la sécurité V1 : uniquement 'direct_expense' et 'non_paye'
    const safeExpense = {
      ...expense,
      source_type: 'direct_expense',
      payment_method: 'non_paye',
      financial_account_id: null
    };

    if (safeExpense.id) {
      const { data, error } = await supabase
        .from('expenses')
        .update({ ...safeExpense, updated_at: new Date().toISOString() })
        .eq('id', safeExpense.id)
        .eq('source_type', 'direct_expense') // Sécurité: ne modifier que les direct_expenses
        .select()
        .single();
      if (error) throw error;
      return data as Expense;
    } else {
      const { data, error } = await supabase
        .from('expenses')
        .insert(safeExpense)
        .select()
        .single();
      if (error) throw error;
      return data as Expense;
    }
  },

  async updateStatus(id: string, status: ExpenseStatus, updates: Partial<Expense>): Promise<Expense> {
    const { data, error } = await supabase
      .from('expenses')
      .update({ ...updates, status, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data as Expense;
  },

  async uploadJustificatif(file: File, companyId: string, expenseId: string): Promise<string> {
    const fileExt = file.name.split('.').pop();
    const fileName = `${companyId}/${expenseId}/${Math.random().toString(36).substring(2)}_${Date.now()}.${fileExt}`;
    
    const { error: uploadError } = await supabase.storage
      .from('justificatifs-depenses')
      .upload(fileName, file);

    if (uploadError) {
      throw new Error(`Erreur d'upload: ${uploadError.message}. Vérifiez le bucket ou les policies RLS.`);
    }

    const { data } = supabase.storage
      .from('justificatifs-depenses')
      .getPublicUrl(fileName);

    return data.publicUrl;
  }
};
