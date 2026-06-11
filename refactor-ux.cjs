const fs = require('fs');

const file = 'src/features/purchases/components/PurchasesTab.tsx';
let content = fs.readFileSync(file, 'utf8');

// 1. Imports
content = content.replace(
  "import { Plus, ShoppingCart, FileText, Clock, ArrowRight, Package, FilePlus } from 'lucide-react';",
  "import { Plus, ShoppingCart, FileText, Clock, ArrowRight, Package, FilePlus, AlertTriangle } from 'lucide-react';"
);

// 2. Helpers
const helpers = `const DELAY_THRESHOLD_DAYS = 3;

const getDelay = (dateString?: string | null) => {
  if (!dateString) return { text: '—', isLate: false };
  const d = new Date(dateString);
  const diffTime = Math.abs(new Date().getTime() - d.getTime());
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  if (diffDays > DELAY_THRESHOLD_DAYS) {
    return { text: \`Retard +\${diffDays - DELAY_THRESHOLD_DAYS} j\`, isLate: true };
  }
  return { text: \`\${diffDays} j\`, isLate: false };
};

const getCycleStatusDetails = (
  req: PurchaseRequest | null,
  order: PurchaseOrder | null,
  receptions: PurchaseReception[],
  expenses: GeneratedExpense[]
) => {
  const isDone = expenses.some(exp => exp.source_type === 'purchase_reception' && receptions.some(r => r.id === exp.source_id && r.bon_commande_id === order?.id));
  if (isDone) {
    return { actionText: 'Suivre paiement', responsable: 'Comptabilité / Paiements', colorMode: 'purple', stateName: 'Dépense générée', delay: { text: '—', isLate: false }, isDone: true };
  }
  
  if (order) {
    const linkedReceptions = receptions.filter(r => r.bon_commande_id === order.id);
    if (order.reception_status === 'recu_totalement') {
      return { actionText: 'Suivre paiement', responsable: 'Comptabilité / Paiements', colorMode: 'green', stateName: 'Réceptionné', delay: { text: '—', isLate: false }, isDone: true };
    }
    if (order.reception_status === 'recu_partiellement') {
      return { actionText: 'Réceptionner', responsable: 'Magasinier / Chantier', colorMode: 'orange', stateName: 'Réception partielle', delay: getDelay(linkedReceptions[0]?.reception_date || order.created_at), isDone: false };
    }
    if (['valide_directeur', 'envoye_fournisseur', 'confirme_fournisseur'].includes(order.document_status)) {
      return { actionText: 'Réceptionner', responsable: 'Magasinier / Chantier', colorMode: 'greenLight', stateName: 'Livraison attendue', delay: getDelay(order.director_second_validated_at || order.sent_to_supplier_at || order.updated_at), isDone: false };
    }
    if (order.document_status === 'en_attente_validation_directeur') {
      return { actionText: 'Valider BCF', responsable: 'Directeur', colorMode: 'blueDark', stateName: 'BCF à valider', delay: getDelay(order.created_at), isDone: false };
    }
    return { actionText: 'Soumettre validation BCF', responsable: 'Service Achat', colorMode: 'blue', stateName: 'BCF en préparation', delay: getDelay(order.created_at), isDone: false };
  }

  if (req) {
    if (req.status === 'validee_directeur') {
      return { actionText: 'Créer BCF', responsable: 'Service Achat', colorMode: 'indigo', stateName: 'À préparer en BCF', delay: getDelay(req.director_first_validated_at || req.updated_at), isDone: false };
    }
    if (req.status === 'en_attente_directeur') {
      return { actionText: 'Valider DA', responsable: 'Directeur', colorMode: 'orange', stateName: 'En attente Directeur', delay: getDelay(req.request_date || req.created_at), isDone: false };
    }
    if (req.status === 'brouillon') {
      return { actionText: 'Soumettre DA', responsable: 'Chef Chantier', colorMode: 'gray', stateName: 'Brouillon', delay: getDelay(req.created_at), isDone: false };
    }
    if (req.status === 'rejetee' || req.status === 'annulee') {
      return { actionText: '—', responsable: '—', colorMode: 'red', stateName: req.status === 'rejetee' ? 'Rejetée' : 'Annulée', delay: { text: '—', isLate: false }, isDone: true };
    }
    return { actionText: '—', responsable: '—', colorMode: 'gray', stateName: req.status, delay: { text: '—', isLate: false }, isDone: false };
  }
  return { actionText: '—', responsable: '—', colorMode: 'gray', stateName: 'Inconnu', delay: { text: '—', isLate: false }, isDone: false };
};

const getCycleState = (`;

