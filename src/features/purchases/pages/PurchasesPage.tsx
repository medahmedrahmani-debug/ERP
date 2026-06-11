import { PurchasesTab } from '../components/PurchasesTab';
import { useAuth } from '../../../contexts/AuthContext';
import { Building2 } from 'lucide-react';

export const PurchasesPage = () => {
  const { profile } = useAuth();

  if (!profile?.company_id) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] text-gray-500">
        <Building2 className="w-16 h-16 mb-4 text-gray-400" />
        <h2 className="text-xl font-medium text-gray-900 mb-2">Aucune société sélectionnée</h2>
        <p>Veuillez sélectionner une société pour accéder au module Achats.</p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex justify-between items-end">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Module Achats</h1>
          <p className="text-gray-500">Gestion des demandes, commandes et réceptions</p>
        </div>
      </div>

      <PurchasesTab companyId={profile.company_id} />
    </div>
  );
};
