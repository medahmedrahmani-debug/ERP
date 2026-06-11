const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = 'https://dzshvgawdljezlpuboqx.supabase.co';
const supabaseKey = 'sb_publishable_zj4NuNvMv6ikpxtEpjcR2Q_LnVLTiRo';

const supabase = createClient(supabaseUrl, supabaseKey);

async function testBalances() {
  console.log('Fetching stock_movements...');
  const { data: movements, error: movError } = await supabase.from('stock_movements').select('*').limit(5);
  console.log('Movements:', movError || movements);

  console.log('Fetching v_stock_balances...');
  const { data: balances, error: balError } = await supabase.from('v_stock_balances').select('*').limit(5);
  console.log('Balances raw:', balError || balances);
}

testBalances();
