import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(process.cwd(), '.env') });

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('Missing env vars');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function testQueries() {
  const companyId = 'b0f80dc7-0bc7-43f1-8cb5-14f772ba65c2'; // Replace with an actual company_id if needed, but we just want to see if syntax works. We can use a fake ID, syntax error will be thrown regardless.

  console.log('Testing getItems...');
  const items = await supabase.from('stock_items').select('*').limit(1);
  console.log('Items result:', items.error || 'Success');

  console.log('Testing getBalances...');
  const balances = await supabase
    .from('v_stock_balances')
    .select(`
      *,
      item:stock_items(id, name, unit, category, min_quantity),
      location:stock_locations(id, name, type)
    `)
    .limit(1);
  console.log('Balances result:', balances.error || 'Success');

  console.log('Testing getMovements...');
  const movements = await supabase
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
    .limit(1);
  console.log('Movements result:', movements.error || 'Success');
}

testQueries();
