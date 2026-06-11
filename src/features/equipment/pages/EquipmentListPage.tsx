import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Search, Filter, Settings, Truck } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { equipmentService } from '../services/equipmentService';
import type { Equipment, EquipmentMaintenance } from '../types';

export const EquipmentListPage = () => {
  const { profile } = useAuth();
  const navigate = useNavigate();
  
  const [equipments, setEquipments] = useState<Equipment[]>([]);
  const [maintenances, setMaintenances] = useState<EquipmentMaintenance[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Filtres
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');

  const loadEquipments = async () => {
    if (!profile?.company_id) return;
    try {
      setLoading(true);
      const data = await equipmentService.getEquipments(profile.company_id);
      setEquipments(data);
    } catch (err) {
      console.error("Erreur de chargement des équipements:", err);
    } finally {
      setLoading(false);
    }
  };

  const loadMaintenances = async () => {
    if (!profile?.company_id) return;
    try {
      const data = await equipmentService.getAllPlannedMaintenances(profile.company_id);
      setMaintenances(data);
    } catch (err) {
      console.error("Erreur de chargement des maintenances:", err);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadEquipments();
     
    loadMaintenances();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.company_id]);

  const filteredEquipments = equipments.filter(eq => {
    const matchSearch = eq.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                        (eq.registration_number && eq.registration_number.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchStatus = statusFilter ? eq.status === statusFilter : true;
    const matchType = typeFilter ? eq.equipment_type === typeFilter : true;
    return matchSearch && matchStatus && matchType;
  });

  const getStatusBadge = (status: string) => {
    const badges: Record<string, React.ReactNode> = {
      disponible: <span className="bg-emerald-100 text-emerald-800 text-xs px-2 py-1 rounded-full border border-emerald-200">Disponible</span>,
      affecte_projet: <span className="bg-blue-100 text-blue-800 text-xs px-2 py-1 rounded-full border border-blue-200">Affecté</span>,
      en_maintenance: <span className="bg-orange-100 text-orange-800 text-xs px-2 py-1 rounded-full border border-orange-200">Maintenance</span>,
      en_panne: <span className="bg-red-100 text-red-800 text-xs px-2 py-1 rounded-full border border-red-200">En Panne</span>,
      hors_service: <span className="bg-slate-100 text-slate-800 text-xs px-2 py-1 rounded-full border border-slate-200">Hors Service</span>,
      vendu: <span className="bg-slate-800 text-white text-xs px-2 py-1 rounded-full border border-slate-700">Vendu</span>
    };
    return badges[status] || <span>{status}</span>;
  };

  const getTypeLabel = (type: string) => {
    const labels: Record<string, string> = {
      vehicule: 'Véhicule',
      engin: 'Engin lourd',
      materiel_chantier: 'Matériel chantier',
      outil: 'Outil',
      autre: 'Autre'
    };
    return labels[type] || type;
  };

  // Groupes de maintenance
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const isLate = (d: string) => new Date(d) < today;
  const isSoon = (d: string) => {
    const date = new Date(d);
    const diffTime = date.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays >= 0 && diffDays <= 30;
  };

  const lateMaint = maintenances.filter(m => m.planned_date && isLate(m.planned_date));
  const soonMaint = maintenances.filter(m => m.planned_date && isSoon(m.planned_date));
  
  const assuranceMaint = maintenances.filter(m => {
    const t = m.maintenance_type.toLowerCase();
    return t === 'assurance' || t.includes('assurance');
  });
  const vidangeMaint = maintenances.filter(m => {
    const t = m.maintenance_type.toLowerCase();
    return t === 'vidange' || t.includes('vidange');
  });
  const vignetteMaint = maintenances.filter(m => {
    const t = m.maintenance_type.toLowerCase();
    return t === 'vignette' || t.includes('vignette');
  });
  const visiteMaint = maintenances.filter(m => {
    const t = m.maintenance_type.toLowerCase();
    return t === 'visite_technique' || t.includes('visite') || t.includes('technique');
  });
  const entretienMaint = maintenances.filter(m => {
    const t = m.maintenance_type.toLowerCase();
    return ['entretien_general', 'reparation', 'controle_general'].includes(t) || 
           t.includes('entretien') || 
           t.includes('réparation') || 
           t.includes('reparation') || 
           t.includes('contrôle');
  });

  const renderCard = (title: string, items: EquipmentMaintenance[], bgColor: string, textColor: string) => {
    const sorted = [...items].sort((a, b) => new Date(a.planned_date!).getTime() - new Date(b.planned_date!).getTime());
    const next = sorted[0];

    return (
      <div className={`p-4 rounded-xl border ${bgColor}`}>
         <h4 className={`text-sm font-semibold ${textColor} mb-2 line-clamp-1`} title={title}>{title}</h4>
         <div className="text-2xl font-bold text-slate-800 mb-2">{items.length}</div>
         {next ? (
           <div className="text-xs text-slate-600 truncate" title={`${next.equipment?.name || 'Inconnu'} — ${new Date(next.planned_date!).toLocaleDateString()}`}>
             Prochaine : <span className="font-medium">{next.equipment?.name || 'Inconnu'}</span> — {new Date(next.planned_date!).toLocaleDateString()}
           </div>
         ) : (
           <div className="text-xs text-slate-400">Aucune prévue</div>
         )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-blue-100 text-blue-600 rounded-xl">
            <Truck size={24} />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-800">Équipements</h1>
            <p className="text-sm text-slate-500">Gérez votre parc matériel, engins et véhicules</p>
          </div>
        </div>
        <button
          onClick={() => navigate('/equipment/new')}
          className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors shadow-sm font-medium"
        >
          <Plus size={20} />
          <span>Nouvel Équipement</span>
        </button>
      </div>

      {/* Résumé des maintenances */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-7 gap-4">
        {renderCard("En retard", lateMaint, "bg-red-50 border-red-100", "text-red-800")}
        {renderCard("Proches (30j)", soonMaint, "bg-orange-50 border-orange-100", "text-orange-800")}
        {renderCard("Assurances", assuranceMaint, "bg-blue-50 border-blue-100", "text-blue-800")}
        {renderCard("Vidanges", vidangeMaint, "bg-emerald-50 border-emerald-100", "text-emerald-800")}
        {renderCard("Vignettes", vignetteMaint, "bg-purple-50 border-purple-100", "text-purple-800")}
        {renderCard("Visites tech.", visiteMaint, "bg-cyan-50 border-cyan-100", "text-cyan-800")}
        {renderCard("Entretiens", entretienMaint, "bg-amber-50 border-amber-100", "text-amber-800")}
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5">
        <div className="flex items-center gap-2 mb-4 text-slate-800 font-medium">
          <Filter size={18} />
          <h3>Filtres</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Search size={18} className="text-slate-400" />
            </div>
            <input
              type="text"
              placeholder="Rechercher (nom, immatriculation)..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
          >
            <option value="">Tous les types</option>
            <option value="vehicule">Véhicule</option>
            <option value="engin">Engin lourd</option>
            <option value="materiel_chantier">Matériel de chantier</option>
            <option value="outil">Outil</option>
            <option value="autre">Autre</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
          >
            <option value="">Tous les statuts</option>
            <option value="disponible">Disponible</option>
            <option value="affecte_projet">Affecté à un projet</option>
            <option value="en_maintenance">En maintenance</option>
            <option value="en_panne">En panne</option>
            <option value="hors_service">Hors service</option>
            <option value="vendu">Vendu</option>
          </select>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-slate-500 flex flex-col items-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mb-4"></div>
            Chargement des équipements...
          </div>
        ) : filteredEquipments.length === 0 ? (
          <div className="p-8 text-center text-slate-500">
            Aucun équipement trouvé avec ces filtres.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold text-slate-700">Nom / Code</th>
                  <th className="px-4 py-3 font-semibold text-slate-700">Type</th>
                  <th className="px-4 py-3 font-semibold text-slate-700">Immatriculation</th>
                  <th className="px-4 py-3 font-semibold text-slate-700">Propriété</th>
                  <th className="px-4 py-3 font-semibold text-slate-700">Statut</th>
                  <th className="px-4 py-3 font-semibold text-slate-700 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEquipments.map((eq) => (
                  <tr key={eq.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-4 py-3 font-medium text-slate-900">{eq.name}</td>
                    <td className="px-4 py-3 text-slate-600">{getTypeLabel(eq.equipment_type)}</td>
                    <td className="px-4 py-3 text-slate-600">{eq.registration_number || '-'}</td>
                    <td className="px-4 py-3 text-slate-600 capitalize">{eq.ownership_type.replace('_', ' ')}</td>
                    <td className="px-4 py-3">{getStatusBadge(eq.status)}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => navigate(`/equipment/${eq.id}`)}
                        className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors inline-flex items-center"
                        title="Détails"
                      >
                        <Settings size={18} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
