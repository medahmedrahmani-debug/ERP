import { supabase } from '../../../lib/supabase';
import type { StockMovement, StockBalance, GeneratedExpense, StockItem, StockLocation } from '../types';

export const stockService = {
  async getBalances(companyId: string) {
    const { data, error } = await supabase
      .from('v_stock_balances')
      .select('*')
      .eq('company_id', companyId);

    if (error) throw error;
    return data as StockBalance[];
  },

  async getMovements(companyId: string) {
    const { data, error } = await supabase
      .from('stock_movements')
      .select(`
        *,
        item:stock_items(id, name, unit, category),
        location:stock_locations!stock_movements_stock_location_id_fkey(id, name, type),
        dest_location:stock_locations!stock_movements_destination_stock_location_id_fkey(id, name, type),
        project:projects(name),
        phase:project_phases(name),
        creator:profiles!stock_movements_created_by_fkey(full_name)
      `)
      .eq('company_id', companyId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data as StockMovement[];
  },

  async getGeneratedExpenses(movementIds: string[]) {
    if (!movementIds.length) return [];
    const { data, error } = await supabase
      .from('expenses')
      .select('id, amount, status, source_type, source_id')
      .eq('source_type', 'stock_movement')
      .in('source_id', movementIds);
      
    if (error) throw error;
    return data as GeneratedExpense[];
  },

  async getItems(companyId: string) {
    const { data, error } = await supabase.from('stock_items').select('*').eq('company_id', companyId).order('name');
    if (error) throw error;
    return data;
  },

  async saveItem(item: Partial<StockItem>) {
    if (item.id) {
      const { data, error } = await supabase.from('stock_items').update(item).eq('id', item.id).select().single();
      if (error) throw error;
      return data;
    } else {
      const { data, error } = await supabase.from('stock_items').insert(item).select().single();
      if (error) throw error;
      return data;
    }
  },

  async getLocations(companyId: string) {
    const { data, error } = await supabase.from('stock_locations').select('*').eq('company_id', companyId).order('name');
    if (error) throw error;
    return data;
  },

  async saveLocation(location: Partial<StockLocation>) {
    if (location.id) {
      const { data, error } = await supabase.from('stock_locations').update(location).eq('id', location.id).select().single();
      if (error) throw error;
      return data;
    } else {
      const { data, error } = await supabase.from('stock_locations').insert(location).select().single();
      if (error) throw error;
      return data;
    }
  },

  async createMovement(movement: Partial<StockMovement>) {
    const { data, error } = await supabase
      .from('stock_movements')
      .insert(movement)
      .select()
      .single();

    if (error) throw error;
    return data;
  }
};
