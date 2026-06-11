const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, 'src/features/purchases/components/PurchasesTab.tsx');
let content = fs.readFileSync(file, 'utf8');

// 1. Remove Search import
content = content.replace("import { Plus, ShoppingCart, Search, FileText, Clock, ArrowRight, Package, FilePlus } from 'lucide-react';", "import { Plus, ShoppingCart, FileText, Clock, ArrowRight, Package, FilePlus } from 'lucide-react';");

// 2. Fix generic constraint and any
content = content.replace("const applyFilters = <T extends any>(item: T, dateField?: keyof T, amountField?: keyof T) => {", "const applyFilters = <T extends Record<string, unknown>>(item: T, dateField?: keyof T, amountField?: keyof T) => {");

// 3. Fix the applyFilters calls
content = content.replace(/applyFilters\(req, 'request_date' as any\)/g, "applyFilters(req as unknown as Record<string, unknown>, 'request_date')");
content = content.replace(/applyFilters\(o, 'document_date' as any, 'total_ttc' as any\)/g, "applyFilters(o as unknown as Record<string, unknown>, 'document_date', 'total_ttc')");
content = content.replace(/applyFilters\(exp, 'expense_date' as any, 'amount' as any\)/g, "applyFilters(exp as unknown as Record<string, unknown>, 'expense_date', 'amount')");

fs.writeFileSync(file, content);
console.log('Lint fixes applied!');
