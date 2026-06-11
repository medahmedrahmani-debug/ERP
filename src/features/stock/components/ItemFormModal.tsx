import { useState } from 'react';
import { X } from 'lucide-react';
import type { StockItem } from '../types';
import { stockService } from '../services/stockService';

interface Props {
  companyId: string;
  item?: StockItem;
  onClose: () => void;
  onSave: () => void;
}

export const ItemFormModal = ({ companyId, item, onClose, onSave }: Props) => {
  const [name, setName] = useState(item?.name || '');
  const [category, setCategory] = useState(item?.category || '');
  const [unit, setUnit] = useState(item?.unit || 'U');
  const [minQuantity, setMinQuantity] = useState(item?.min_quantity?.toString() || '0');
  const [isActive, setIsActive] = useState(item?.is_active ?? true);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !unit.trim()) return;

    setSaving(true);
    try {
      await stockService.saveItem({
        id: item?.id,
        company_id: companyId,
        name,
        category: category || null,
        unit,
        min_quantity: Number(minQuantity) || 0,
        is_active: isActive
      });
      onSave();
    } catch (err: unknown) {
      console.error(err);
      if (err && typeof err === 'object' && 'code' in err && err.code === '23505') {
        alert("Un article avec ce nom existe déjà.");
      } else {
        alert("Erreur lors de la sauvegarde de l'article.");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden">
        <div className="flex justify-between items-center p-6 border-b border-slate-100">
          <h2 className="text-xl font-bold text-slate-800">
            {item ? "Modifier l'article" : "Nouvel article"}
          </h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 transition-colors">
            <X size={24} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Nom de l'article *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              placeholder="Ex: Ciment Portland, Visseuse..."
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Catégorie</label>
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              placeholder="Ex: Matériaux, Outillage..."
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Unité *</label>
              <select
                required
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="U">Unité (U)</option>
                <option value="kg">Kilogramme (kg)</option>
                <option value="t">Tonne (t)</option>
                <option value="L">Litre (L)</option>
                <option value="m">Mètre linéaire (m)</option>
                <option value="m2">Mètre carré (m²)</option>
                <option value="m3">Mètre cube (m³)</option>
                <option value="boite">Boîte</option>
                <option value="sac">Sac</option>
                <option value="palette">Palette</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Seuil d'alerte minimum</label>
              <input
                type="number"
                min="0"
                step="0.001"
                value={minQuantity}
                onChange={(e) => setMinQuantity(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              id="isActive"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <label htmlFor="isActive" className="text-sm text-slate-700">Article actif (catalogue)</label>
          </div>

          <div className="flex justify-end gap-3 pt-6 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-slate-600 hover:text-slate-800 font-medium transition-colors"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium transition-colors disabled:opacity-50"
            >
              {saving ? 'Enregistrement...' : 'Enregistrer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
