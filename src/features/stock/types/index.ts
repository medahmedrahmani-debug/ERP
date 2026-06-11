export type StockLocationType = 'principal' | 'chantier' | 'secondaire' | 'autre';

export interface StockLocation {
  id: string;
  company_id: string;
  name: string;
  type: StockLocationType;
  location: string | null;
  is_main: boolean;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface StockItem {
  id: string;
  company_id: string;
  name: string;
  category: string | null;
  unit: string;
  min_quantity: number;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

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
