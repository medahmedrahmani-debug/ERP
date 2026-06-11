const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, 'src/features/purchases/components/PurchasesTab.tsx');
let content = fs.readFileSync(file, 'utf8');

// Use proper strict typing
content = content.replace("const applyFilters = (item: any, dateField?: string, amountField?: string) => {", 
`const applyFilters = (item: unknown, dateField?: string, amountField?: string) => {
    const record = item as Record<string, unknown>;`);

content = content.replace(/item\[dateField\]/g, "record[dateField]");
content = content.replace(/item\[amountField\]/g, "record[amountField]");
content = content.replace(/item\.project_id/g, "record.project_id");
content = content.replace(/item\.supplier_id/g, "record.supplier_id");
content = content.replace(/item\.supplier\?\.id/g, "record.supplier_id");

content = content.replace(/filters\.filters\.searchTerm/g, "filters.searchTerm");

fs.writeFileSync(file, content);
console.log('Strict types fixed!');
