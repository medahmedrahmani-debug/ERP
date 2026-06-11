import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Search, Filter, Briefcase, Building2 } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { projectsService } from '../services/projectsService';
import type { Project, ProjectStatus } from '../types';

const STATUS_LABELS: Record<ProjectStatus, string> = {
  brouillon: 'Brouillon',
  en_preparation: 'En préparation',
  en_cours: 'En cours',
  en_pause: 'En pause',
  termine: 'Terminé',
  cloture: 'Clôturé',
  annule: 'Annulé'
};

const STATUS_COLORS: Record<ProjectStatus, string> = {
  brouillon: 'bg-slate-100 text-slate-700',
  en_preparation: 'bg-blue-100 text-blue-700',
  en_cours: 'bg-green-100 text-green-700',
  en_pause: 'bg-orange-100 text-orange-700',
  termine: 'bg-purple-100 text-purple-700',
  cloture: 'bg-slate-200 text-slate-800',
  annule: 'bg-red-100 text-red-700'
};

export const ProjectsListPage = () => {
  const { profile } = useAuth();
  const navigate = useNavigate();
  
  const [projects, setProjects] = useState<Project[]>([]);
  const [clientsMap, setClientsMap] = useState<Record<string, { id: string, name: string, is_active: boolean }>>({});
  const [isLoading, setIsLoading] = useState(true);
  
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>('');
  const [selectedClient, setSelectedClient] = useState<string>('');

  useEffect(() => {
    if (!profile?.company_id) return;
    
    const loadData = async () => {
      setIsLoading(true);
      try {
        const [projectsData, clientsData] = await Promise.all([
          projectsService.getProjects(profile.company_id),
          projectsService.getClients(profile.company_id)
        ]);
        
        const cMap: Record<string, { id: string; name: string; is_active: boolean }> = {};
        clientsData.forEach(c => cMap[c.id] = c);
        setClientsMap(cMap);
        setProjects(projectsData);
      } catch (error) {
        console.error("Erreur chargement projets:", error);
      } finally {
        setIsLoading(false);
      }
    };
    
    loadData();
  }, [profile?.company_id]);

  const filteredProjects = projects.filter(p => {
    const searchMatch = 
      p.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
      p.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (p.client_tier_id && clientsMap[p.client_tier_id]?.name.toLowerCase().includes(searchTerm.toLowerCase()));
      
    const statusMatch = selectedStatus ? p.status === selectedStatus : true;
    const clientMatch = selectedClient ? p.client_tier_id === selectedClient : true;
    
    return searchMatch && statusMatch && clientMatch;
  });

  const getEffectiveProjectProgress = (p: Project) => {
    const auto = Number(p.progress_auto) || 0;
    const manual = p.progress_manual;
    
    let val = (manual !== null && manual !== undefined) ? Number(manual) : auto;
    if (isNaN(val)) val = 0;
    return Math.min(100, Math.max(0, val));
  };

  const activeClients = Object.values(clientsMap).filter(c => c.is_active).sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Projets & Chantiers</h1>
          <p className="text-sm text-slate-500 mt-1">Gérez vos chantiers, suivez les avancements et budgets.</p>
        </div>
        <button
          onClick={() => navigate('/projects/new')}
          className="inline-flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Nouveau Projet</span>
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-lg shadow-sm border border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="relative">
          <Search className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Rechercher par code, nom, client..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
          />
        </div>
        <div className="relative">
          <Filter className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500 bg-white"
          >
            <option value="">Tous les statuts</option>
            {Object.entries(STATUS_LABELS).map(([val, label]) => (
              <option key={val} value={val}>{label}</option>
            ))}
          </select>
        </div>
        <div className="relative">
          <Building2 className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <select
            value={selectedClient}
            onChange={(e) => setSelectedClient(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500 bg-white"
          >
            <option value="">Tous les clients</option>
            {activeClients.map(c => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* List */}
      <div className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center text-slate-500">Chargement...</div>
        ) : filteredProjects.length === 0 ? (
          <div className="p-8 text-center text-slate-500">Aucun projet trouvé.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-sm">
                  <th className="px-6 py-4 font-medium">Code & Projet</th>
                  <th className="px-6 py-4 font-medium">Client</th>
                  <th className="px-6 py-4 font-medium">Budget</th>
                  <th className="px-6 py-4 font-medium">Avancement</th>
                  <th className="px-6 py-4 font-medium">Statut</th>
                  <th className="px-6 py-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredProjects.map(project => (
                  <tr 
                    key={project.id} 
                    className="hover:bg-slate-50 transition-colors cursor-pointer"
                    onClick={() => navigate(`/projects/${project.id}`)}
                  >
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600 shrink-0">
                          <Briefcase className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="font-semibold text-slate-900">{project.code}</div>
                          <div className="text-sm text-slate-600">{project.name}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      {project.client_tier_id && clientsMap[project.client_tier_id] ? (
                        <div className="flex items-center gap-2 text-sm text-slate-700">
                          <Building2 className="w-4 h-4 text-slate-400" />
                          <span className={!clientsMap[project.client_tier_id].is_active ? 'text-slate-400 line-through' : ''}>
                            {clientsMap[project.client_tier_id].name}
                          </span>
                        </div>
                      ) : (
                        <span className="text-sm text-slate-400">-</span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm font-medium text-slate-900">
                        {Number(project.budget_planned).toLocaleString('fr-TN', { style: 'currency', currency: 'TND' })}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden w-24">
                          <div 
                            className="h-full bg-blue-500 rounded-full" 
                            style={{ width: `${getEffectiveProjectProgress(project)}%` }}
                          />
                        </div>
                        <span className="text-xs font-medium text-slate-600">
                          {getEffectiveProjectProgress(project)}%
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${STATUS_COLORS[project.status]}`}>
                        {STATUS_LABELS[project.status]}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/projects/${project.id}`);
                        }}
                        className="text-sm font-medium text-blue-600 hover:text-blue-800"
                      >
                        Détails
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
