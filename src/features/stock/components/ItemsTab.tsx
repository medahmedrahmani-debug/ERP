import { useState, useEffect } from 'react';
import { Plus, Search, CheckCircle2, XCircle, Settings, Tag } from 'lucide-react';
import { stockService } from '../services/stockService';
import type { StockItem } from '../types';
import { ItemFormModal } from './ItemFormModal';

interface Props {
  companyId: string;
}

export const ItemsTab = ({ companyId }: Props) => {
  const [items, setItems] = useState<StockItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<StockItem | undefined>(undefined);

  const loadData = async () => {
    try {
      setLoading(true);
      const data = await stockService.getItems(companyId);
      setItems(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadData();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId]);

  const handleEdit = (item: StockItem) => {
    setSelectedItem(item);
    setIsModalOpen(true);
  };

  const handleAdd = () => {
    setSelectedItem(undefined);
    setIsModalOpen(true);
  };

  const filteredItems = items.filter(item => 
    item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (item.category && item.category.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="relative flex-1 max-w-md">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Rechercher un article (nom, catégorie)..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
        </div>
        <button
          onClick={handleAdd}
          className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors"
        >
          <Plus size={20} />
          <span>Nouvel article</span>
        </button>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-slate-500">Chargement...</div>
        ) : filteredItems.length === 0 ? (
          <div className="p-8 text-center text-slate-500">Aucun article trouvé dans le catalogue.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold text-slate-700">Nom de l'article</th>
                  <th className="px-4 py-3 font-semibold text-slate-700">Catégorie</th>
                  <th className="px-4 py-3 font-semibold text-slate-700">Unité</th>
                  <th className="px-4 py-3 font-semibold text-slate-700">Seuil minimum</th>
                  <th className="px-4 py-3 font-semibold text-slate-700 text-center">Actif</th>
                  <th className="px-4 py-3 font-semibold text-slate-700 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredItems.map(item => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{item.name}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {item.category ? (
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-100 text-xs font-medium text-slate-700">
                          <Tag size={12} />
                          {item.category}
                        </span>
                      ) : (
                        <span className="text-slate-400 italic">Non classé</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600 font-medium">
                      {item.unit}
                    </td>
                    <td className="px-4 py-3">
                      {item.min_quantity > 0 ? (
                        <span className="text-orange-600 font-medium">{item.min_quantity} {item.unit}</span>
                      ) : (
                        <span className="text-slate-400 italic">Pas d'alerte</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {item.is_active ? (
                        <CheckCircle2 size={18} className="text-emerald-500 mx-auto" />
                      ) : (
                        <XCircle size={18} className="text-slate-300 mx-auto" />
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => handleEdit(item)}
                        className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors inline-flex items-center"
                        title="Modifier"
                      >
                        <Settings size={18} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {isModalOpen && (
        <ItemFormModal
          companyId={companyId}
          item={selectedItem}
          onClose={() => setIsModalOpen(false)}
          onSave={() => {
            setIsModalOpen(false);
            loadData();
          }}
        />
      )}
    </div>
  );
};
