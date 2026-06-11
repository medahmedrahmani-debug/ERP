import { useState } from 'react';
import { X, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { purchaseService } from '../services/purchaseService';
import type { PurchaseRequestItem } from '../types';

interface Props {
  companyId: string;
  projects: { id: string; name: string }[];
  phases: { id: string; project_id: string; name: string }[];
  onClose: () => void;
  onSave: () => void;
}

export const PurchaseRequestModal = ({ companyId, projects, phases, onClose, onSave }: Props) => {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    project_id: '',
    phase_id: '',
    reason: '',
  });

  const [items, setItems] = useState<Partial<PurchaseRequestItem>[]>([
    { item_name: '', quantity: 1, unit: 'u' }
  ]);

  const availablePhases = phases.filter(p => p.project_id === formData.project_id);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (!formData.project_id) {
      setError("Le projet est obligatoire.");
      return;
    }

    const total_estimated_amount = 0;

    const requestItems = items.map(i => ({
      ...i,
      estimated_unit_price: 0,
      estimated_total: 0
    }));

    try {
      setLoading(true);
      setError(null);
      await purchaseService.createPurchaseRequest({
        company_id: companyId,
        project_id: formData.project_id,
        phase_id: formData.phase_id || undefined,
        requested_by: profile.id,
        reason: formData.reason,
        total_estimated_amount
      }, requestItems);
      onSave();
    } catch (err: unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError(String(err));
      }
    } finally {
      setLoading(false);
    }
  };

  const updateItem = (index: number, field: keyof PurchaseRequestItem, value: string | number) => {
    const newItems = [...items];
    newItems[index] = { ...newItems[index], [field]: value };
    setItems(newItems);
  };

  const removeItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-3xl max-h-[90vh] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between p-6 border-b border-slate-200">
          <h2 className="text-xl font-bold text-slate-800">Nouvelle demande d'achat</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 transition-colors">
            <X size={24} />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1">
          {error && (
            <div className="mb-6 bg-red-50 text-red-600 p-4 rounded-lg text-sm border border-red-100">
              {error}
            </div>
          )}

          <form id="purchase-request-form" onSubmit={handleSubmit} className="space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Projet <span className="text-red-500">*</span></label>
                <select
                  value={formData.project_id}
                  onChange={(e) => setFormData({ ...formData, project_id: e.target.value, phase_id: '' })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  required
                >
                  <option value="">Sélectionner un projet</option>
                  {projects.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Phase</label>
                <select
                  value={formData.phase_id}
                  onChange={(e) => setFormData({ ...formData, phase_id: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  disabled={!formData.project_id || availablePhases.length === 0}
                >
                  <option value="">Générale projet</option>
                  {availablePhases.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Motif / Justification</label>
              <textarea
                value={formData.reason}
                onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                rows={2}
              />
            </div>

            <div>
              <div className="flex justify-between items-center mb-4">
                <h3 className="font-medium text-slate-800">Articles demandés</h3>
                <button
                  type="button"
                  onClick={() => setItems([...items, { item_name: '', quantity: 1, unit: 'u' }])}
                  className="flex items-center gap-1 text-sm text-blue-600 hover:text-blue-700"
                >
                  <Plus size={16} /> Ajouter une ligne
                </button>
              </div>

              <div className="space-y-3">
                {items.map((item, index) => (
                  <div key={index} className="flex gap-3 items-start bg-slate-50 p-3 rounded-lg border border-slate-200">
                    <div className="flex-1">
                      <input
                        type="text"
                        placeholder="Désignation"
                        value={item.item_name}
                        onChange={(e) => updateItem(index, 'item_name', e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                        required
                      />
                    </div>
                    <div className="w-24">
                      <input
                        type="number"
                        placeholder="Qté"
                        value={item.quantity}
                        onChange={(e) => updateItem(index, 'quantity', parseFloat(e.target.value))}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                        min="0.001"
                        step="0.001"
                        required
                      />
                    </div>
                    <div className="w-24">
                      <input
                        type="text"
                        placeholder="Unité"
                        value={item.unit}
                        onChange={(e) => updateItem(index, 'unit', e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                        required
                      />
                    </div>
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeItem(index)}
                        className="p-2 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </form>
        </div>

        <div className="p-6 border-t border-slate-200 bg-slate-50 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
            disabled={loading}
          >
            Annuler
          </button>
          <button
            type="submit"
            form="purchase-request-form"
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2"
            disabled={loading}
          >
            {loading ? (
              <>
                <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                <span>Création...</span>
              </>
            ) : (
              <span>Créer la demande</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
