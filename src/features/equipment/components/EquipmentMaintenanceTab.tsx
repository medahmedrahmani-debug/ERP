import { useState, useEffect } from 'react';
import { Plus, Trash2, PenTool } from 'lucide-react';
import { equipmentService } from '../services/equipmentService';
import type { EquipmentMaintenance, MaintenanceStatus } from '../types';

interface Props {
  equipmentId: string;
  companyId: string;
}

export const EquipmentMaintenanceTab = ({ equipmentId, companyId }: Props) => {
  const [maintenances, setMaintenances] = useState<EquipmentMaintenance[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [isAdding, setIsAdding] = useState(false);
  const [formType, setFormType] = useState('vidange');
  const [formStatus, setFormStatus] = useState<MaintenanceStatus>('planned');
  const [formPlannedDate, setFormPlannedDate] = useState('');
  const [formDoneDate, setFormDoneDate] = useState('');
  const [formCost, setFormCost] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    try {
      setLoading(true);
      const data = await equipmentService.getMaintenance(equipmentId);
      setMaintenances(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadData();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [equipmentId]);

  const handleSave = async () => {
    if (!formType) return;
    setSaving(true);
    try {
      await equipmentService.saveMaintenance({
        company_id: companyId,
        equipment_id: equipmentId,
        maintenance_type: formType,
        status: formStatus,
        planned_date: formPlannedDate || null,
        done_date: formDoneDate || null,
        cost: Number(formCost) || 0,
        notes: formNotes || null
      });
      setIsAdding(false);
      resetForm();
      loadData();
    } catch (err) {
      console.error(err);
      alert("Erreur lors de l'ajout de la maintenance");
    } finally {
      setSaving(false);
    }
  };

  const resetForm = () => {
    setFormType('vidange');
    setFormStatus('planned');
    setFormPlannedDate('');
    setFormDoneDate('');
    setFormCost('');
    setFormNotes('');
  };

  const maintenanceTypes: Record<string, string> = {
    assurance: 'Assurance',
    vignette: 'Vignette',
    visite_technique: 'Visite technique',
    vidange: 'Vidange',
    pneus: 'Pneus',
    freinage: 'Freinage',
    batterie: 'Batterie',
    courroie: 'Courroie',
    filtre: 'Filtre',
    huile: 'Huile',
    carburant: 'Carburant',
    reparation: 'Réparation',
    entretien_general: 'Entretien général',
    controle_general: 'Contrôle général',
    autre: 'Autre'
  };

  const getMaintenanceTypeLabel = (type: string) => maintenanceTypes[type] || type;

  const handleDelete = async (id: string) => {
    if (!window.confirm("Supprimer cette entrée de maintenance ?")) return;
    try {
      await equipmentService.deleteMaintenance(id);
      loadData();
    } catch (err) {
      console.error(err);
      alert("Erreur de suppression");
    }
  };

  const getStatusBadge = (status: string) => {
    const badges: Record<string, React.ReactNode> = {
      planned: <span className="bg-blue-100 text-blue-800 text-xs px-2 py-1 rounded-full border border-blue-200">Planifiée</span>,
      due_soon: <span className="bg-orange-100 text-orange-800 text-xs px-2 py-1 rounded-full border border-orange-200">À faire bientôt</span>,
      done: <span className="bg-emerald-100 text-emerald-800 text-xs px-2 py-1 rounded-full border border-emerald-200">Terminée</span>,
      cancelled: <span className="bg-slate-100 text-slate-800 text-xs px-2 py-1 rounded-full border border-slate-200">Annulée</span>
    };
    return badges[status] || <span>{status}</span>;
  };

  if (loading) return <div className="p-4 text-slate-500">Chargement...</div>;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h3 className="font-bold text-slate-800 flex items-center gap-2">
          <PenTool size={18} />
          Suivi de Maintenance
        </h3>
        {!isAdding && (
          <button 
            onClick={() => setIsAdding(true)}
            className="flex items-center gap-1 text-blue-600 bg-blue-50 px-3 py-1.5 rounded hover:bg-blue-100 text-sm font-medium"
          >
            <Plus size={16} />
            Ajouter une maintenance
          </button>
        )}
      </div>

      {isAdding && (
        <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Type d'intervention *</label>
            <select
              value={formType}
              onChange={e => setFormType(e.target.value)}
              className="w-full text-sm px-3 py-2 border border-slate-300 rounded focus:ring-2 focus:ring-blue-500"
            >
              {Object.entries(maintenanceTypes).map(([key, label]) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Statut *</label>
            <select
              value={formStatus}
              onChange={e => setFormStatus(e.target.value as MaintenanceStatus)}
              className="w-full text-sm px-3 py-2 border border-slate-300 rounded focus:ring-2 focus:ring-blue-500"
            >
              <option value="planned">Planifiée</option>
              <option value="due_soon">À faire bientôt</option>
              <option value="done">Terminée</option>
              <option value="cancelled">Annulée</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Coût indicatif (TND) *</label>
            <input
              type="number"
              value={formCost}
              onChange={e => setFormCost(e.target.value)}
              className="w-full text-sm px-3 py-2 border border-slate-300 rounded focus:ring-2 focus:ring-blue-500"
              placeholder="0.00"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Date planifiée</label>
            <input
              type="date"
              value={formPlannedDate}
              onChange={e => setFormPlannedDate(e.target.value)}
              className="w-full text-sm px-3 py-2 border border-slate-300 rounded focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Date réalisation</label>
            <input
              type="date"
              value={formDoneDate}
              onChange={e => setFormDoneDate(e.target.value)}
              className="w-full text-sm px-3 py-2 border border-slate-300 rounded focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
            <input
              type="text"
              value={formNotes}
              onChange={e => setFormNotes(e.target.value)}
              className="w-full text-sm px-3 py-2 border border-slate-300 rounded focus:ring-2 focus:ring-blue-500"
              placeholder="Détails supplémentaires..."
            />
          </div>
          <div className="lg:col-span-4 flex justify-end gap-2 mt-2">
            <button 
              onClick={() => { setIsAdding(false); resetForm(); }}
              className="px-4 py-2 text-slate-500 hover:text-slate-800 text-sm font-medium border border-slate-300 bg-white rounded"
            >
              Annuler
            </button>
            <button 
              onClick={handleSave}
              disabled={saving || !formType}
              className="bg-blue-600 text-white px-4 py-2 rounded text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
            >
              Enregistrer
            </button>
          </div>
        </div>
      )}

      {maintenances.length === 0 && !isAdding ? (
        <div className="text-slate-500 italic p-4 text-center border border-dashed rounded-lg">
          Aucune maintenance enregistrée.
        </div>
      ) : (
        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="p-3 font-medium text-slate-700">Type d'intervention</th>
                <th className="p-3 font-medium text-slate-700">Dates (Planifié / Fait)</th>
                <th className="p-3 font-medium text-slate-700">Statut</th>
                <th className="p-3 font-medium text-slate-700">Coût indicatif (TND)</th>
                <th className="p-3 font-medium text-slate-700">Notes</th>
                <th className="p-3 font-medium text-slate-700 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {maintenances.map(m => (
                <tr key={m.id} className="hover:bg-slate-50">
                  <td className="p-3 font-medium text-slate-800">{getMaintenanceTypeLabel(m.maintenance_type)}</td>
                  <td className="p-3 text-slate-600">
                    <div className="text-xs">
                      P: {m.planned_date ? new Date(m.planned_date).toLocaleDateString() : '-'}
                    </div>
                    <div className="text-xs">
                      F: {m.done_date ? new Date(m.done_date).toLocaleDateString() : '-'}
                    </div>
                  </td>
                  <td className="p-3">{getStatusBadge(m.status)}</td>
                  <td className="p-3 text-slate-800">{m.cost ? `${m.cost.toLocaleString('fr-FR')} TND` : '-'}</td>
                  <td className="p-3 text-slate-500 text-xs">{m.notes || '-'}</td>
                  <td className="p-3 text-right">
                    <button 
                      onClick={() => handleDelete(m.id)}
                      className="p-1.5 text-red-500 hover:bg-red-50 rounded"
                    >
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
