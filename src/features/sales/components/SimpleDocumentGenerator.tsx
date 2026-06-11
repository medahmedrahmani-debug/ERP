import React, { useState, useEffect } from 'react';
import { Plus, Trash2, Printer, RefreshCw, FileText } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { supabase } from '../../../lib/supabase';
import type { Company } from '../types';

type DocType = 'devis' | 'facture';

interface DocumentLine {
  id: string;
  designation: string;
  description: string;
  quantity: number;
  unit: string;
  unit_price_ht: number;
  discount_percent: number;
  tax_rate: number;
}

export const SimpleDocumentGenerator: React.FC = () => {
  const { profile } = useAuth();
  
  // Company Data
  const [companyData, setCompanyData] = useState<Company | null>(null);
  const [manualCompanyName, setManualCompanyName] = useState('');
  const [manualCompanyAddress, setManualCompanyAddress] = useState('');
  const [manualCompanyPhone, setManualCompanyPhone] = useState('');
  const [manualCompanyEmail, setManualCompanyEmail] = useState('');
  const [manualCompanyMF, setManualCompanyMF] = useState('');
  
  // Helper to generate doc number
  const generateDocNumber = (docType: DocType) => {
    const dateStr = new Date().toISOString().split('T')[0].replace(/-/g, '');
    const timeStr = new Date().toTimeString().split(' ')[0].replace(/:/g, '').substring(0, 4);
    return docType === 'devis' ? `DEV-TEMP-${dateStr}-${timeStr}` : `FAC-TEMP-${dateStr}-${timeStr}`;
  };

  // Document Info
  const [type, setType] = useState<DocType>('devis');
  const [docNumber, setDocNumber] = useState<string>(() => generateDocNumber('devis'));
  const [docDate, setDocDate] = useState(new Date().toISOString().split('T')[0]);
  const [validityDate, setValidityDate] = useState('');
  const [objectStr, setObjectStr] = useState('');
  const [notes, setNotes] = useState('');
  const [conditions, setConditions] = useState('');
  
  // Client Info
  const [clientName, setClientName] = useState('');
  const [clientAddress, setClientAddress] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientEmail, setClientEmail] = useState('');

  // Items
  const [items, setItems] = useState<DocumentLine[]>([
    { id: crypto.randomUUID(), designation: '', description: '', quantity: 1, unit: '', unit_price_ht: 0, discount_percent: 0, tax_rate: 19 }
  ]);

  // Derived values
  const isDevis = type === 'devis';

  const handleTypeChange = (newType: DocType) => {
    setType(newType);
    setDocNumber(generateDocNumber(newType));
  };

  useEffect(() => {
    if (!profile?.company_id) return;
    const fetchCompany = async () => {
      try {
        const { data, error } = await supabase
          .from('companies')
          .select('*')
          .eq('id', profile.company_id)
          .single();
        if (!error && data) {
          setCompanyData(data);
        }
      } catch (e) {
        console.error('Error fetching company:', e);
      }
    };
    fetchCompany();
  }, [profile?.company_id]);

  const handleAddItem = () => {
    setItems([
      ...items,
      { id: crypto.randomUUID(), designation: '', description: '', quantity: 1, unit: '', unit_price_ht: 0, discount_percent: 0, tax_rate: 19 }
    ]);
  };

  const handleRemoveItem = (id: string) => {
    setItems(items.filter(item => item.id !== id));
  };

  const handleUpdateItem = (id: string, field: keyof DocumentLine, value: string | number) => {
    setItems(items.map(item => item.id === id ? { ...item, [field]: value } : item));
  };

  const handleReset = () => {
    if (window.confirm('Voulez-vous réinitialiser tout le formulaire ?')) {
      setDocNumber(generateDocNumber(type));
      setDocDate(new Date().toISOString().split('T')[0]);
      setValidityDate('');
      setObjectStr('');
      setNotes('');
      setConditions('');
      setClientName('');
      setClientAddress('');
      setClientPhone('');
      setClientEmail('');
      setItems([{ id: crypto.randomUUID(), designation: '', description: '', quantity: 1, unit: '', unit_price_ht: 0, discount_percent: 0, tax_rate: 19 }]);
    }
  };

  const handlePrint = () => {
    // Validation minimale
    if (!clientName.trim()) {
      alert("Attention : Le nom du client est vide.");
    }
    if (items.length === 0) {
      alert("Ajoutez au moins une ligne au document.");
      return;
    }
    const invalidItem = items.find(i => !i.designation?.trim() || isNaN(i.quantity) || i.quantity <= 0 || isNaN(i.unit_price_ht) || i.unit_price_ht < 0);
    if (invalidItem) {
      alert("La désignation est obligatoire, la quantité doit être > 0 et le prix HT >= 0 pour toutes les lignes.");
      return;
    }

    window.print();
  };

  // Calculations
  const calculatedItems = items.map(item => {
    const qty = item.quantity || 0;
    const price = item.unit_price_ht || 0;
    const discount = item.discount_percent || 0;
    const taxRate = item.tax_rate || 0;

    const baseHT = qty * price;
    const itemDiscount = baseHT * (discount / 100);
    const netHT = baseHT - itemDiscount;
    const itemTax = netHT * (taxRate / 100);

    return { ...item, netHT, itemDiscount, itemTax, baseHT };
  });

  const totalHT = calculatedItems.reduce((sum, item) => sum + item.netHT, 0);
  const totalDiscount = calculatedItems.reduce((sum, item) => sum + item.itemDiscount, 0);
  const totalTax = calculatedItems.reduce((sum, item) => sum + item.itemTax, 0);

  const totalTTC = totalHT + totalTax;

  const hasDiscount = items.some(item => (item.discount_percent || 0) > 0);

  // Helper values for Company
  const finalCompanyName = companyData?.name || manualCompanyName || 'MA SOCIÉTÉ';
  const finalCompanyAddress = companyData?.address || manualCompanyAddress;
  const finalCompanyPhone = companyData?.phone || manualCompanyPhone;
  const finalCompanyEmail = companyData?.email || manualCompanyEmail;
  const finalCompanyMF = companyData?.matricule_fiscal || manualCompanyMF;

  return (
    <>
      <style>
        {`
          @media print {
            @page {
              size: A4;
              margin: 10mm;
            }
            body {
              background-color: white !important;
            }
            nav, header, sidebar, .print-hide {
              display: none !important;
            }
            .print-show {
              display: block !important;
              width: 100% !important;
              max-width: 100% !important;
              margin: 0 !important;
              padding: 0 !important;
              box-shadow: none !important;
            }
          }
        `}
      </style>
      <div className="flex flex-col lg:flex-row min-h-[calc(100vh-64px)] bg-slate-50 print-show">
        
        {/* ZONE GAUCHE : FORMULAIRE (40%) */}
        <div className="w-full lg:w-5/12 border-r border-gray-200 bg-gray-50 flex flex-col print-hide relative">
          
          {/* Header sticky du formulaire */}
          <div className="sticky top-0 z-10 bg-white/80 backdrop-blur-md border-b border-gray-200 p-6 shadow-sm">
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-gray-900 flex items-center">
                  <FileText className="w-5 h-5 mr-2 text-indigo-600" />
                  Générateur de documents
                </h2>
                <p className="text-xs text-gray-500 mt-1 max-w-xs">
                  Créez rapidement un document prêt à imprimer, sans sauvegarde en base.
                </p>
              </div>
              <div className="flex gap-2">
                <button onClick={handleReset} className="p-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors" title="Réinitialiser">
                  <RefreshCw className="w-5 h-5" />
                </button>
                <button onClick={handlePrint} className="flex items-center px-4 py-2 text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 shadow-sm transition-colors text-sm font-medium whitespace-nowrap">
                  <Printer className="w-4 h-4 mr-2" /> Imprimer / PDF
                </button>
              </div>
            </div>
          </div>

          {/* Corps du formulaire */}
          <div className="p-6 overflow-y-auto pb-32 space-y-8">
            
            {/* 1. Type & Infos Document */}
            <section className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
              <div className="flex items-center justify-between mb-5">
                <h3 className="text-sm font-bold text-gray-800 uppercase tracking-wider">1. Document</h3>
              </div>
              
              {/* Segmented Control Type */}
              <div className="flex p-1 bg-gray-100 rounded-lg mb-6">
                <button
                  type="button"
                  onClick={() => handleTypeChange('devis')}
                  className={`flex-1 py-2 text-sm font-medium rounded-md transition-all ${isDevis ? 'bg-white text-indigo-700 shadow-sm ring-1 ring-black/5' : 'text-gray-500 hover:text-gray-700'}`}
                >
                  Devis
                </button>
                <button
                  type="button"
                  onClick={() => handleTypeChange('facture')}
                  className={`flex-1 py-2 text-sm font-medium rounded-md transition-all ${!isDevis ? 'bg-white text-indigo-700 shadow-sm ring-1 ring-black/5' : 'text-gray-500 hover:text-gray-700'}`}
                >
                  Facture
                </button>
              </div>

              <div className="grid grid-cols-2 gap-5">
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-xs font-semibold text-gray-600 mb-1.5">Numéro</label>
                  <input type="text" value={docNumber} onChange={e => setDocNumber(e.target.value)} className="w-full text-sm bg-gray-50 border-gray-200 focus:bg-white rounded-lg transition-colors" />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-xs font-semibold text-gray-600 mb-1.5">Date</label>
                  <input type="date" value={docDate} onChange={e => setDocDate(e.target.value)} className="w-full text-sm bg-gray-50 border-gray-200 focus:bg-white rounded-lg transition-colors" />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-xs font-semibold text-gray-600 mb-1.5">{isDevis ? 'Validité' : 'Échéance'}</label>
                  <input type="date" value={validityDate} onChange={e => setValidityDate(e.target.value)} className="w-full text-sm bg-gray-50 border-gray-200 focus:bg-white rounded-lg transition-colors" />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-gray-600 mb-1.5">Objet / Référence</label>
                  <input type="text" value={objectStr} onChange={e => setObjectStr(e.target.value)} className="w-full text-sm bg-gray-50 border-gray-200 focus:bg-white rounded-lg transition-colors" placeholder="Ex: Construction Villa..." />
                </div>
              </div>
            </section>

            {/* Société Libre (fallback) */}
            {!companyData && (
              <section className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                <h3 className="text-sm font-bold text-gray-800 uppercase tracking-wider mb-5">Société</h3>
                <div className="grid grid-cols-2 gap-5">
                  <div className="col-span-2 sm:col-span-1">
                    <label className="block text-xs font-semibold text-gray-600 mb-1.5">Nom Société</label>
                    <input type="text" value={manualCompanyName} onChange={e => setManualCompanyName(e.target.value)} className="w-full text-sm bg-gray-50 border-gray-200 rounded-lg" />
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <label className="block text-xs font-semibold text-gray-600 mb-1.5">Matricule Fiscal</label>
                    <input type="text" value={manualCompanyMF} onChange={e => setManualCompanyMF(e.target.value)} className="w-full text-sm bg-gray-50 border-gray-200 rounded-lg" />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-gray-600 mb-1.5">Adresse</label>
                    <input type="text" value={manualCompanyAddress} onChange={e => setManualCompanyAddress(e.target.value)} className="w-full text-sm bg-gray-50 border-gray-200 rounded-lg" />
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <label className="block text-xs font-semibold text-gray-600 mb-1.5">Téléphone</label>
                    <input type="text" value={manualCompanyPhone} onChange={e => setManualCompanyPhone(e.target.value)} className="w-full text-sm bg-gray-50 border-gray-200 rounded-lg" />
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <label className="block text-xs font-semibold text-gray-600 mb-1.5">Email</label>
                    <input type="text" value={manualCompanyEmail} onChange={e => setManualCompanyEmail(e.target.value)} className="w-full text-sm bg-gray-50 border-gray-200 rounded-lg" />
                  </div>
                </div>
              </section>
            )}

            {/* 2. Client */}
            <section className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
              <h3 className="text-sm font-bold text-gray-800 uppercase tracking-wider mb-5">{companyData ? '2.' : '3.'} Client</h3>
              <div className="grid grid-cols-2 gap-5">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-gray-600 mb-1.5">Nom Client</label>
                  <input type="text" value={clientName} onChange={e => setClientName(e.target.value)} className="w-full text-sm bg-gray-50 border-gray-200 focus:bg-white rounded-lg transition-colors" placeholder="Nom complet ou raison sociale" />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-gray-600 mb-1.5">Adresse</label>
                  <input type="text" value={clientAddress} onChange={e => setClientAddress(e.target.value)} className="w-full text-sm bg-gray-50 border-gray-200 focus:bg-white rounded-lg transition-colors" />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-xs font-semibold text-gray-600 mb-1.5">Téléphone</label>
                  <input type="text" value={clientPhone} onChange={e => setClientPhone(e.target.value)} className="w-full text-sm bg-gray-50 border-gray-200 focus:bg-white rounded-lg transition-colors" />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-xs font-semibold text-gray-600 mb-1.5">Email</label>
                  <input type="email" value={clientEmail} onChange={e => setClientEmail(e.target.value)} className="w-full text-sm bg-gray-50 border-gray-200 focus:bg-white rounded-lg transition-colors" />
                </div>
              </div>
            </section>

            {/* 3. Lignes */}
            <section className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
              <h3 className="text-sm font-bold text-gray-800 uppercase tracking-wider mb-5">{companyData ? '3.' : '4.'} Lignes</h3>
              <div className="space-y-4">
                {items.map((item) => {
                  // Re-calc specific for mini-preview
                  const cQty = item.quantity || 0;
                  const cPrice = item.unit_price_ht || 0;
                  const cDisc = item.discount_percent || 0;
                  const cNetHT = (cQty * cPrice) * (1 - cDisc/100);

                  return (
                    <div key={item.id} className="relative group rounded-xl border border-gray-200 bg-white p-4 transition-all hover:border-indigo-300 hover:shadow-md">
                      <button onClick={() => handleRemoveItem(item.id)} className="absolute -top-3 -right-3 bg-red-100 text-red-600 hover:bg-red-600 hover:text-white rounded-full p-1.5 opacity-0 group-hover:opacity-100 transition-all shadow-sm">
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <div className="grid grid-cols-12 gap-x-4 gap-y-4">
                        <div className="col-span-12">
                          <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1">Désignation</label>
                          <input type="text" placeholder="Nom de l'article ou service" value={item.designation} onChange={e => handleUpdateItem(item.id, 'designation', e.target.value)} className="w-full text-sm border-0 border-b border-gray-200 focus:ring-0 focus:border-indigo-600 px-0 py-1 bg-transparent" />
                          <input type="text" placeholder="Description détaillée (optionnelle)" value={item.description} onChange={e => handleUpdateItem(item.id, 'description', e.target.value)} className="w-full text-xs text-gray-500 border-0 border-b border-dashed border-gray-200 focus:ring-0 focus:border-indigo-400 px-0 py-1 mt-1 bg-transparent" />
                        </div>
                        <div className="col-span-4 sm:col-span-2">
                          <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1">Qté</label>
                          <input type="number" min="0" step="0.01" value={item.quantity === 0 && Number.isNaN(item.quantity) ? '' : item.quantity} onChange={e => handleUpdateItem(item.id, 'quantity', parseFloat(e.target.value))} className="w-full text-sm border-gray-200 rounded-md py-1.5 bg-gray-50 focus:bg-white" />
                        </div>
                        <div className="col-span-4 sm:col-span-2">
                          <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1">Unité</label>
                          <input type="text" placeholder="u" value={item.unit} onChange={e => handleUpdateItem(item.id, 'unit', e.target.value)} className="w-full text-sm border-gray-200 rounded-md py-1.5 bg-gray-50 focus:bg-white" />
                        </div>
                        <div className="col-span-4 sm:col-span-3">
                          <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1">P.U HT</label>
                          <input type="number" min="0" step="0.001" value={item.unit_price_ht === 0 && Number.isNaN(item.unit_price_ht) ? '' : item.unit_price_ht} onChange={e => handleUpdateItem(item.id, 'unit_price_ht', parseFloat(e.target.value))} className="w-full text-sm border-gray-200 rounded-md py-1.5 bg-gray-50 focus:bg-white" />
                        </div>
                        <div className="col-span-6 sm:col-span-2">
                          <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1">Rem. %</label>
                          <input type="number" min="0" max="100" placeholder="0" value={item.discount_percent || ''} onChange={e => handleUpdateItem(item.id, 'discount_percent', parseFloat(e.target.value) || 0)} className="w-full text-sm border-gray-200 rounded-md py-1.5 bg-gray-50 focus:bg-white" />
                        </div>
                        <div className="col-span-6 sm:col-span-3">
                          <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1">TVA</label>
                          <select value={item.tax_rate} onChange={e => handleUpdateItem(item.id, 'tax_rate', parseFloat(e.target.value))} className="w-full text-sm border-gray-200 rounded-md py-1.5 bg-gray-50 focus:bg-white">
                            <option value={19}>19%</option>
                            <option value={13}>13%</option>
                            <option value={7}>7%</option>
                            <option value={0}>0%</option>
                          </select>
                        </div>
                        <div className="col-span-12 mt-2 pt-2 border-t border-dashed border-gray-100 flex justify-between items-center">
                          <span className="text-[10px] font-medium text-gray-400 uppercase">Total ligne HT</span>
                          <span className="text-sm font-bold text-gray-800">{cNetHT.toLocaleString('fr-FR', { minimumFractionDigits: 3 })}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              <button onClick={handleAddItem} className="mt-5 w-full py-3 flex justify-center items-center text-sm font-semibold text-indigo-600 bg-indigo-50 border-2 border-dashed border-indigo-200 rounded-xl hover:bg-indigo-100 hover:border-indigo-300 transition-colors">
                <Plus className="w-5 h-5 mr-1.5" /> Ajouter une ligne
              </button>
            </section>

            {/* 4. Notes */}
            <section className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
              <h3 className="text-sm font-bold text-gray-800 uppercase tracking-wider mb-5">{companyData ? '4.' : '5.'} Notes & Conditions</h3>
              <div className="grid grid-cols-2 gap-5">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-gray-600 mb-1.5">Notes commerciales</label>
                  <textarea rows={3} value={notes} onChange={e => setNotes(e.target.value)} className="w-full text-sm bg-gray-50 border-gray-200 focus:bg-white rounded-lg transition-colors" placeholder="Remarques à afficher..." />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-gray-600 mb-1.5">Conditions</label>
                  <textarea rows={3} value={conditions} onChange={e => setConditions(e.target.value)} className="w-full text-sm bg-gray-50 border-gray-200 focus:bg-white rounded-lg transition-colors" placeholder="Conditions de paiement..." />
                </div>
              </div>
            </section>
          </div>
        </div>

        {/* ZONE DROITE : APERÇU A4 (60%) */}
        <div className="w-full lg:w-7/12 bg-slate-200 flex justify-center p-4 sm:p-8 lg:p-10 lg:h-[calc(100vh-64px)] overflow-y-auto print-show relative">
          
          {/* Feuille A4 */}
          <div className="bg-white w-[210mm] min-h-[297mm] shadow-2xl rounded-sm p-[12mm] relative text-gray-900 print:w-[210mm] print:min-h-[297mm] print:shadow-none print:m-0 print:p-0 print:rounded-none">
            
            <div className="relative h-full flex flex-col">
              
              {/* Header Société & Document */}
              <div className="flex justify-between items-start border-b-[3px] border-gray-900 pb-6 mb-10">
                <div className="max-w-[55%]">
                  {companyData?.logo_url ? (
                    <img src={companyData.logo_url} alt={finalCompanyName} className="h-20 object-contain mb-4" />
                  ) : (
                    <h1 className="text-3xl font-black text-gray-900 uppercase tracking-widest mb-3">{finalCompanyName}</h1>
                  )}
                  <div className="text-xs text-gray-700 space-y-1 font-medium leading-relaxed">
                    {finalCompanyAddress && <p className="whitespace-pre-wrap">{finalCompanyAddress}</p>}
                    {(finalCompanyPhone || finalCompanyEmail) && (
                      <p>
                        {finalCompanyPhone && <span className="mr-3">Tél: {finalCompanyPhone}</span>}
                        {finalCompanyEmail && <span>Email: {finalCompanyEmail}</span>}
                      </p>
                    )}
                    {finalCompanyMF && <p>MF: {finalCompanyMF}</p>}
                  </div>
                </div>

                <div className="text-right flex flex-col items-end">
                  <h2 className="text-4xl font-black text-indigo-900 uppercase tracking-widest mb-3">
                    {isDevis ? 'DEVIS' : 'FACTURE'}
                  </h2>
                  <div className="bg-gray-50 px-4 py-2 rounded border border-gray-100 text-right w-full">
                    <p className="text-sm font-bold text-gray-900">N° {docNumber}</p>
                    <p className="text-xs text-gray-500 mt-1">Date : {docDate ? new Date(docDate).toLocaleDateString('fr-FR') : '-'}</p>
                    {validityDate && isDevis && (
                      <p className="text-xs text-gray-500 mt-0.5">Validité : {new Date(validityDate).toLocaleDateString('fr-FR')}</p>
                    )}
                    {validityDate && !isDevis && (
                      <p className="text-xs text-gray-500 font-bold mt-0.5">Échéance : {new Date(validityDate).toLocaleDateString('fr-FR')}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Bloc Objet & Client */}
              <div className="flex justify-between items-stretch mb-10">
                <div className="w-[50%] pr-6 flex flex-col justify-end">
                  {objectStr && (
                    <div className="bg-slate-50 p-3 border-l-4 border-indigo-200">
                      <h3 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Objet / Référence</h3>
                      <div className="text-sm text-gray-800 font-bold whitespace-pre-wrap">{objectStr}</div>
                    </div>
                  )}
                </div>

                <div className="w-[45%] bg-white border-2 border-gray-900 p-5 rounded-tr-xl rounded-bl-xl shadow-sm">
                  <h3 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-3">Facturé à</h3>
                  <div className="text-gray-900">
                    <p className="font-black text-lg mb-1">{clientName || 'Nom du client'}</p>
                    {clientAddress && <p className="text-sm leading-relaxed whitespace-pre-wrap text-gray-700">{clientAddress}</p>}
                    {(clientPhone || clientEmail) && (
                      <div className="mt-3 pt-3 border-t border-gray-100 text-xs text-gray-600 font-medium space-y-1">
                        {clientPhone && <p>Tél: {clientPhone}</p>}
                        {clientEmail && <p>Email: {clientEmail}</p>}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Table Lignes */}
              <div className="flex-1">
                <table className="w-full text-left text-sm mb-8">
                  <thead className="bg-gray-900 text-white">
                    <tr>
                      <th className="py-2.5 px-3 font-bold text-xs uppercase tracking-wider rounded-tl-md">Désignation</th>
                      <th className="py-2.5 px-3 font-bold text-xs uppercase tracking-wider text-center w-12">Qté</th>
                      <th className="py-2.5 px-3 font-bold text-xs uppercase tracking-wider text-center w-12">Unité</th>
                      <th className="py-2.5 px-3 font-bold text-xs uppercase tracking-wider text-right w-24">P.U HT</th>
                      {hasDiscount && <th className="py-2.5 px-3 font-bold text-xs uppercase tracking-wider text-right w-16">Rem.</th>}
                      <th className="py-2.5 px-3 font-bold text-xs uppercase tracking-wider text-right w-16">TVA</th>
                      <th className="py-2.5 px-3 font-bold text-xs uppercase tracking-wider text-right w-28 rounded-tr-md">Total HT</th>
                    </tr>
                  </thead>
                  <tbody className="border-b-2 border-gray-900">
                    {calculatedItems.map((item, idx) => (
                      <tr key={item.id} className={`${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'} border-b border-gray-100 page-break-inside-avoid`}>
                        <td className="py-3 px-3">
                          <p className="font-bold text-gray-900">{item.designation}</p>
                          {item.description && <p className="text-xs text-gray-600 mt-0.5 whitespace-pre-wrap leading-relaxed">{item.description}</p>}
                        </td>
                        <td className="py-3 px-3 text-center text-gray-800 font-medium">{item.quantity || 0}</td>
                        <td className="py-3 px-3 text-center text-gray-600">{item.unit || '-'}</td>
                        <td className="py-3 px-3 text-right text-gray-800 font-medium">{(item.unit_price_ht || 0).toLocaleString('fr-FR', { minimumFractionDigits: 3 })}</td>
                        {hasDiscount && <td className="py-3 px-3 text-right text-gray-600">{item.discount_percent > 0 ? `${item.discount_percent}%` : '-'}</td>}
                        <td className="py-3 px-3 text-right text-gray-600">{item.tax_rate}%</td>
                        <td className="py-3 px-3 text-right font-black text-gray-900">{item.netHT.toLocaleString('fr-FR', { minimumFractionDigits: 3 })}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Totaux & Conditions */}
              <div className="flex justify-between items-end mt-4 page-break-inside-avoid">
                <div className="w-[50%] pr-8 text-xs text-gray-700 space-y-4">
                  {notes && (
                    <div>
                      <span className="font-bold uppercase tracking-wide text-gray-900 block mb-1">Notes :</span>
                      <p className="whitespace-pre-wrap leading-relaxed border-l-2 border-gray-200 pl-3">{notes}</p>
                    </div>
                  )}
                  {conditions && (
                    <div>
                      <span className="font-bold uppercase tracking-wide text-gray-900 block mb-1">Conditions :</span>
                      <p className="whitespace-pre-wrap leading-relaxed border-l-2 border-gray-200 pl-3">{conditions}</p>
                    </div>
                  )}
                </div>

                <div className="w-[40%] min-w-[250px]">
                  <table className="w-full text-sm">
                    <tbody>
                      <tr>
                        <td className="py-2.5 px-3 text-gray-600 font-medium">Sous-total HT</td>
                        <td className="py-2.5 px-3 text-right font-bold text-gray-900">{(totalHT + totalDiscount).toLocaleString('fr-FR', { minimumFractionDigits: 3 })}</td>
                      </tr>
                      {totalDiscount > 0 && (
                        <tr>
                          <td className="py-2.5 px-3 text-gray-600 font-medium">Remise totale</td>
                          <td className="py-2.5 px-3 text-right font-bold text-red-600">- {totalDiscount.toLocaleString('fr-FR', { minimumFractionDigits: 3 })}</td>
                        </tr>
                      )}
                      <tr className="bg-gray-50 border-y border-gray-200">
                        <td className="py-2.5 px-3 text-gray-900 font-bold">Total Net HT</td>
                        <td className="py-2.5 px-3 text-right font-black text-gray-900">{totalHT.toLocaleString('fr-FR', { minimumFractionDigits: 3 })}</td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3 text-gray-600 font-medium">TVA</td>
                        <td className="py-2.5 px-3 text-right font-bold text-gray-900">{totalTax.toLocaleString('fr-FR', { minimumFractionDigits: 3 })}</td>
                      </tr>
                      <tr>
                        <td colSpan={2} className="pt-2"></td>
                      </tr>
                      <tr className="bg-indigo-50 border-2 border-indigo-900">
                        <td className="py-3 px-4 font-black text-indigo-900 text-lg uppercase tracking-wider">Total TTC</td>
                        <td className="py-3 px-4 text-right font-black text-indigo-900 text-xl whitespace-nowrap">
                          {totalTTC.toLocaleString('fr-FR', { minimumFractionDigits: 3 })} <span className="text-base">TND</span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Signatures */}
              <div className="mt-16 mb-4 flex justify-between px-10 page-break-inside-avoid">
                <div className="text-center w-48">
                  <p className="text-xs font-bold text-gray-800 uppercase border-b-2 border-gray-200 pb-2 mb-2">Pour le Client</p>
                  <p className="text-[10px] text-gray-500 italic">(Date, Signature et Cachet)</p>
                </div>
                <div className="text-center w-48">
                  <p className="text-xs font-bold text-gray-800 uppercase border-b-2 border-gray-200 pb-2 mb-2">Pour {finalCompanyName}</p>
                  <p className="text-[10px] text-gray-500 italic">(Signature et Cachet)</p>
                </div>
              </div>
              
            </div>
          </div>
        </div>
        
      </div>
    </>
  );
};
