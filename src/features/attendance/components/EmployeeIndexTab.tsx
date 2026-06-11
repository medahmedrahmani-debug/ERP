import { useState, useEffect, useMemo } from 'react';
import { Search, Phone, MapPin, Briefcase, UserCircle, BadgeAlert, BadgeCheck, CreditCard, Filter } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { attendanceService } from '../services/attendanceService';
import type { EmployeeIndexItem } from '../types';

export const EmployeeIndexTab = () => {
  const { profile } = useAuth();
  
  const [loading, setLoading] = useState(false);
  const [employees, setEmployees] = useState<EmployeeIndexItem[]>([]);
  
  // Search and Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState('tous');
  const [filterRemun, setFilterRemun] = useState('tous');
  const [filterStatus, setFilterStatus] = useState('tous');

  useEffect(() => {
    if (profile?.company_id) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLoading(true);
      attendanceService.getEmployeeIndex(profile.company_id)
        .then(setEmployees)
        .catch((err: unknown) => console.error("Erreur chargement index employés:", err))
        .finally(() => setLoading(false));
    }
  }, [profile?.company_id]);

  const filteredEmployees = useMemo(() => {
    return employees.filter(e => {
      // 1. Text search (Name, Phone, CIN, Job Title)
      const lowerSearch = searchTerm.toLowerCase().trim();
      const matchesSearch = !lowerSearch || 
        e.full_name.toLowerCase().includes(lowerSearch) || 
        (e.phone && e.phone.includes(lowerSearch)) ||
        (e.cin && e.cin.toLowerCase().includes(lowerSearch)) ||
        (e.job_title && e.job_title.toLowerCase().includes(lowerSearch));

      // 2. Employee Type
      const matchesType = filterType === 'tous' || e.employee_type === filterType;
      
      // 3. Remuneration
      const matchesRemun = filterRemun === 'tous' || e.remuneration_type === filterRemun;

      // 4. Status
      const matchesStatus = filterStatus === 'tous' || 
        (filterStatus === 'actif' && e.is_active) || 
        (filterStatus === 'inactif' && !e.is_active);

      return matchesSearch && matchesType && matchesRemun && matchesStatus;
    });
  }, [employees, searchTerm, filterType, filterRemun, filterStatus]);

  const formatEmployeeType = (type: string) => {
    switch (type) {
      case 'ouvrier': return 'Ouvrier';
      case 'employe_bureau': return 'Employé de bureau';
      case 'chef_chantier': return 'Chef de chantier';
      case 'chauffeur': return 'Chauffeur';
      case 'conducteur_engin': return 'Conducteur d\'engin';
      default: return type || 'Autre';
    }
  };

  const formatRemuneration = (type: string | null) => {
    switch (type) {
      case 'journalier': return 'Journalier';
      case 'mensuel': return 'Mensuel';
      case 'horaire': return 'Horaire';
      default: return type || 'Non défini';
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Search and Filters Bar */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col gap-4">
        
        <div className="flex flex-col md:flex-row gap-4 items-end">
          <div className="w-full md:w-2/5">
            <label className="block text-xs font-medium text-slate-500 mb-1">Recherche rapide</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
              <input 
                type="text"
                placeholder="Nom, Téléphone, CIN, Poste..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 text-sm"
              />
            </div>
          </div>
          
          <div className="w-full md:w-1/5">
            <label className="block text-xs font-medium text-slate-500 mb-1">Type d'employé</label>
            <select 
              value={filterType}
              onChange={e => setFilterType(e.target.value)}
              className="w-full text-sm px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 bg-white"
            >
              <option value="tous">Tous les types</option>
              <option value="ouvrier">Ouvrier</option>
              <option value="employe_bureau">Employé de bureau</option>
              <option value="chef_chantier">Chef de chantier</option>
              <option value="chauffeur">Chauffeur</option>
              <option value="conducteur_engin">Conducteur d'engin</option>
              <option value="autre">Autre</option>
            </select>
          </div>

          <div className="w-full md:w-1/5">
            <label className="block text-xs font-medium text-slate-500 mb-1">Rémunération</label>
            <select 
              value={filterRemun}
              onChange={e => setFilterRemun(e.target.value)}
              className="w-full text-sm px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 bg-white"
            >
              <option value="tous">Tous</option>
              <option value="journalier">Journalier</option>
              <option value="mensuel">Mensuel</option>
              <option value="horaire">Horaire</option>
            </select>
          </div>

          <div className="w-full md:w-1/5">
            <label className="block text-xs font-medium text-slate-500 mb-1">Statut</label>
            <select 
              value={filterStatus}
              onChange={e => setFilterStatus(e.target.value)}
              className="w-full text-sm px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 bg-white"
            >
              <option value="tous">Tous</option>
              <option value="actif">Actifs uniquement</option>
              <option value="inactif">Inactifs uniquement</option>
            </select>
          </div>
        </div>
        
        <div className="flex justify-between items-center pt-2 border-t border-slate-100">
          <div className="flex items-center gap-2 text-sm text-slate-500 font-medium">
            <Filter size={14} />
            <span>Filtres appliqués</span>
          </div>
          <div className="text-sm font-semibold text-slate-700">
            {filteredEmployees.length} employé(s) trouvé(s)
          </div>
        </div>
      </div>

      {/* Grid */}
      <div className="relative min-h-[300px]">
        {loading && (
          <div className="absolute inset-0 bg-white/60 backdrop-blur-sm flex justify-center items-center z-10 rounded-xl">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          </div>
        )}

        {filteredEmployees.length === 0 && !loading ? (
          <div className="bg-white p-12 text-center text-slate-500 rounded-xl border border-slate-200 shadow-sm">
            Aucun employé trouvé pour cette recherche.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredEmployees.map(emp => (
              <div key={emp.id} className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow flex flex-col">
                <div className="flex justify-between items-start mb-3">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-500">
                      <UserCircle size={24} />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-800 line-clamp-1" title={emp.full_name}>{emp.full_name}</h3>
                      <div className="text-xs font-medium flex items-center gap-2 mt-0.5">
                        <span className="flex items-center gap-1">
                          {emp.is_active ? (
                            <><BadgeCheck size={12} className="text-emerald-500"/> <span className="text-slate-500">Actif</span></>
                          ) : (
                            <><BadgeAlert size={12} className="text-red-500"/> <span className="text-slate-500">Inactif</span></>
                          )}
                        </span>
                        <span className="text-slate-300">•</span>
                        <span className="text-slate-500 truncate max-w-[100px]">{formatEmployeeType(emp.employee_type)}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-2 mt-3 flex-grow">
                  <div className="flex items-center gap-2 text-sm text-slate-600">
                    <Briefcase size={16} className="text-slate-400" />
                    <span className="truncate">{emp.job_title || 'Poste non renseigné'}</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm text-slate-600">
                    <Phone size={16} className="text-slate-400" />
                    <span>{emp.phone || 'Tél: non renseigné'}</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm text-slate-600">
                    <CreditCard size={16} className="text-slate-400" />
                    <span>CIN: {emp.cin || 'Non renseigné'}</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm text-slate-600">
                    <MapPin size={16} className="text-slate-400" />
                    <span className="truncate font-medium text-slate-800" title={emp.current_project_name || 'Aucune affectation'}>
                      {emp.current_project_name || 'Aucune affectation'}
                    </span>
                  </div>
                </div>

                <div className="mt-4 pt-4 border-t border-slate-100 flex justify-end">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-blue-50 text-blue-700 border border-blue-100">
                    Rémunération : {formatRemuneration(emp.remuneration_type)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

    </div>
  );
};
