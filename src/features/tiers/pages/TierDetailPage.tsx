import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Save, Plus, Trash2, FileText, Upload, User as UserIcon, CheckCircle, AlertTriangle } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { tiersService } from '../services/tiersService';
import type { Tier, TierType, TierContact, TierDocument } from '../types';

export const TierDetailPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();
  
  const isNew = id === 'new';
  
  const [activeTab, setActiveTab] = useState<'general' | 'contacts' | 'documents'>('general');
  const [isLoading, setIsLoading] = useState(!isNew);
  const [isSaving, setIsSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  
  const [tier, setTier] = useState<Partial<Tier>>({
    name: '',
    phone: '',
    email: '',
    address: '',
    tax_number: '',
    main_contact_name: '',
    specialty: '',
    notes: '',
    is_active: true
  });
  
  const [tierTypes, setTierTypes] = useState<TierType[]>([]);
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  
  const [contacts, setContacts] = useState<TierContact[]>([]);
  const [showContactForm, setShowContactForm] = useState(false);
  const [editingContact, setEditingContact] = useState<Partial<TierContact> | null>(null);
  
  const [documents, setDocuments] = useState<TierDocument[]>([]);
  const [showDocForm, setShowDocForm] = useState(false);
  const [docType, setDocType] = useState('autre');
  const [docFile, setDocFile] = useState<File | null>(null);

  useEffect(() => {
    if (!profile?.company_id) return;

    const loadData = async () => {
      try {
        const typesData = await tiersService.getTierTypes();
        setTierTypes(typesData);

        if (!isNew && id) {
          const tierData = await tiersService.getTier(id);
          setTier(tierData);
          setSelectedTypes(tierData.tier_type_links?.map(l => l.tier_types.id) || []);
          setContacts(tierData.tier_contacts || []);
          setDocuments(tierData.tier_documents || []);
        }
      } catch (error) {
        console.error("Erreur lors du chargement du tiers:", error);
        setErrorMessage("Impossible de charger les données.");
      } finally {
        setIsLoading(false);
      }
    };
    
    loadData();
  }, [id, isNew, profile?.company_id]);

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile?.company_id) return;
    
    setSuccessMessage(null);
    setErrorMessage(null);
    setIsSaving(true);
    try {
      if (isNew) {
        await tiersService.createTier(profile.company_id, tier, selectedTypes);
        setSuccessMessage("Tiers créé avec succès. Redirection...");
        setTimeout(() => navigate('/tiers'), 1500);
      } else if (id) {
        await tiersService.updateTier(id, tier, selectedTypes);
        setSuccessMessage("Modifications enregistrées avec succès. Retour à la liste...");
        setTimeout(() => navigate('/tiers'), 1500);
      }
    } catch (err) {
      const error = err as Error & { details?: string; hint?: string; code?: string };
      console.error("Erreur complète Supabase:", {
        message: error.message,
        details: error.details,
        hint: error.hint,
        code: error.code
      });
      setErrorMessage(`Erreur lors de l'enregistrement : ${error.message || 'Erreur inconnue'}`);
    } finally {
      setIsSaving(false);
    }
  };

  const [isToggling, setIsToggling] = useState(false);

  const handleToggleStatus = async () => {
    if (!id || isNew) return;
    setIsToggling(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const newStatus = !tier.is_active;

      if (!newStatus) {
        const inUse = await tiersService.checkTierUsage(id);
        if (inUse) {
          alert("Ce tiers est déjà utilisé dans des documents existants.\nLa désactivation n'affectera pas l'historique.");
        }
      }

      await tiersService.toggleTierStatus(id, newStatus);
      setTier({ ...tier, is_active: newStatus });
      setSuccessMessage(newStatus ? "Tiers réactivé avec succès." : "Tiers désactivé avec succès.");
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (error) {
      console.error("Erreur lors du changement de statut:", error);
      setErrorMessage("Erreur lors du changement de statut.");
    } finally {
      setIsToggling(false);
    }
  };

  const handleTypeToggle = (typeId: string) => {
    setSelectedTypes(prev => 
      prev.includes(typeId) 
        ? prev.filter(t => t !== typeId)
        : [...prev, typeId]
    );
  };

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !profile?.company_id || !editingContact?.full_name) return;

    try {
      if (editingContact.id) {
        const updated = await tiersService.updateContact(editingContact.id, editingContact);
        setContacts(prev => prev.map(c => c.id === updated.id ? updated : c));
        setSuccessMessage("Contact mis à jour.");
      } else {
        const newContact = await tiersService.createContact({
          ...editingContact,
          tier_id: id,
          company_id: profile.company_id
        });
        setContacts(prev => [...prev, newContact]);
        setSuccessMessage("Contact ajouté.");
      }
      setTimeout(() => setSuccessMessage(null), 3000);
      setShowContactForm(false);
      setEditingContact(null);
    } catch (error) {
      console.error("Erreur contact:", error);
      setErrorMessage("Erreur lors de l'enregistrement du contact.");
    }
  };

  const handleEditContact = (c: TierContact) => {
    setEditingContact(c);
    setShowContactForm(true);
  };

  const handleDeleteContact = async (contactId: string) => {
    if (!confirm("Supprimer ce contact ?")) return;
    try {
      await tiersService.deleteContact(contactId);
      setContacts(prev => prev.filter(c => c.id !== contactId));
      setSuccessMessage("Contact supprimé.");
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (error) {
      console.error("Erreur suppression contact:", error);
      setErrorMessage("Erreur lors de la suppression.");
    }
  };

  const handleDocSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docFile || !id || !profile?.company_id || !profile?.id) return;

    try {
      const doc = await tiersService.uploadDocument(
        profile.company_id,
        id,
        docFile,
        docType,
        profile.id
      );
      setDocuments(prev => [...prev, doc]);
      setSuccessMessage("Document ajouté.");
      setTimeout(() => setSuccessMessage(null), 3000);
      setShowDocForm(false);
      setDocFile(null);
      setDocType('autre');
    } catch (error) {
      console.error("Erreur upload:", error);
      setErrorMessage("Erreur lors de l'upload du document.");
    }
  };

  const handleDeleteDocument = async (docId: string) => {
    if (!confirm("Supprimer ce document ?")) return;
    try {
      await tiersService.deleteDocument(docId);
      setDocuments(prev => prev.filter(d => d.id !== docId));
    } catch (error) {
      console.error("Erreur suppression:", error);
    }
  };

  const handleOpenDocument = async (e: React.MouseEvent, oldUrl: string) => {
    e.preventDefault();
    const newUrl = await tiersService.getCorrectDocumentUrl(oldUrl);
    console.log("OLD URL:", oldUrl);
    console.log("NEW URL:", newUrl);
    window.open(newUrl, '_blank');
  };

  if (isLoading) {
    return <div className="p-8 text-center text-slate-500">Chargement...</div>;
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <button 
          onClick={() => navigate('/tiers')}
          className="p-2 hover:bg-slate-200 rounded-full transition-colors text-slate-600"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-3">
            {isNew ? 'Nouveau Tiers' : tier.name}
            {!isNew && tier.name && (
              <span className={`text-[10px] uppercase tracking-wider px-2 py-0.5 rounded font-bold ${
                tier.is_active ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'
              }`}>
                {tier.is_active ? 'Actif' : 'Inactif'}
              </span>
            )}
          </h1>
          {!isNew && (
            <p className="text-sm text-slate-500 mt-1">{tier.tax_number || 'Aucun matricule'}</p>
          )}
        </div>
        {!isNew && id && (
          <div className="ml-auto">
            <button
              onClick={handleToggleStatus}
              disabled={isToggling}
              className={`px-4 py-2 rounded-md font-medium text-sm transition-colors ${
                tier.is_active 
                  ? 'bg-slate-100 text-slate-700 hover:bg-slate-200' 
                  : 'bg-green-100 text-green-700 hover:bg-green-200'
              } disabled:opacity-50`}
            >
              {isToggling ? '...' : tier.is_active ? 'Désactiver le tiers' : 'Réactiver le tiers'}
            </button>
          </div>
        )}
      </div>

      {successMessage && (
        <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-md flex items-center gap-3">
          <CheckCircle className="w-5 h-5" />
          <span>{successMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-md flex items-center gap-3">
          <AlertTriangle className="w-5 h-5" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="border-b border-slate-200">
        <nav className="flex gap-4">
          <button
            onClick={() => setActiveTab('general')}
            className={`py-3 px-4 font-medium text-sm border-b-2 transition-colors ${
              activeTab === 'general' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            Général
          </button>
          {!isNew && (
            <>
              <button
                onClick={() => setActiveTab('contacts')}
                className={`py-3 px-4 font-medium text-sm border-b-2 transition-colors ${
                  activeTab === 'contacts' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                Contacts ({contacts.length})
              </button>
              <button
                onClick={() => setActiveTab('documents')}
                className={`py-3 px-4 font-medium text-sm border-b-2 transition-colors ${
                  activeTab === 'documents' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                Documents ({documents.length})
              </button>
            </>
          )}
        </nav>
      </div>

      {/* Tab Content */}
      <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6">
        
        {activeTab === 'general' && (
          <form onSubmit={handleSaveGeneral} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Raison sociale *</label>
                <input
                  type="text"
                  required
                  value={tier.name || ''}
                  onChange={e => setTier({...tier, name: e.target.value})}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Matricule fiscal</label>
                <input
                  type="text"
                  value={tier.tax_number || ''}
                  onChange={e => setTier({...tier, tax_number: e.target.value})}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Téléphone</label>
                <input
                  type="tel"
                  value={tier.phone || ''}
                  onChange={e => setTier({...tier, phone: e.target.value})}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  value={tier.email || ''}
                  onChange={e => setTier({...tier, email: e.target.value})}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-slate-700 mb-1">Adresse complète</label>
                <textarea
                  value={tier.address || ''}
                  onChange={e => setTier({...tier, address: e.target.value})}
                  rows={2}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Spécialité</label>
                <input
                  type="text"
                  value={tier.specialty || ''}
                  onChange={e => setTier({...tier, specialty: e.target.value})}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Contact principal (Nom)</label>
                <input
                  type="text"
                  value={tier.main_contact_name || ''}
                  onChange={e => setTier({...tier, main_contact_name: e.target.value})}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-slate-700 mb-2">Types (Client, Fournisseur, etc.)</label>
                <div className="flex flex-wrap gap-2">
                  {tierTypes.map(type => (
                    <label key={type.id} className="flex items-center gap-2 bg-slate-50 px-3 py-2 rounded-md border border-slate-200 cursor-pointer hover:bg-slate-100">
                      <input
                        type="checkbox"
                        checked={selectedTypes.includes(type.id)}
                        onChange={() => handleTypeToggle(type.id)}
                        className="rounded text-blue-600 focus:ring-blue-500"
                      />
                      <span className="text-sm text-slate-700">{type.label}</span>
                    </label>
                  ))}
                </div>
              </div>

            </div>

            <div className="flex justify-end pt-4 border-t border-slate-200">
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-2 bg-blue-600 text-white px-6 py-2 rounded-md hover:bg-blue-700 transition-colors disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{isSaving ? 'Enregistrement...' : 'Enregistrer'}</span>
              </button>
            </div>
          </form>
        )}

        {activeTab === 'contacts' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <button 
                onClick={() => { setEditingContact({ is_primary: false }); setShowContactForm(true); }}
                className="inline-flex items-center gap-2 bg-slate-100 text-slate-700 px-4 py-2 rounded-md hover:bg-slate-200 transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Ajouter un contact</span>
              </button>
            </div>
            
            {showContactForm && editingContact && (
              <form onSubmit={handleSaveContact} className="bg-slate-50 p-4 rounded-lg border border-slate-200 space-y-4">
                <h3 className="font-medium text-slate-900">{editingContact.id ? 'Modifier le contact' : 'Nouveau contact'}</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Nom complet *</label>
                    <input type="text" required value={editingContact.full_name || ''} onChange={e => setEditingContact({...editingContact, full_name: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Fonction</label>
                    <input type="text" value={editingContact.position || ''} onChange={e => setEditingContact({...editingContact, position: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Téléphone</label>
                    <input type="tel" value={editingContact.phone || ''} onChange={e => setEditingContact({...editingContact, phone: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
                    <input type="email" value={editingContact.email || ''} onChange={e => setEditingContact({...editingContact, email: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500" />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-slate-700 mb-1">Notes</label>
                    <textarea rows={2} value={editingContact.notes || ''} onChange={e => setEditingContact({...editingContact, notes: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500" />
                  </div>
                  <div className="md:col-span-2 flex items-center gap-2">
                    <input type="checkbox" id="is_primary" checked={editingContact.is_primary || false} onChange={e => setEditingContact({...editingContact, is_primary: e.target.checked})} className="rounded text-blue-600 focus:ring-blue-500" />
                    <label htmlFor="is_primary" className="text-sm text-slate-700">Contact principal</label>
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => { setShowContactForm(false); setEditingContact(null); }} className="px-4 py-2 text-slate-600 hover:bg-slate-200 rounded-md transition-colors">Annuler</button>
                  <button type="submit" className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 transition-colors">Enregistrer</button>
                </div>
              </form>
            )}

            {!showContactForm && contacts.length === 0 ? (
              <p className="text-slate-500 text-center py-8">Aucun contact enregistré.</p>
            ) : !showContactForm && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {contacts.map(contact => (
                  <div key={contact.id} className="border border-slate-200 rounded-lg p-4 bg-slate-50 relative group">
                    <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button type="button" onClick={() => handleEditContact(contact)} className="p-1 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded"><FileText className="w-4 h-4" /></button>
                      <button type="button" onClick={() => handleDeleteContact(contact.id)} className="p-1 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded"><Trash2 className="w-4 h-4" /></button>
                    </div>
                    <UserIcon className="w-8 h-8 text-slate-400 mb-2" />
                    <h3 className="font-semibold text-slate-900 flex items-center gap-2">
                      {contact.full_name}
                      {contact.is_primary && <span className="text-[10px] uppercase bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">Principal</span>}
                    </h3>
                    <p className="text-sm text-slate-500">{contact.position || 'Poste non défini'}</p>
                    <div className="mt-3 text-sm space-y-1">
                      {contact.phone && <p>📞 {contact.phone}</p>}
                      {contact.email && <p>✉️ {contact.email}</p>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'documents' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <button 
                onClick={() => setShowDocForm(true)}
                className="inline-flex items-center gap-2 bg-slate-100 text-slate-700 px-4 py-2 rounded-md hover:bg-slate-200 transition-colors"
              >
                <Upload className="w-4 h-4" />
                <span>Uploader un document</span>
              </button>
            </div>
            
            {showDocForm && (
              <form onSubmit={handleDocSubmit} className="bg-slate-50 p-4 rounded-lg border border-slate-200 space-y-4">
                <h3 className="font-medium text-slate-900">Nouveau document</h3>
                <div className="grid grid-cols-1 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Type de document</label>
                    <select value={docType} onChange={e => setDocType(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500">
                      <option value="contrat">Contrat</option>
                      <option value="kbis">KBIS</option>
                      <option value="rib">RIB</option>
                      <option value="facture">Facture</option>
                      <option value="autre">Autre</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Fichier *</label>
                    <input type="file" required onChange={e => setDocFile(e.target.files?.[0] || null)} className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white" />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => { setShowDocForm(false); setDocFile(null); }} className="px-4 py-2 text-slate-600 hover:bg-slate-200 rounded-md transition-colors">Annuler</button>
                  <button type="submit" disabled={!docFile} className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 transition-colors disabled:opacity-50">Uploader</button>
                </div>
              </form>
            )}

            {!showDocForm && documents.length === 0 ? (
              <p className="text-slate-500 text-center py-8">Aucun document rattaché.</p>
            ) : !showDocForm && (
              <ul className="divide-y divide-slate-200 border border-slate-200 rounded-md">
                {documents.map(doc => (
                  <li key={doc.id} className="p-4 flex items-center justify-between hover:bg-slate-50">
                    <div className="flex items-center gap-3">
                      <FileText className="w-6 h-6 text-blue-500" />
                      <div>
                        <a href="#" onClick={(e) => handleOpenDocument(e, doc.document_url)} className="font-medium text-blue-600 hover:underline">
                          {doc.document_name}
                        </a>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-xs bg-slate-200 text-slate-700 px-2 py-0.5 rounded uppercase">{doc.document_type || 'autre'}</span>
                          <span className="text-xs text-slate-500">Ajouté le {new Date(doc.created_at || '').toLocaleDateString('fr-FR')}</span>
                        </div>
                      </div>
                    </div>
                    <button 
                      onClick={() => handleDeleteDocument(doc.id)}
                      className="p-2 text-red-500 hover:bg-red-50 rounded transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