content = content.replace("const getCycleState = (", helpers);

// 3. Quick Filter State
content = content.replace(
  "const [filters, setFilters] = useState<PurchaseFilterState>(defaultFilters);",
  `const [filters, setFilters] = useState<PurchaseFilterState>(defaultFilters);
  const [quickFilter, setQuickFilter] = useState<'all' | 'todo' | 'to_receive' | 'done' | 'late'>('all');`
);

// 4. Quick filter logic in filteredRequests
content = content.replace(
  `    if (filters.searchTerm) {
      const search = filters.searchTerm.toLowerCase();
      if (!req.request_number?.toLowerCase().includes(search) &&
          !req.project?.name?.toLowerCase().includes(search) &&
          !req.requester?.full_name?.toLowerCase().includes(search) &&
          !cycleState.toLowerCase().includes(search)
      ) return false;
    }
    return true;
  });`,
  `    if (filters.searchTerm) {
      const search = filters.searchTerm.toLowerCase();
      if (!req.request_number?.toLowerCase().includes(search) &&
          !req.project?.name?.toLowerCase().includes(search) &&
          !req.requester?.full_name?.toLowerCase().includes(search) &&
          !cycleState.toLowerCase().includes(search)
      ) return false;
    }

    const details = getCycleStatusDetails(req, linkedOrder || null, receptions, expenses);
    if (quickFilter === 'todo') {
      if (!['Brouillon', 'En attente Directeur', 'À préparer en BCF', 'BCF en préparation', 'BCF à valider'].includes(details.stateName)) return false;
    } else if (quickFilter === 'to_receive') {
      if (details.stateName !== 'Livraison attendue' && details.stateName !== 'Réception partielle') return false;
    } else if (quickFilter === 'done') {
      if (!details.isDone) return false;
    } else if (quickFilter === 'late') {
      if (!details.delay.isLate || details.isDone) return false;
    }

    return true;
  });`
);

// Quick filter logic in filteredOrdersAll
content = content.replace(
  `    if (filters.searchTerm) {
      const search = filters.searchTerm.toLowerCase();
      if (!o.document_number?.toLowerCase().includes(search) &&
          !o.project?.name?.toLowerCase().includes(search) &&
          !o.supplier?.name?.toLowerCase().includes(search)
      ) return false;
    }
    return true;
  });`,
  `    if (filters.searchTerm) {
      const search = filters.searchTerm.toLowerCase();
      if (!o.document_number?.toLowerCase().includes(search) &&
          !o.project?.name?.toLowerCase().includes(search) &&
          !o.supplier?.name?.toLowerCase().includes(search)
      ) return false;
    }

    const req = requests.find(r => r.id === o.source_purchase_request_id) || null;
    const details = getCycleStatusDetails(req, o, receptions, expenses);
    if (quickFilter === 'todo') {
      if (!['BCF en préparation', 'BCF à valider'].includes(details.stateName)) return false;
    } else if (quickFilter === 'to_receive') {
      if (details.stateName !== 'Livraison attendue' && details.stateName !== 'Réception partielle') return false;
    } else if (quickFilter === 'done') {
      if (!details.isDone) return false;
    } else if (quickFilter === 'late') {
      if (!details.delay.isLate || details.isDone) return false;
    }

    return true;
  });`
);

