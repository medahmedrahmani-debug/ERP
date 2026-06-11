import { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { purchaseService } from '../services/purchaseService';
import type { PurchaseOrder, PurchaseReceptionItem, GeneratedExpense } from '../types';

interface Props {
  companyId: string;
  order: PurchaseOrder;
  onClose: () => void;
  onSave: () => void;
}

export const PurchaseReceptionModal = ({ companyId, order, onClose, onSave }: Props) => {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generatedExpense, setGeneratedExpense] = useState<GeneratedExpense | null>(null);

  const [formData, setFormData] = useState({
    reception_date: new Date().toISOString().split('T')[0],
    notes: '',
    status: 'recu_totalement' as 'recu_partiellement' | 'recu_totalement'
  });

  const [items, setItems] = useState<Partial<PurchaseReceptionItem>[]>([]);

  // Initialize items from the purchase order
  useEffect(() => {
    if (order.items && order.items.length > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setItems(order.items.map(item => ({
        item_name: item.designation,
        quantity_received: item.quantity,
        unit: item.unit || 'u',
        unit_price: item.unit_price_ht,
        total_amount: item.quantity * item.unit_price_ht,
        creates_expense: true
      })));
    }
  }, [order]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (!order.project_id) {
      setError("Erreur : le bon de commande n'est pas rattaché à un projet.");
      return;
    }

    try {
      setLoading(true);
      setError(null);
      
      const receptionItems = items.map(i => ({
        ...i,
        total_amount: (i.quantity_received || 0) * (i.unit_price || 0)
      }));

      // Create reception with items
      const newReception = await purchaseService.createReception({
        company_id: companyId,
        purchase_request_id: order.source_purchase_request_id,
        bon_commande_id: order.id,
        project_id: order.project_id,
        phase_id: order.phase_id,
        received_by: profile.id,
        reception_date: formData.reception_date,
        notes: formData.notes
      }, receptionItems);

      // Confirm reception to trigger DB expense creation
      await purchaseService.confirmReception(newReception.id, formData.status === 'recu_totalement', order.id);

      // Check for generated expense
      const expense = await purchaseService.getGeneratedExpense(newReception.id);
      if (expense) {
        setGeneratedExpense(expense);
      } else {
        onSave(); // Close immediately if no expense generated (or waiting)
      }
    } catch (err: unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError(String(err));
      }
      setLoading(false);
    }
  };

  const updateItem = (index: number, field: keyof PurchaseReceptionItem, value: string | number) => {
    const newItems = [...items];
    newItems[index] = { ...newItems[index], [field]: value };
    setItems(newItems);
  };

  if (generatedExpense) {
    return (
      <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden flex flex-col p-6 text-center">
          <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h2 className="text-xl font-bold text-slate-800 mb-2">Réception confirmée</h2>
          <p className="text-slate-600 mb-6">
            La réception a bien été enregistrée. Conformément aux règles de gestion, une dépense liée a été automatiquement générée par le système.
          </p>
          
          <div className={`mb-6 p-4 rounded-lg text-sm font-medium border text-left ${formData.status === 'recu_totalement' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-blue-50 text-blue-800 border-blue-200'}`}>
            {formData.status === 'recu_totalement' 
              ? "Réception confirmée. La commande est sortie des livraisons attendues."
              : "Réception partielle confirmée. La commande reste dans les livraisons attendues jusqu'à réception totale."}
          </div>
          
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 mb-6 text-left">
            <h3 className="text-sm font-semibold text-slate-700 mb-3 uppercase tracking-wider">Dépense générée (Lecture seule)</h3>
            <div className="space-y-2 text-sm text-slate-600">
              <div className="flex justify-between">
                <span>Montant :</span>
                <span className="font-medium text-slate-900">{generatedExpense.amount.toLocaleString('fr-FR', { minimumFractionDigits: 3 })} TND</span>
              </div>
              <div className="flex justify-between">
                <span>Date :</span>
                <span className="font-medium text-slate-900">{new Date(generatedExpense.expense_date).toLocaleDateString()}</span>
              </div>
              <div className="flex justify-between">
                <span>Statut :</span>
                <span className="font-medium text-slate-900 capitalize">{generatedExpense.status}</span>
              </div>
            </div>
            <p className="text-xs text-orange-600 mt-3 flex gap-1 items-start">
              <span className="text-lg leading-none mt-[-2px]">•</span> 
              Cette dépense apparaît dans le Module Dépenses avec "payment_method = non_paye" et aucun impact sur la trésorerie.
            </p>
          </div>

          <button
            onClick={onSave}
            className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
          >
            Fermer et rafraîchir
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-3xl max-h-[90vh] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between p-6 border-b border-slate-200">
          <h2 className="text-xl font-bold text-slate-800">Réception - {order.document_number}</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 transition-colors">
            <X size={24} />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1">
          {error && (
            <div className="mb-6 bg-red-50 text-red-600 p-4 rounded-lg text-sm border border-red-100">
              {error}
            </div>
          )}

          <div className="mb-6 bg-blue-50 text-blue-800 p-4 rounded-lg text-sm border border-blue-100">
            <p className="font-semibold mb-1">Informations de Réception</p>
            <p>La confirmation de cette réception générera automatiquement une dépense système pour ce projet. Le stock n'est pas modifié dans cette version.</p>
          </div>

          <form id="purchase-reception-form" onSubmit={handleSubmit} className="space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Date de réception <span className="text-red-500">*</span></label>
                <input
                  type="date"
                  value={formData.reception_date}
                  onChange={(e) => setFormData({ ...formData, reception_date: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  required
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Statut final <span className="text-red-500">*</span></label>
                <select
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value as 'recu_totalement' | 'recu_partiellement' })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  required
                >
                  <option value="recu_totalement">Reçu Totalement</option>
                  <option value="recu_partiellement">Reçu Partiellement</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Notes de réception</label>
              <textarea
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                rows={2}
                placeholder="Observations éventuelles sur la livraison..."
              />
            </div>

            <div>
              <h3 className="font-medium text-slate-800 mb-4">Lignes réceptionnées</h3>
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div className="grid grid-cols-12 gap-3 mb-2 px-2 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <div className="col-span-5">Désignation</div>
                  <div className="col-span-2 text-center">Qté</div>
                  <div className="col-span-2 text-center">Prix Unitaire</div>
                  <div className="col-span-3 text-right">Total HT (TND)</div>
                </div>
                
                <div className="space-y-2">
                  {items.map((item, index) => (
                    <div key={index} className="grid grid-cols-12 gap-3 items-center bg-white p-2 rounded-lg border border-slate-200">
                      <div className="col-span-5 font-medium text-slate-700 truncate px-2" title={item.item_name}>
                        {item.item_name}
                      </div>
                      <div className="col-span-2">
                        <input
                          type="number"
                          value={item.quantity_received}
                          onChange={(e) => updateItem(index, 'quantity_received', parseFloat(e.target.value))}
                          className="w-full px-2 py-1 text-center border border-slate-300 rounded text-sm"
                          min="0"
                          step="0.001"
                          required
                        />
                      </div>
                      <div className="col-span-2">
                        <input
                          type="number"
                          value={item.unit_price}
                          onChange={(e) => updateItem(index, 'unit_price', parseFloat(e.target.value))}
                          className="w-full px-2 py-1 text-center border border-slate-300 rounded text-sm"
                          min="0"
                          step="0.001"
                          required
                        />
                      </div>
                      <div className="col-span-3 text-right font-medium text-slate-700 px-2 text-sm">
                        {((item.quantity_received || 0) * (item.unit_price || 0)).toLocaleString('fr-FR', { minimumFractionDigits: 3 })}
                      </div>
                    </div>
                  ))}
                </div>
                
                <div className="mt-4 pt-4 border-t border-slate-200 text-right">
                  <span className="text-sm text-slate-500 mr-4">Total Réceptionné :</span>
                  <span className="text-lg font-bold text-slate-800">
                    {items.reduce((acc, item) => acc + (item.quantity_received || 0) * (item.unit_price || 0), 0).toLocaleString('fr-FR', { minimumFractionDigits: 3 })} TND
                  </span>
                </div>
              </div>
            </div>
          </form>
        </div>

        <div className="p-6 border-t border-slate-200 bg-slate-50 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
            disabled={loading}
          >
            Annuler
          </button>
          <button
            type="submit"
            form="purchase-reception-form"
            className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors flex items-center gap-2"
            disabled={loading}
          >
            {loading ? (
              <>
                <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                <span>Confirmation...</span>
              </>
            ) : (
              <span>Confirmer la Réception</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
