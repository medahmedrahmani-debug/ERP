import { useState } from 'react';
import { X } from 'lucide-react';
import type { StockLocation, StockLocationType } from '../types';
import { stockService } from '../services/stockService';

interface Props {
  companyId: string;
  location?: StockLocation;
  onClose: () => void;
  onSave: () => void;
}

export const LocationFormModal = ({ companyId, location, onClose, onSave }: Props) => {
  const [name, setName] = useState(location?.name || '');
  const [type, setType] = useState<StockLocationType>(location?.type || 'principal');
  const [locationText, setLocationText] = useState(location?.location || '');
  const [isMain, setIsMain] = useState(location?.is_main || false);
  const [isActive, setIsActive] = useState(location?.is_active ?? true);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setSaving(true);
    try {
      await stockService.saveLocation({
        id: location?.id,
        company_id: companyId,
        name,
        type,
        location: locationText || null,
        is_main: isMain,
        is_active: isActive
      });
      onSave();
    } catch (err: unknown) {
      console.error(err);
      if (err && typeof err === 'object' && 'code' in err && err.code === '23505') {
        alert("Un emplacement avec ce nom existe déjà.");
      } else {
        alert("Erreur lors de la sauvegarde de l'emplacement.");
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
            {location ? "Modifier l'emplacement" : "Nouvel emplacement"}
          </h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 transition-colors">
            <X size={24} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Nom de l'emplacement *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              placeholder="Ex: Magasin Central"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Type d'emplacement *</label>
            <select
              required
              value={type}
              onChange={(e) => setType(e.target.value as StockLocationType)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="principal">Principal</option>
              <option value="chantier">Chantier</option>
              <option value="secondaire">Secondaire</option>
              <option value="autre">Autre</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Adresse / Localisation</label>
            <input
              type="text"
              value={locationText}
              onChange={(e) => setLocationText(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              placeholder="Ex: Zone Industrielle, Tunis"
            />
          </div>

          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              id="isMain"
              checked={isMain}
              onChange={(e) => setIsMain(e.target.checked)}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <label htmlFor="isMain" className="text-sm text-slate-700">Définir comme entrepôt principal</label>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="isActive"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <label htmlFor="isActive" className="text-sm text-slate-700">Emplacement actif</label>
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
