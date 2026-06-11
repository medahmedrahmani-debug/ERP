const fs = require('fs');

const tabPath = 'src/features/stock/components/StockTab.tsx';
let tabContent = fs.readFileSync(tabPath, 'utf8');

tabContent = tabContent.replace(
  /const loadData = useCallback\(async \(\) => \{\n    try \{\n      setLoading\(true\);\n      const \[balData, movData, itemData, locData\] = await Promise\.all\(\[\n        stockService\.getBalances\(companyId\),\n        stockService\.getMovements\(companyId\),\n        supabase\.from\('stock_items'\)\.select\('\*'\)\.eq\('company_id', companyId\),\n        supabase\.from\('stock_locations'\)\.select\('\*'\)\.eq\('company_id', companyId\)\n      \]\);\n      setBalances\(balData\);\n      setMovements\(movData\);\n      if \(itemData\.data\) setItems\(itemData\.data as StockItem\[\]\);\n      if \(locData\.data\) setLocations\(locData\.data as StockLocation\[\]\);/,
  `const loadData = useCallback(async () => {
    try {
      setLoading(true);
      
      const balPromise = stockService.getBalances(companyId).catch(err => { console.error('Error fetching balances:', err); return []; });
      const movPromise = stockService.getMovements(companyId).catch(err => { console.error('Error fetching movements:', err); return []; });
      const itemPromise = stockService.getItems(companyId).catch(err => { console.error('Error fetching items:', err); return []; });
      const locPromise = stockService.getLocations(companyId).catch(err => { console.error('Error fetching locations:', err); return []; });

      const [balData, movData, itemData, locData] = await Promise.all([
        balPromise,
        movPromise,
        itemPromise,
        locPromise
      ]);

      setItems(itemData);
      setLocations(locData);
      setBalances(balData);
      setMovements(movData);`
);

fs.writeFileSync(tabPath, tabContent);
console.log('Fixed StockTab.tsx loadData to use stockService functions safely.');
