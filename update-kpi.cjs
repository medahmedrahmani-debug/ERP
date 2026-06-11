const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, 'src/features/purchases/components/PurchasesTab.tsx');
let content = fs.readFileSync(file, 'utf8');

// 1. Remove stats from lines 174-184
content = content.replace(/\/\/ Stats rapides[\s\S]*?expensesGenerated: expenses\.filter\(e => e\.source_type === 'purchase_reception'\)\.length\s*};\s*/, "");

// 2. Insert new hasActiveFilters and stats below END FILTERING LOGIC
const statsAndFilters = `
  const hasActiveFilters = Object.entries(filters).some(([k, v]) => {
    if (k === 'valuation' || k === 'hasExpense' || k === 'dateRange') return v !== 'all';
    return v !== '';
  });

  const stats = {
    requestsWaiting: (hasActiveFilters ? filteredRequests : requests).filter(r => r.status === 'en_attente_directeur').length,
    requestsToPrepare: (hasActiveFilters ? filteredRequests : requests).filter(r => r.status === 'validee_directeur').length,
    ordersWaiting: (hasActiveFilters ? filteredOrdersAll : orders).filter(o => o.document_status === 'en_attente_validation_directeur').length,
    ordersPendingDelivery: hasActiveFilters ? filteredPendingDeliveries.length : orders.filter(o => 
      ['valide_directeur', 'envoye_fournisseur', 'confirme_fournisseur'].includes(o.document_status) && 
      ['non_recu', 'recu_partiellement'].includes(o.reception_status)
    ).length,
    expensesGenerated: (hasActiveFilters ? filteredExpenses : expenses).filter(e => e.source_type === 'purchase_reception').length
  };
`;
content = content.replace("// --- END FILTERING LOGIC ---", "// --- END FILTERING LOGIC ---\n" + statsAndFilters);

// 3. Add UI badge
const uiBadge = `
      <div className="flex items-center gap-2 mb-2">
        <span className={\`text-xs font-semibold px-2 py-1 rounded-full \${hasActiveFilters ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-600'}\`}>
          {hasActiveFilters ? '📊 Vue filtrée' : '🌍 Vue globale'}
        </span>
        {hasActiveFilters && (
          <button onClick={() => setFilters(defaultFilters)} className="text-xs text-blue-600 hover:underline">
            Réinitialiser les filtres
          </button>
        )}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
`;
content = content.replace('<div className="grid grid-cols-1 md:grid-cols-5 gap-4">', uiBadge);

fs.writeFileSync(file, content);
console.log('KPI logic updated successfully!');
