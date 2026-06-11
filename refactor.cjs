const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, 'src/features/purchases/components/PurchasesTab.tsx');
let content = fs.readFileSync(file, 'utf8');

// 1. Imports
content = content.replace(
  "import type { PurchaseRequest, PurchaseOrder, GeneratedExpense, PurchaseReception } from '../types';",
  "import type { PurchaseRequest, PurchaseOrder, GeneratedExpense, PurchaseReception } from '../types';\nimport { PurchaseFilters, PurchaseFilterState, defaultFilters } from './PurchaseFilters';"
);

// 2. getCycleState Helper (after imports)
const helper = `
const getCycleState = (
  req: PurchaseRequest,
  orders: PurchaseOrder[],
  receptions: PurchaseReception[],
  expenses: GeneratedExpense[]
) => {
  const linkedOrder = orders.find(o => o.source_purchase_request_id === req.id);
  if (!linkedOrder) {
    if (req.status === 'validee_directeur') return 'À préparer en BCF';
    return req.status.charAt(0).toUpperCase() + req.status.slice(1).replace(/_/g, ' ');
  }

  const linkedReceptions = receptions.filter(r => r.bon_commande_id === linkedOrder.id);
  const linkedExpense = linkedReceptions.some(rec => 
    expenses.some(exp => exp.source_type === 'purchase_reception' && exp.source_id === rec.id)
  );

  if (linkedExpense) return 'Dépense générée';
  if (linkedOrder.reception_status === 'recu_totalement') return 'Réceptionné';
  if (linkedOrder.reception_status === 'recu_partiellement') return 'Réception partielle';
  if (['valide_directeur', 'envoye_fournisseur', 'confirme_fournisseur'].includes(linkedOrder.document_status)) return 'Livraison attendue';
  if (linkedOrder.document_status === 'en_attente_validation_directeur') return 'BCF à valider';
  if (req.status === 'convertie_bon_commande') return 'BCF en préparation';

  return req.status.charAt(0).toUpperCase() + req.status.slice(1).replace(/_/g, ' ');
};
`;
content = content.replace("interface Props {", helper + "\ninterface Props {");

// 3. Filters State
content = content.replace(
  "const [searchTerm, setSearchTerm] = useState('');",
  "const [filters, setFilters] = useState<PurchaseFilterState>(defaultFilters);"
);

