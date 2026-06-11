const fs = require('fs');
const path = require('path');

const modalPath = 'src/features/stock/components/StockMovementModal.tsx';
const modalContent = `import { useState, useEffect } from 'react';
import { X, ArrowRight, ArrowDownToLine, ArrowUpFromLine, Save, AlertCircle } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { stockService } from '../services/stockService';
import { supabase } from '../../../lib/supabase';
import type { StockItem, StockLocation, StockBalance } from '../types';

interface Project {
  id: string;
  name: string;
}
interface Phase {
  id: string;
  project_id: string;
  name: string;
}

interface StockMovementModalProps {
  companyId: string;
  mode: 'in' | 'out' | 'transfer';
  onClose: () => void;
  onSave: () => void;
  items: StockItem[];
  locations: StockLocation[];
  balances: StockBalance[];
}

export const StockMovementModal = ({ companyId, mode, onClose, onSave, items, locations, balances }: StockMovementModalProps) => {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form state
  const [itemId, setItemId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [destLocationId, setDestLocationId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [phaseId, setPhaseId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unitPrice, setUnitPrice] = useState('');
  const [notes, setNotes] = useState('');
  const [movementDate, setMovementDate] = useState(new Date().toISOString().split('T')[0]);

  // Projects & Phases
  const [projects, setProjects] = useState<Project[]>([]);
  const [phases, setPhases] = useState<Phase[]>([]);

  useEffect(() => {
    if (mode === 'out') {
      loadProjects();
    }
  }, [mode]);

  const loadProjects = async () => {
    const { data: p } = await supabase.from('projects').select('id, name').eq('company_id', companyId);
    const { data: ph } = await supabase.from('project_phases').select('id, project_id, name');
    if (p) setProjects(p);
    if (ph) setPhases(ph);
  };

  const getAvailableQuantity = () => {
    if (!itemId || !locationId) return 0;
    const balance = balances.find(b => b.stock_item_id === itemId && b.stock_location_id === locationId);
    return balance ? balance.current_quantity : 0;
  };

  const availableQty = getAvailableQuantity();
  const numQuantity = parseFloat(quantity) || 0;
  
  const isOverQuantity = (mode === 'out' || mode === 'transfer') && numQuantity > availableQty;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    
    if (mode === 'transfer' && locationId === destLocationId) {
      setError("L'emplacement source et de destination doivent être différents.");
      return;
    }
    if (mode === 'out' && !projectId) {
      setError("Le projet est obligatoire pour une sortie.");
      return;
    }
    if (isOverQuantity) {
      setError("Quantité insuffisante en stock.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      await stockService.createMovement({
        company_id: companyId,
        stock_location_id: locationId,
        destination_stock_location_id: mode === 'transfer' ? destLocationId : null,
        stock_item_id: itemId,
        project_id: mode === 'out' ? projectId : null,
        phase_id: mode === 'out' && phaseId ? phaseId : null,
        movement_type: mode,
        quantity: numQuantity,
        unit_price: parseFloat(unitPrice) || 0,
        movement_date: movementDate,
        notes: notes || null,
        created_by: profile.id
      });
      onSave();
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Une erreur est survenue');
    } finally {
      setLoading(false);
    }
  };

  const title = mode === 'in' ? 'Nouvelle Entrée Stock' : mode === 'out' ? 'Nouvelle Sortie Chantier' : 'Transfert de Stock';
  const Icon = mode === 'in' ? ArrowDownToLine : mode === 'out' ? ArrowUpFromLine : ArrowRight;
  const iconColor = mode === 'in' ? 'text-emerald-600 bg-emerald-100' : mode === 'out' ? 'text-orange-600 bg-orange-100' : 'text-blue-600 bg-blue-100';

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-6 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <div className={\`p-2 rounded-lg \${iconColor}\`}>
              <Icon size={20} />
            </div>
            <h2 className="text-xl font-semibold text-slate-800">{title}</h2>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-lg text-slate-500">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {error && (
            <div className="p-4 bg-red-50 text-red-700 rounded-lg border border-red-200 flex items-center gap-2">
              <AlertCircle size={20} />
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1">Article *</label>
              <select required value={itemId} onChange={(e) => setItemId(e.target.value)} className="w-full rounded-lg border-slate-300 focus:border-blue-500 focus:ring-blue-500">
                <option value="">Sélectionner un article...</option>
                {items.filter(i => i.is_active).map(item => (
                  <option key={item.id} value={item.id}>{item.name} ({item.unit})</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {mode === 'in' ? 'Emplacement' : 'Emplacement Source'} *
              </label>
              <select required value={locationId} onChange={(e) => setLocationId(e.target.value)} className="w-full rounded-lg border-slate-300 focus:border-blue-500 focus:ring-blue-500">
                <option value="">Sélectionner un emplacement...</option>
                {locations.filter(l => l.is_active).map(loc => (
                  <option key={loc.id} value={loc.id}>{loc.name}</option>
                ))}
              </select>
            </div>

            {mode === 'transfer' && (
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Emplacement Destination *</label>
                <select required value={destLocationId} onChange={(e) => setDestLocationId(e.target.value)} className="w-full rounded-lg border-slate-300 focus:border-blue-500 focus:ring-blue-500">
                  <option value="">Sélectionner un emplacement...</option>
                  {locations.filter(l => l.is_active).map(loc => (
                    <option key={loc.id} value={loc.id}>{loc.name}</option>
                  ))}
                </select>
              </div>
            )}

            {mode === 'out' && (
              <>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Projet Destination *</label>
                  <select required value={projectId} onChange={(e) => { setProjectId(e.target.value); setPhaseId(''); }} className="w-full rounded-lg border-slate-300 focus:border-blue-500 focus:ring-blue-500">
                    <option value="">Sélectionner un projet...</option>
                    {projects.map(p => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Phase (Optionnel)</label>
                  <select disabled={!projectId} value={phaseId} onChange={(e) => setPhaseId(e.target.value)} className="w-full rounded-lg border-slate-300 focus:border-blue-500 focus:ring-blue-500 disabled:bg-slate-50">
                    <option value="">Sélectionner une phase...</option>
                    {phases.filter(ph => ph.project_id === projectId).map(ph => (
                      <option key={ph.id} value={ph.id}>{ph.name}</option>
                    ))}
                  </select>
                </div>
              </>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Quantité *</label>
              <input type="number" step="0.001" min="0.001" required value={quantity} onChange={(e) => setQuantity(e.target.value)} className={\`w-full rounded-lg border-slate-300 focus:border-blue-500 focus:ring-blue-500 \${isOverQuantity ? 'border-red-300 bg-red-50 focus:border-red-500 focus:ring-red-500' : ''}\`} />
              {(mode === 'out' || mode === 'transfer') && itemId && locationId && (
                <div className={\`text-xs mt-1 \${isOverQuantity ? 'text-red-600 font-semibold' : 'text-slate-500'}\`}>
                  Disponible : {availableQty} {items.find(i => i.id === itemId)?.unit}
                </div>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Date du mouvement *</label>
              <input type="date" required value={movementDate} onChange={(e) => setMovementDate(e.target.value)} className="w-full rounded-lg border-slate-300 focus:border-blue-500 focus:ring-blue-500" />
            </div>

            {mode === 'in' && (
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Prix Unitaire (Optionnel)</label>
                <input type="number" step="0.001" min="0" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} className="w-full rounded-lg border-slate-300 focus:border-blue-500 focus:ring-blue-500" />
              </div>
            )}
            
            <div className="col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1">Commentaire / Référence</label>
              <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className="w-full rounded-lg border-slate-300 focus:border-blue-500 focus:ring-blue-500" />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-6 border-t border-slate-200">
            <button type="button" onClick={onClose} disabled={loading} className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 border border-slate-300 rounded-lg">
              Annuler
            </button>
            <button type="submit" disabled={loading || isOverQuantity} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg flex items-center gap-2">
              <Save size={16} />
              {loading ? 'Enregistrement...' : 'Enregistrer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
`;

fs.writeFileSync(modalPath, modalContent);

console.log("StockMovementModal generated.");
