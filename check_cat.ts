import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
dotenv.config();

const supabaseUrl = process.env.VITE_SUPABASE_URL || '';
const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY || '';

const supabase = createClient(supabaseUrl, supabaseKey);

async function main() {
  const { data: companies, error: err1 } = await supabase.from('companies').select('id, name');
  console.log('Companies:', companies, err1);

  const { data: profiles, error: err2 } = await supabase.from('profiles').select('id, company_id, email');
  console.log('Profiles:', profiles, err2);

  const { data: categories, error: err3 } = await supabase.from('expense_categories').select('*');
  console.log('Expense Categories:', categories, err3);
}

main();
