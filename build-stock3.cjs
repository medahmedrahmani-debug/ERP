const fs = require('fs');
const path = require('path');

const tabPath = 'src/features/stock/components/StockTab.tsx';
const tabContent = `import { useState, useEffect } from 'react';
import { Package, ArrowDownToLine, ArrowUpFromLine, ArrowRight, AlertTriangle, AlertCircle, TrendingUp, TrendingDown, ClipboardList } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { stockService } from '../services/stockService';
import type { StockBalance, StockMovement, StockItem, StockLocation, GeneratedExpense } from '../types';
import { StockMovementModal } from './StockMovementModal';

interface StockTabProps {
  companyId: string;
}

export const StockTab = ({ companyId }: StockTabProps) => {
  const [activeSubTab, setActiveSubTab] = useState<'balances' | 'movements'>('balances');
  const [balances, setBalances] = useState<StockBalance[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [items, setItems] = useState<StockItem[]>([]);
  const [locations, setLocations] = useState<StockLocation[]>([]);
  const [generatedExpenses, setGeneratedExpenses] = useState<GeneratedExpense[]>([]);
  
  const [loading, setLoading] = useState(true);
  const [modalMode, setModalMode] = useState<'in' | 'out' | 'transfer' | null>(null);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);

  const loadData = async () => {
    try {
      setLoading(true);
      const [balData, movData, itemData, locData] = await Promise.all([
        stockService.getBalances(companyId),
        stockService.getMovements(companyId),
        supabase.from('stock_items').select('*').eq('company_id', companyId),
        supabase.from('stock_locations').select('*').eq('company_id', companyId)
      ]);
      setBalances(balData);
      setMovements(movData);
      if (itemData.data) setItems(itemData.data as StockItem[]);
      if (locData.data) setLocations(locData.data as StockLocation[]);

      const mIds = movData.filter(m => m.movement_type === 'out').map(m => m.id);
      if (mIds.length > 0) {
        const expData = await stockService.getGeneratedExpenses(mIds);
        setGeneratedExpenses(expData);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [companyId]);

  // Derived state
  const trackedItemsCount = items.length;
  const lowStockCount = balances.filter(b => b.current_quantity > 0 && b.item && b.current_quantity <= b.item.min_quantity).length;
  const outOfStockCount = balances.filter(b => b.current_quantity <= 0).length;
  
  const currentMonth = new Date().toISOString().slice(0, 7);
  const monthInCount = movements.filter(m => m.movement_type === 'in' && m.movement_date.startsWith(currentMonth)).length;
  const monthOutCount = movements.filter(m => m.movement_type === 'out' && m.movement_date.startsWith(currentMonth)).length;

  const filteredBalances = balances.filter(b => {
    if (locationFilter && b.stock_location_id !== locationFilter) return false;
    if (lowStockOnly && b.current_quantity > (b.item?.min_quantity || 0)) return false;
    if (searchTerm) {
      const search = searchTerm.toLowerCase();
      if (!b.item?.name.toLowerCase().includes(search) && !b.location?.name.toLowerCase().includes(search)) return false;
    }
    return true;
  });

  const filteredMovements = movements.filter(m => {
    if (locationFilter && m.stock_location_id !== locationFilter && m.destination_stock_location_id !== locationFilter) return false;
    if (searchTerm) {
      const search = searchTerm.toLowerCase();
      if (!m.item?.name.toLowerCase().includes(search) && !m.project?.name.toLowerCase().includes(search)) return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
        <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 flex flex-col justify-center">
          <div className="text-xs text-slate-500 font-medium mb-1">Articles suivis</div>
          <div className="text-xl font-bold text-slate-800">{trackedItemsCount}</div>
        </div>
        <div className="bg-orange-50 p-3 rounded-xl border border-orange-200 flex flex-col justify-center">
          <div className="text-xs text-orange-600 font-medium mb-1">Stock faible</div>
          <div className="text-xl font-bold text-orange-800">{lowStockCount}</div>
        </div>
        <div className="bg-red-50 p-3 rounded-xl border border-red-200 flex flex-col justify-center">
          <div className="text-xs text-red-600 font-medium mb-1">Ruptures</div>
          <div className="text-xl font-bold text-red-800">{outOfStockCount}</div>
        </div>
        <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-200 flex flex-col justify-center">
          <div className="text-xs text-emerald-600 font-medium mb-1">Entrées (Mois)</div>
          <div className="text-xl font-bold text-emerald-800">{monthInCount}</div>
        </div>
        <div className="bg-blue-50 p-3 rounded-xl border border-blue-200 flex flex-col justify-center">
          <div className="text-xs text-blue-600 font-medium mb-1">Sorties (Mois)</div>
          <div className="text-xl font-bold text-blue-800">{monthOutCount}</div>
        </div>
        <div className="bg-purple-50 p-3 rounded-xl border border-purple-200 flex flex-col justify-center">
          <div className="text-xs text-purple-600 font-medium mb-1">Dépenses générées</div>
          <div className="text-xl font-bold text-purple-800">{generatedExpenses.length}</div>
        </div>
      </div>

      <div className="flex flex-col md:flex-row gap-4 justify-between items-start md:items-center">
        <div className="flex bg-slate-100 p-1 rounded-lg">
          <button
            onClick={() => setActiveSubTab('balances')}
            className={\`px-4 py-2 text-sm font-medium rounded-md transition-colors \${activeSubTab === 'balances' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-600 hover:text-slate-800'}\`}
          >
            Stock Actuel
          </button>
          <button
            onClick={() => setActiveSubTab('movements')}
            className={\`px-4 py-2 text-sm font-medium rounded-md transition-colors \${activeSubTab === 'movements' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-600 hover:text-slate-800'}\`}
          >
            Historique Mouvements
          </button>
        </div>

        <div className="flex gap-2">
          <button onClick={() => setModalMode('in')} className="bg-emerald-600 text-white hover:bg-emerald-700 px-3 py-2 rounded-lg text-sm font-medium flex items-center gap-2">
            <ArrowDownToLine size={16} /> Entrée
          </button>
          <button onClick={() => setModalMode('out')} className="bg-orange-600 text-white hover:bg-orange-700 px-3 py-2 rounded-lg text-sm font-medium flex items-center gap-2">
            <ArrowUpFromLine size={16} /> Sortie Chantier
          </button>
          <button onClick={() => setModalMode('transfer')} className="bg-blue-600 text-white hover:bg-blue-700 px-3 py-2 rounded-lg text-sm font-medium flex items-center gap-2">
            <ArrowRight size={16} /> Transfert
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-wrap gap-4 items-center">
        <input
          type="text"
          placeholder="Rechercher..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm w-64"
        />
        <select
          value={locationFilter}
          onChange={(e) => setLocationFilter(e.target.value)}
          className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
        >
          <option value="">Tous les emplacements</option>
          {locations.map(loc => (
            <option key={loc.id} value={loc.id}>{loc.name}</option>
          ))}
        </select>
        {activeSubTab === 'balances' && (
          <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={lowStockOnly}
              onChange={(e) => setLowStockOnly(e.target.checked)}
              className="rounded text-blue-600"
            />
            Stock faible / Rupture uniquement
          </label>
        )}
      </div>

      {/* Table Area */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto min-h-[400px] w-full">
          {loading ? (
            <div className="p-8 text-center text-slate-500">Chargement...</div>
          ) : (
            <table className="w-full min-w-max text-left text-[13px]">
              <thead className="bg-slate-50 border-b border-slate-200">
                {activeSubTab === 'balances' ? (
                  <tr>
                    <th className="px-3 py-2 text-xs font-semibold text-slate-700 whitespace-nowrap">Article</th>
                    <th className="px-3 py-2 text-xs font-semibold text-slate-700 whitespace-nowrap">Catégorie</th>
                    <th className="px-3 py-2 text-xs font-semibold text-slate-700 whitespace-nowrap">Emplacement</th>
                    <th className="px-3 py-2 text-xs font-semibold text-slate-700 text-right whitespace-nowrap">Qté Disponible</th>
                    <th className="px-3 py-2 text-xs font-semibold text-slate-700 text-right whitespace-nowrap">Qté Min</th>
                    <th className="px-3 py-2 text-xs font-semibold text-slate-700 text-center whitespace-nowrap">Statut</th>
                  </tr>
                ) : (
                  <tr>
                    <th className="px-3 py-2 text-xs font-semibold text-slate-700 whitespace-nowrap">Date</th>
                    <th className="px-3 py-2 text-xs font-semibold text-slate-700 whitespace-nowrap">Type</th>
                    <th className="px-3 py-2 text-xs font-semibold text-slate-700 whitespace-nowrap">Article</th>
                    <th className="px-3 py-2 text-xs font-semibold text-slate-700 whitespace-nowrap">Source / Dest</th>
                    <th className="px-3 py-2 text-xs font-semibold text-slate-700 whitespace-nowrap">Projet / Phase</th>
                    <th className="px-3 py-2 text-xs font-semibold text-slate-700 text-right whitespace-nowrap">Quantité</th>
                    <th className="px-3 py-2 text-xs font-semibold text-slate-700 whitespace-nowrap">Créé par</th>
                    <th className="px-3 py-2 text-xs font-semibold text-slate-700 whitespace-nowrap text-center">Dépense générée</th>
                  </tr>
                )}
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeSubTab === 'balances' ? (
                  filteredBalances.length > 0 ? (
                    filteredBalances.map((b, i) => {
                      const minQ = b.item?.min_quantity || 0;
                      const isLow = b.current_quantity > 0 && b.current_quantity <= minQ;
                      const isOut = b.current_quantity <= 0;
                      
                      return (
                        <tr key={i} className="hover:bg-slate-50">
                          <td className="px-3 py-2 font-medium text-slate-800">{b.item?.name || '-'}</td>
                          <td className="px-3 py-2 text-slate-600">{b.item?.category || '-'}</td>
                          <td className="px-3 py-2 text-slate-600">{b.location?.name || '-'}</td>
                          <td className="px-3 py-2 text-right font-medium whitespace-nowrap">
                            <span className={isOut ? 'text-red-600' : isLow ? 'text-orange-600' : 'text-emerald-600'}>
                              {b.current_quantity} {b.item?.unit}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-right text-slate-500 whitespace-nowrap">{minQ} {b.item?.unit}</td>
                          <td className="px-3 py-2 text-center whitespace-nowrap">
                            {isOut ? (
                              <span className="inline-flex px-2 py-0.5 rounded bg-red-50 text-red-700 text-xs font-medium border border-red-200">Rupture</span>
                            ) : isLow ? (
                              <span className="inline-flex px-2 py-0.5 rounded bg-orange-50 text-orange-700 text-xs font-medium border border-orange-200">Stock Faible</span>
                            ) : (
                              <span className="inline-flex px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-xs font-medium border border-emerald-200">OK</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr><td colSpan={6} className="text-center py-8 text-slate-500">Aucun stock trouvé.</td></tr>
                  )
                ) : (
                  filteredMovements.length > 0 ? (
                    filteredMovements.map(m => {
                      let typeLabel = '';
                      let typeColor = '';
                      if (m.movement_type === 'in') { typeLabel = 'Entrée'; typeColor = 'bg-emerald-50 text-emerald-700 border-emerald-200'; }
                      else if (m.movement_type === 'out') { typeLabel = 'Sortie'; typeColor = 'bg-orange-50 text-orange-700 border-orange-200'; }
                      else if (m.movement_type === 'transfer') { typeLabel = 'Transfert'; typeColor = 'bg-blue-50 text-blue-700 border-blue-200'; }
                      else { typeLabel = 'Ajust.'; typeColor = 'bg-slate-50 text-slate-700 border-slate-200'; }

                      const exp = generatedExpenses.find(e => e.source_id === m.id);

                      return (
                        <tr key={m.id} className="hover:bg-slate-50">
                          <td className="px-3 py-2 text-slate-600 whitespace-nowrap">{new Date(m.movement_date).toLocaleDateString()}</td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            <span className={\`inline-flex px-2 py-0.5 rounded text-xs font-medium border \${typeColor}\`}>{typeLabel}</span>
                          </td>
                          <td className="px-3 py-2 font-medium text-slate-800"><div className="truncate max-w-[150px]" title={m.item?.name}>{m.item?.name || '-'}</div></td>
                          <td className="px-3 py-2">
                            <div className="text-slate-700 truncate max-w-[150px]">{m.location?.name || '-'}</div>
                            {m.dest_location && <div className="text-slate-500 text-xs truncate max-w-[150px]">➔ {m.dest_location.name}</div>}
                          </td>
                          <td className="px-3 py-2">
                            {m.project ? (
                              <>
                                <div className="text-slate-800 truncate max-w-[150px]">{m.project.name}</div>
                                {m.phase && <div className="text-slate-500 text-xs truncate max-w-[150px]">↳ {m.phase.name}</div>}
                              </>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right font-medium whitespace-nowrap">
                            {m.quantity} {m.item?.unit}
                          </td>
                          <td className="px-3 py-2 text-slate-600 whitespace-nowrap">{m.creator?.full_name || '-'}</td>
                          <td className="px-3 py-2 text-center whitespace-nowrap">
                            {exp ? (
                              <span className="inline-flex px-2 py-0.5 rounded bg-purple-50 text-purple-700 text-[10px] font-medium border border-purple-200" title={\`Statut: \${exp.status}\`}>
                                Dépense : {exp.amount} TND (Info)
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr><td colSpan={8} className="text-center py-8 text-slate-500">Aucun mouvement trouvé.</td></tr>
                  )
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {modalMode && (
        <StockMovementModal
          companyId={companyId}
          mode={modalMode}
          items={items}
          locations={locations}
          balances={balances}
          onClose={() => setModalMode(null)}
          onSave={() => {
            setModalMode(null);
            loadData();
          }}
        />
      )}
    </div>
  );
};
`;

fs.writeFileSync(tabPath, tabContent);

console.log("StockTab generated.");
