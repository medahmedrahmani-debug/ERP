import { useState } from 'react';
import { PackageSearch, MapPin, Boxes, ArrowRightLeft } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { LocationsTab } from '../components/LocationsTab';
import { ItemsTab } from '../components/ItemsTab';
import { StockTab } from '../components/StockTab';

export const StockBasePage = () => {
  const { profile } = useAuth();
  const [activeTab, setActiveTab] = useState<'stock' | 'locations' | 'items'>('stock');

  if (!profile?.company_id) return null;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="p-3 bg-blue-100 text-blue-600 rounded-xl">
          <PackageSearch size={24} />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Stock & Mouvements</h1>
          <p className="text-sm text-slate-500">Gérez vos stocks, mouvements, emplacements et catalogue d'articles</p>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="flex border-b border-slate-200 overflow-x-auto">
          <button
            onClick={() => setActiveTab('stock')}
            className={`flex-1 flex items-center justify-center gap-2 py-4 px-6 font-medium text-sm transition-colors relative whitespace-nowrap
              ${activeTab === 'stock' ? 'text-blue-600' : 'text-slate-600 hover:text-slate-800 hover:bg-slate-50'}`}
          >
            <ArrowRightLeft size={18} />
            Stock & Mouvements
            {activeTab === 'stock' && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600" />
            )}
          </button>
          <button
            onClick={() => setActiveTab('locations')}
            className={`flex-1 flex items-center justify-center gap-2 py-4 px-6 font-medium text-sm transition-colors relative whitespace-nowrap
              ${activeTab === 'locations' ? 'text-blue-600' : 'text-slate-600 hover:text-slate-800 hover:bg-slate-50'}`}
          >
            <MapPin size={18} />
            Emplacements
            {activeTab === 'locations' && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600" />
            )}
          </button>
          <button
            onClick={() => setActiveTab('items')}
            className={`flex-1 flex items-center justify-center gap-2 py-4 px-6 font-medium text-sm transition-colors relative whitespace-nowrap
              ${activeTab === 'items' ? 'text-blue-600' : 'text-slate-600 hover:text-slate-800 hover:bg-slate-50'}`}
          >
            <Boxes size={18} />
            Catalogue Articles
            {activeTab === 'items' && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600" />
            )}
          </button>
        </div>

        <div className="p-6">
          {activeTab === 'stock' ? (
            <StockTab companyId={profile.company_id} />
          ) : activeTab === 'locations' ? (
            <LocationsTab companyId={profile.company_id} />
          ) : (
            <ItemsTab companyId={profile.company_id} />
          )}
        </div>
      </div>
    </div>
  );
};
