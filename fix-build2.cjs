const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, 'src/features/purchases/components/PurchasesTab.tsx');
let content = fs.readFileSync(file, 'utf8');

// Fix filters.filters.searchTerm
content = content.replace(/filters\.filters\.searchTerm/g, "filters.searchTerm");

// Fix generic constraints back to any to avoid Record<string, unknown> TS errors
content = content.replace("const applyFilters = <T extends Record<string, unknown>>(item: T, dateField?: keyof T, amountField?: keyof T) => {", "const applyFilters = (item: any, dateField?: string, amountField?: string) => {");

content = content.replace(/applyFilters\(req as unknown as Record<string, unknown>, 'request_date'\)/g, "applyFilters(req, 'request_date')");
content = content.replace(/applyFilters\(o as unknown as Record<string, unknown>, 'document_date', 'total_ttc'\)/g, "applyFilters(o, 'document_date', 'total_ttc')");
content = content.replace(/applyFilters\(exp as unknown as Record<string, unknown>, 'expense_date', 'amount'\)/g, "applyFilters(exp, 'expense_date', 'amount')");

fs.writeFileSync(file, content);
console.log('Build fixes 2 applied!');
