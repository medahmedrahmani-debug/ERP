import React, { useState, useEffect, useMemo } from 'react';
import { Plus, Search, Filter, FileText, FileCheck, FileOutput, FileX, Download, Eye } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { commercialDocumentService } from '../services/commercialDocumentService';
import type { CommercialDocument, DocumentType } from '../types';
import { DocumentDetailModal } from './DocumentDetailModal';
import { DocumentFormPage } from './DocumentFormPage';

export const CommercialDocumentsTab: React.FC = () => {
  const { session } = useAuth();
  const companyId = session?.user.user_metadata.company_id;

  const [documents, setDocuments] = useState<CommercialDocument[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Tabs & Filters
  const [activeTab, setActiveTab] = useState<'all' | 'devis_client' | 'facture_client'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  
  // Modals
  const [selectedDocument, setSelectedDocument] = useState<CommercialDocument | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formType, setFormType] = useState<DocumentType>('devis_client');

  const loadData = async () => {
    if (!companyId) return;
    try {
      setLoading(true);
      const data = await commercialDocumentService.getDocuments(companyId);
      setDocuments(data);
    } catch (error) {
      console.error('Error loading documents:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId]);

  // Filtering Logic
  const filteredDocuments = useMemo(() => {
    return documents.filter(doc => {
      // Tab filter
      if (activeTab !== 'all' && doc.document_type !== activeTab) return false;
      
      // Status filter
      if (statusFilter && doc.document_status !== statusFilter) return false;
      
      // Search term
      if (searchTerm) {
        const term = searchTerm.toLowerCase();
        if (!doc.document_number.toLowerCase().includes(term) && 
            !doc.client?.name.toLowerCase().includes(term) &&
            !doc.project?.name.toLowerCase().includes(term)) {
          return false;
        }
      }
      return true;
    });
  }, [documents, activeTab, statusFilter, searchTerm]);

  // KPIs
  const hasActiveFilters = Boolean(searchTerm || statusFilter || activeTab !== 'all');
  const kpiData = hasActiveFilters ? filteredDocuments : documents;

  const kpiStats = useMemo(() => {
    return {
      devisEnAttente: kpiData.filter(d => d.document_type === 'devis_client' && (d.document_status === 'brouillon' || d.document_status === 'envoye')).length,
      devisAcceptes: kpiData.filter(d => d.document_type === 'devis_client' && (d.document_status === 'accepte' || d.document_status === 'converti_en_facture')).length,
      facturesEmises: kpiData.filter(d => d.document_type === 'facture_client' && d.document_status !== 'brouillon' && d.document_status !== 'annulee').length,
      facturesATraiter: kpiData.filter(d => d.document_type === 'facture_client' && d.payment_status !== 'paid' && d.document_status !== 'brouillon' && d.document_status !== 'annulee').length,
      montantFacture: kpiData.filter(d => d.document_type === 'facture_client' && d.document_status !== 'annulee').reduce((sum, d) => sum + d.total_ttc, 0),
    };
  }, [kpiData]);

  const handleExportCSV = () => {
    const headers = [
      'N° document', 'Type', 'Date', 'Client', 'Projet', 'Phase', 
      'Montant HT', 'TVA', 'Total TTC', 'Statut document', 
      'Paiement', 'Créé par', 'Date création'
    ];

    const rows = filteredDocuments.map(doc => [
      doc.document_number,
      doc.document_type === 'devis_client' ? 'Devis' : 'Facture',
      new Date(doc.document_date).toLocaleDateString(),
      doc.client?.name || '',
      doc.project?.name || '',
      doc.phase?.name || '',
      doc.subtotal_ht.toString(),
      doc.tax_amount.toString(),
      doc.total_ttc.toString(),
      doc.document_status,
      'À traiter dans Module Paiements',
      doc.creator?.full_name || '',
      new Date(doc.created_at).toLocaleDateString()
    ]);

    const csvContent = [
      headers.join(';'),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(';'))
    ].join('\n');

    const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `documents_commerciaux_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const getStatusColor = (status: string) => {
    switch(status) {
      case 'accepte':
      case 'acceptee':
      case 'converti_en_facture':
        return 'bg-green-100 text-green-800';
      case 'brouillon':
        return 'bg-gray-100 text-gray-800';
      case 'envoye':
      case 'en_attente':
        return 'bg-blue-100 text-blue-800';
      case 'en_retard':
      case 'refuse':
      case 'expire':
      case 'annule':
      case 'annulee':
        return 'bg-red-100 text-red-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  if (isFormOpen) {
    return (
      <DocumentFormPage 
        type={formType}
        onClose={() => setIsFormOpen(false)}
        onSaved={() => {
          setIsFormOpen(false);
          loadData();
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Indicator */}
      {hasActiveFilters ? (
        <div className="flex items-center justify-between bg-blue-50 text-blue-800 px-4 py-2 rounded-lg border border-blue-200">
          <div className="text-sm font-medium">📊 Vue filtrée</div>
          <button 
            onClick={() => {
              setSearchTerm('');
              setStatusFilter('');
              setActiveTab('all');
            }}
            className="text-sm text-blue-600 hover:text-blue-800 underline"
          >
            Réinitialiser les filtres
          </button>
        </div>
      ) : (
        <div className="flex items-center bg-gray-50 text-gray-600 px-4 py-2 rounded-lg border border-gray-200">
          <div className="text-sm font-medium">🌍 Vue globale</div>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        <div className="bg-white rounded-lg shadow p-4 border-l-4 border-yellow-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Devis en attente</p>
              <p className="text-2xl font-bold text-gray-900">{kpiStats.devisEnAttente}</p>
            </div>
            <FileText className="w-8 h-8 text-yellow-500 opacity-20" />
          </div>
        </div>
        <div className="bg-white rounded-lg shadow p-4 border-l-4 border-green-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Devis acceptés</p>
              <p className="text-2xl font-bold text-gray-900">{kpiStats.devisAcceptes}</p>
            </div>
            <FileCheck className="w-8 h-8 text-green-500 opacity-20" />
          </div>
        </div>
        <div className="bg-white rounded-lg shadow p-4 border-l-4 border-blue-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Factures émises</p>
              <p className="text-2xl font-bold text-gray-900">{kpiStats.facturesEmises}</p>
            </div>
            <FileOutput className="w-8 h-8 text-blue-500 opacity-20" />
          </div>
        </div>
        <div className="bg-white rounded-lg shadow p-4 border-l-4 border-orange-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">À traiter (Paiements)</p>
              <p className="text-2xl font-bold text-gray-900">{kpiStats.facturesATraiter}</p>
            </div>
            <FileX className="w-8 h-8 text-orange-500 opacity-20" />
          </div>
        </div>
        <div className="bg-white rounded-lg shadow p-4 border-l-4 border-indigo-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Montant facturé</p>
              <p className="text-2xl font-bold text-gray-900">{kpiStats.montantFacture.toLocaleString('fr-FR')} TND</p>
            </div>
            <span className="text-2xl font-bold text-indigo-500 opacity-20">TND</span>
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row justify-between gap-4">
        <div className="flex gap-2">
          <button
            onClick={() => setActiveTab('all')}
            className={`px-4 py-2 text-sm font-medium rounded-lg ${
              activeTab === 'all'
                ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
            }`}
          >
            Tous les documents
          </button>
          <button
            onClick={() => setActiveTab('devis_client')}
            className={`px-4 py-2 text-sm font-medium rounded-lg ${
              activeTab === 'devis_client'
                ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
            }`}
          >
            Devis
          </button>
          <button
            onClick={() => setActiveTab('facture_client')}
            className={`px-4 py-2 text-sm font-medium rounded-lg ${
              activeTab === 'facture_client'
                ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
            }`}
          >
            Factures
          </button>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handleExportCSV}
            className="flex items-center px-4 py-2 bg-white text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50"
          >
            <Download className="w-4 h-4 mr-2" />
            Export Excel
          </button>
          <button
            onClick={() => { setFormType('devis_client'); setIsFormOpen(true); }}
            className="flex items-center px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
          >
            <Plus className="w-4 h-4 mr-2" />
            Nouveau Devis
          </button>
          <button
            onClick={() => { setFormType('facture_client'); setIsFormOpen(true); }}
            className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            <Plus className="w-4 h-4 mr-2" />
            Nouvelle Facture
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-lg shadow border border-gray-200 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
          <input
            type="text"
            placeholder="Rechercher (N°, Client, Projet)..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10 w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
          />
        </div>
        <div className="relative">
          <Filter className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="pl-10 w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
          >
            <option value="">Tous les statuts</option>
            <optgroup label="Devis">
              <option value="brouillon">Brouillon</option>
              <option value="envoye">Envoyé</option>
              <option value="accepte">Accepté</option>
              <option value="refuse">Refusé</option>
              <option value="converti_en_facture">Converti en facture</option>
            </optgroup>
            <optgroup label="Factures">
              <option value="en_attente">En attente</option>
              <option value="acceptee">Acceptée</option>
              <option value="en_retard">En retard</option>
              <option value="annulee">Annulée</option>
            </optgroup>
          </select>
        </div>
      </div>

      {/* List */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Document</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Type</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Client / Projet</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date / Échéance</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Montant TTC</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Statut</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-6 py-4 text-center">
                    <div className="flex justify-center items-center">
                      <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-indigo-600"></div>
                      <span className="ml-2 text-gray-500">Chargement...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredDocuments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-4 text-center text-gray-500">
                    Aucun document trouvé
                  </td>
                </tr>
              ) : (
                filteredDocuments.map((doc) => (
                  <tr key={doc.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="font-medium text-gray-900">{doc.document_number}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                        doc.document_type === 'devis_client' ? 'bg-purple-100 text-purple-800' : 'bg-indigo-100 text-indigo-800'
                      }`}>
                        {doc.document_type === 'devis_client' ? 'Devis' : 'Facture'}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm font-medium text-gray-900">{doc.client?.name}</div>
                      {doc.project && (
                        <div className="text-sm text-gray-500">{doc.project.name}</div>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900">{new Date(doc.document_date).toLocaleDateString()}</div>
                      {(doc.valid_until || doc.due_date) && (
                        <div className="text-xs text-gray-500">
                          Éch. {new Date((doc.valid_until || doc.due_date) as string).toLocaleDateString()}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-gray-900">{doc.total_ttc.toLocaleString('fr-FR')} TND</div>
                      <div className="text-xs text-gray-500">HT: {doc.subtotal_ht.toLocaleString('fr-FR')}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusColor(doc.document_status)}`}>
                        {doc.document_status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <button 
                        onClick={() => setSelectedDocument(doc)}
                        className="text-indigo-600 hover:text-indigo-900 bg-indigo-50 p-2 rounded-full"
                        title="Voir détail"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selectedDocument && (
        <DocumentDetailModal
          document={selectedDocument}
          onClose={() => setSelectedDocument(null)}
          onUpdate={loadData}
        />
      )}
    </div>
  );
};
