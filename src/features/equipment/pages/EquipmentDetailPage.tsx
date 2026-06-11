import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Truck, ArrowLeft, PenTool, FileText, Activity, Clock } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { equipmentService } from '../services/equipmentService';
import type { Equipment } from '../types';

import { EquipmentGeneralTab } from '../components/EquipmentGeneralTab';
import { EquipmentAssignmentsTab } from '../components/EquipmentAssignmentsTab';
import { EquipmentUsageLogsTab } from '../components/EquipmentUsageLogsTab';
import { EquipmentMaintenanceTab } from '../components/EquipmentMaintenanceTab';
import { EquipmentDocumentsTab } from '../components/EquipmentDocumentsTab';

type Tab = 'general' | 'assignments' | 'usage' | 'maintenance' | 'documents';

export const EquipmentDetailPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();
  
  const [equipment, setEquipment] = useState<Equipment | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<Tab>('general');

  const isNew = id === 'new';

  useEffect(() => {
    if (isNew) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLoading(false);
      return;
    }
    
    const loadData = async () => {
      try {
        if (!id) return;
        const eq = await equipmentService.getEquipmentById(id);
        setEquipment(eq);
      } catch (err) {
        console.error("Erreur chargement:", err);
        navigate('/equipment');
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [id, isNew, navigate]);

  const handleSaved = (eq: Equipment) => {
    setEquipment(eq);
    if (isNew) {
      navigate(`/equipment/${eq.id}`);
    }
  };

  if (loading) {
    return (
      <div className="p-8 flex justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }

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

  return (
    <div className="space-y-6">
      {/* En-tête */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <div className="flex items-start gap-4">
          <button 
            onClick={() => navigate('/equipment')}
            className="p-2 hover:bg-slate-100 rounded-lg transition-colors mt-1"
          >
            <ArrowLeft size={20} className="text-slate-500" />
          </button>
          <div className="p-3 bg-blue-100 text-blue-600 rounded-xl">
            <Truck size={28} />
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold text-slate-800">
                {isNew ? 'Nouvel Équipement' : equipment?.name}
              </h1>
              {!isNew && equipment && getStatusBadge(equipment.status)}
            </div>
            {!isNew && equipment && (
              <p className="text-slate-500 mt-1 flex gap-4 text-sm">
                <span>Immatriculation : {equipment.registration_number || '-'}</span>
                <span>Type : {equipment.equipment_type.replace('_', ' ')}</span>
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Onglets (cachés si nouveau) */}
      {!isNew && (
        <div className="flex overflow-x-auto gap-2 border-b border-slate-200 pb-1">
          <button
            onClick={() => setActiveTab('general')}
            className={`px-4 py-2 rounded-t-lg font-medium text-sm flex items-center gap-2 transition-colors ${activeTab === 'general' ? 'bg-white text-blue-600 border border-b-0 border-slate-200 shadow-[0_4px_0_0_white]' : 'text-slate-500 hover:text-slate-800 hover:bg-white/50'}`}
          >
            <Truck size={16} />
            Général
          </button>
          <button
            onClick={() => setActiveTab('assignments')}
            className={`px-4 py-2 rounded-t-lg font-medium text-sm flex items-center gap-2 transition-colors ${activeTab === 'assignments' ? 'bg-white text-blue-600 border border-b-0 border-slate-200 shadow-[0_4px_0_0_white]' : 'text-slate-500 hover:text-slate-800 hover:bg-white/50'}`}
          >
            <Clock size={16} />
            Affectations
          </button>
          <button
            onClick={() => setActiveTab('usage')}
            className={`px-4 py-2 rounded-t-lg font-medium text-sm flex items-center gap-2 transition-colors ${activeTab === 'usage' ? 'bg-white text-blue-600 border border-b-0 border-slate-200 shadow-[0_4px_0_0_white]' : 'text-slate-500 hover:text-slate-800 hover:bg-white/50'}`}
          >
            <Activity size={16} />
            Usage / Journaux
          </button>
          <button
            onClick={() => setActiveTab('maintenance')}
            className={`px-4 py-2 rounded-t-lg font-medium text-sm flex items-center gap-2 transition-colors ${activeTab === 'maintenance' ? 'bg-white text-blue-600 border border-b-0 border-slate-200 shadow-[0_4px_0_0_white]' : 'text-slate-500 hover:text-slate-800 hover:bg-white/50'}`}
          >
            <PenTool size={16} />
            Maintenance
          </button>
          <button
            onClick={() => setActiveTab('documents')}
            className={`px-4 py-2 rounded-t-lg font-medium text-sm flex items-center gap-2 transition-colors ${activeTab === 'documents' ? 'bg-white text-blue-600 border border-b-0 border-slate-200 shadow-[0_4px_0_0_white]' : 'text-slate-500 hover:text-slate-800 hover:bg-white/50'}`}
          >
            <FileText size={16} />
            Documents
          </button>
        </div>
      )}

      {/* Contenu des onglets */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 min-h-[400px]">
        {activeTab === 'general' && (
          <EquipmentGeneralTab 
            equipment={equipment} 
            companyId={profile?.company_id || ''} 
            userId={profile?.id || ''}
            onSaved={handleSaved} 
          />
        )}
        {!isNew && equipment && (
          <>
            {activeTab === 'assignments' && <EquipmentAssignmentsTab equipmentId={equipment.id} companyId={equipment.company_id} />}
            {activeTab === 'usage' && <EquipmentUsageLogsTab equipmentId={equipment.id} companyId={equipment.company_id} />}
            {activeTab === 'maintenance' && <EquipmentMaintenanceTab equipmentId={equipment.id} companyId={equipment.company_id} />}
            {activeTab === 'documents' && <EquipmentDocumentsTab equipmentId={equipment.id} companyId={equipment.company_id} />}
          </>
        )}
      </div>
    </div>
  );
};
