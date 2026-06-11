import React, { useState, useEffect } from 'react';
import { X, Printer, ArrowRight, CheckCircle, XCircle } from 'lucide-react';
import { commercialDocumentService } from '../services/commercialDocumentService';
import type { CommercialDocument, CommercialDocumentItem } from '../types';
import { PrintDocumentView } from './PrintDocumentView';

interface DocumentDetailModalProps {
  document: CommercialDocument;
  onClose: () => void;
  onUpdate: () => void;
}

export const DocumentDetailModal: React.FC<DocumentDetailModalProps> = ({ document: initialDocument, onClose, onUpdate }) => {
  const [doc, setDoc] = useState(initialDocument);
  const [items, setItems] = useState<CommercialDocumentItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);

  useEffect(() => {
    const loadItems = async () => {
      try {
        const data = await commercialDocumentService.getDocumentItems(doc.id);
        setItems(data);
      } catch (error) {
        console.error('Error loading items:', error);
      }
    };
    
    loadItems();
  }, [doc.id]);


  const handleStatusChange = async (newStatus: string) => {
    try {
      setLoading(true);
      await commercialDocumentService.updateStatus(doc.id, newStatus as import('../types').DevisStatus | import('../types').FactureStatus);
      setDoc({ ...doc, document_status: newStatus });
      onUpdate();
    } catch (error) {
      console.error('Error updating status:', error);
      alert('Erreur lors de la mise à jour du statut');
    } finally {
      setLoading(false);
    }
  };

  const handleConvertToFacture = async () => {
    if (!window.confirm("Voulez-vous générer une facture à partir de ce devis ?")) return;
    try {
      setLoading(true);
      const today = new Date().toISOString().split('T')[0];
      await commercialDocumentService.convertToFacture(doc, items, today);
      onUpdate();
      onClose();
    } catch (error) {
      console.error('Error converting document:', error);
      alert('Erreur lors de la conversion');
    } finally {
      setLoading(false);
    }
  };

  if (isPrinting) {
    return (
      <PrintDocumentView 
        document={doc} 
        items={items} 
        onClose={() => setIsPrinting(false)} 
      />
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black bg-opacity-50">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-5xl max-h-[90vh] flex flex-col">
        <div className="flex justify-between items-center p-6 border-b">
          <div className="flex items-center space-x-4">
            <h2 className="text-xl font-bold text-gray-900">
              {doc.document_type === 'devis_client' ? 'Devis' : 'Facture'} N° {doc.document_number}
            </h2>
            <span className="px-3 py-1 bg-gray-100 text-gray-800 rounded-full text-sm font-medium">
              {doc.document_status.replace(/_/g, ' ')}
            </span>
          </div>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700">
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8">
            {/* Client Info */}
            <div>
              <h3 className="text-lg font-medium text-gray-900 mb-4">Informations Client</h3>
              <div className="bg-gray-50 p-4 rounded-lg">
                <p className="font-medium text-gray-900">{doc.client?.name}</p>
                {doc.project && (
                  <div className="mt-2 text-sm text-gray-600">
                    <span className="font-medium">Projet :</span> {doc.project.name}
                    {doc.phase && <span> - {doc.phase.name}</span>}
                  </div>
                )}
              </div>
            </div>

            {/* Document Info */}
            <div>
              <h3 className="text-lg font-medium text-gray-900 mb-4">Détails Document</h3>
              <div className="bg-gray-50 p-4 rounded-lg space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-500">Date de création :</span>
                  <span className="font-medium">{new Date(doc.document_date).toLocaleDateString()}</span>
                </div>
                {doc.valid_until && (
                  <div className="flex justify-between">
                    <span className="text-gray-500">Validité :</span>
                    <span className="font-medium">{new Date(doc.valid_until).toLocaleDateString()}</span>
                  </div>
                )}
                {doc.due_date && (
                  <div className="flex justify-between">
                    <span className="text-gray-500">Échéance :</span>
                    <span className="font-medium">{new Date(doc.due_date).toLocaleDateString()}</span>
                  </div>
                )}
                {doc.source_document_id && (
                  <div className="flex justify-between mt-2 pt-2 border-t border-gray-200">
                    <span className="text-indigo-600">Document source :</span>
                    <span className="font-medium text-indigo-600">Devis d'origine lié</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Items Table */}
          <h3 className="text-lg font-medium text-gray-900 mb-4">Lignes</h3>
          <div className="border rounded-lg overflow-hidden mb-8">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Désignation</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Qté</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Unité</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">P.U HT</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Remise</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">TVA</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Total HT</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-3">
                      <div className="text-sm font-medium text-gray-900">{item.designation}</div>
                      {item.description && <div className="text-xs text-gray-500">{item.description}</div>}
                    </td>
                    <td className="px-4 py-3 text-right text-sm text-gray-500">{item.quantity}</td>
                    <td className="px-4 py-3 text-sm text-gray-500">{item.unit}</td>
                    <td className="px-4 py-3 text-right text-sm text-gray-500">{item.unit_price_ht.toLocaleString()}</td>
                    <td className="px-4 py-3 text-right text-sm text-gray-500">{item.discount_percent > 0 ? `${item.discount_percent}%` : '-'}</td>
                    <td className="px-4 py-3 text-right text-sm text-gray-500">{item.tax_rate}%</td>
                    <td className="px-4 py-3 text-right text-sm font-medium text-gray-900">{item.total_ht.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals */}
          <div className="flex justify-end mb-8">
            <div className="w-64 bg-gray-50 p-4 rounded-lg">
              <div className="flex justify-between text-sm mb-2">
                <span className="text-gray-500">Sous-total HT</span>
                <span className="font-medium text-gray-900">{doc.subtotal_ht.toLocaleString('fr-FR', { minimumFractionDigits: 3 })}</span>
              </div>
              <div className="flex justify-between text-sm mb-2">
                <span className="text-gray-500">TVA totale</span>
                <span className="font-medium text-gray-900">{doc.tax_amount.toLocaleString('fr-FR', { minimumFractionDigits: 3 })}</span>
              </div>
              <div className="flex justify-between text-base font-bold border-t border-gray-200 pt-2 mt-2">
                <span className="text-gray-900">Total TTC</span>
                <span className="text-indigo-600">{doc.total_ttc.toLocaleString('fr-FR', { minimumFractionDigits: 3 })} TND</span>
              </div>
            </div>
          </div>

          <div className="bg-yellow-50 p-4 rounded-lg text-sm text-yellow-800">
            <p className="font-medium">Information financière :</p>
            <p>Ce document est un {doc.document_type === 'devis_client' ? 'Devis' : 'Facture'}. Aucun paiement n'est géré ici.</p>
            {doc.document_type === 'facture_client' && (
              <p className="mt-1 font-bold">Paiement : À traiter dans Module Paiements</p>
            )}
          </div>
        </div>

        {/* Actions Footer */}
        <div className="border-t p-6 bg-gray-50 flex justify-between items-center rounded-b-lg">
          <div className="flex space-x-3">
            <button
              onClick={() => setIsPrinting(true)}
              className="flex items-center px-4 py-2 bg-white border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50"
            >
              <Printer className="w-4 h-4 mr-2" /> Imprimer / PDF
            </button>
          </div>
          
          <div className="flex space-x-3">
            {doc.document_type === 'devis_client' && doc.document_status === 'brouillon' && (
              <button
                onClick={() => handleStatusChange('envoye')}
                disabled={loading}
                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
              >
                Marquer Envoyé
              </button>
            )}
            {doc.document_type === 'devis_client' && doc.document_status === 'envoye' && (
              <>
                <button
                  onClick={() => handleStatusChange('refuse')}
                  disabled={loading}
                  className="flex items-center px-4 py-2 bg-red-100 text-red-700 rounded-md hover:bg-red-200 disabled:opacity-50"
                >
                  <XCircle className="w-4 h-4 mr-2" /> Refusé
                </button>
                <button
                  onClick={() => handleStatusChange('accepte')}
                  disabled={loading}
                  className="flex items-center px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 disabled:opacity-50"
                >
                  <CheckCircle className="w-4 h-4 mr-2" /> Accepté
                </button>
              </>
            )}
            {doc.document_type === 'devis_client' && doc.document_status === 'accepte' && (
              <button
                onClick={handleConvertToFacture}
                disabled={loading}
                className="flex items-center px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 disabled:opacity-50"
              >
                <ArrowRight className="w-4 h-4 mr-2" /> Convertir en Facture
              </button>
            )}

            {doc.document_type === 'facture_client' && doc.document_status === 'brouillon' && (
              <button
                onClick={() => handleStatusChange('acceptee')}
                disabled={loading}
                className="px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 disabled:opacity-50"
              >
                Valider Facture
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
