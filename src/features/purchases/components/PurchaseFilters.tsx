import { useState } from 'react';
import { Filter, Search, X, ChevronDown, ChevronUp, AlertCircle } from 'lucide-react';

export interface PurchaseFilterState {
  searchTerm: string;
  projectId: string;
  supplierId: string;
  dateRange: 'all' | 'today' | 'week' | 'month' | 'year' | 'custom';
  startDate: string;
  endDate: string;
  minAmount: string;
  maxAmount: string;
  cycleState: string;
  valuation: 'all' | 'valorisee' | 'non_valorisee';
  hasExpense: 'all' | 'yes' | 'no';
  documentStatus: string;
  receptionStatus: string;
  expenseStatus: string;
}

interface Props {
  activeTab: 'requests' | 'orders' | 'receptions' | 'expenses';
  projects: { id: string; name: string }[];
  suppliers: { id: string; name: string }[];
  filters: PurchaseFilterState;
  onChange: (filters: PurchaseFilterState) => void;
}

// eslint-disable-next-line react-refresh/only-export-components
export const defaultFilters: PurchaseFilterState = {
  searchTerm: '',
  projectId: '',
  supplierId: '',
  dateRange: 'all',
  startDate: '',
  endDate: '',
  minAmount: '',
  maxAmount: '',
  cycleState: '',
  valuation: 'all',
  hasExpense: 'all',
  documentStatus: '',
  receptionStatus: '',
  expenseStatus: ''
};

