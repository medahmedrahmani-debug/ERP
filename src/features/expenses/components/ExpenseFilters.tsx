import { useState } from 'react';
import { Search, Filter, ChevronDown, ChevronUp } from 'lucide-react';
import type { ExpenseCategory, Project, ProjectPhase } from '../types';

interface Props {
  searchTerm: string;
  setSearchTerm: (v: string) => void;
  statusFilter: string;
  setStatusFilter: (v: string) => void;
  categoryFilter: string;
  setCategoryFilter: (v: string) => void;
  sourceFilter: string;
  setSourceFilter: (v: string) => void;
  projectFilter: string;
  setProjectFilter: (v: string) => void;
  phaseFilter: string;
  setPhaseFilter: (v: string) => void;
  periodFilter: string;
  setPeriodFilter: (v: string) => void;
  dateStart: string;
  setDateStart: (v: string) => void;
  dateEnd: string;
  setDateEnd: (v: string) => void;
  justificatifFilter: string;
  setJustificatifFilter: (v: string) => void;
  minAmount: string;
  setMinAmount: (v: string) => void;
  maxAmount: string;
  setMaxAmount: (v: string) => void;
  categories: ExpenseCategory[];
  projects: Project[];
  phases: ProjectPhase[];
}

export const ExpenseFilters = ({
  searchTerm, setSearchTerm,
  statusFilter, setStatusFilter,
  categoryFilter, setCategoryFilter,
  sourceFilter, setSourceFilter,
  projectFilter, setProjectFilter,
  phaseFilter, setPhaseFilter,
  periodFilter, setPeriodFilter,
  dateStart, setDateStart,
  dateEnd, setDateEnd,
  justificatifFilter, setJustificatifFilter,
  minAmount, setMinAmount,
  maxAmount, setMaxAmount,
  categories,
  projects,
  phases
}: Props) => {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 mb-4 print:hidden transition-all">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2 text-slate-800 font-medium">
          <Filter size={18} />
          <h3 className="text-sm">Filtres & Recherche</h3>
        </div>
        <button 
          onClick={() => setIsExpanded(!isExpanded)}
          className="flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800 transition-colors"
        >
          {isExpanded ? (
            <><ChevronUp size={14} /> Masquer les filtres avancés</>
          ) : (
            <><ChevronDown size={14} /> Afficher tous les filtres</>
          )}
        </button>
      </div>
      
      {/* Recherche et Filtres principaux (Toujours visibles) */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Rechercher (description)..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 text-sm"
          />
        </div>
        
        <select
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className="w-full px-3 py-1.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 text-sm"
        >
          <option value="ALL">Tous les projets</option>
          <option value="NONE">Dépense générale (Sans projet)</option>
          {projects.map(p => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>

        <select
          value={phaseFilter}
          onChange={(e) => setPhaseFilter(e.target.value)}
          disabled={projectFilter === 'ALL' || projectFilter === 'NONE'}
          className="w-full px-3 py-1.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 text-sm disabled:bg-slate-50 disabled:text-slate-500"
        >
          <option value="ALL">Toutes les phases</option>
          <option value="NONE">Aucune phase</option>
          {phases.map(p => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="w-full px-3 py-1.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 text-sm"
        >
          <option value="ALL">Tous les statuts</option>
          <option value="brouillon">Brouillon</option>
          <option value="en_attente_chef_chantier">Attente Chef Chantier</option>
          <option value="en_attente_directeur">Attente Direction</option>
          <option value="validee">Validée</option>
          <option value="rejetee">Rejetée</option>
          <option value="annulee">Annulée</option>
        </select>
      </div>

      {/* Filtres avancés */}
      {isExpanded && (
        <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-1 md:grid-cols-4 gap-3">
          <select
            value={periodFilter}
            onChange={(e) => setPeriodFilter(e.target.value)}
            className="w-full px-3 py-1.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 text-sm"
          >
            <option value="ALL">Toutes les périodes</option>
            <option value="TODAY">Aujourd'hui</option>
            <option value="WEEK">Cette semaine</option>
            <option value="MONTH">Ce mois</option>
            <option value="CUSTOM">Période personnalisée...</option>
          </select>

          {periodFilter === 'CUSTOM' ? (
            <div className="flex items-center gap-2 col-span-1 md:col-span-1">
              <input
                type="date"
                value={dateStart}
                onChange={(e) => setDateStart(e.target.value)}
                title="Date de début"
                className="w-full px-2 py-1.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 text-xs"
              />
              <span className="text-slate-400">-</span>
              <input
                type="date"
                value={dateEnd}
                onChange={(e) => setDateEnd(e.target.value)}
                title="Date de fin"
                className="w-full px-2 py-1.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 text-xs"
              />
            </div>
          ) : (
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full px-3 py-1.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 text-sm"
            >
              <option value="ALL">Toutes les catégories</option>
              {categories.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          )}

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="w-full px-3 py-1.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 text-sm"
          >
            <option value="ALL">Toutes les sources</option>
            <option value="direct_expense">Dépense Directe</option>
            <option value="purchase_reception">Achat / Réception</option>
            <option value="stock_movement">Mouvement Stock</option>
            <option value="equipment_usage">Usage Équipement</option>
            <option value="attendance">Pointage</option>
            <option value="manual_entry">Saisie Manuelle</option>
          </select>

          <select
            value={justificatifFilter}
            onChange={(e) => setJustificatifFilter(e.target.value)}
            className="w-full px-3 py-1.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 text-sm"
          >
            <option value="ALL">Tous les justificatifs</option>
            <option value="WITH">Avec justificatif</option>
            <option value="WITHOUT">Sans justificatif</option>
          </select>

          {/* Deuxième ligne avancée (montants + catégorie si date prenait la place) */}
          {periodFilter === 'CUSTOM' && (
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full px-3 py-1.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 text-sm"
            >
              <option value="ALL">Toutes les catégories</option>
              {categories.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          )}

          <div className={`flex items-center gap-2 ${periodFilter === 'CUSTOM' ? 'col-span-1 md:col-span-3' : 'col-span-1 md:col-span-4'}`}>
            <span className="text-xs text-slate-500 whitespace-nowrap hidden md:inline-block">Montant (TND) :</span>
            <input
              type="number"
              placeholder="Min"
              value={minAmount}
              onChange={(e) => setMinAmount(e.target.value)}
              className="w-24 px-2 py-1.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 text-sm"
            />
            <span className="text-slate-400">-</span>
            <input
              type="number"
              placeholder="Max"
              value={maxAmount}
              onChange={(e) => setMaxAmount(e.target.value)}
              className="w-24 px-2 py-1.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 text-sm"
            />
          </div>
        </div>
      )}
    </div>
  );
};
