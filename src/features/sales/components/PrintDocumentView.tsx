import React, { useEffect, useState } from 'react';
import { X, Printer } from 'lucide-react';
import { commercialDocumentService } from '../services/commercialDocumentService';
import type { CommercialDocument, CommercialDocumentItem, Company } from '../types';

interface PrintDocumentViewProps {
  document: CommercialDocument;
  items: CommercialDocumentItem[];
  onClose: () => void;
}

export const PrintDocumentView: React.FC<PrintDocumentViewProps> = ({ document: doc, items, onClose }) => {
  const [company, setCompany] = useState<Company | null>(null);

  useEffect(() => {
    const fetchCompany = async () => {
      try {
        const data = await commercialDocumentService.getCompanyConfig(doc.company_id);
        setCompany(data);
      } catch (error) {
        console.error('Error fetching company:', error);
      }
    };
    fetchCompany();
  }, [doc.company_id]);

  const handlePrint = () => {
    window.print();
  };

  const getWatermark = () => {
    if (doc.document_status === 'brouillon') return 'BROUILLON';
    if (doc.document_status === 'annule' || doc.document_status === 'annulee') return 'ANNULÉ';
    if (doc.document_status === 'refuse') return 'REFUSÉ';
    return null;
  };

  const watermarkText = getWatermark();

  let displayNotes = doc.notes || '';
  let freeObject = '';

  if (displayNotes.startsWith('Objet du devis : ')) {
    const parts = displayNotes.split('\n\nNotes : ');
    freeObject = parts[0].replace('Objet du devis : ', '').trim();
    if (parts[1]) {
      displayNotes = parts[1].trim();
    } else {
      displayNotes = '';
    }
  }

  return (
    <div className="fixed inset-0 z-[100] bg-gray-50 overflow-y-auto print:bg-white print:p-0">
      {/* Barre d'outils (cachée à l'impression) */}
      <div className="bg-white border-b shadow-sm sticky top-0 z-10 print:hidden">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-4 flex justify-between items-center">
          <h2 className="text-lg font-bold text-gray-900">Aperçu avant impression</h2>
          <div className="flex gap-4">
            <button
              onClick={onClose}
              className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 flex items-center"
            >
              <X className="w-4 h-4 mr-2" /> Fermer
            </button>
            <button
              onClick={handlePrint}
              className="px-4 py-2 text-white bg-indigo-600 rounded-md hover:bg-indigo-700 flex items-center"
            >
              <Printer className="w-4 h-4 mr-2" /> Imprimer
            </button>
          </div>
        </div>
      </div>

      {/* Conteneur A4 */}
      <div className="max-w-[210mm] min-h-[297mm] mx-auto bg-white shadow-xl my-8 p-[15mm] relative print:shadow-none print:my-0 print:mx-0 print:p-0">
        
        {/* Watermark absolu */}
        {watermarkText && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-0 overflow-hidden">
            <div className="text-[120px] font-black text-red-500 opacity-10 transform -rotate-45 whitespace-nowrap">
              {watermarkText}
            </div>
          </div>
        )}

        <div className="relative z-10">
          {/* Header Société */}
          <div className="flex justify-between items-start border-b-2 border-gray-900 pb-6 mb-8">
            <div className="max-w-[50%]">
              {company?.logo_url ? (
                <img src={company.logo_url} alt={company.name} className="h-16 object-contain mb-4" />
              ) : (
                <h1 className="text-2xl font-black text-gray-900 uppercase tracking-wider mb-4">{company?.name || 'SOCIÉTÉ'}</h1>
              )}
              {company && (
                <div className="text-sm text-gray-600 space-y-1">
                  {company.address && <p>{company.address}</p>}
                  {(company.phone || company.email) && (
                    <p>
                      {company.phone && `Tél: ${company.phone} `}
                      {company.email && `| Email: ${company.email}`}
                    </p>
                  )}
                  {company.matricule_fiscal && <p>MF: {company.matricule_fiscal}</p>}
                </div>
              )}
            </div>

            {/* Type Document & Numéro */}
            <div className="text-right">
              <h2 className="text-3xl font-black text-gray-900 uppercase tracking-tight">
                {doc.document_type === 'devis_client' ? 'DEVIS' : 'FACTURE'}
              </h2>
              <p className="text-lg font-bold text-gray-700 mt-2">N° {doc.document_number}</p>
              <p className="text-sm text-gray-500 mt-1">Date : {new Date(doc.document_date).toLocaleDateString('fr-FR')}</p>
              {doc.valid_until && doc.document_type === 'devis_client' && (
                <p className="text-sm text-gray-500">Valable jusqu'au : {new Date(doc.valid_until).toLocaleDateString('fr-FR')}</p>
              )}
              {doc.due_date && doc.document_type === 'facture_client' && (
                <p className="text-sm text-gray-500 font-medium">Échéance : {new Date(doc.due_date).toLocaleDateString('fr-FR')}</p>
              )}
            </div>
          </div>

          {/* Bloc Client & Projet */}
          <div className="flex justify-between mb-8">
            {/* Projet / Objet */}
            <div className="w-1/2 pr-4">
              {doc.project && (
                <div className="mb-4">
                  <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Référence Projet</h3>
                  <div className="text-sm text-gray-800">
                    <p className="font-bold">{doc.project.name}</p>
                    {doc.phase && <p className="text-gray-600">Phase: {doc.phase.name}</p>}
                  </div>
                </div>
              )}
              {freeObject && (
                <div>
                  <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Objet</h3>
                  <div className="text-sm text-gray-800 font-bold whitespace-pre-wrap">{freeObject}</div>
                </div>
              )}
            </div>

            {/* Client (Aligné à droite structurellement classique des factures) */}
            <div className="w-1/2 pl-8 border-l-2 border-indigo-100">
              <h3 className="text-xs font-bold text-indigo-400 uppercase tracking-wider mb-2">Client facturé</h3>
              <div className="text-gray-900">
                <p className="font-bold text-lg">{doc.client?.name}</p>
                {doc.client?.address && <p className="text-sm mt-1 whitespace-pre-wrap">{doc.client.address}</p>}
                {(doc.client?.phone || doc.client?.email) && (
                  <p className="text-sm mt-2 text-gray-600">
                    {doc.client.phone && <span>{doc.client.phone}<br/></span>}
                    {doc.client.email}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Table Lignes */}
          <table className="w-full text-left text-sm mb-8">
            <thead className="border-y-2 border-gray-900 bg-gray-50">
              <tr>
                <th className="py-3 px-2 font-bold text-gray-800">Désignation</th>
                <th className="py-3 px-2 font-bold text-gray-800 text-center w-16">Qté</th>
                <th className="py-3 px-2 font-bold text-gray-800 text-center w-16">Unité</th>
                <th className="py-3 px-2 font-bold text-gray-800 text-right w-28">P.U HT</th>
                <th className="py-3 px-2 font-bold text-gray-800 text-right w-20">Remise</th>
                <th className="py-3 px-2 font-bold text-gray-800 text-right w-16">TVA</th>
                <th className="py-3 px-2 font-bold text-gray-800 text-right w-32">Total HT</th>
              </tr>
            </thead>
            <tbody className="border-b border-gray-200">
              {items.map((item, idx) => (
                <tr key={item.id || idx} className="border-b border-gray-100 last:border-none">
                  <td className="py-3 px-2">
                    <p className="font-medium text-gray-900">{item.designation}</p>
                    {item.description && <p className="text-xs text-gray-500 mt-1 whitespace-pre-wrap">{item.description}</p>}
                  </td>
                  <td className="py-3 px-2 text-center text-gray-700">{item.quantity}</td>
                  <td className="py-3 px-2 text-center text-gray-700">{item.unit || '-'}</td>
                  <td className="py-3 px-2 text-right text-gray-700">{item.unit_price_ht.toLocaleString('fr-FR')}</td>
                  <td className="py-3 px-2 text-right text-gray-700">{item.discount_percent > 0 ? `${item.discount_percent}%` : '-'}</td>
                  <td className="py-3 px-2 text-right text-gray-700">{item.tax_rate}%</td>
                  <td className="py-3 px-2 text-right font-medium text-gray-900">{item.total_ht.toLocaleString('fr-FR', { minimumFractionDigits: 3 })}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Totaux & Conditions */}
          <div className="flex justify-between items-start mt-8 page-break-inside-avoid">
            {/* Notes / Conditions */}
            <div className="w-1/2 pr-8 text-xs text-gray-600">
              {displayNotes && (
                <div className="mb-4">
                  <span className="font-bold uppercase text-gray-800 block mb-1">Notes :</span>
                  <p className="whitespace-pre-wrap">{displayNotes}</p>
                </div>
              )}
              {doc.conditions && (
                <div>
                  <span className="font-bold uppercase text-gray-800 block mb-1">Conditions :</span>
                  <p className="whitespace-pre-wrap">{doc.conditions}</p>
                </div>
              )}
            </div>

            {/* Totaux */}
            <div className="w-1/3">
              <table className="w-full text-sm">
                <tbody>
                  <tr>
                    <td className="py-2 text-gray-600">Sous-total HT</td>
                    <td className="py-2 text-right font-medium text-gray-900">{doc.subtotal_ht.toLocaleString('fr-FR', { minimumFractionDigits: 3 })}</td>
                  </tr>
                  <tr>
                    <td className="py-2 text-gray-600 border-b border-gray-200">TVA</td>
                    <td className="py-2 text-right font-medium text-gray-900 border-b border-gray-200">{doc.tax_amount.toLocaleString('fr-FR', { minimumFractionDigits: 3 })}</td>
                  </tr>
                  <tr>
                    <td className="py-3 font-bold text-gray-900 text-lg uppercase">Total TTC</td>
                    <td className="py-3 text-right font-black text-indigo-700 text-lg">
                      {doc.total_ttc.toLocaleString('fr-FR', { minimumFractionDigits: 3 })} TND
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Signatures */}
          <div className="mt-16 flex justify-between px-8">
            <div className="text-center">
              <p className="text-xs font-bold text-gray-500 uppercase">Pour le Client</p>
              <p className="text-[10px] text-gray-400 mt-1">(Date, Signature et Cachet)</p>
            </div>
            <div className="text-center">
              <p className="text-xs font-bold text-gray-500 uppercase">Pour {company?.name || 'l\'Entreprise'}</p>
              <p className="text-[10px] text-gray-400 mt-1">(Signature et Cachet)</p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="absolute bottom-[15mm] left-[15mm] right-[15mm] text-center border-t border-gray-200 pt-4">
          <p className="text-[10px] text-gray-400">
            {company?.pdf_footer || 'Document généré par l\'ERP BTP Antigravity'}
          </p>
        </div>
      </div>
    </div>
  );
};