// 5. Update hasActiveFilters
content = content.replace(
  `  const hasActiveFilters = Object.entries(filters).some(([k, v]) => {
    if (k === 'valuation' || k === 'hasExpense' || k === 'dateRange') return v !== 'all';
    return v !== '';
  });`,
  `  const hasActiveFilters = Object.entries(filters).some(([k, v]) => {
    if (k === 'valuation' || k === 'hasExpense' || k === 'dateRange') return v !== 'all';
    return v !== '';
  }) || quickFilter !== 'all';`
);

// 6. Update KPIs stats block
content = content.replace(
  `    expensesGenerated: (hasActiveFilters ? filteredExpenses : expenses).filter(e => e.source_type === 'purchase_reception').length
  };`,
  `    expensesGenerated: (hasActiveFilters ? filteredExpenses : expenses).filter(e => e.source_type === 'purchase_reception').length,
    lateItems: (hasActiveFilters ? filteredRequests : requests).filter(r => {
      const o = orders.find(ord => ord.source_purchase_request_id === r.id) || null;
      const d = getCycleStatusDetails(r, o, receptions, expenses);
      return d.delay.isLate && !d.isDone;
    }).length
  };`
);

// 7. Render: Quick Filters and 6 KPI Cards
const oldKPI = `      <div className="flex items-center gap-2 mb-2">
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

        <div className="bg-orange-50 p-4 rounded-xl border border-orange-100 flex items-center gap-4">
          <div className="p-3 bg-orange-100 text-orange-600 rounded-lg"><Clock size={24} /></div>
          <div>
            <div className="text-sm text-orange-600 font-medium">DA en attente (Dir 1)</div>
            <div className="text-2xl font-bold text-orange-800">{stats.requestsWaiting}</div>
          </div>
        </div>
        <div 
          className="bg-indigo-50 p-4 rounded-xl border border-indigo-100 flex items-center gap-4 cursor-pointer hover:shadow-md transition-shadow"
          onClick={() => setActiveTab('orders')}
        >
          <div className="p-3 bg-indigo-100 text-indigo-600 rounded-lg"><FilePlus size={24} /></div>
          <div>
            <div className="text-sm text-indigo-600 font-medium">BC à préparer</div>
            <div className="text-2xl font-bold text-indigo-800">{stats.requestsToPrepare}</div>
          </div>
        </div>
        <div className="bg-blue-50 p-4 rounded-xl border border-blue-100 flex items-center gap-4">
          <div className="p-3 bg-blue-100 text-blue-600 rounded-lg"><FileText size={24} /></div>
          <div>
            <div className="text-sm text-blue-600 font-medium">BCF à valider (Dir 2)</div>
            <div className="text-2xl font-bold text-blue-800">{stats.ordersWaiting}</div>
          </div>
        </div>
        <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-100 flex items-center gap-4">
          <div className="p-3 bg-emerald-100 text-emerald-600 rounded-lg"><Package size={24} /></div>
          <div>
            <div className="text-sm text-emerald-600 font-medium">Livraisons attendues</div>
            <div className="text-2xl font-bold text-emerald-800">{stats.ordersPendingDelivery}</div>
          </div>
        </div>
        <div className="bg-purple-50 p-4 rounded-xl border border-purple-100 flex items-center gap-4">
          <div className="p-3 bg-purple-100 text-purple-600 rounded-lg"><FileText size={24} /></div>
          <div>
            <div className="text-sm text-purple-600 font-medium">Dépenses générées</div>
            <div className="text-2xl font-bold text-purple-800">{stats.expensesGenerated}</div>
          </div>
        </div>
      </div>`;

