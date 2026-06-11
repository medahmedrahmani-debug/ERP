import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { 
  Home, Users, Briefcase, Settings, LogOut, 
  Truck, FileBarChart, Wrench, Wallet, Calendar,
  FileSpreadsheet, FileArchive, ClipboardCheck, ShoppingCart
} from 'lucide-react';

const MODULES = [
  { path: '/', name: 'Tableau de bord', icon: Home },
  { path: '/projects', name: 'Projets / Chantiers', icon: Briefcase },
  { path: '/tiers', name: 'Tiers & Partenaires', icon: Users },
  { path: '/rh/employees', name: 'Personnel / RH', icon: Users },
  { path: '/attendance', name: 'Pointage & Présence', icon: ClipboardCheck },
  { path: '/stock', name: 'Stock & Matériaux', icon: FileArchive },
  { path: '/equipment', name: 'Matériel & Engins', icon: Truck },
  { path: '/expenses', name: 'Dépenses', icon: Wallet },
  { path: '/purchases', name: 'Achats', icon: ShoppingCart },
  { path: '/treasury', name: 'Trésorerie', icon: FileSpreadsheet },
  { path: '/maintenance', name: 'Interventions', icon: Wrench },
  { path: '/planning', name: 'Planning', icon: Calendar },
  { path: '/reports', name: 'Rapports', icon: FileBarChart },
  { path: '/settings', name: 'Paramètres', icon: Settings },
];

export const Layout: React.FC = () => {
  const navigate = useNavigate();
  const { profile, signOut } = useAuth();

  const handleLogout = async () => {
    await signOut();
    navigate('/login');
  };

  // Helper pour obtenir les initiales
  const getInitials = (name?: string) => {
    if (!name) return 'U';
    const parts = name.split(' ');
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.substring(0, 2).toUpperCase();
  };

  return (
    <div className="flex h-screen bg-gray-100">
      {/* Sidebar */}
      <aside className="w-64 bg-slate-900 text-white flex flex-col">
        <div className="p-4 border-b border-slate-800">
          <h1 className="text-xl font-bold">ERP BTP</h1>
        </div>
        <nav className="flex-1 overflow-y-auto py-4">
          <ul className="space-y-1 px-2">
            {MODULES.map((module) => (
              <li key={module.path}>
                <NavLink
                  to={module.path}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2 rounded-md transition-colors ${
                      isActive
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`
                  }
                >
                  <module.icon className="w-5 h-5" />
                  <span className="text-sm font-medium">{module.name}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="p-4 border-t border-slate-800">
          <button
            onClick={handleLogout}
            className="flex items-center gap-3 px-3 py-2 w-full text-left text-slate-300 hover:bg-slate-800 hover:text-white rounded-md transition-colors"
          >
            <LogOut className="w-5 h-5" />
            <span className="text-sm font-medium">Déconnexion</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <header className="bg-white border-b border-gray-200 h-16 flex items-center px-6 justify-between shrink-0">
          <h2 className="text-lg font-semibold text-gray-800">
            {/* On pourrait afficher ici le titre de la page courante via un state ou matching de route */}
            Application
          </h2>
          <div className="flex items-center gap-4">
            <div className="flex flex-col items-end">
              <span className="text-sm font-semibold text-gray-900">{profile?.full_name || 'Utilisateur inconnu'}</span>
              <div className="flex items-center gap-2 text-xs text-gray-500">
                <span>{profile?.roles?.name || 'Sans rôle'}</span>
                <span>•</span>
                <span>{profile?.companies?.name || 'Société introuvable'}</span>
              </div>
            </div>
            <div className="w-10 h-10 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center font-bold shadow-sm border border-blue-200">
              {getInitials(profile?.full_name)}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <div className="flex-1 overflow-auto p-6">
          <Outlet />
        </div>
      </main>
    </div>
  );
};
