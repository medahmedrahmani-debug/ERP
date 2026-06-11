const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, 'src/features/purchases/components/PurchasesTab.tsx');
let content = fs.readFileSync(file, 'utf8');

// 1. Fix type import
content = content.replace(
  "import { PurchaseFilters, PurchaseFilterState, defaultFilters } from './PurchaseFilters';",
  "import { PurchaseFilters, defaultFilters } from './PurchaseFilters';\nimport type { PurchaseFilterState } from './PurchaseFilters';"
);

// 2. Fix itemDate
content = content.replace("const itemDate = new Date(item[dateField]);", "const itemDate = new Date(item[dateField] as unknown as string);");

// 3. Fix supplier_id -> supplier?.id
content = content.replace(/item\.supplier_id/g, "item.supplier?.id");
content = content.replace(/linkedOrd\?\.supplier_id/g, "linkedOrd?.supplier?.id");

// 4. Fix project_id -> project?.id
content = content.replace(/item\.project_id/g, "item.project?.id");
content = content.replace(/linkedOrd\?\.project_id/g, "linkedOrd?.project?.id");

// 5. Fix remaining searchTerm
content = content.replace(/searchTerm\./g, "filters.searchTerm.");
content = content.replace(/searchTerm/g, "filters.searchTerm");

fs.writeFileSync(file, content);
console.log('Build fixes applied!');