const newKPI = `      <div className="flex items-center gap-2 mb-2">
        <span className={\`text-xs font-semibold px-2 py-1 rounded-full \${hasActiveFilters ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-600'}\`}>
          {hasActiveFilters ? '📊 Vue filtrée' : '🌍 Vue globale'}
        </span>
        {hasActiveFilters && (
          <button onClick={() => { setFilters(defaultFilters); setQuickFilter('all'); }} className="text-xs text-blue-600 hover:underline">
            Réinitialiser les filtres
          </button>
        )}
      </div>
      <div className="grid grid-cols-2 md:grid-cols-6 gap-4">

        <div className="bg-orange-50 p-3 rounded-xl border border-orange-100 flex items-center gap-3">
          <div className="p-2 bg-orange-100 text-orange-600 rounded-lg"><Clock size={20} /></div>
          <div>
            <div className="text-xs text-orange-600 font-medium leading-tight">DA en attente (Dir 1)<br/><span className="text-[10px] opacity-75">À suivre aujourd’hui</span></div>
            <div className="text-xl font-bold text-orange-800">{stats.requestsWaiting}</div>
          </div>
        </div>
        <div 
          className="bg-indigo-50 p-3 rounded-xl border border-indigo-100 flex items-center gap-3 cursor-pointer hover:shadow-md transition-shadow"
          onClick={() => setActiveTab('orders')}
        >
          <div className="p-2 bg-indigo-100 text-indigo-600 rounded-lg"><FilePlus size={20} /></div>
          <div>
            <div className="text-xs text-indigo-600 font-medium leading-tight">BCF à préparer<br/><span className="text-[10px] opacity-75">Action Service Achat</span></div>
            <div className="text-xl font-bold text-indigo-800">{stats.requestsToPrepare}</div>
          </div>
        </div>
        <div className="bg-blue-50 p-3 rounded-xl border border-blue-100 flex items-center gap-3">
          <div className="p-2 bg-blue-100 text-blue-600 rounded-lg"><FileText size={20} /></div>
          <div>
            <div className="text-xs text-blue-600 font-medium leading-tight">BCF à valider (Dir 2)<br/><span className="text-[10px] opacity-75">À valider par la Direction</span></div>
            <div className="text-xl font-bold text-blue-800">{stats.ordersWaiting}</div>
          </div>
        </div>
        <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-100 flex items-center gap-3">
          <div className="p-2 bg-emerald-100 text-emerald-600 rounded-lg"><Package size={20} /></div>
          <div>
            <div className="text-xs text-emerald-600 font-medium leading-tight">Livraisons attendues<br/><span className="text-[10px] opacity-75">À réceptionner</span></div>
            <div className="text-xl font-bold text-emerald-800">{stats.ordersPendingDelivery}</div>
          </div>
        </div>
        <div className="bg-purple-50 p-3 rounded-xl border border-purple-100 flex items-center gap-3">
          <div className="p-2 bg-purple-100 text-purple-600 rounded-lg"><FileText size={20} /></div>
          <div>
            <div className="text-xs text-purple-600 font-medium leading-tight">Dépenses générées<br/><span className="text-[10px] opacity-75">Après réception</span></div>
            <div className="text-xl font-bold text-purple-800">{stats.expensesGenerated}</div>
          </div>
        </div>
        <div className="bg-red-50 p-3 rounded-xl border border-red-100 flex items-center gap-3">
          <div className="p-2 bg-red-100 text-red-600 rounded-lg"><AlertTriangle size={20} /></div>
          <div>
            <div className="text-xs text-red-600 font-medium leading-tight">Retards / Blocages<br/><span className="text-[10px] opacity-75">Nécessite attention</span></div>
            <div className="text-xl font-bold text-red-800">{stats.lateItems}</div>
          </div>
        </div>
      </div>
      
      {/* Filtres rapides */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 mt-2">
        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider mr-2">Filtres rapides :</span>
        {[
          { id: 'all', label: 'Tous' },
          { id: 'todo', label: 'À traiter' },
          { id: 'to_receive', label: 'À réceptionner' },
          { id: 'done', label: 'Terminés' },
          { id: 'late', label: 'En retard' }
        ].map(qf => (
          <button
            key={qf.id}
            onClick={() => setQuickFilter(qf.id as any)}
            className={\`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors \${quickFilter === qf.id ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}\`}
          >
            {qf.label}
          </button>
        ))}
      </div>`;

