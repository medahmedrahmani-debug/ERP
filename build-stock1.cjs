const fs = require('fs');
const path = require('path');

const typesPath = 'src/features/stock/types/index.ts';
let typesContent = fs.readFileSync(typesPath, 'utf8');

if (!typesContent.includes('StockMovement')) {
  typesContent += `
export interface StockMovement {
  id: string;
  company_id: string;
  stock_location_id: string;
  destination_stock_location_id: string | null;
  stock_item_id: string;
  project_id: string | null;
  phase_id: string | null;
  movement_type: 'in' | 'out' | 'adjustment' | 'transfer';
  quantity: number;
  unit_price: number;
  movement_date: string;
  source_type: string | null;
  source_id: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  
  // Relations for UI
  location?: StockLocation;
  dest_location?: StockLocation;
  item?: StockItem;
  project?: { name: string };
  phase?: { name: string };
  creator?: { full_name: string };
}

export interface StockBalance {
  company_id: string;
  stock_location_id: string;
  stock_item_id: string;
  current_quantity: number;
  
  // Relations for UI
  item?: StockItem;
  location?: StockLocation;
}

export interface GeneratedExpense {
  id: string;
  amount: number;
  status: string;
  source_type: string;
  source_id: string;
}
`;
  fs.writeFileSync(typesPath, typesContent);
}

const servicePath = 'src/features/stock/services/stockService.ts';
const serviceContent = `import { supabase } from '../../../lib/supabase';
import type { StockMovement, StockBalance, GeneratedExpense } from '../types';

export const stockService = {
  async getBalances(companyId: string) {
    const { data, error } = await supabase
      .from('v_stock_balances')
      .select(\`
        *,
        item:stock_items(id, name, unit, category, min_quantity),
        location:stock_locations(id, name, type)
      \`)
      .eq('company_id', companyId);

    if (error) throw error;
    return data as StockBalance[];
  },

  async getMovements(companyId: string) {
    const { data, error } = await supabase
      .from('stock_movements')
      .select(\`
        *,
        item:stock_items(id, name, unit, category),
        location:stock_locations!stock_movements_stock_location_id_fkey(id, name, type),
        dest_location:stock_locations!stock_movements_destination_stock_location_id_fkey(id, name, type),
        project:projects(name),
        phase:project_phases(name),
        creator:profiles!stock_movements_created_by_fkey(full_name)
      \`)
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
`;

fs.writeFileSync(servicePath, serviceContent);

console.log("Types and Service generated.");
