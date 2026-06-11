import { useState, useEffect } from 'react';
import { Wallet, Tags } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { expenseService } from '../services/expenseService';
import type { Expense, ExpenseCategory } from '../types';
import { ExpensesTab } from '../components/ExpensesTab';
import { CategoriesTab } from '../components/CategoriesTab';

export const ExpensesListPage = () => {
  const { profile } = useAuth();
  
  const [activeTab, setActiveTab] = useState<'expenses' | 'categories'>('expenses');
  
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [activeCategories, setActiveCategories] = useState<ExpenseCategory[]>([]);
  const [allCategories, setAllCategories] = useState<ExpenseCategory[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    if (!profile?.company_id) return;
    try {
      setLoading(true);
      // Pour les dépenses, on a besoin des dépenses et des catégories actives (pour le form/filtre)
      // Pour l'onglet Catégories, on a besoin de TOUTES les catégories
      const [expData, activeCatData, allCatData] = await Promise.all([
        expenseService.getExpenses(profile.company_id),
        expenseService.getCategories(profile.company_id),
        expenseService.getAllCategories(profile.company_id)
      ]);
      setExpenses(expData);
      setActiveCategories(activeCatData);
      setAllCategories(allCatData);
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
  }, [profile?.company_id]);

  if (!profile?.company_id) return null;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="p-3 bg-blue-100 text-blue-600 rounded-xl">
          <Wallet size={24} />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Dépenses</h1>
          <p className="text-sm text-slate-500">Suivi et validation des dépenses</p>
        </div>
      </div>

      <div className="flex border-b border-slate-200">
        <button
          onClick={() => setActiveTab('expenses')}
          className={`flex items-center gap-2 px-6 py-3 font-medium text-sm transition-colors border-b-2 ${
            activeTab === 'expenses'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
          }`}
        >
          <Wallet size={18} />
          Dépenses
        </button>
        <button
          onClick={() => setActiveTab('categories')}
          className={`flex items-center gap-2 px-6 py-3 font-medium text-sm transition-colors border-b-2 ${
            activeTab === 'categories'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
          }`}
        >
          <Tags size={18} />
          Catégories
        </button>
      </div>

      {activeTab === 'expenses' ? (
        <ExpensesTab
          companyId={profile.company_id}
          expenses={expenses}
          categories={activeCategories}
          loading={loading}
          onRefresh={loadData}
        />
      ) : (
        <CategoriesTab
          companyId={profile.company_id}
          categories={allCategories}
          onRefresh={loadData}
        />
      )}
    </div>
  );
};
