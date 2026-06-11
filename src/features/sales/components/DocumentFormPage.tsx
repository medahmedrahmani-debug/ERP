import React, { useState, useEffect } from 'react';
import { Plus, Trash2, Save } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { commercialDocumentService } from '../services/commercialDocumentService';
import { tiersService } from '../../tiers/services/tiersService';
import { supabase } from '../../../lib/supabase';
import type { DocumentType, CommercialDocument, CommercialDocumentItem } from '../types';
import type { Tier } from '../../tiers/types';
import type { Project, ProjectPhase } from '../../projects/types';

interface DocumentFormPageProps {
  type: DocumentType;
  onClose: () => void;
  onSaved: () => void;
  initialDocument?: CommercialDocument;
}

export const DocumentFormPage: React.FC<DocumentFormPageProps> = ({ type, onClose, onSaved, initialDocument }) => {
  const { session } = useAuth();
  const companyId = session?.user.user_metadata.company_id;

  const [loading, setLoading] = useState(false);
  const [clients, setClients] = useState<Tier[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [phases, setPhases] = useState<ProjectPhase[]>([]);

  const [clientMode, setClientMode] = useState<'existing' | 'new'>('existing');
  const [newClientName, setNewClientName] = useState('');
  const [newClientPhone, setNewClientPhone] = useState('');
  const [newClientEmail, setNewClientEmail] = useState('');
  const [newClientAddress, setNewClientAddress] = useState('');

  const [projectMode, setProjectMode] = useState<'existing' | 'free'>(() => {
    if (initialDocument?.notes?.startsWith('Objet du devis : ')) return 'free';
    return 'existing';
  });
  
  const [freeObject, setFreeObject] = useState(() => {
    if (initialDocument?.notes?.startsWith('Objet du devis : ')) {
      const parts = initialDocument.notes.split('\n\nNotes : ');
      return parts[0].replace('Objet du devis : ', '').trim();
    }
    return '';
  });
  
  const [clientTypeId, setClientTypeId] = useState<string>('');

  const [clientId, setClientId] = useState(initialDocument?.client_tier_id || '');
  const [projectId, setProjectId] = useState(initialDocument?.project_id || '');
  const [phaseId, setPhaseId] = useState(initialDocument?.phase_id || '');
  const [documentDate, setDocumentDate] = useState(initialDocument?.document_date || new Date().toISOString().split('T')[0]);
  const [validUntil, setValidUntil] = useState(initialDocument?.valid_until || '');
  const [dueDate, setDueDate] = useState(initialDocument?.due_date || '');
  
  const [notes, setNotes] = useState(() => {
    if (initialDocument?.notes?.startsWith('Objet du devis : ')) {
      const parts = initialDocument.notes.split('\n\nNotes : ');
      return parts[1] ? parts[1].trim() : '';
    }
    return initialDocument?.notes || '';
  });
  
  const [conditions, setConditions] = useState(initialDocument?.conditions || '');

  const [items, setItems] = useState<Partial<CommercialDocumentItem>[]>([]);

  useEffect(() => {
    const loadInitialItems = async () => {
      if (!initialDocument) return;
      try {
        const data = await commercialDocumentService.getDocumentItems(initialDocument.id);
        setItems(data);
      } catch (err) {
        console.error(err);
      }
    };

    if (initialDocument) {
      loadInitialItems();
    } else {
      setTimeout(() => {
        setItems([{ designation: '', quantity: 1, unit_price_ht: 0, discount_percent: 0, tax_rate: 19 }]);
      }, 0);
    }
  }, [initialDocument]);

  useEffect(() => {
    if (!companyId) return;
    const fetchSelectData = async () => {
      const tiersPromise = supabase
        .from('tiers')
        .select('*, tier_type_links(tier_types(*))')
        .eq('company_id', companyId)
        .eq('is_active', true)
        .order('name');
        
      const projPromise = supabase
        .from('projects')
        .select('*')
        .eq('company_id', companyId)
        .order('name');

      const typesPromise = supabase
        .from('tier_types')
        .select('*')
        .eq('code', 'client')
        .single();

      const [tiersRes, projRes, typeRes] = await Promise.all([tiersPromise, projPromise, typesPromise]);
      
      if (typeRes.data) {
        setClientTypeId(typeRes.data.id);
      }
      
      if (tiersRes.error) {
        console.error('Error fetching tiers:', tiersRes.error);
      } else if (tiersRes.data) {
        // Filter clients locally
        type TierData = Tier & { tier_type_links?: { tier_types?: { code: string } }[] };
        const clientsOnly = (tiersRes.data as TierData[]).filter(t => 
          t.tier_type_links?.some(link => link.tier_types?.code === 'client')
        );
        setClients(clientsOnly);
      }

      if (projRes.error) {
        console.error('Error fetching projects:', projRes.error);
      } else if (projRes.data) {
        setProjects(projRes.data);
      }
    };
    fetchSelectData();
  }, [companyId]);

  useEffect(() => {
    if (!projectId) {
      setTimeout(() => {
        setPhases([]);
        setPhaseId('');
      }, 0);
      return;
    }
    const fetchPhases = async () => {
      const { data } = await supabase.from('project_phases').select('*').eq('project_id', projectId).order('name');
      if (data) setPhases(data);
    };
    fetchPhases();
  }, [projectId]);

  const addItem = () => {
    setItems([...items, { designation: '', quantity: 1, unit_price_ht: 0, discount_percent: 0, tax_rate: 19 }]);
  };

  const removeItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const updateItem = (index: number, field: keyof CommercialDocumentItem, value: string | number) => {
    const newItems = [...items];
    newItems[index] = { ...newItems[index], [field]: value };
    setItems(newItems);
  };

  // Aperçu des totaux (les vrais totaux seront calculés par la base de données)
  const previewSubtotal = items.reduce((sum, item) => {
    const qty = item.quantity || 0;
    const price = item.unit_price_ht || 0;
    const discount = item.discount_percent || 0;
    return sum + (qty * price * (1 - discount / 100));
  }, 0);

  const previewTax = items.reduce((sum, item) => {
    const qty = item.quantity || 0;
    const price = item.unit_price_ht || 0;
    const discount = item.discount_percent || 0;
    const taxRate = item.tax_rate || 0;
    const ht = (qty * price * (1 - discount / 100));
    return sum + (ht * (taxRate / 100));
  }, 0);

  const previewTotal = previewSubtotal + previewTax;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyId) return;

    // Validation métier explicite
    if (clientMode === 'new' && !newClientName.trim()) {
      return alert("Impossible d'enregistrer le devis.\nRaison : Le nom du client est obligatoire pour un nouveau prospect.");
    }
    if (clientMode === 'existing' && !clientId) {
      return alert("Impossible d'enregistrer le devis.\nRaison : Veuillez sélectionner un client existant.");
    }
    if (projectMode === 'free' && !freeObject.trim()) {
      return alert("Impossible d'enregistrer le devis.\nRaison : L'objet du devis est obligatoire.");
    }
    if (items.length === 0) {
      return alert("Impossible d'enregistrer le devis.\nRaison : Veuillez ajouter au moins une ligne.");
    }

    const invalidItem = items.find(i => !i.designation?.trim() || !i.quantity || i.quantity <= 0 || i.unit_price_ht === undefined || i.unit_price_ht < 0);
    if (invalidItem) {
      return alert("Impossible d'enregistrer le devis.\nRaison : Une ou plusieurs lignes sont incomplètes (désignation, quantité > 0, prix >= 0 requis).");
    }

    try {
      setLoading(true);

      let finalClientId = clientId || null;
      if (clientMode === 'new' && newClientName) {
        if (!clientTypeId) {
          throw new Error("Type client introuvable dans la base de données.");
        }
        const newTier = await tiersService.createTier(companyId, {
          name: newClientName,
          phone: newClientPhone || null,
          email: newClientEmail || null,
          address: newClientAddress || null,
          is_active: true
        }, [clientTypeId]);
        finalClientId = newTier.id;
      }

      let finalProjectId = projectId || null;
      let finalPhaseId = phaseId || null;
      let finalNotes = notes || null;

      if (projectMode === 'free' && freeObject) {
        finalProjectId = null;
        finalPhaseId = null;
        if (notes) {
          finalNotes = `Objet du devis : ${freeObject}\n\nNotes : ${notes}`;
        } else {
          finalNotes = `Objet du devis : ${freeObject}`;
        }
      }

      const docPayload: Partial<CommercialDocument> = {
        company_id: companyId,
        document_type: type,
        client_tier_id: finalClientId,
        project_id: finalProjectId,
        phase_id: finalPhaseId,
        document_date: documentDate,
        valid_until: validUntil || null,
        due_date: dueDate || null,
        notes: finalNotes,
        conditions: conditions || null,
        document_status: 'brouillon' // Toujours brouillon à la création/édition manuelle
      };

      // Calculer total_ht pour chaque ligne (requis par la base de données)
      const itemsToSave = items.map(item => ({
        ...item,
        total_ht: (item.quantity || 0) * (item.unit_price_ht || 0) * (1 - (item.discount_percent || 0) / 100)
      }));

      if (initialDocument) {
        await commercialDocumentService.updateDocument(initialDocument.id, docPayload, itemsToSave);
      } else {
        await commercialDocumentService.createDocument(docPayload, itemsToSave);
      }

      alert('Document enregistré avec succès !');
      onSaved();
    } catch (error: unknown) {
      console.error('Error saving document:', error);
      const errorMessage = error instanceof Error ? error.message : 'Erreur Supabase';
      alert(`Impossible d'enregistrer le devis.\nRaison : ${errorMessage}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-gray-50 overflow-y-auto">
      <div className="bg-white border-b sticky top-0 z-10 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <h2 className="text-2xl font-bold text-gray-900">
              {initialDocument ? 'Modifier le ' : 'Nouveau '}
              {type === 'devis_client' ? 'Devis' : 'Facture'}
            </h2>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
              >
                Annuler
              </button>
              <button
                type="submit"
                form="document-form"
                disabled={loading}
                className="flex items-center px-4 py-2 text-white bg-indigo-600 rounded-md hover:bg-indigo-700 disabled:opacity-50"
              >
                <Save className="w-4 h-4 mr-2" />
                {loading ? 'Enregistrement...' : 'Enregistrer (Brouillon)'}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <form id="document-form" onSubmit={handleSubmit} className="space-y-8">
          {/* Section Informations */}
          <div className="bg-white shadow rounded-lg p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-4 border-b pb-2">Informations Générales</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Zone Client */}
              <div className="bg-gray-50 p-4 rounded-md border">
                <div className="flex gap-4 mb-4">
                  <label className="flex items-center text-sm font-medium">
                    <input type="radio" checked={clientMode === 'existing'} onChange={() => setClientMode('existing')} className="mr-2" />
                    Client existant
                  </label>
                  <label className="flex items-center text-sm font-medium text-indigo-600">
                    <input type="radio" checked={clientMode === 'new'} onChange={() => setClientMode('new')} className="mr-2" />
                    + Nouveau prospect
                  </label>
                </div>
                
                {clientMode === 'existing' ? (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Sélection Client *</label>
                    <select
                      required={clientMode === 'existing'}
                      value={clientId}
                      onChange={(e) => setClientId(e.target.value)}
                      className="w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
                    >
                      {clients.length === 0 ? (
                        <option value="" disabled>Aucun client trouvé — ajoutez un client dans Tiers & Partenaires</option>
                      ) : (
                        <option value="">Sélectionner un client</option>
                      )}
                      {clients.map(c => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <p className="text-xs text-indigo-600 bg-indigo-50 p-2 rounded">ℹ️ Ce prospect sera ajouté dans Tiers & Partenaires comme client.</p>
                    <div className="grid grid-cols-1 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">Nom du client *</label>
                        <input type="text" required={clientMode === 'new'} value={newClientName} onChange={e => setNewClientName(e.target.value)} className="w-full rounded-md border-gray-300 shadow-sm text-sm" />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-1">Téléphone</label>
                          <input type="text" value={newClientPhone} onChange={e => setNewClientPhone(e.target.value)} className="w-full rounded-md border-gray-300 shadow-sm text-sm" />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-1">Email</label>
                          <input type="email" value={newClientEmail} onChange={e => setNewClientEmail(e.target.value)} className="w-full rounded-md border-gray-300 shadow-sm text-sm" />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">Adresse</label>
                        <input type="text" value={newClientAddress} onChange={e => setNewClientAddress(e.target.value)} className="w-full rounded-md border-gray-300 shadow-sm text-sm" />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Zone Projet */}
              <div className="bg-gray-50 p-4 rounded-md border">
                <div className="flex gap-4 mb-4">
                  <label className="flex items-center text-sm font-medium">
                    <input type="radio" checked={projectMode === 'existing'} onChange={() => setProjectMode('existing')} className="mr-2" />
                    Projet existant
                  </label>
                  <label className="flex items-center text-sm font-medium text-indigo-600">
                    <input type="radio" checked={projectMode === 'free'} onChange={() => setProjectMode('free')} className="mr-2" />
                    Objet libre (sans projet)
                  </label>
                </div>

                {projectMode === 'existing' ? (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Projet</label>
                      <select
                        value={projectId}
                        onChange={(e) => setProjectId(e.target.value)}
                        className="w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
                      >
                        {projects.length === 0 ? (
                          <option value="" disabled>Aucun projet trouvé — ajoutez un projet dans Projets / Chantiers</option>
                        ) : (
                          <option value="">Sélectionner un projet</option>
                        )}
                        {projects.map(p => (
                          <option key={p.id} value={p.id}>{p.name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Phase</label>
                      <select
                        value={phaseId}
                        onChange={(e) => setPhaseId(e.target.value)}
                        disabled={!projectId}
                        className="w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 disabled:bg-gray-100"
                      >
                        {projectId && phases.length === 0 ? (
                          <option value="" disabled>Aucune phase pour ce projet</option>
                        ) : (
                          <option value="">Sélectionner une phase</option>
                        )}
                        {phases.map(p => (
                          <option key={p.id} value={p.id}>{p.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Objet du devis *</label>
                    <textarea 
                      required={projectMode === 'free'} 
                      value={freeObject} 
                      onChange={e => setFreeObject(e.target.value)} 
                      placeholder="Ex: Construction clôture préfabriquée — Villa Ben Arous"
                      rows={3}
                      className="w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 text-sm" 
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Date du document *</label>
                <input
                  type="date"
                  required
                  value={documentDate}
                  onChange={(e) => setDocumentDate(e.target.value)}
                  className="w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
                />
              </div>
              {type === 'devis_client' ? (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Date de validité</label>
                  <input
                    type="date"
                    value={validUntil}
                    onChange={(e) => setValidUntil(e.target.value)}
                    className="w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Date d'échéance</label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Section Lignes */}
          <div className="bg-white shadow rounded-lg p-6">
            <div className="flex justify-between items-center border-b pb-2 mb-4">
              <h3 className="text-lg font-medium text-gray-900">Lignes du document</h3>
              <button
                type="button"
                onClick={addItem}
                className="flex items-center text-sm text-indigo-600 hover:text-indigo-900"
              >
                <Plus className="w-4 h-4 mr-1" /> Ajouter une ligne
              </button>
            </div>
            
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Désignation</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase w-24">Quantité</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase w-24">Unité</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase w-32">Prix U. HT</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase w-24">Remise %</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase w-24">TVA %</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase w-32">Total HT</th>
                    <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase w-16"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {items.map((item, idx) => {
                    const qty = item.quantity || 0;
                    const price = item.unit_price_ht || 0;
                    const disc = item.discount_percent || 0;
                    const lineTotal = qty * price * (1 - disc / 100);

                    return (
                      <tr key={idx}>
                        <td className="px-2 py-2">
                          <input
                            type="text"
                            required
                            placeholder="Désignation"
                            value={item.designation || ''}
                            onChange={(e) => updateItem(idx, 'designation', e.target.value)}
                            className="w-full border-gray-300 rounded-md text-sm"
                          />
                          <input
                            type="text"
                            placeholder="Description optionnelle"
                            value={item.description || ''}
                            onChange={(e) => updateItem(idx, 'description', e.target.value)}
                            className="w-full border-gray-300 rounded-md text-xs mt-1 text-gray-500"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="number"
                            required
                            min="0.001"
                            step="0.001"
                            value={item.quantity || ''}
                            onChange={(e) => updateItem(idx, 'quantity', parseFloat(e.target.value))}
                            className="w-full border-gray-300 rounded-md text-sm text-right"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="text"
                            placeholder="U"
                            value={item.unit || ''}
                            onChange={(e) => updateItem(idx, 'unit', e.target.value)}
                            className="w-full border-gray-300 rounded-md text-sm"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="number"
                            required
                            min="0"
                            step="0.001"
                            value={item.unit_price_ht || ''}
                            onChange={(e) => updateItem(idx, 'unit_price_ht', parseFloat(e.target.value))}
                            className="w-full border-gray-300 rounded-md text-sm text-right"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="0.01"
                            value={item.discount_percent || 0}
                            onChange={(e) => updateItem(idx, 'discount_percent', parseFloat(e.target.value))}
                            className="w-full border-gray-300 rounded-md text-sm text-right"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <select
                            value={item.tax_rate || 19}
                            onChange={(e) => updateItem(idx, 'tax_rate', parseFloat(e.target.value))}
                            className="w-full border-gray-300 rounded-md text-sm text-right"
                          >
                            <option value={19}>19%</option>
                            <option value={13}>13%</option>
                            <option value={7}>7%</option>
                            <option value={0}>0%</option>
                          </select>
                        </td>
                        <td className="px-2 py-2 text-right text-sm font-medium text-gray-900 bg-gray-50">
                          {lineTotal.toLocaleString('fr-FR', { minimumFractionDigits: 3 })}
                        </td>
                        <td className="px-2 py-2 text-center">
                          <button
                            type="button"
                            onClick={() => removeItem(idx)}
                            className="text-red-500 hover:text-red-700"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Aperçu Totaux */}
            <div className="flex justify-end mt-6 border-t pt-4">
              <div className="w-64 space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">Sous-total HT (Aperçu)</span>
                  <span className="font-medium text-gray-900">{previewSubtotal.toLocaleString('fr-FR', { minimumFractionDigits: 3 })}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">TVA (Aperçu)</span>
                  <span className="font-medium text-gray-900">{previewTax.toLocaleString('fr-FR', { minimumFractionDigits: 3 })}</span>
                </div>
                <div className="flex justify-between text-base font-bold border-t pt-2">
                  <span className="text-gray-900">Total TTC (Aperçu)</span>
                  <span className="text-indigo-600">{previewTotal.toLocaleString('fr-FR', { minimumFractionDigits: 3 })} TND</span>
                </div>
                <p className="text-xs text-gray-400 italic text-right mt-1">
                  Les totaux officiels seront calculés par la base de données.
                </p>
              </div>
            </div>
          </div>

          {/* Section Notes et Conditions */}
          <div className="bg-white shadow rounded-lg p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-4 border-b pb-2">Notes & Conditions</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Notes commerciales</label>
                <textarea
                  rows={4}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
                  placeholder="Notes internes ou remarques à afficher..."
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Conditions</label>
                <textarea
                  rows={4}
                  value={conditions}
                  onChange={(e) => setConditions(e.target.value)}
                  className="w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
                  placeholder="Conditions de paiement, délai de livraison..."
                />
              </div>
            </div>
          </div>

        </form>
      </div>
    </div>
  );
};