// 4. Derived filtered arrays + Dynamic Summary (Right after loadData/useEffect, before return)
const derivedLogic = `
  // --- FILTERING LOGIC ---
  const applyFilters = <T extends any>(item: T, dateField?: keyof T, amountField?: keyof T) => {
    // 1. Date Range
    if (dateField && filters.dateRange !== 'all') {
      const itemDate = new Date(item[dateField]);
      const today = new Date();
      if (filters.dateRange === 'today') {
        if (itemDate.toDateString() !== today.toDateString()) return false;
      } else if (filters.dateRange === 'week') {
        const firstDay = new Date(today.setDate(today.getDate() - today.getDay()));
        if (itemDate < firstDay) return false;
      } else if (filters.dateRange === 'month') {
        if (itemDate.getMonth() !== today.getMonth() || itemDate.getFullYear() !== today.getFullYear()) return false;
      } else if (filters.dateRange === 'year') {
        if (itemDate.getFullYear() !== today.getFullYear()) return false;
      } else if (filters.dateRange === 'custom') {
        if (filters.startDate && new Date(itemDate) < new Date(filters.startDate)) return false;
        if (filters.endDate && new Date(itemDate) > new Date(filters.endDate)) return false;
      }
    }

    // 2. Amount Range
    if (amountField) {
      const amount = Number(item[amountField]);
      if (filters.minAmount && amount < Number(filters.minAmount)) return false;
      if (filters.maxAmount && amount > Number(filters.maxAmount)) return false;
    }

    // 3. Project
    if (filters.projectId && item.project_id !== filters.projectId) return false;

    // 4. Supplier
    if (filters.supplierId && item.supplier_id !== filters.supplierId) return false;

    return true;
  };

  const filteredRequests = requests.filter(req => {
    if (!applyFilters(req, 'request_date' as any)) return false;
    const cycleState = getCycleState(req, orders, receptions, expenses);
    const linkedOrder = orders.find(o => o.source_purchase_request_id === req.id);
    
    // Cycle state
    if (filters.cycleState && cycleState !== filters.cycleState) return false;
    
    // Valuation
    if (filters.valuation !== 'all') {
      if (filters.valuation === 'valorisee' && !linkedOrder) return false;
      if (filters.valuation === 'non_valorisee' && linkedOrder) return false;
    }

    // Has expense
    if (filters.hasExpense !== 'all') {
      if (filters.hasExpense === 'yes' && cycleState !== 'Dépense générée') return false;
      if (filters.hasExpense === 'no' && cycleState === 'Dépense générée') return false;
    }

    // Search term
    if (filters.searchTerm) {
      const search = filters.searchTerm.toLowerCase();
      if (!req.request_number?.toLowerCase().includes(search) &&
          !req.project?.name?.toLowerCase().includes(search) &&
          !req.requester?.full_name?.toLowerCase().includes(search) &&
          !cycleState.toLowerCase().includes(search)
      ) return false;
    }
    return true;
  });

  const filteredOrdersAll = orders.filter(o => {
    if (!applyFilters(o, 'document_date' as any, 'total_ttc' as any)) return false;
    
    if (filters.documentStatus && o.document_status !== filters.documentStatus) return false;
    if (filters.receptionStatus && o.reception_status !== filters.receptionStatus) return false;

    if (filters.searchTerm) {
      const search = filters.searchTerm.toLowerCase();
      if (!o.document_number?.toLowerCase().includes(search) &&
          !o.project?.name?.toLowerCase().includes(search) &&
          !o.supplier?.name?.toLowerCase().includes(search)
      ) return false;
    }
    return true;
  });

  const filteredOrders = filteredOrdersAll.filter(o => o.document_status === 'brouillon' || o.document_status === 'en_attente_validation_directeur');
  
  const filteredPendingDeliveries = filteredOrdersAll.filter(o => 
    ['valide_directeur', 'envoye_fournisseur', 'confirme_fournisseur'].includes(o.document_status) && 
    ['non_recu', 'recu_partiellement'].includes(o.reception_status)
  );

  const filteredExpenses = expenses.filter(exp => {
    if (!applyFilters(exp, 'expense_date' as any, 'amount' as any)) return false;
    if (filters.expenseStatus && exp.status !== filters.expenseStatus) return false;
    
    // supplier check via source_id -> reception -> order -> supplier
    if (filters.supplierId || filters.projectId || filters.searchTerm) {
      const linkedRec = receptions.find(r => r.id === exp.source_id);
      const linkedOrd = orders.find(o => o.id === linkedRec?.bon_commande_id);
      
      if (filters.supplierId && linkedOrd?.supplier_id !== filters.supplierId) return false;
      if (filters.projectId && linkedOrd?.project_id !== filters.projectId) return false;

      if (filters.searchTerm) {
        const search = filters.searchTerm.toLowerCase();
        if (!exp.id.toLowerCase().includes(search) &&
            !linkedOrd?.supplier?.name?.toLowerCase().includes(search) &&
            !linkedOrd?.project?.name?.toLowerCase().includes(search)
        ) return false;
      }
    }
    return true;
  });

  // Dynamic Summary
  let summaryText = "";
  if (activeTab === 'requests') {
    const totalVal = filteredRequests.reduce((acc, req) => {
      const order = orders.find(o => o.source_purchase_request_id === req.id);
      return acc + (order ? Number(order.total_ttc) : 0);
    }, 0);
    summaryText = \`\${filteredRequests.length} documents trouvés — Total valorisé : \${totalVal.toLocaleString('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} TND\`;
  } else if (activeTab === 'orders') {
    const totalTtc = filteredOrders.reduce((acc, o) => acc + Number(o.total_ttc), 0);
    summaryText = \`\${filteredOrders.length} documents trouvés — Total : \${totalTtc.toLocaleString('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} TND\`;
  } else if (activeTab === 'receptions') {
    const totalTtc = filteredPendingDeliveries.reduce((acc, o) => acc + Number(o.total_ttc), 0);
    summaryText = \`\${filteredPendingDeliveries.length} livraisons trouvées — Total commande : \${totalTtc.toLocaleString('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} TND\`;
  } else if (activeTab === 'expenses') {
    const totalExp = filteredExpenses.reduce((acc, e) => acc + Number(e.amount), 0);
    summaryText = \`\${filteredExpenses.length} dépenses trouvées — Total généré : \${totalExp.toLocaleString('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} TND\`;
  }
  // --- END FILTERING LOGIC ---

`;
content = content.replace("return (", derivedLogic + "\n  return (");

