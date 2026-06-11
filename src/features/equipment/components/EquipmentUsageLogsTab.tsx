import { useState, useEffect } from 'react';
import { Plus, Trash2, Activity } from 'lucide-react';
import { equipmentService } from '../services/equipmentService';
import { hrService } from '../../hr/services/hrService';
import { useAuth } from '../../../contexts/AuthContext';
import type { EquipmentUsageLog } from '../types';

interface Props {
  equipmentId: string;
  companyId: string;
}

export const EquipmentUsageLogsTab = ({ equipmentId, companyId }: Props) => {
  const { profile } = useAuth();
  const [logs, setLogs] = useState<EquipmentUsageLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  
  const [isAdding, setIsAdding] = useState(false);
  const [formDate, setFormDate] = useState(new Date().toISOString().split('T')[0]);
  const [formProjectId, setFormProjectId] = useState('');
  const [formKmStart, setFormKmStart] = useState('');
  const [formKmEnd, setFormKmEnd] = useState('');
  const [formHoursStart, setFormHoursStart] = useState('');
  const [formHoursEnd, setFormHoursEnd] = useState('');
  const [formFuelQty, setFormFuelQty] = useState('');
  const [formFuelCost, setFormFuelCost] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    try {
      setLoading(true);
      const data = await equipmentService.getUsageLogs(equipmentId);
      setLogs(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadData();
    hrService.getActiveProjects(companyId).then(setProjects).catch(console.error);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [equipmentId]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await equipmentService.saveUsageLog({
        company_id: companyId,
        equipment_id: equipmentId,
        project_id: formProjectId || null,
        usage_date: formDate,
        km_start: formKmStart ? Number(formKmStart) : null,
        km_end: formKmEnd ? Number(formKmEnd) : null,
        hours_start: formHoursStart ? Number(formHoursStart) : null,
        hours_end: formHoursEnd ? Number(formHoursEnd) : null,
        fuel_quantity: formFuelQty ? Number(formFuelQty) : null,
        fuel_cost: formFuelCost ? Number(formFuelCost) : null,
        notes: formNotes || null,
        created_by: profile?.id
      });
      setIsAdding(false);
      resetForm();
      loadData();
    } catch (err) {
      console.error(err);
      alert("Erreur lors de l'ajout du journal");
    } finally {
      setSaving(false);
    }
  };

  const resetForm = () => {
    setFormDate(new Date().toISOString().split('T')[0]);
    setFormProjectId('');
    setFormKmStart('');
    setFormKmEnd('');
    setFormHoursStart('');
    setFormHoursEnd('');
    setFormFuelQty('');
    setFormFuelCost('');
    setFormNotes('');
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Supprimer ce journal ?")) return;
    try {
      await equipmentService.deleteUsageLog(id);
      loadData();
    } catch (err) {
      console.error(err);
      alert("Erreur de suppression");
    }
  };

  if (loading) return <div className="p-4 text-slate-500">Chargement...</div>;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h3 className="font-bold text-slate-800 flex items-center gap-2">
          <Activity size={18} />
          Journaux d'utilisation
        </h3>
        {!isAdding && (
          <button 
            onClick={() => setIsAdding(true)}
            className="flex items-center gap-1 text-blue-600 bg-blue-50 px-3 py-1.5 rounded hover:bg-blue-100 text-sm font-medium"
          >
            <Plus size={16} />
            Ajouter un journal
          </button>
        )}
      </div>

      {isAdding && (
        <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Date *</label>
            <input
              type="date"
              value={formDate}
              onChange={e => setFormDate(e.target.value)}
              className="w-full text-sm px-3 py-2 border border-slate-300 rounded focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Projet</label>
            <select
              value={formProjectId}
              onChange={e => setFormProjectId(e.target.value)}
              className="w-full text-sm px-3 py-2 border border-slate-300 rounded focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Aucun projet spécifique</option>
              {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Km Début</label>
            <input type="number" placeholder="0" value={formKmStart} onChange={e => setFormKmStart(e.target.value)} className="w-full text-sm px-3 py-2 border border-slate-300 rounded" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Km Fin</label>
            <input type="number" placeholder="0" value={formKmEnd} onChange={e => setFormKmEnd(e.target.value)} className="w-full text-sm px-3 py-2 border border-slate-300 rounded" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Heures Moteur Début</label>
            <input type="number" placeholder="0" value={formHoursStart} onChange={e => setFormHoursStart(e.target.value)} className="w-full text-sm px-3 py-2 border border-slate-300 rounded" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Heures Moteur Fin</label>
            <input type="number" placeholder="0" value={formHoursEnd} onChange={e => setFormHoursEnd(e.target.value)} className="w-full text-sm px-3 py-2 border border-slate-300 rounded" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Carburant (L)</label>
            <input type="number" placeholder="0" value={formFuelQty} onChange={e => setFormFuelQty(e.target.value)} className="w-full text-sm px-3 py-2 border border-slate-300 rounded" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Coût indicatif (TND)</label>
            <input type="number" placeholder="0.00" value={formFuelCost} onChange={e => setFormFuelCost(e.target.value)} className="w-full text-sm px-3 py-2 border border-slate-300 rounded" />
          </div>
          <div className="md:col-span-2 lg:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
            <input type="text" placeholder="Trajet, détails..." value={formNotes} onChange={e => setFormNotes(e.target.value)} className="w-full text-sm px-3 py-2 border border-slate-300 rounded" />
          </div>
          <div className="flex gap-2">
            <button 
              onClick={handleSave}
              disabled={saving || !formDate}
              className="flex-1 bg-blue-600 text-white px-3 py-2 rounded text-sm font-medium hover:bg-blue-700"
            >
              Valider
            </button>
            <button 
              onClick={() => { setIsAdding(false); resetForm(); }}
              className="px-3 py-2 text-slate-500 hover:text-slate-800 text-sm font-medium"
            >
              Annuler
            </button>
          </div>
        </div>
      )}

      {logs.length === 0 && !isAdding ? (
        <div className="text-slate-500 italic p-4 text-center border border-dashed rounded-lg">
          Aucun journal d'utilisation enregistré.
        </div>
      ) : (
        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="p-3 font-medium text-slate-700">Date</th>
                <th className="p-3 font-medium text-slate-700">Projet</th>
                <th className="p-3 font-medium text-slate-700">Km / Heures</th>
                <th className="p-3 font-medium text-slate-700">Carburant</th>
                <th className="p-3 font-medium text-slate-700">Saisi par</th>
                <th className="p-3 font-medium text-slate-700 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map(log => {
                const kmDiff = (log.km_end && log.km_start) ? log.km_end - log.km_start : null;
                const hrDiff = (log.hours_end && log.hours_start) ? log.hours_end - log.hours_start : null;
                return (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="p-3 text-slate-800">{new Date(log.usage_date).toLocaleDateString()}</td>
                    <td className="p-3 text-slate-600">{log.project?.name || '-'}</td>
                    <td className="p-3 text-slate-600 text-xs">
                      {kmDiff !== null && <div>+{kmDiff} km</div>}
                      {hrDiff !== null && <div>+{hrDiff} h</div>}
                      {!kmDiff && !hrDiff && '-'}
                    </td>
                    <td className="p-3 text-slate-600">
                      {log.fuel_quantity && log.fuel_cost ? (
                        <div>
                          <span className="font-medium">{log.fuel_quantity} L</span> — Montant suivi : {log.fuel_cost} TND
                        </div>
                      ) : log.fuel_quantity ? (
                        <div className="font-medium">{log.fuel_quantity} L</div>
                      ) : log.fuel_cost ? (
                        <div>
                          <div>Quantité : -</div>
                          <div>Montant suivi : {log.fuel_cost} TND</div>
                        </div>
                      ) : (
                        '-'
                      )}
                    </td>
                    <td className="p-3 text-slate-600">{log.creator?.full_name || '-'}</td>
                    <td className="p-3 text-right">
                      <button 
                        onClick={() => handleDelete(log.id)}
                        className="p-1.5 text-red-500 hover:bg-red-50 rounded"
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
