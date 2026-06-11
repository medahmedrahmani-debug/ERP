import { useState } from 'react';
import { X } from 'lucide-react';
import { purchaseService } from '../services/purchaseService';
import type { PurchaseRequest } from '../types';

interface Props {
  request: PurchaseRequest;
  suppliers: { id: string; name: string }[];
  onClose: () => void;
  onSave: () => void;
}

export const PurchaseOrderModal = ({ request, suppliers, onClose, onSave }: Props) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [supplierId, setSupplierId] = useState('');
  
  // Initialize prices for each item
  const [itemsPrices, setItemsPrices] = useState(
    request.items?.map(item => ({
      request_item_id: item.id,
      unit_price_ht: 0,
      tax_rate: 19,
      discount_percent: 0
    })) || []
  );

  const updateItemPrice = (id: string, field: 'unit_price_ht' | 'tax_rate' | 'discount_percent', value: number) => {
    setItemsPrices(prev => prev.map(p => p.request_item_id === id ? { ...p, [field]: value } : p));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierId) {
      setError("Veuillez sélectionner un fournisseur.");
      return;
    }

    try {
      setLoading(true);
      setError(null);
      await purchaseService.generateOrderFromRequest(request.id, supplierId, itemsPrices);
      onSave();
    } catch (err: unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError(String(err));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden flex flex-col">
        <div className="flex items-center justify-between p-6 border-b border-slate-200">
          <h2 className="text-xl font-bold text-slate-800">Générer Bon de Commande</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 transition-colors">
            <X size={24} />
          </button>
        </div>

        <div className="p-6">
          {error && (
            <div className="mb-6 bg-red-50 text-red-600 p-4 rounded-lg text-sm border border-red-100">
              {error}
            </div>
          )}

          <div className="mb-6 text-sm text-slate-600 bg-slate-50 p-4 rounded-lg border border-slate-200">
            <p><span className="font-semibold">Demande d'achat :</span> {request.request_number}</p>
            <p><span className="font-semibold">Projet :</span> {request.project?.name || 'Générale'}</p>
            <p className="mt-2 text-xs">Un Bon de Commande fournisseur sera créé. Les lignes de la demande d'achat seront copiées. Le statut de paiement sera initialisé à "non_paye". Aucun impact sur la trésorerie ne sera généré.</p>
          </div>

          <form id="purchase-order-form" onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Fournisseur <span className="text-red-500">*</span></label>
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                required
              >
                <option value="">Sélectionner un fournisseur</option>
                {suppliers.map(s => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>

            {request.items && request.items.length > 0 && (
              <div className="mt-4 border-t border-slate-200 pt-4">
                <h3 className="text-sm font-medium text-slate-800 mb-3">Valorisation des articles</h3>
                <div className="space-y-3 max-h-64 overflow-y-auto pr-2">
                  {request.items.map((item) => {
                    const priceInfo = itemsPrices.find(p => p.request_item_id === item.id);
                    if (!priceInfo) return null;
                    return (
                      <div key={item.id} className="bg-slate-50 p-3 rounded border border-slate-200 text-sm">
                        <div className="font-medium text-slate-700 mb-2">{item.item_name} (Qté: {item.quantity} {item.unit})</div>
                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="block text-xs text-slate-500 mb-1">PU HT</label>
                            <input
                              type="number"
                              value={priceInfo.unit_price_ht}
                              onChange={(e) => updateItemPrice(item.id, 'unit_price_ht', parseFloat(e.target.value) || 0)}
                              className="w-full px-2 py-1 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                              min="0"
                              step="0.001"
                              required
                            />
                          </div>
                          <div>
                            <label className="block text-xs text-slate-500 mb-1">TVA (%)</label>
                            <input
                              type="number"
                              value={priceInfo.tax_rate}
                              onChange={(e) => updateItemPrice(item.id, 'tax_rate', parseFloat(e.target.value) || 0)}
                              className="w-full px-2 py-1 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                              min="0"
                              step="0.01"
                            />
                          </div>
                          <div>
                            <label className="block text-xs text-slate-500 mb-1">Remise (%)</label>
                            <input
                              type="number"
                              value={priceInfo.discount_percent}
                              onChange={(e) => updateItemPrice(item.id, 'discount_percent', parseFloat(e.target.value) || 0)}
                              className="w-full px-2 py-1 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                              min="0"
                              step="0.01"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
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
            form="purchase-order-form"
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2"
            disabled={loading}
          >
            {loading ? (
              <>
                <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                <span>Génération...</span>
              </>
            ) : (
              <span>Générer BCF</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