export const PurchaseFilters = ({ activeTab, projects, suppliers, filters, onChange }: Props) => {
  const [isOpen, setIsOpen] = useState(false);

  // Handle individual field changes
  const handleChange = (field: keyof PurchaseFilterState, value: string) => {
    onChange({ ...filters, [field]: value });
  };

  const handleReset = () => {
    onChange({ ...defaultFilters, searchTerm: filters.searchTerm });
  };

  const hasActiveFilters = Object.entries(filters).some(([k, v]) => {
    if (k === 'searchTerm') return false;
    if (k === 'valuation' || k === 'hasExpense' || k === 'dateRange') return v !== 'all';
    return v !== '';
  });

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden mb-4">
      {/* Top Bar: Always visible Search + Toggle */}
      <div className="p-4 border-b border-slate-200 bg-slate-50 flex flex-col sm:flex-row gap-4 justify-between items-center">
        <div className="relative flex-1 w-full max-w-2xl">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
          <input
            type="text"
            placeholder="Rechercher par numéro, projet, demandeur, fournisseur, statut..."
            value={filters.searchTerm}
            onChange={(e) => handleChange('searchTerm', e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 shadow-sm"
          />
          {filters.searchTerm && (
            <button 
              onClick={() => handleChange('searchTerm', '')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X size={16} />
            </button>
          )}
        </div>
        
        <div className="flex gap-2 w-full sm:w-auto">
          <button
            onClick={() => setIsOpen(!isOpen)}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium border transition-colors flex-1 sm:flex-none justify-center ${
              hasActiveFilters ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            <Filter size={16} />
            Filtres avancés {hasActiveFilters && <span className="w-2 h-2 rounded-full bg-blue-600"></span>}
            {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
          
          {hasActiveFilters && (
            <button
              onClick={handleReset}
              className="flex items-center justify-center px-4 py-2.5 rounded-lg text-sm font-medium border border-slate-300 text-slate-600 hover:bg-slate-50 transition-colors"
              title="Réinitialiser les filtres"
            >
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      {/* Expandable Advanced Filters */}
      {isOpen && (
        <div className="p-4 sm:p-6 bg-white border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          
          {/* Common: Project */}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Projet</label>
            <select
              value={filters.projectId}
              onChange={(e) => handleChange('projectId', e.target.value)}
              className="w-full p-2 text-sm border border-slate-300 rounded focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Tous les projets</option>
              {projects.map(p => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>

          {/* Common: Min / Max amount */}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Montant TTC</label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                placeholder="Min"
                value={filters.minAmount}
                onChange={(e) => handleChange('minAmount', e.target.value)}
                className="w-full p-2 text-sm border border-slate-300 rounded focus:ring-2 focus:ring-blue-500"
              />
              <span className="text-slate-400">-</span>
              <input
                type="number"
                placeholder="Max"
                value={filters.maxAmount}
                onChange={(e) => handleChange('maxAmount', e.target.value)}
                className="w-full p-2 text-sm border border-slate-300 rounded focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* DA Specific */}
          {activeTab === 'requests' && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">État du cycle</label>
                <select
                  value={filters.cycleState}
                  onChange={(e) => handleChange('cycleState', e.target.value)}
                  className="w-full p-2 text-sm border border-slate-300 rounded focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Tous les états</option>
                  <option value="Brouillon">Brouillon</option>
                  <option value="En attente Directeur">En attente Directeur</option>
                  <option value="À préparer en BCF">À préparer en BCF</option>
                  <option value="BCF en préparation">BCF en préparation</option>
                  <option value="BCF à valider">BCF à valider</option>
                  <option value="Livraison attendue">Livraison attendue</option>
                  <option value="Réception partielle">Réception partielle</option>
                  <option value="Réceptionné">Réceptionné</option>
                  <option value="Dépense générée">Dépense générée</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Valorisation</label>
                <select
                  value={filters.valuation}
                  onChange={(e) => handleChange('valuation', e.target.value)}
                  className="w-full p-2 text-sm border border-slate-300 rounded focus:ring-2 focus:ring-blue-500"
                >
                  <option value="all">Toutes</option>
                  <option value="valorisee">Valorisée</option>
                  <option value="non_valorisee">Non valorisée</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Avec Dépense générée</label>
                <select
                  value={filters.hasExpense}
                  onChange={(e) => handleChange('hasExpense', e.target.value)}
                  className="w-full p-2 text-sm border border-slate-300 rounded focus:ring-2 focus:ring-blue-500"
                >
                  <option value="all">Tous</option>
                  <option value="yes">Oui</option>
                  <option value="no">Non</option>
                </select>
              </div>
            </>
          )}

          {/* Orders & Deliveries Specific */}
          {(activeTab === 'orders' || activeTab === 'receptions') && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Fournisseur</label>
                <select
                  value={filters.supplierId}
                  onChange={(e) => handleChange('supplierId', e.target.value)}
                  className="w-full p-2 text-sm border border-slate-300 rounded focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Tous les fournisseurs</option>
                  {suppliers.map(s => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
            </>
          )}

          {/* Orders Specific */}
          {activeTab === 'orders' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Statut BCF</label>
              <select
                value={filters.documentStatus}
                onChange={(e) => handleChange('documentStatus', e.target.value)}
                className="w-full p-2 text-sm border border-slate-300 rounded focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Tous les statuts</option>
                <option value="brouillon">Brouillon</option>
                <option value="en_attente_validation_directeur">En attente validation Directeur</option>
              </select>
            </div>
          )}

          {/* Deliveries Specific */}
          {activeTab === 'receptions' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Statut Réception</label>
              <select
                value={filters.receptionStatus}
                onChange={(e) => handleChange('receptionStatus', e.target.value)}
                className="w-full p-2 text-sm border border-slate-300 rounded focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Tous les statuts</option>
                <option value="non_recu">Non reçu</option>
                <option value="recu_partiellement">Reçu partiellement</option>
              </select>
            </div>
          )}

          {/* Expenses Specific */}
          {activeTab === 'expenses' && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Statut Dépense</label>
                <select
                  value={filters.expenseStatus}
                  onChange={(e) => handleChange('expenseStatus', e.target.value)}
                  className="w-full p-2 text-sm border border-slate-300 rounded focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Tous les statuts</option>
                  <option value="brouillon">Brouillon</option>
                  <option value="validee">Validée</option>
                  <option value="payee">Payée</option>
                </select>
              </div>
            </>
          )}

          {/* Payment Info */}
          {(activeTab === 'orders' || activeTab === 'expenses') && (
            <div className="col-span-full mt-2">
              <div className="flex items-center gap-2 text-xs font-medium text-orange-700 bg-orange-50 p-2 rounded-md border border-orange-100">
                <AlertCircle size={14} />
                Paiement : à traiter dans le Module Paiements (Lecture seule ici).
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
