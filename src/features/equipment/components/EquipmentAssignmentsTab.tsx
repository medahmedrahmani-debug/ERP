import { useState, useEffect } from 'react';
import { Plus, Trash2, CalendarDays } from 'lucide-react';
import { equipmentService } from '../services/equipmentService';
import { hrService } from '../../hr/services/hrService'; // Reuse active projects from hrService
import { useAuth } from '../../../contexts/AuthContext';
import type { EquipmentAssignment } from '../types';

interface Props {
  equipmentId: string;
  companyId: string;
}

export const EquipmentAssignmentsTab = ({ equipmentId, companyId }: Props) => {
  const { profile } = useAuth();
  const [assignments, setAssignments] = useState<EquipmentAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  
  // Formulaire rapide in-line
  const [isAdding, setIsAdding] = useState(false);
  const [formProjectId, setFormProjectId] = useState('');
  const [formStartDate, setFormStartDate] = useState('');
  const [formEndDate, setFormEndDate] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    try {
      setLoading(true);
      const data = await equipmentService.getAssignments(equipmentId);
      setAssignments(data);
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
    if (!formProjectId) {
      alert("Projet obligatoire");
      return;
    }
    setSaving(true);
    try {
      await equipmentService.saveAssignment({
        company_id: companyId,
        equipment_id: equipmentId,
        project_id: formProjectId,
        start_date: formStartDate || null,
        end_date: formEndDate || null,
        assigned_by: profile?.id,
        notes: formNotes || null
      });
      setFormProjectId('');
      setFormStartDate('');
      setFormEndDate('');
      setFormNotes('');
      setIsAdding(false);
       
    loadData();
    } catch (err) {
      console.error(err);
      alert("Erreur lors de l'affectation");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Supprimer cette affectation ?")) return;
    try {
      await equipmentService.deleteAssignment(id);
       
    loadData();
    } catch (err) {
      console.error(err);
      alert("Erreur de suppression");
    }
  };

  const getStatus = (start: string | null, end: string | null) => {
    const today = new Date().toISOString().split('T')[0];
    if (start && start > today) return <span className="text-amber-600 bg-amber-50 px-2 py-0.5 rounded text-xs border border-amber-200">À venir</span>;
    if (end && end < today) return <span className="text-slate-600 bg-slate-100 px-2 py-0.5 rounded text-xs border border-slate-200">Terminée</span>;
    return <span className="text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded text-xs border border-emerald-200">Active</span>;
  };

  if (loading) return <div className="p-4 text-slate-500">Chargement...</div>;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h3 className="font-bold text-slate-800 flex items-center gap-2">
          <CalendarDays size={18} />
          Historique des affectations
        </h3>
        {!isAdding && (
          <button 
            onClick={() => setIsAdding(true)}
            className="flex items-center gap-1 text-blue-600 bg-blue-50 px-3 py-1.5 rounded hover:bg-blue-100 text-sm font-medium"
          >
            <Plus size={16} />
            Affecter
          </button>
        )}
      </div>

      {isAdding && (
        <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Projet *</label>
            <select
              value={formProjectId}
              onChange={e => setFormProjectId(e.target.value)}
              className="w-full text-sm px-3 py-2 border border-slate-300 rounded focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Sélectionner un projet...</option>
              {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Date début</label>
            <input
              type="date"
              value={formStartDate}
              onChange={e => setFormStartDate(e.target.value)}
              className="w-full text-sm px-3 py-2 border border-slate-300 rounded focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Date fin</label>
            <input
              type="date"
              value={formEndDate}
              onChange={e => setFormEndDate(e.target.value)}
              className="w-full text-sm px-3 py-2 border border-slate-300 rounded focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div className="flex gap-2">
            <button 
              onClick={handleSave}
              disabled={saving}
              className="flex-1 bg-blue-600 text-white px-3 py-2 rounded text-sm font-medium hover:bg-blue-700"
            >
              Valider
            </button>
            <button 
              onClick={() => setIsAdding(false)}
              className="px-3 py-2 text-slate-500 hover:text-slate-800 text-sm font-medium"
            >
              Annuler
            </button>
          </div>
        </div>
      )}

      {assignments.length === 0 && !isAdding ? (
        <div className="text-slate-500 italic p-4 text-center border border-dashed rounded-lg">
          Aucune affectation enregistrée.
        </div>
      ) : (
        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="p-3 font-medium text-slate-700">Projet</th>
                <th className="p-3 font-medium text-slate-700">Période</th>
                <th className="p-3 font-medium text-slate-700">Statut</th>
                <th className="p-3 font-medium text-slate-700">Notes</th>
                <th className="p-3 font-medium text-slate-700 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {assignments.map(a => (
                <tr key={a.id} className="hover:bg-slate-50">
                  <td className="p-3 font-medium text-slate-800">{a.project?.name || 'Inconnu'}</td>
                  <td className="p-3 text-slate-600">
                    {a.start_date ? new Date(a.start_date).toLocaleDateString() : 'N/A'} au {a.end_date ? new Date(a.end_date).toLocaleDateString() : 'N/A'}
                  </td>
                  <td className="p-3">{getStatus(a.start_date, a.end_date)}</td>
                  <td className="p-3 text-slate-500 text-xs">{a.notes || '-'}</td>
                  <td className="p-3 text-right">
                    <button 
                      onClick={() => handleDelete(a.id)}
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
