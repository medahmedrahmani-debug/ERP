import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Search, Briefcase, Phone, CheckCircle, XCircle, MapPin, FileSpreadsheet, FileText } from 'lucide-react';
import { hrService } from '../services/hrService';
import type { Employee, EmployeeType, PaymentType } from '../types';
import { useAuth } from '../../../contexts/AuthContext';

export const EmployeesListPage = () => {
  const navigate = useNavigate();
  const { profile } = useAuth();
  
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [projects, setProjects] = useState<{ id: string; name: string; status: string }[]>([]);

  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('active');
  const [paymentFilter, setPaymentFilter] = useState<'all' | PaymentType>('all');
  const [employeeTypeFilter, setEmployeeTypeFilter] = useState<'all' | EmployeeType>('all');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState('');

  const loadEmployees = async () => {
    if (!profile?.company_id) return;
    try {
      setLoading(true);
      const [empData, projData] = await Promise.all([
        hrService.getEmployees(profile.company_id),
        hrService.getActiveProjects(profile.company_id)
      ]);
      setEmployees(empData);
      setProjects(projData);
    } catch (error) {
      console.error("Erreur lors du chargement des données:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (profile?.company_id) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      loadEmployees();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.company_id]);

  const getActiveAssignment = (emp: Employee) => {
    if (!emp.assignments) return null;
    
    if (!dateFilter) {
      // Comportement actuel : date du jour
      const today = new Date().toISOString().split('T')[0];
      return emp.assignments.find(a => !a.end_date || a.end_date > today);
    } else {
      // Comportement avec filtre date
      return emp.assignments.find(a => {
        const startOk = !a.start_date || a.start_date <= dateFilter;
        const endOk = !a.end_date || a.end_date >= dateFilter;
        return startOk && endOk;
      });
    }
  };

  const formatRate = (emp: Employee) => {
    switch (emp.payment_type) {
      case 'journalier':
        return emp.daily_rate ? `${Number(emp.daily_rate).toLocaleString('fr-TN')} TND / jour` : '-';
      case 'mensuel':
        return emp.monthly_salary ? `${Number(emp.monthly_salary).toLocaleString('fr-TN')} TND / mois` : '-';
      case 'horaire':
        return emp.hourly_rate ? `${Number(emp.hourly_rate).toLocaleString('fr-TN')} TND / heure` : '-';
      default:
        return '-';
    }
  };

  const formatPaymentType = (pt: PaymentType) => {
    switch (pt) {
      case 'journalier': return 'Journalier';
      case 'mensuel': return 'Mensuel';
      case 'horaire': return 'Horaire';
      default: return pt;
    }
  };

  const formatEmployeeType = (et: EmployeeType) => {
    const labels: Record<EmployeeType, string> = {
      ouvrier: 'Ouvrier',
      employe_bureau: 'Employé bureau',
      chef_chantier: 'Chef chantier',
      chauffeur: 'Chauffeur',
      conducteur_engin: 'Conducteur engin',
      autre: 'Autre'
    };
    return labels[et] || et;
  };

  const filteredEmployees = employees.filter(emp => {
    // Statut
    if (statusFilter === 'active' && !emp.is_active) return false;
    if (statusFilter === 'inactive' && emp.is_active) return false;

    // Type paiement
    if (paymentFilter !== 'all' && emp.payment_type !== paymentFilter) return false;

    // Type employé
    if (employeeTypeFilter !== 'all' && emp.employee_type !== employeeTypeFilter) return false;

    // Projets et Dates
    const activeAssign = getActiveAssignment(emp);
    
    if (projectFilter !== 'all') {
      if (!activeAssign) return false;
      if (activeAssign.project_id !== projectFilter) return false;
    } else if (dateFilter) {
      // Si on a mis une date mais pas de projet, on veut s'assurer qu'il a une affectation valide
      // Ou on liste tout le monde ? L'exigence dit : 
      // "le filtre date peut filtrer les employés ayant une affectation active à cette date, tous projets confondus."
      if (!activeAssign) return false;
    }

    // Recherche (nom, tel, fonction, cin)
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      const matchName = emp.full_name.toLowerCase().includes(term);
      const matchPhone = emp.phone?.toLowerCase().includes(term);
      const matchJob = emp.job_title?.toLowerCase().includes(term);
      const matchCin = emp.cin?.toLowerCase().includes(term);
      return matchName || matchPhone || matchJob || matchCin;
    }

    return true;
  });

  const handleExportCSV = () => {
    if (filteredEmployees.length === 0) return;
    
    const headers = [
      "Nom complet", "Téléphone", "CIN", "Type employé", "Type de rémunération", 
      "Projet affecté", "Phase indicative", "Date début affectation", "Date fin affectation", "Statut"
    ];
    
    const rows = filteredEmployees.map(emp => {
      const assign = getActiveAssignment(emp);
      return [
        emp.full_name,
        emp.phone || '',
        emp.cin || '',
        formatEmployeeType(emp.employee_type),
        formatPaymentType(emp.payment_type),
        assign?.project?.name || 'Aucun',
        assign?.phase?.name || '',
        assign?.start_date || '',
        assign?.end_date || '',
        emp.is_active ? 'Actif' : 'Inactif'
      ].map(v => `"${(v || '').toString().replace(/"/g, '""')}"`).join(';');
    });
    
    const csvContent = "\uFEFF" + headers.join(';') + '\n' + rows.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `personnel_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportPDF = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      
      {/* SECTION NORMALE (Cachée à l'impression) */}
      <div className="print:hidden space-y-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-800">Personnel & RH</h1>
            <p className="text-sm text-slate-500">Gérez vos employés et leurs affectations</p>
          </div>
          <Link 
            to="/rh/employees/new"
            className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors"
          >
            <Plus size={20} />
            <span>Nouvel Employé</span>
          </Link>
        </div>

        {/* Filtres */}
        <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-4">
            
            <div className="xl:col-span-2 relative">
              <label className="block text-xs font-medium text-slate-500 mb-1">Recherche</label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
                <input
                  type="text"
                  placeholder="Nom, téléphone, CIN, poste..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Date d'affectation</label>
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
              />
            </div>
            
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Statut</label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
              >
                <option value="all">Tous les statuts</option>
                <option value="active">Actifs uniquement</option>
                <option value="inactive">Inactifs uniquement</option>
              </select>
            </div>
            
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Type d'employé</label>
              <select
                value={employeeTypeFilter}
                onChange={(e) => setEmployeeTypeFilter(e.target.value as 'all' | EmployeeType)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
              >
                <option value="all">Tous les types</option>
                <option value="ouvrier">Ouvrier</option>
                <option value="employe_bureau">Employé bureau</option>
                <option value="chef_chantier">Chef chantier</option>
                <option value="chauffeur">Chauffeur</option>
                <option value="conducteur_engin">Conducteur engin</option>
                <option value="autre">Autre</option>
              </select>
            </div>

            <div className="xl:col-span-2 relative">
              <label className="block text-xs font-medium text-slate-500 mb-1">Projet</label>
              <select
                value={projectFilter}
                onChange={(e) => setProjectFilter(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
              >
                <option value="all">Tous les projets</option>
                {projects.map(p => (
                  <option key={p.id} value={p.id}>{p.name} ({p.status})</option>
                ))}
              </select>
            </div>

            <div className="xl:col-span-2 relative">
              <label className="block text-xs font-medium text-slate-500 mb-1">Rémunération</label>
              <select
                value={paymentFilter}
                onChange={(e) => setPaymentFilter(e.target.value as 'all' | PaymentType)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
              >
                <option value="all">Tous types de rémunération</option>
                <option value="journalier">Journalier</option>
                <option value="mensuel">Mensuel</option>
                <option value="horaire">Horaire</option>
              </select>
            </div>

            <div className="flex items-end justify-end gap-2">
              <button
                onClick={handleExportCSV}
                disabled={filteredEmployees.length === 0}
                className="flex items-center gap-2 bg-emerald-50 text-emerald-700 border border-emerald-200 px-3 py-2 rounded-lg hover:bg-emerald-100 transition-colors disabled:opacity-50 text-sm font-medium w-full justify-center"
                title="Exporter Excel/CSV"
              >
                <FileSpreadsheet size={16} />
                <span className="hidden xl:inline">Excel</span>
              </button>
              <button
                onClick={handleExportPDF}
                disabled={filteredEmployees.length === 0}
                className="flex items-center gap-2 bg-red-50 text-red-700 border border-red-200 px-3 py-2 rounded-lg hover:bg-red-100 transition-colors disabled:opacity-50 text-sm font-medium w-full justify-center"
                title="Exporter PDF"
              >
                <FileText size={16} />
                <span className="hidden xl:inline">PDF</span>
              </button>
            </div>

          </div>
        </div>

        {/* Liste */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-slate-500">Chargement des employés...</div>
          ) : filteredEmployees.length === 0 ? (
            <div className="p-12 text-center">
              <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <Briefcase className="text-slate-400" size={24} />
              </div>
              <h3 className="text-lg font-medium text-slate-900 mb-2">Aucun employé à afficher.</h3>
              <p className="text-slate-500">
                Modifiez vos filtres de recherche ou commencez par ajouter votre premier employé.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    <th className="px-6 py-4 text-sm font-semibold text-slate-600">Employé</th>
                    <th className="px-6 py-4 text-sm font-semibold text-slate-600">Contact</th>
                    <th className="px-6 py-4 text-sm font-semibold text-slate-600">Type de rémunération</th>
                    <th className="px-6 py-4 text-sm font-semibold text-slate-600">Affectation Active</th>
                    <th className="px-6 py-4 text-sm font-semibold text-slate-600 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredEmployees.map((emp) => {
                    const activeAssign = getActiveAssignment(emp);
                    return (
                      <tr 
                        key={emp.id} 
                        className="hover:bg-slate-50 transition-colors cursor-pointer"
                        onClick={() => navigate(`/rh/employees/${emp.id}`)}
                      >
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-2">
                            <div className="font-medium text-slate-900">{emp.full_name}</div>
                            {emp.is_active ? (
                              <CheckCircle size={14} className="text-emerald-500" />
                            ) : (
                              <XCircle size={14} className="text-slate-400" />
                            )}
                          </div>
                          <div className="text-xs text-slate-500 mt-1">{formatEmployeeType(emp.employee_type)} {emp.job_title ? `- ${emp.job_title}` : ''}</div>
                        </td>
                        <td className="px-6 py-4">
                          {emp.phone ? (
                            <div className="flex items-center gap-1.5 text-sm text-slate-600">
                              <Phone size={14} />
                              <span>{emp.phone}</span>
                            </div>
                          ) : (
                            <span className="text-sm text-slate-400">-</span>
                          )}
                          {emp.cin && <div className="text-xs text-slate-500 mt-1">CIN: {emp.cin}</div>}
                        </td>
                        <td className="px-6 py-4">
                          <div className="text-sm font-medium text-slate-800">{formatRate(emp)}</div>
                          <div className="inline-flex mt-1 px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600 uppercase tracking-wider">
                            {formatPaymentType(emp.payment_type)}
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          {activeAssign ? (
                            <div>
                              <div className="flex items-center gap-1.5 text-sm font-medium text-blue-700 bg-blue-50 px-2 py-1 rounded inline-flex">
                                <MapPin size={14} />
                                <span>{activeAssign.project?.name || 'Projet inconnu'}</span>
                              </div>
                              <div className="text-xs text-slate-500 mt-1 ml-1">
                                {activeAssign.phase?.name && <span className="font-medium block mb-0.5">Phase : {activeAssign.phase.name}</span>}
                                {activeAssign.start_date && <span>(depuis le {new Date(activeAssign.start_date).toLocaleDateString('fr-FR')})</span>}
                              </div>
                            </div>
                          ) : (
                            <span className="text-sm text-slate-400 italic">Aucune</span>
                          )}
                        </td>
                        <td className="px-6 py-4 text-right">
                          <button 
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/rh/employees/${emp.id}`);
                            }}
                            className="text-blue-600 hover:text-blue-800 text-sm font-medium"
                          >
                            Gérer
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* SECTION IMPRESSION (Cachée en normal, visible à l'impression) */}
      <div className="hidden print:block text-black bg-white absolute top-0 left-0 w-full min-h-screen p-8 z-[9999]">
        <style type="text/css" media="print">
          {`
            @page { size: landscape; margin: 10mm; }
            body * { visibility: hidden; }
            .print\\:block, .print\\:block * { visibility: visible; }
            .print\\:block { position: absolute; left: 0; top: 0; width: 100%; }
          `}
        </style>
        
        <div className="mb-6 border-b border-slate-300 pb-4">
          <h1 className="text-2xl font-bold mb-2">Liste du personnel</h1>
          <div className="text-sm text-slate-600">
            <strong>Filtres appliqués :</strong>
            <ul className="list-disc ml-5 mt-1">
              <li>Projet : {projectFilter === 'all' ? 'Tous' : projects.find(p => p.id === projectFilter)?.name || projectFilter}</li>
              <li>Date : {dateFilter ? new Date(dateFilter).toLocaleDateString('fr-FR') : 'Non spécifiée (Date du jour)'}</li>
              <li>Statut : {statusFilter === 'all' ? 'Tous' : statusFilter === 'active' ? 'Actifs' : 'Inactifs'}</li>
              <li>Type : {employeeTypeFilter === 'all' ? 'Tous' : formatEmployeeType(employeeTypeFilter)}</li>
              <li>Rémunération : {paymentFilter === 'all' ? 'Tous' : formatPaymentType(paymentFilter)}</li>
            </ul>
          </div>
        </div>

        <table className="w-full text-left text-sm border-collapse border border-slate-300">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-slate-300 p-2 font-bold">Nom complet</th>
              <th className="border border-slate-300 p-2 font-bold">Téléphone</th>
              <th className="border border-slate-300 p-2 font-bold">CIN</th>
              <th className="border border-slate-300 p-2 font-bold">Type</th>
              <th className="border border-slate-300 p-2 font-bold">Rémunération</th>
              <th className="border border-slate-300 p-2 font-bold">Projet</th>
              <th className="border border-slate-300 p-2 font-bold">Début affect.</th>
              <th className="border border-slate-300 p-2 font-bold">Statut</th>
            </tr>
          </thead>
          <tbody>
            {filteredEmployees.map(emp => {
              const assign = getActiveAssignment(emp);
              return (
                <tr key={emp.id}>
                  <td className="border border-slate-300 p-2">{emp.full_name}</td>
                  <td className="border border-slate-300 p-2">{emp.phone || '-'}</td>
                  <td className="border border-slate-300 p-2">{emp.cin || '-'}</td>
                  <td className="border border-slate-300 p-2">{formatEmployeeType(emp.employee_type)}</td>
                  <td className="border border-slate-300 p-2">{formatPaymentType(emp.payment_type)}</td>
                  <td className="border border-slate-300 p-2">{assign?.project?.name || 'Aucun'}</td>
                  <td className="border border-slate-300 p-2">
                    {assign?.start_date ? new Date(assign.start_date).toLocaleDateString('fr-FR') : '-'}
                  </td>
                  <td className="border border-slate-300 p-2">{emp.is_active ? 'Actif' : 'Inactif'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        
        <div className="mt-4 text-xs text-slate-500 text-right">
          Généré le {new Date().toLocaleString('fr-FR')} - {filteredEmployees.length} employé(s).
        </div>
      </div>

    </div>
  );
};
