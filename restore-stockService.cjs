const fs = require('fs');

const servicePath = 'src/features/stock/services/stockService.ts';
let serviceContent = fs.readFileSync(servicePath, 'utf8');

serviceContent = serviceContent.replace(/createMovement\(movement: Partial<StockMovement>\) \{/g, 
`  async getItems(companyId: string) {
    const { data, error } = await supabase.from('stock_items').select('*').eq('company_id', companyId).order('name');
    if (error) throw error;
    return data;
  },

  async saveItem(item: any) {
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

  async saveLocation(location: any) {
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

  async createMovement(movement: Partial<StockMovement>) {`);

fs.writeFileSync(servicePath, serviceContent);

const modalPath = 'src/features/stock/components/StockMovementModal.tsx';
let modalContent = fs.readFileSync(modalPath, 'utf8');

modalContent = modalContent.replace(
/  useEffect\(\(\) => \{\n    if \(mode === 'out'\) \{\n      loadProjects\(\);\n    \}\n  \}, \[mode\]\);\n\n  const loadProjects = async \(\) => \{\n    const \{ data: p \} = await supabase\.from\('projects'\)\.select\('id, name'\)\.eq\('company_id', companyId\);\n    const \{ data: ph \} = await supabase\.from\('project_phases'\)\.select\('id, project_id, name'\);\n    if \(p\) setProjects\(p\);\n    if \(ph\) setPhases\(ph\);\n  \};/,
`  const loadProjects = async () => {
    const { data: p } = await supabase.from('projects').select('id, name').eq('company_id', companyId);
    const { data: ph } = await supabase.from('project_phases').select('id, project_id, name');
    if (p) setProjects(p);
    if (ph) setPhases(ph);
  };

  useEffect(() => {
    if (mode === 'out') {
      loadProjects();
    }
  }, [mode]);`
);

modalContent = modalContent.replace(/catch \(err: any\) \{/g, `catch (err: unknown) {`);
modalContent = modalContent.replace(/setError\(err\.message \|\| 'Une erreur est survenue'\);/g, `setError(err instanceof Error ? err.message : 'Une erreur est survenue');`);

fs.writeFileSync(modalPath, modalContent);
console.log('Restored missing functions and fixed Modal TS errors');
