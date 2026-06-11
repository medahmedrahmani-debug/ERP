const fs = require('fs');

const file = 'src/features/purchases/components/PurchasesTab.tsx';
let content = fs.readFileSync(file, 'utf8');

// 1. Imports
content = content.replace(
  "import { Plus, ShoppingCart, FileText, Clock, ArrowRight, Package, FilePlus, AlertTriangle } from 'lucide-react';",
  "import { Plus, ShoppingCart, FileText, Clock, ArrowRight, Package, FilePlus, AlertTriangle, ListFilter, ClipboardList, PackageCheck, CheckCircle } from 'lucide-react';"
);

// 2. State definition
content = content.replace(
  "const [quickFilter, setQuickFilter] = useState<'all' | 'todo' | 'to_receive' | 'done' | 'late'>('all');",
  "const [quickFilter, setQuickFilter] = useState<'all' | 'todo' | 'to_prepare' | 'to_receive' | 'done' | 'late'>('all');"
);

// 3. filteredRequests logic
const reqFilterOld = `    if (filters.searchTerm) {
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
    }`;

const reqFilterNew = `    if (filters.searchTerm) {
      const search = filters.searchTerm.toLowerCase();
      const hasItemMatch = req.items?.some(i => i.item_name.toLowerCase().includes(search));
      if (!req.request_number?.toLowerCase().includes(search) &&
          !req.project?.name?.toLowerCase().includes(search) &&
          !req.requester?.full_name?.toLowerCase().includes(search) &&
          !cycleState.toLowerCase().includes(search) &&
          !hasItemMatch
      ) return false;
    }

    const details = getCycleStatusDetails(req, linkedOrder || null, receptions, expenses);
    if (quickFilter === 'todo') {
      if (!['Brouillon', 'En attente Directeur', 'BCF en préparation', 'BCF à valider'].includes(details.stateName)) return false;
    } else if (quickFilter === 'to_prepare') {
      if (details.stateName !== 'À préparer en BCF') return false;
    } else if (quickFilter === 'to_receive') {
      if (details.stateName !== 'Livraison attendue' && details.stateName !== 'Réception partielle') return false;
    } else if (quickFilter === 'done') {
      if (!details.isDone) return false;
    } else if (quickFilter === 'late') {
      if (!details.delay.isLate || details.isDone) return false;
    }`;

content = content.replace(reqFilterOld, reqFilterNew);

// 4. filteredOrdersAll logic
const ordFilterOld = `    const req = requests.find(r => r.id === o.source_purchase_request_id) || null;
    const details = getCycleStatusDetails(req, o, receptions, expenses);
    if (quickFilter === 'todo') {
      if (!['BCF en préparation', 'BCF à valider'].includes(details.stateName)) return false;
    } else if (quickFilter === 'to_receive') {
      if (details.stateName !== 'Livraison attendue' && details.stateName !== 'Réception partielle') return false;
    } else if (quickFilter === 'done') {
      if (!details.isDone) return false;
    } else if (quickFilter === 'late') {
      if (!details.delay.isLate || details.isDone) return false;
    }`;

const ordFilterNew = `    const req = requests.find(r => r.id === o.source_purchase_request_id) || null;
    const details = getCycleStatusDetails(req, o, receptions, expenses);
    if (quickFilter === 'todo') {
      if (!['BCF en préparation', 'BCF à valider'].includes(details.stateName)) return false;
    } else if (quickFilter === 'to_prepare') {
      return false; // BCF is already prepared
    } else if (quickFilter === 'to_receive') {
      if (details.stateName !== 'Livraison attendue' && details.stateName !== 'Réception partielle') return false;
    } else if (quickFilter === 'done') {
      if (!details.isDone) return false;
    } else if (quickFilter === 'late') {
      if (!details.delay.isLate || details.isDone) return false;
    }`;

content = content.replace(ordFilterOld, ordFilterNew);

// 5. Quick filters UI
const quickFiltersOld = `{/* Filtres rapides */}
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
            onClick={() => setQuickFilter(qf.id as 'all' | 'todo' | 'to_receive' | 'done' | 'late')}
            className={\`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors \${quickFilter === qf.id ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}\`}
          >
            {qf.label}
          </button>
        ))}
      </div>`;