content = content.replace(oldKPI, newKPI);


// 8. Update DA Table headers
const oldDaHead = `                    <th className="px-4 py-3 font-semibold text-slate-700">N° DA</th>
                    <th className="px-4 py-3 font-semibold text-slate-700">Date</th>
                    <th className="px-4 py-3 font-semibold text-slate-700">Projet</th>
                    <th className="px-4 py-3 font-semibold text-slate-700">Demandeur</th>
                    <th className="px-4 py-3 font-semibold text-slate-700 text-center">Valorisation</th>
                    <th className="px-4 py-3 font-semibold text-slate-700 text-center">État du cycle</th>
                    <th className="px-4 py-3 font-semibold text-slate-700 text-right">Actions</th>`;

const newDaHead = `                    <th className="px-4 py-3 font-semibold text-slate-700">N° DA</th>
                    <th className="px-4 py-3 font-semibold text-slate-700">Date</th>
                    <th className="px-4 py-3 font-semibold text-slate-700">Projet / Phase</th>
                    <th className="px-4 py-3 font-semibold text-slate-700">Demandeur</th>
                    <th className="px-4 py-3 font-semibold text-slate-700 text-right">Valorisation</th>
                    <th className="px-4 py-3 font-semibold text-slate-700 text-center">État du cycle</th>
                    <th className="px-4 py-3 font-semibold text-slate-700 text-center">Action attendue</th>
                    <th className="px-4 py-3 font-semibold text-slate-700">Responsable actuel</th>
                    <th className="px-4 py-3 font-semibold text-slate-700 text-center">Durée / Retard</th>
                    <th className="px-4 py-3 font-semibold text-slate-700 text-right">Actions</th>`;

content = content.replace(oldDaHead, newDaHead);

