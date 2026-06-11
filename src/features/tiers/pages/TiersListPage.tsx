import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Search, Filter, Building2, Phone, Mail } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { tiersService } from '../services/tiersService';
import { TierQuickView } from '../components/TierQuickView';
import type { Tier, TierType } from '../types';

export const TiersListPage = () => {
  const { profile } = useAuth();
  const navigate = useNavigate();
  
  const [tiers, setTiers] = useState<Tier[]>([]);
  const [tierTypes, setTierTypes] = useState<TierType[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedType, setSelectedType] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'actifs' | 'inactifs' | 'tous'>('actifs');
  const [selectedViewTierId, setSelectedViewTierId] = useState<string | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  useEffect(() => {
    if (!profile?.company_id) return;
    
    const loadData = async () => {
      setIsLoading(true);
      try {
        const [typesData, tiersData] = await Promise.all([
          tiersService.getTierTypes(),
          tiersService.getTiers(profile.company_id, statusFilter)
        ]);
        setTierTypes(typesData);
        setTiers(tiersData);
      } catch (error) {
        console.error("Erreur lors du chargement des tiers:", error);
      } finally {
        setIsLoading(false);
      }
    };
    
    loadData();
  }, [profile?.company_id, statusFilter, refreshTrigger]);

  const filteredTiers = tiers.filter(tier => {
    const matchesSearch = 
      (tier.name.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (tier.tax_number?.toLowerCase().includes(searchTerm.toLowerCase()));
      
    const matchesType = selectedType 
      ? tier.tier_type_links?.some(link => link.tier_types?.id === selectedType)
      : true;
      
    return matchesSearch && matchesType;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Tiers & Partenaires</h1>
          <p className="text-sm text-slate-500 mt-1">Gérez vos clients, fournisseurs et sous-traitants.</p>
        </div>
        <button
          onClick={() => navigate('/tiers/new')}
          className="inline-flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Nouveau Tiers</span>
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-lg shadow-sm border border-slate-200 flex flex-col sm:flex-row gap-4">
        <div className="flex-1 relative">
          <Search className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Rechercher par nom ou matricule fiscal..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
        </div>
        <div className="sm:w-48 relative">
          <Filter className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'actifs' | 'inactifs' | 'tous')}
            className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 appearance-none bg-white"
          >
            <option value="actifs">Actifs</option>
            <option value="inactifs">Inactifs</option>
            <option value="tous">Tous les statuts</option>
          </select>
        </div>
        <div className="sm:w-48 relative">
          <Filter className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 appearance-none bg-white"
          >
            <option value="">Tous les types</option>
            {tierTypes.map(type => (
              <option key={type.id} value={type.id}>{type.label}</option>
            ))}
          </select>
        </div>
      </div>

      {/* List */}
      <div className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center text-slate-500">Chargement...</div>
        ) : filteredTiers.length === 0 ? (
          <div className="p-8 text-center text-slate-500">
            Aucun tiers trouvé. {searchTerm || selectedType ? 'Modifiez vos filtres.' : 'Commencez par en créer un.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-sm">
                  <th className="px-6 py-4 font-medium">Nom de l'entreprise</th>
                  <th className="px-6 py-4 font-medium">Types</th>
                  <th className="px-6 py-4 font-medium">Contact</th>
                  <th className="px-6 py-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredTiers.map(tier => (
                  <tr 
                    key={tier.id} 
                    className="hover:bg-slate-50 transition-colors cursor-pointer"
                    onClick={() => setSelectedViewTierId(tier.id)}
                  >
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 shrink-0">
                          <Building2 className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="font-medium text-slate-900 flex items-center gap-2">
                            {tier.name}
                            {tier.is_active ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-green-100 text-green-700">
                                Actif
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-500">
                                Inactif
                              </span>
                            )}
                          </div>
                          <div className="text-sm text-slate-500">{tier.tax_number || 'Matricule non renseigné'}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-wrap gap-1">
                        {tier.tier_type_links?.map(link => (
                          <span key={link.tier_types.id} className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200">
                            {link.tier_types.label}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm space-y-1">
                        {tier.phone && (
                          <div className="flex items-center gap-2 text-slate-600">
                            <Phone className="w-3 h-3" /> {tier.phone}
                          </div>
                        )}
                        {tier.email && (
                          <div className="flex items-center gap-2 text-slate-600">
                            <Mail className="w-3 h-3" /> {tier.email}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/tiers/${tier.id}`);
                        }}
                        className="text-sm font-medium text-blue-600 hover:text-blue-800"
                      >
                        Gérer
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selectedViewTierId && (
        <TierQuickView 
          tierId={selectedViewTierId} 
          onClose={() => setSelectedViewTierId(null)} 
          onEdit={(id) => navigate(`/tiers/${id}`)} 
          onStatusChange={() => setRefreshTrigger(prev => prev + 1)}
        />
      )}
    </div>
  );
};
