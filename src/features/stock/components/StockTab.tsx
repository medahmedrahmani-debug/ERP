import { useState, useEffect, useCallback, useMemo } from 'react';
import { 
  ArrowDownToLine, 
  ArrowUpFromLine, 
  ArrowRight, 
  Package, 
  AlertTriangle, 
  XOctagon, 
  TrendingUp, 
  TrendingDown, 
  Receipt,
  Search,
  Filter,
  RefreshCcw
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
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
  const [statusFilter, setStatusFilter] = useState(''); // 'all', 'ok', 'low', 'out'
  const [typeFilter, setTypeFilter] = useState(''); // 'in', 'out', 'transfer'
  const [projectFilter, setProjectFilter] = useState('');
  const [periodFilter, setPeriodFilter] = useState(''); // 'current_month', 'last_month'

  const loadData = useCallback(async () => {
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
      
      const enrichedBalances = balData.map((b: StockBalance) => ({
        ...b,
        item: (itemData as StockItem[]).find(i => i.id === b.stock_item_id),
        location: (locData as StockLocation[]).find(l => l.id === b.stock_location_id)
      }));
      setBalances(enrichedBalances);
      setMovements(movData);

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
  }, [companyId]);

  useEffect(() => {
    // eslint-disable-next-line
    loadData();
  }, [loadData]);

  const resetFilters = () => {
    setSearchTerm('');
    setLocationFilter('');
    setStatusFilter('');
    setTypeFilter('');
    setProjectFilter('');
    setPeriodFilter('');
  };

  const currentMonth = new Date().toISOString().slice(0, 7);
  const lastMonthDate = new Date();
  lastMonthDate.setMonth(lastMonthDate.getMonth() - 1);
  const lastMonth = lastMonthDate.toISOString().slice(0, 7);

  // Filtering Logic
  const filteredBalances = balances.filter(b => {
    if (locationFilter && b.stock_location_id !== locationFilter) return false;
    
    if (statusFilter) {
      const minQ = b.item?.min_quantity || 0;
      const isOut = b.current_quantity <= 0;
      const isLow = b.current_quantity > 0 && b.current_quantity <= minQ;
      const isOk = !isOut && !isLow;

      if (statusFilter === 'ok' && !isOk) return false;
      if (statusFilter === 'low' && !isLow) return false;
      if (statusFilter === 'out' && !isOut) return false;
    }

    if (searchTerm) {
      const search = searchTerm.toLowerCase();
      if (!b.item?.name.toLowerCase().includes(search) && !b.location?.name.toLowerCase().includes(search)) return false;
    }
    return true;
  });

  const filteredMovements = movements.filter(m => {
    if (locationFilter && m.stock_location_id !== locationFilter && m.destination_stock_location_id !== locationFilter) return false;
    if (typeFilter && m.movement_type !== typeFilter) return false;
    if (projectFilter && m.project_id !== projectFilter) return false;
    
    if (periodFilter) {
      if (periodFilter === 'current_month' && !m.movement_date.startsWith(currentMonth)) return false;
      if (periodFilter === 'last_month' && !m.movement_date.startsWith(lastMonth)) return false;
    }

    if (searchTerm) {
      const search = searchTerm.toLowerCase();
      if (!m.item?.name.toLowerCase().includes(search) && !m.project?.name.toLowerCase().includes(search)) return false;
    }
    return true;
  });

  // Derived state for KPIs
  const hasActiveFilters = Boolean(searchTerm || locationFilter || statusFilter || typeFilter || projectFilter || periodFilter);

  const kpiBalances = hasActiveFilters ? filteredBalances : balances;
  const kpiMovements = hasActiveFilters ? filteredMovements : movements;

  const trackedItemsCount = hasActiveFilters 
    ? new Set(kpiBalances.map(b => b.stock_item_id)).size 
    : items.length;

  const lowStockCount = kpiBalances.filter(b => b.current_quantity > 0 && b.item && b.current_quantity <= b.item.min_quantity).length;
  const outOfStockCount = kpiBalances.filter(b => b.current_quantity <= 0).length;

  const monthInCount = kpiMovements.filter(m => m.movement_type === 'in' && m.movement_date.startsWith(currentMonth)).length;
  const monthOutCount = kpiMovements.filter(m => m.movement_type === 'out' && m.movement_date.startsWith(currentMonth) && m.project_id).length;

  const generatedExpensesCount = hasActiveFilters
    ? generatedExpenses.filter(exp => kpiMovements.some(m => m.id === exp.source_id)).length
    : generatedExpenses.length;

  const uniqueProjects = useMemo(() => {
    const projMap = new Map<string, { id: string, name: string }>();
    movements.forEach(m => {
      if (m.project_id && m.project) {
        projMap.set(m.project_id, { id: m.project_id, name: m.project.name });
      }
    });
    return Array.from(projMap.values());
  }, [movements]);


  return (
    <div className="space-y-6">
      {/* Indicator */}
      {hasActiveFilters ? (
        <div className="flex items-center justify-between bg-blue-50 text-blue-800 px-4 py-2 rounded-lg border border-blue-200">
          <div className="text-sm font-medium">📊 Vue filtrée</div>
          <button onClick={resetFilters} className="text-sm text-blue-600 hover:text-blue-800 font-semibold underline">
            Réinitialiser les filtres
          </button>
        </div>
      ) : (
        <div className="inline-flex items-center bg-slate-100 text-slate-600 px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium">
          🌍 Vue globale
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 flex flex-col gap-2">
          <div className="flex items-center gap-2 text-slate-500">
            <Package size={16} />
            <span className="text-xs font-semibold uppercase tracking-wider">Articles suivis</span>
          </div>
          <div className="text-2xl font-bold text-slate-800">{trackedItemsCount}</div>
        </div>
        
        <div className="bg-orange-50 p-4 rounded-xl border border-orange-200 flex flex-col gap-2">
          <div className="flex items-center gap-2 text-orange-600">
            <AlertTriangle size={16} />
            <span className="text-xs font-semibold uppercase tracking-wider">Stock faible</span>
          </div>
          <div className="text-2xl font-bold text-orange-800">{lowStockCount}</div>
        </div>
        
        <div className="bg-red-50 p-4 rounded-xl border border-red-200 flex flex-col gap-2">
          <div className="flex items-center gap-2 text-red-600">
            <XOctagon size={16} />
            <span className="text-xs font-semibold uppercase tracking-wider">Ruptures</span>
          </div>
          <div className="text-2xl font-bold text-red-800">{outOfStockCount}</div>
        </div>
        
        <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-200 flex flex-col gap-2">
          <div className="flex items-center gap-2 text-emerald-600">
            <TrendingUp size={16} />
            <span className="text-xs font-semibold uppercase tracking-wider">Entrées (Mois)</span>
          </div>
          <div className="text-2xl font-bold text-emerald-800">{monthInCount}</div>
        </div>
        
        <div className="bg-blue-50 p-4 rounded-xl border border-blue-200 flex flex-col gap-2">
          <div className="flex items-center gap-2 text-blue-600">
            <TrendingDown size={16} />
            <span className="text-xs font-semibold uppercase tracking-wider">Sorties (Mois)</span>
          </div>
          <div className="text-2xl font-bold text-blue-800">{monthOutCount}</div>
        </div>
        
        <div className="bg-purple-50 p-4 rounded-xl border border-purple-200 flex flex-col gap-2">
          <div className="flex items-center gap-2 text-purple-600">
            <Receipt size={16} />
            <span className="text-xs font-semibold uppercase tracking-wider">Dépenses générées</span>
          </div>
          <div className="text-2xl font-bold text-purple-800">{generatedExpensesCount}</div>
        </div>
      </div>

      {/* Main Toolbar */}
      <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-col md:flex-row gap-4 justify-between items-start md:items-center">
        <div className="flex bg-slate-100 p-1 rounded-lg w-full md:w-auto">
          <button
            onClick={() => setActiveSubTab('balances')}
            className={`flex-1 md:flex-none px-6 py-2 text-sm font-medium rounded-md transition-colors ${activeSubTab === 'balances' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-600 hover:text-slate-800'}`}
          >
            Stock Actuel
          </button>
          <button
            onClick={() => setActiveSubTab('movements')}
            className={`flex-1 md:flex-none px-6 py-2 text-sm font-medium rounded-md transition-colors ${activeSubTab === 'movements' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-600 hover:text-slate-800'}`}
          >
            Historique
          </button>
        </div>

        <div className="flex flex-wrap gap-2 w-full md:w-auto">
          <button onClick={() => setModalMode('in')} className="flex-1 md:flex-none justify-center bg-emerald-600 text-white hover:bg-emerald-700 px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 transition-colors">
            <ArrowDownToLine size={16} /> Nouvelle Entrée
          </button>
          <button onClick={() => setModalMode('out')} className="flex-1 md:flex-none justify-center bg-orange-600 text-white hover:bg-orange-700 px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 transition-colors">
            <ArrowUpFromLine size={16} /> Sortie Chantier
          </button>
          <button onClick={() => setModalMode('transfer')} className="flex-1 md:flex-none justify-center bg-blue-600 text-white hover:bg-blue-700 px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 transition-colors">
            <ArrowRight size={16} /> Transfert Stock
          </button>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200">
        <div className="flex items-center gap-2 mb-4 text-sm font-semibold text-slate-700">
          <Filter size={16} /> Filtres
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 lg:grid-cols-6 gap-4">
          <div className="relative col-span-1 md:col-span-2">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input
              type="text"
              placeholder="Rechercher article ou projet..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          <select
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          >
            <option value="">Tous les emplacements</option>
            {locations.map(loc => (
              <option key={loc.id} value={loc.id}>{loc.name}</option>
            ))}
          </select>

          {activeSubTab === 'balances' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="">Tous les statuts</option>
              <option value="ok">Statut OK</option>
              <option value="low">Stock Faible</option>
              <option value="out">Rupture</option>
            </select>
          )}

          {activeSubTab === 'movements' && (
            <>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="">Tous les mouvements</option>
                <option value="in">Entrées stock</option>
                <option value="out">Sorties chantier</option>
                <option value="transfer">Transferts</option>
              </select>

              <select
                value={projectFilter}
                onChange={(e) => setProjectFilter(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="">Tous les projets</option>
                {uniqueProjects.map(p => p && (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>

              <select
                value={periodFilter}
                onChange={(e) => setPeriodFilter(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="">Toutes les périodes</option>
                <option value="current_month">Ce mois</option>
                <option value="last_month">Mois précédent</option>
              </select>
            </>
          )}

          <div className="flex items-center">
            <button 
              onClick={resetFilters}
              className="text-slate-500 hover:text-slate-800 text-sm font-medium transition-colors"
            >
              Effacer
            </button>
          </div>
        </div>
      </div>

      {/* Dynamic Summary */}
      <div className="flex items-center justify-between px-1">
        <h3 className="text-lg font-semibold text-slate-800">
          {activeSubTab === 'balances' ? 'Stock Actuel' : 'Historique des Mouvements'}
        </h3>
        <span className="text-sm font-medium text-slate-500 bg-slate-100 px-3 py-1 rounded-full">
          {activeSubTab === 'balances' 
            ? `${filteredBalances.length} article(s) trouvé(s)` 
            : `${filteredMovements.length} mouvement(s) trouvé(s)`}
        </span>
      </div>

      {/* Table Area */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto min-h-[400px] w-full">
          {loading ? (
            <div className="flex flex-col items-center justify-center h-[400px] text-slate-500">
              <RefreshCcw className="animate-spin mb-4 text-blue-500" size={32} />
              <p>Chargement des données stock...</p>
            </div>
          ) : (
            activeSubTab === 'balances' ? (
              filteredBalances.length > 0 ? (
                <table className="w-full min-w-max text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3 font-semibold text-slate-700 whitespace-nowrap">Article</th>
                      <th className="px-4 py-3 font-semibold text-slate-700 whitespace-nowrap">Catégorie</th>
                      <th className="px-4 py-3 font-semibold text-slate-700 whitespace-nowrap">Emplacement</th>
                      <th className="px-4 py-3 font-semibold text-slate-700 text-right whitespace-nowrap">Qté Disponible</th>
                      <th className="px-4 py-3 font-semibold text-slate-700 text-right whitespace-nowrap">Qté Min</th>
                      <th className="px-4 py-3 font-semibold text-slate-700 text-center whitespace-nowrap">Statut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredBalances.map((b, i) => {
                      const minQ = b.item?.min_quantity || 0;
                      const isLow = b.current_quantity > 0 && b.current_quantity <= minQ;
                      const isOut = b.current_quantity <= 0;
                      
                      return (
                        <tr key={i} className="hover:bg-slate-50 transition-colors">
                          <td className="px-4 py-3 font-medium text-slate-800">{b.item?.name || '-'}</td>
                          <td className="px-4 py-3 text-slate-600">
                            <span className="bg-slate-100 text-slate-600 px-2 py-1 rounded text-xs">{b.item?.category || '-'}</span>
                          </td>
                          <td className="px-4 py-3 text-slate-600">{b.location?.name || '-'}</td>
                          <td className="px-4 py-3 text-right font-semibold whitespace-nowrap">
                            <span className={isOut ? 'text-red-600' : isLow ? 'text-orange-600' : 'text-emerald-600'}>
                              {b.current_quantity} {b.item?.unit}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right text-slate-500 whitespace-nowrap">{minQ} {b.item?.unit}</td>
                          <td className="px-4 py-3 text-center whitespace-nowrap">
                            {isOut ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-red-50 text-red-700 text-xs font-semibold border border-red-200 shadow-sm">
                                <XOctagon size={14} /> Rupture
                              </span>
                            ) : isLow ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-orange-50 text-orange-700 text-xs font-semibold border border-orange-200 shadow-sm">
                                <AlertTriangle size={14} /> Stock Faible
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 text-xs font-semibold border border-emerald-200 shadow-sm">
                                <div className="w-1.5 h-1.5 rounded-full bg-emerald-500"></div> OK
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                <div className="flex flex-col items-center justify-center h-[400px] text-center p-8">
                  <Package className="text-slate-300 mb-4" size={48} />
                  <h4 className="text-lg font-semibold text-slate-800 mb-2">Aucune donnée trouvée</h4>
                  <p className="text-slate-500 max-w-md mb-6">Modifiez vos filtres ou ajoutez une entrée stock pour commencer le suivi.</p>
                  <button onClick={resetFilters} className="bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 px-4 py-2 rounded-lg text-sm font-medium transition-colors">
                    Réinitialiser les filtres
                  </button>
                </div>
              )
            ) : (
              filteredMovements.length > 0 ? (
                <table className="w-full min-w-max text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3 font-semibold text-slate-700 whitespace-nowrap">Date</th>
                      <th className="px-4 py-3 font-semibold text-slate-700 whitespace-nowrap">Type</th>
                      <th className="px-4 py-3 font-semibold text-slate-700 whitespace-nowrap">Article</th>
                      <th className="px-4 py-3 font-semibold text-slate-700 whitespace-nowrap">Source / Dest</th>
                      <th className="px-4 py-3 font-semibold text-slate-700 whitespace-nowrap">Projet / Phase</th>
                      <th className="px-4 py-3 font-semibold text-slate-700 text-right whitespace-nowrap">Quantité</th>
                      <th className="px-4 py-3 font-semibold text-slate-700 whitespace-nowrap">Créé par</th>
                      <th className="px-4 py-3 font-semibold text-slate-700 whitespace-nowrap text-center">Dépense générée</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredMovements.map(m => {
                      let typeLabel: string;
                      let typeColor: string;
                      let TypeIcon: LucideIcon;
                      if (m.movement_type === 'in') { typeLabel = 'Entrée'; typeColor = 'bg-emerald-50 text-emerald-700 border-emerald-200'; TypeIcon = ArrowDownToLine; }
                      else if (m.movement_type === 'out') { typeLabel = 'Sortie'; typeColor = 'bg-orange-50 text-orange-700 border-orange-200'; TypeIcon = ArrowUpFromLine; }
                      else if (m.movement_type === 'transfer') { typeLabel = 'Transfert'; typeColor = 'bg-blue-50 text-blue-700 border-blue-200'; TypeIcon = ArrowRight; }
                      else { typeLabel = 'Ajust.'; typeColor = 'bg-slate-50 text-slate-700 border-slate-200'; TypeIcon = RefreshCcw; }

                      const exp = generatedExpenses.find(e => e.source_id === m.id);

                      return (
                        <tr key={m.id} className="hover:bg-slate-50 transition-colors">
                          <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{new Date(m.movement_date).toLocaleDateString()}</td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border shadow-sm ${typeColor}`}>
                              <TypeIcon size={14} /> {typeLabel}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-medium text-slate-800"><div className="truncate max-w-[200px]" title={m.item?.name}>{m.item?.name || '-'}</div></td>
                          <td className="px-4 py-3">
                            <div className="text-slate-700 font-medium truncate max-w-[150px]" title={m.location?.name}>{m.location?.name || '-'}</div>
                            {m.dest_location && <div className="text-slate-500 text-xs truncate max-w-[150px] mt-0.5 flex items-center gap-1"><ArrowRight size={10} /> {m.dest_location.name}</div>}
                          </td>
                          <td className="px-4 py-3">
                            {m.project ? (
                              <>
                                <div className="text-slate-800 font-medium truncate max-w-[150px]" title={m.project.name}>{m.project.name}</div>
                                {m.phase && <div className="text-slate-500 text-xs truncate max-w-[150px] mt-0.5">↳ {m.phase.name}</div>}
                              </>
                            ) : (
                              <span className="text-slate-400 italic">Non applicable</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold whitespace-nowrap">
                            {m.movement_type === 'out' ? '-' : m.movement_type === 'in' ? '+' : ''}
                            {m.quantity} {m.item?.unit}
                          </td>
                          <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{m.creator?.full_name || '-'}</td>
                          <td className="px-4 py-3 text-center whitespace-nowrap">
                            {exp ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-purple-50 text-purple-700 text-xs font-semibold border border-purple-200 shadow-sm" title={`Statut: ${exp.status}`}>
                                <Receipt size={14} /> {exp.amount} TND
                              </span>
                            ) : (
                              <span className="text-slate-300">-</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                <div className="flex flex-col items-center justify-center h-[400px] text-center p-8">
                  <Package className="text-slate-300 mb-4" size={48} />
                  <h4 className="text-lg font-semibold text-slate-800 mb-2">Aucune donnée trouvée</h4>
                  <p className="text-slate-500 max-w-md mb-6">Modifiez vos filtres ou ajoutez une entrée stock pour commencer le suivi.</p>
                  <button onClick={resetFilters} className="bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 px-4 py-2 rounded-lg text-sm font-medium transition-colors">
                    Réinitialiser les filtres
                  </button>
                </div>
              )
            )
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