// 9. Update DA Table rows
const oldDaRowRegex = /{\/\* CONTENU \*\/}[\s\S]*?(<tbody className="divide-y divide-slate-100">[\s\S]*?){activeTab === 'orders' && \(/;
// Since regex is hard here, let's target exact block for DA mapping.
const oldDaMap = `{activeTab === 'requests' && filteredRequests.map(req => {
                  const linkedOrder = orders.find(o => o.source_purchase_request_id === req.id);
                  
                  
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
return (
                  <tr key={req.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-blue-700">{req.request_number}</td>
                    <td className="px-4 py-3 text-slate-600">{new Date(req.request_date).toLocaleDateString()}</td>
                    <td className="px-4 py-3 text-slate-600">{req.project?.name || 'Générale'} {req.phase?.name && \` ↳ \${req.phase.name}\`}</td>
                    <td className="px-4 py-3 text-slate-600">{req.requester?.full_name || '-'}</td>
                    <td className="px-4 py-3 text-center">
                      {linkedOrder ? (
                        <span className="inline-flex px-2 py-1 rounded bg-emerald-50 text-emerald-700 text-xs font-medium border border-emerald-200">
                          {Number(linkedOrder.total_ttc).toLocaleString('fr-FR', { minimumFractionDigits: 3 })} TND
                        </span>
                      ) : (
                        <span className="inline-flex px-2 py-1 rounded bg-slate-100 text-slate-500 text-xs font-medium border border-slate-200">
                          Non valorisée
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className={\`inline-flex px-2 py-1 rounded-full text-xs font-medium border \${stateStyle}\`}>
                        {cycleState.charAt(0).toUpperCase() + cycleState.slice(1)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end gap-2">
                        <button onClick={() => setSelectedRequestIdForDetails(req.id)} className="text-slate-600 hover:text-slate-800 text-xs font-medium bg-slate-100 px-2 py-1 rounded border border-slate-200">
                          Détails Pipeline
                        </button>
                        
                        {req.status === 'brouillon' && (
                          <button onClick={() => handleSubmitDA(req)} className="text-blue-600 hover:text-blue-800 text-xs font-medium bg-blue-50 px-2 py-1 rounded border border-blue-200">
                            Soumettre au Directeur
                          </button>
                        )}
                        
                        {req.status === 'en_attente_directeur' && (profile?.roles?.name === 'Admin' || profile?.roles?.name === 'Directeur') && (
                          <>
                            <button onClick={() => handleValidateDA(req)} className="text-emerald-600 hover:text-emerald-800 text-xs font-medium bg-emerald-50 px-2 py-1 rounded border border-emerald-200">
                              Valider Directeur
                            </button>
                            <button onClick={() => handleRejectDA(req)} className="text-red-600 hover:text-red-800 text-xs font-medium bg-red-50 px-2 py-1 rounded border border-red-200">
                              Rejeter
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                )})}`;

const newDaMap = `{activeTab === 'requests' && filteredRequests.map(req => {
                  const linkedOrder = orders.find(o => o.source_purchase_request_id === req.id);
                  const d = getCycleStatusDetails(req, linkedOrder || null, receptions, expenses);
                  
                  let stateStyle = 'bg-slate-100 text-slate-700 border-slate-200';
                  if (d.colorMode === 'purple') stateStyle = 'bg-purple-50 text-purple-700 border-purple-200';
                  else if (d.colorMode === 'green') stateStyle = 'bg-emerald-50 text-emerald-700 border-emerald-200';
                  else if (d.colorMode === 'greenLight') stateStyle = 'bg-emerald-50 text-emerald-600 border-emerald-200';
                  else if (d.colorMode === 'orange') stateStyle = 'bg-orange-50 text-orange-700 border-orange-200';
                  else if (d.colorMode === 'blue') stateStyle = 'bg-blue-50 text-blue-700 border-blue-200';
                  else if (d.colorMode === 'blueDark') stateStyle = 'bg-blue-100 text-blue-800 border-blue-300';
                  else if (d.colorMode === 'indigo') stateStyle = 'bg-indigo-50 text-indigo-700 border-indigo-200';
                  else if (d.colorMode === 'red') stateStyle = 'bg-red-50 text-red-700 border-red-200';

                  return (
                  <tr key={req.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium">
                      <a href="#" className="text-blue-600 hover:underline">{req.request_number}</a>
                    </td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{new Date(req.request_date).toLocaleDateString()}</td>
                    <td className="px-4 py-3">
                      <div className="text-slate-800 font-medium">{req.project?.name || 'Générale'}</div>
                      {req.phase?.name && <div className="text-slate-500 text-xs">↳ {req.phase.name}</div>}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{req.requester?.full_name || '-'}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {linkedOrder ? (
                        <span className="inline-flex px-2 py-1 rounded bg-emerald-50 text-emerald-700 text-xs font-medium border border-emerald-200" title="Prix du BCF lié">
                          {Number(linkedOrder.total_ttc).toLocaleString('fr-FR', { minimumFractionDigits: 3 })} TND
                        </span>
                      ) : (
                        <span className="inline-flex px-2 py-1 rounded bg-slate-100 text-slate-500 text-xs font-medium border border-slate-200" title="Prix ajouté lors du BCF">
                          Non valorisée
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center whitespace-nowrap">
                      <span className={\`inline-flex px-2 py-1 rounded-full text-xs font-medium border \${stateStyle}\`}>
                        {d.stateName}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center whitespace-nowrap">
                      <span className={\`text-xs font-semibold \${d.isDone ? 'text-slate-400' : 'text-slate-700'}\`}>{d.actionText}</span>
                    </td>
                    <td className="px-4 py-3 text-slate-600 text-sm whitespace-nowrap">
                      {d.responsable}
                    </td>
                    <td className="px-4 py-3 text-center whitespace-nowrap">
                      <span className={\`text-xs font-medium \${d.delay.isLate ? 'text-red-600' : 'text-slate-500'}\`}>{d.delay.text}</span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="flex justify-end gap-2">
                        <button onClick={() => setSelectedRequestIdForDetails(req.id)} className="text-slate-600 hover:text-slate-800 text-xs font-medium bg-slate-100 px-2 py-1 rounded border border-slate-200">
                          Voir cycle
                        </button>
                        
                        {req.status === 'brouillon' && (
                          <button onClick={() => handleSubmitDA(req)} className="text-blue-600 hover:text-blue-800 text-xs font-medium bg-blue-50 px-2 py-1 rounded border border-blue-200">
                            Soumettre au Directeur
                          </button>
                        )}
                        
                        {req.status === 'en_attente_directeur' && (profile?.roles?.name === 'Admin' || profile?.roles?.name === 'Directeur') && (
                          <>
                            <button onClick={() => handleValidateDA(req)} className="text-emerald-600 hover:text-emerald-800 text-xs font-medium bg-emerald-50 px-2 py-1 rounded border border-emerald-200">
                              Valider Directeur
                            </button>
                            <button onClick={() => handleRejectDA(req)} className="text-red-600 hover:text-red-800 text-xs font-medium bg-red-50 px-2 py-1 rounded border border-red-200">
                              Rejeter
                            </button>
                          </>
                        )}

                        {req.status === 'validee_directeur' && !linkedOrder && (
                          <button onClick={() => setSelectedRequestForOrder(req)} className="text-indigo-600 hover:text-indigo-800 text-xs font-medium bg-indigo-50 px-2 py-1 rounded border border-indigo-200">
                            Créer BCF
                          </button>
                        )}
                        {d.actionText === 'Réceptionner' && linkedOrder && (
                          <button onClick={() => setSelectedOrderForReception(linkedOrder)} className="text-emerald-600 hover:text-emerald-800 text-xs font-medium bg-emerald-50 px-2 py-1 rounded border border-emerald-200">
                            Réceptionner
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )})}`;

content = content.replace(oldDaMap, newDaMap);


// 10. Update Empty States.
// We should replace the comment `{/* Empty states handling omitted for brevity, fallback to empty tables */}`
const oldEmpty = `{/* Empty states handling omitted for brevity, fallback to empty tables */}`;
const newEmpty = `
          {((activeTab === 'requests' && filteredRequests.length === 0) || 
            (activeTab === 'orders' && filteredOrdersAll.filter(o => o.document_status === 'brouillon' || o.document_status === 'en_attente_validation_directeur').length === 0 && filteredRequests.filter(r => r.status === 'validee_directeur').length === 0) || 
            (activeTab === 'receptions' && filteredPendingDeliveries.length === 0) || 
            (activeTab === 'expenses' && filteredExpenses.length === 0)) && !loading && (
            <div className="flex flex-col items-center justify-center p-12 bg-white rounded-b-xl border-t border-slate-100">
              <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mb-4">
                <FileText className="text-slate-400" size={32} />
              </div>
              <h3 className="text-lg font-bold text-slate-800 mb-1">Aucun document trouvé</h3>
              <p className="text-sm text-slate-500 text-center max-w-md mb-6">
                Modifiez vos filtres ou réinitialisez la recherche pour afficher les achats.
              </p>
              <button onClick={() => { setFilters(defaultFilters); setQuickFilter('all'); }} className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium px-4 py-2 rounded-lg transition-colors text-sm">
                Réinitialiser les filtres
              </button>
            </div>
          )}
`;
content = content.replace(oldEmpty, newEmpty);


fs.writeFileSync(file, content);
console.log('UI Overhaul completed.');
