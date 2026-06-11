import { useState } from 'react';
import { Save } from 'lucide-react';
import { equipmentService } from '../services/equipmentService';
import type { Equipment, EquipmentType, OwnershipType, EquipmentStatus } from '../types';

interface Props {
  equipment: Equipment | null;
  companyId: string;
  userId: string;
  onSaved: (eq: Equipment) => void;
}

export const EquipmentGeneralTab = ({ equipment, companyId, userId, onSaved }: Props) => {
  const [formData, setFormData] = useState<Partial<Equipment>>(
    equipment || {
      company_id: companyId,
      name: '',
      equipment_type: 'vehicule',
      ownership_type: 'propriete',
      registration_number: '',
      current_km: null,
      current_engine_hours: null,
      status: 'disponible',
      notes: ''
    }
  );
  
  const [saving, setSaving] = useState(false);

  const handleChange = (field: keyof Equipment, value: unknown) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleSave = async () => {
    if (!formData.name) {
      alert("Le nom est obligatoire.");
      return;
    }
    
    setSaving(true);
    try {
      let saved: Equipment;
      // Nettoyer les null/vide pour les nombres
      const dataToSave = {
        ...formData,
        current_km: (formData.current_km as unknown as string) === '' ? null : Number(formData.current_km),
        current_engine_hours: (formData.current_engine_hours as unknown as string) === '' ? null : Number(formData.current_engine_hours),
        created_by: equipment ? equipment.created_by : userId
      };

      if (equipment?.id) {
        saved = await equipmentService.updateEquipment(equipment.id, dataToSave);
      } else {
        saved = await equipmentService.createEquipment(dataToSave);
      }
      onSaved(saved);
    } catch (err) {
      console.error("Erreur de sauvegarde:", err);
      alert("Une erreur est survenue lors de la sauvegarde.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Nom / Code *</label>
          <input
            type="text"
            value={formData.name || ''}
            onChange={e => handleChange('name', e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
            placeholder="Ex: Tractopelle JCB 3CX"
          />
        </div>
        
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Type *</label>
          <select
            value={formData.equipment_type || 'vehicule'}
            onChange={e => handleChange('equipment_type', e.target.value as EquipmentType)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
          >
            <option value="vehicule">Véhicule</option>
            <option value="engin">Engin</option>
            <option value="materiel_chantier">Matériel de chantier</option>
            <option value="outil">Outil</option>
            <option value="autre">Autre</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Immatriculation</label>
          <input
            type="text"
            value={formData.registration_number || ''}
            onChange={e => handleChange('registration_number', e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
            placeholder="Ex: AB-123-CD"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Propriété *</label>
          <select
            value={formData.ownership_type || 'propriete'}
            onChange={e => handleChange('ownership_type', e.target.value as OwnershipType)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
          >
            <option value="propriete">Propriété</option>
            <option value="location">Location</option>
            <option value="leasing">Leasing</option>
            <option value="sous_traite">Sous-traité</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Statut *</label>
          <select
            value={formData.status || 'disponible'}
            onChange={e => handleChange('status', e.target.value as EquipmentStatus)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
          >
            <option value="disponible">Disponible</option>
            <option value="affecte_projet">Affecté à un projet</option>
            <option value="en_maintenance">En maintenance</option>
            <option value="en_panne">En panne</option>
            <option value="hors_service">Hors service</option>
            <option value="vendu">Vendu</option>
          </select>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Km Actuel</label>
            <input
              type="number"
              value={formData.current_km === null ? '' : formData.current_km}
              onChange={e => handleChange('current_km', e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              placeholder="0"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Heures Moteur</label>
            <input
              type="number"
              value={formData.current_engine_hours === null ? '' : formData.current_engine_hours}
              onChange={e => handleChange('current_engine_hours', e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              placeholder="0"
            />
          </div>
        </div>

        <div className="md:col-span-2">
          <label className="block text-sm font-medium text-slate-700 mb-1">Notes</label>
          <textarea
            value={formData.notes || ''}
            onChange={e => handleChange('notes', e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
            rows={4}
            placeholder="Informations additionnelles..."
          />
        </div>
      </div>

      <div className="flex justify-end pt-4 border-t border-slate-200">
        <button
          onClick={handleSave}
          disabled={saving || !formData.name}
          className="flex items-center gap-2 bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
        >
          <Save size={18} />
          <span>{saving ? 'Enregistrement...' : 'Enregistrer'}</span>
        </button>
      </div>
    </div>
  );
};
