import { useState } from 'react';
import { Plus, Check, X } from 'lucide-react';
import type { ExpenseCategory } from '../types';
import { CategoryFormModal } from './CategoryFormModal';

interface Props {
  companyId: string;
  categories: ExpenseCategory[];
  onRefresh: () => void;
}

export const CategoriesTab = ({ companyId, categories, onRefresh }: Props) => {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<ExpenseCategory | undefined>(undefined);

  const handleAdd = () => {
    setSelectedCategory(undefined);
    setIsFormOpen(true);
  };

  const handleEdit = (cat: ExpenseCategory) => {
    setSelectedCategory(cat);
    setIsFormOpen(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <h3 className="font-semibold text-slate-800">Gérer les catégories</h3>
          <p className="text-sm text-slate-500">Ajoutez, modifiez ou désactivez des catégories de dépenses</p>
        </div>
        <button
          onClick={handleAdd}
          className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors shadow-sm font-medium text-sm"
        >
          <Plus size={18} />
          <span>Nouvelle catégorie</span>
        </button>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        {categories.length === 0 ? (
          <div className="p-8 text-center text-slate-500">Aucune catégorie n'est configurée.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold text-slate-700 w-1/3">Nom</th>
                  <th className="px-4 py-3 font-semibold text-slate-700">Description</th>
                  <th className="px-4 py-3 font-semibold text-slate-700 w-24 text-center">Actif</th>
                  <th className="px-4 py-3 font-semibold text-slate-700 w-24 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {categories.map(cat => (
                  <tr key={cat.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-4 py-3 font-medium text-slate-800">
                      {cat.name}
                    </td>
                    <td className="px-4 py-3 text-slate-600 truncate max-w-xs">
                      {cat.description || '-'}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {cat.is_active ? (
                        <span className="inline-flex items-center justify-center text-emerald-600 bg-emerald-50 w-6 h-6 rounded-full">
                          <Check size={14} />
                        </span>
                      ) : (
                        <span className="inline-flex items-center justify-center text-slate-400 bg-slate-100 w-6 h-6 rounded-full">
                          <X size={14} />
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => handleEdit(cat)}
                        className="text-blue-600 hover:text-blue-800 hover:underline text-xs font-medium"
                      >
                        Modifier
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {isFormOpen && (
        <CategoryFormModal
          companyId={companyId}
          category={selectedCategory}
          onClose={() => setIsFormOpen(false)}
          onSave={() => {
            setIsFormOpen(false);
            onRefresh();
          }}
        />
      )}
    </div>
  );
};