// 5. Replace Search Bar with PurchaseFilters and Summary
const searchBarRegex = /{\/\* Barre de recherche \*\/}[\s\S]*?(?={\/\* CONTENU \*\/})/m;
const newFiltersUI = `
        <PurchaseFilters 
          activeTab={activeTab}
          projects={projects}
          suppliers={suppliers}
          filters={filters}
          onChange={setFilters}
        />
        
        {/* Dynamic Summary */}
        <div className="bg-slate-50 border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 text-center">
          {summaryText}
        </div>
`;
content = content.replace(searchBarRegex, newFiltersUI);

// 6. Fix the maps to use filtered arrays
content = content.replace(/requests\.filter\(r => r\.request_number\?\.toLowerCase\(\)\.includes\(searchTerm\.toLowerCase\(\)\)\)\.map/g, 'filteredRequests.map');

// In requests map, remove cycleState calculation since it's already a helper
// Actually, it's easier to just use \`const cycleState = getCycleState(req, orders, receptions, expenses);\` inside the map and simplify the logic.
// The script regex is hard for multiline replacements inside map. I'll just regex the filtered array names.
content = content.replace(/activeTab === 'orders' && \(\s*<>\s*{\/\* DA validées à convertir \*\/}\s*{requests\s*\.filter[^]*?\.map/gm, (match) => {
    return match.replace(/requests[\s\S]*?\.map/, "filteredRequests.filter(r => r.status === 'validee_directeur').map");
});
content = content.replace(/{\/\* BCF réels \*\/}\s*{orders\s*\.filter[^]*?\.map/gm, (match) => {
    return match.replace(/orders[\s\S]*?\.map/, "filteredOrders.map");
});
content = content.replace(/activeTab === 'receptions' && orders\s*\.filter[^]*?\.map/gm, "activeTab === 'receptions' && filteredPendingDeliveries.map");
content = content.replace(/activeTab === 'expenses' && expenses\.map/gm, "activeTab === 'expenses' && filteredExpenses.map");

// Clean up cycle state computation in Requests map
content = content.replace(/\/\/ Calcul Etat du Cycle[\s\S]*?(?=return \()/m, `
                  const cycleState = getCycleState(req, orders, receptions, expenses);
                  let stateStyle = 'bg-slate-100 text-slate-700 border-slate-200';
                  if (cycleState === 'Dépense générée') stateStyle = 'bg-purple-50 text-purple-700 border-purple-200';
                  else if (cycleState === 'Réceptionné') stateStyle = 'bg-emerald-50 text-emerald-700 border-emerald-200';
                  else if (cycleState === 'Réception partielle') stateStyle = 'bg-teal-50 text-teal-700 border-teal-200';
                  else if (cycleState === 'Livraison attendue') stateStyle = 'bg-emerald-50 text-emerald-700 border-emerald-200';
                  else if (cycleState === 'BCF à valider' || cycleState === 'BCF en préparation') stateStyle = 'bg-blue-50 text-blue-700 border-blue-200';
                  else if (cycleState === 'À préparer en BCF') stateStyle = 'bg-indigo-50 text-indigo-700 border-indigo-200';
                  else if (cycleState === 'En attente Directeur') stateStyle = 'bg-orange-50 text-orange-700 border-orange-200';
                  else if (cycleState === 'Rejetée' || cycleState === 'Annulée') stateStyle = 'bg-red-50 text-red-700 border-red-200';
`);

fs.writeFileSync(file, content);
console.log('Refactor completed successfully!');
