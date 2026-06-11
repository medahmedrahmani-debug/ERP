const fs = require('fs');

const servicePath = 'src/features/stock/services/stockService.ts';
let serviceContent = fs.readFileSync(servicePath, 'utf8');

serviceContent = serviceContent.replace(
  /async getBalances\(companyId: string\) \{\n    const \{ data, error \} = await supabase\n      \.from\('v_stock_balances'\)\n      \.select\(`\n        \*,\n        item:stock_items\(id, name, unit, category, min_quantity\),\n        location:stock_locations\(id, name, type\)\n      `\)\n      \.eq\('company_id', companyId\);/g,
  `async getBalances(companyId: string) {
    const { data, error } = await supabase
      .from('v_stock_balances')
      .select('*')
      .eq('company_id', companyId);`
);

fs.writeFileSync(servicePath, serviceContent);

const tabPath = 'src/features/stock/components/StockTab.tsx';
let tabContent = fs.readFileSync(tabPath, 'utf8');

tabContent = tabContent.replace(
  /const \[balData, movData, itemData, locData\] = await Promise\.all\(\[\n        balPromise,\n        movPromise,\n        itemPromise,\n        locPromise\n      \]\);\n\n      setItems\(itemData\);\n      setLocations\(locData\);\n      setBalances\(balData\);\n      setMovements\(movData\);/g,
  `const [balData, movData, itemData, locData] = await Promise.all([
        balPromise,
        movPromise,
        itemPromise,
        locPromise
      ]);

      setItems(itemData);
      setLocations(locData);
      
      const enrichedBalances = balData.map((b: StockBalance) => ({
        ...b,
        item: (itemData as StockItem[]).find(i => i.id === b.stock_item_id),
        location: (locData as StockLocation[]).find(l => l.id === b.stock_location_id)
      }));
      setBalances(enrichedBalances);
      setMovements(movData);`
);

fs.writeFileSync(tabPath, tabContent);
console.log('Fixed balances mapping safely without any');