const quickFiltersNew = `{/* Filtres rapides */}
      <div className="flex items-center gap-3 overflow-x-auto pb-2 mt-4 border-b border-slate-100 mb-4 px-2">
        <span className="text-sm font-bold text-slate-700 whitespace-nowrap mr-2">Vue rapide :</span>
        {[
          { id: 'all', label: 'Tous', icon: ListFilter, colorClass: 'slate' },
          { id: 'todo', label: 'À traiter', icon: ClipboardList, colorClass: 'orange' },
          { id: 'to_prepare', label: 'À préparer', icon: FilePlus, colorClass: 'indigo' },
          { id: 'to_receive', label: 'À réceptionner', icon: PackageCheck, colorClass: 'emerald' },
          { id: 'done', label: 'Terminés', icon: CheckCircle, colorClass: 'purple' },
          { id: 'late', label: 'En retard', icon: AlertTriangle, colorClass: 'red' }
        ].map(qf => {
          const Icon = qf.icon;
          const isActive = quickFilter === qf.id;
          
          let bgClass = "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100";
          if (isActive) {
            if (qf.colorClass === 'slate') bgClass = "bg-slate-700 text-white border-slate-700 shadow-md";
            if (qf.colorClass === 'orange') bgClass = "bg-orange-600 text-white border-orange-600 shadow-md";
            if (qf.colorClass === 'indigo') bgClass = "bg-indigo-600 text-white border-indigo-600 shadow-md";
            if (qf.colorClass === 'emerald') bgClass = "bg-emerald-600 text-white border-emerald-600 shadow-md";
            if (qf.colorClass === 'purple') bgClass = "bg-purple-600 text-white border-purple-600 shadow-md";
            if (qf.colorClass === 'red') bgClass = "bg-red-600 text-white border-red-600 shadow-md";
          }

          return (
            <button
              key={qf.id}
              onClick={() => setQuickFilter(qf.id as 'all' | 'todo' | 'to_prepare' | 'to_receive' | 'done' | 'late')}
              className={\`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all border \${bgClass}\`}
            >
              <Icon size={14} className={isActive ? 'opacity-100' : 'opacity-50'} />
              {qf.label}
            </button>
          );
        })}
      </div>`;

content = content.replace(quickFiltersOld, quickFiltersNew);


// 6. Table DA Headers
const daHeadOld = `<th className="px-4 py-3 font-semibold text-slate-700">N° DA</th>
                    <th className="px-4 py-3 font-semibold text-slate-700">Date</th>
                    <th className="px-4 py-3 font-semibold text-slate-700">Projet / Phase</th>`;

const daHeadNew = `<th className="px-4 py-3 font-semibold text-slate-700">N° DA</th>
                    <th className="px-4 py-3 font-semibold text-slate-700">Date</th>
                    <th className="px-4 py-3 font-semibold text-slate-700">Désignation achat</th>
                    <th className="px-4 py-3 font-semibold text-slate-700">Projet / Phase</th>`;

content = content.replace(daHeadOld, daHeadNew);


// 7. Table DA row mapping
const daRowOld = `                  return (
                  <tr key={req.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium">
                      <a href="#" className="text-blue-600 hover:underline">{req.request_number}</a>
                    </td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{new Date(req.request_date).toLocaleDateString()}</td>
                    <td className="px-4 py-3">
                      <div className="text-slate-800 font-medium">{req.project?.name || 'Générale'}</div>`;

const daRowNew = `                  let designation = "Achat non détaillé";
                  if (req.items && req.items.length > 0) {
                    designation = req.items.slice(0, 2).map(i => i.item_name).join(', ') + (req.items.length > 2 ? ', ...' : '');
                  }

                  return (
                  <tr key={req.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium">
                      <a href="#" className="text-blue-600 hover:underline">{req.request_number}</a>
                    </td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{new Date(req.request_date).toLocaleDateString()}</td>
                    <td className="px-4 py-3 text-slate-700 font-medium max-w-[150px] truncate" title={designation}>{designation}</td>
                    <td className="px-4 py-3">
                      <div className="text-slate-800 font-medium whitespace-nowrap truncate max-w-[120px]" title={req.project?.name}>{req.project?.name || 'Générale'}</div>`;

content = content.replace(daRowOld, daRowNew);


fs.writeFileSync(file, content);
console.log('UI Overhaul completed.');
