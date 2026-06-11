import { useState, useEffect, useMemo } from 'react';
import { Filter, FileSpreadsheet, FileText, Users, Clock, CalendarDays, CheckCircle, XCircle, Plus } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { attendanceService } from '../services/attendanceService';
import { hrService } from '../../hr/services/hrService';
import type { AttendanceReportItem, EmployeeForAttendance, AttendanceStatus, PresenceStatus } from '../types';

export const AttendancePage = () => {
  const { profile } = useAuth();
  
  const [loading, setLoading] = useState(false);
  const [reports, setReports] = useState<AttendanceReportItem[]>([]);
  
  // Données de base pour les listes déroulantes
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  const [employees, setEmployees] = useState<{ id: string; full_name: string }[]>([]);

  // ==========================================
  // SECTION: PRÉSENCE DU JOUR
  // ==========================================
  const [formDate, setFormDate] = useState(new Date().toISOString().split('T')[0]);
  const [formProjectId, setFormProjectId] = useState('');
  const [formEmployeeId, setFormEmployeeId] = useState('');
  const [formStatus, setFormStatus] = useState('present');
  const [formHours, setFormHours] = useState<number | ''>(8);
  const [formFraction, setFormFraction] = useState<number | ''>(1);
  const [formNotes, setFormNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  
  // Employés éligibles pour le formulaire selon le projet et la date
  const [formEligibleEmployees, setFormEligibleEmployees] = useState<EmployeeForAttendance[]>([]);

  useEffect(() => {
    if (formProjectId && formDate) {
      attendanceService.getEmployeesForProjectAtDate(formProjectId, formDate)
        .then(setFormEligibleEmployees)
        .catch(console.error);
    } else {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFormEligibleEmployees([]);
    }
  }, [formProjectId, formDate]);

  const handleSavePresence = async () => {
    if (!profile?.company_id || !formProjectId || !formEmployeeId || !formStatus) return;
    
    setIsSubmitting(true);
    setSuccessMsg('');
    try {
      // 1. Chercher ou créer l'entête de pointage (brouillon par défaut)
      let attendanceId = '';
      const existing = await attendanceService.checkExistingAttendance(profile.company_id, formProjectId, formDate);
      
      if (existing) {
        attendanceId = existing.id;
      } else {
        // Le service créera le header si ID vide. On le forcera à brouillon dans le paramètre.
      }

      // 2. Préparer les données
      const attendanceData = {
        id: attendanceId,
        project_id: formProjectId,
        attendance_date: formDate,
        status: 'brouillon' as AttendanceStatus // Toujours brouillon pour les ajouts rapides
      };

      const itemData = [{
        employee_id: formEmployeeId,
        presence_status: formStatus as PresenceStatus,
        hours_worked: Number(formHours) || 0,
        day_fraction: Number(formFraction) || 0,
        notes: formNotes || null
      }];

      // 3. Sauvegarder (upsert sans doublon garanti par la logique interne du service)
      await attendanceService.saveAttendance(profile.company_id, profile.id, attendanceData, itemData);

      setSuccessMsg('Présence enregistrée avec succès.');
      
      // 4. Réinitialiser partiel
      setFormEmployeeId('');
      setFormNotes('');
      // On garde Date et Projet
      
      // 5. Rafraîchir la liste
      loadReports();
      
      // Cacher le message après 3s
      setTimeout(() => setSuccessMsg(''), 3000);

    } catch (err) {
      console.error("Erreur lors de l'enregistrement de la présence:", err);
      alert("Une erreur est survenue lors de l'enregistrement.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // ==========================================
  // SECTION: FILTRES ET LISTE
  // ==========================================
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [projectId, setProjectId] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [status, setStatus] = useState('tous');

  // Chargement des données de base
  useEffect(() => {
    if (profile?.company_id) {
      hrService.getActiveProjects(profile.company_id).then(setProjects).catch(console.error);
      hrService.getEmployees(profile.company_id).then(setEmployees).catch(console.error);
    }
  }, [profile?.company_id]);

  // Chargement des présences
  const loadReports = async () => {
    if (!profile?.company_id) return;
    setLoading(true);
    try {
      const filters = {
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        projectId: projectId || undefined,
        employeeId: employeeId || undefined,
        status: status !== 'tous' ? status : undefined
      };
      
      const data = await attendanceService.getAttendanceReports(profile.company_id, filters);
      setReports(data);
    } catch (err) {
      console.error("Erreur chargement des rapports:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReports();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.company_id, startDate, endDate, projectId, employeeId, status]);

  // Agrégation KPI (stricto sensu non financier)
  const summary = useMemo(() => {
    let totalPresent = 0;
    let totalAbsent = 0;
    let totalHours = 0;
    let totalCongeMaladie = 0;

    reports.forEach(r => {
      if (r.presence_status === 'present' || r.presence_status === 'heures' || r.presence_status === 'demi_journee') {
        totalPresent += r.day_fraction;
      }
      if (r.presence_status === 'absent') {
        totalAbsent += 1;
      }
      if (r.presence_status === 'conge' || r.presence_status === 'maladie') {
        totalCongeMaladie += 1;
      }
      totalHours += r.hours_worked;
    });

    return { totalLignes: reports.length, totalPresent, totalAbsent, totalHours, totalCongeMaladie };
  }, [reports]);

  const formatStatus = (s: string) => {
    switch(s) {
      case 'present': return <span className="text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded text-xs font-medium border border-emerald-100">Présent</span>;
      case 'absent': return <span className="text-red-600 bg-red-50 px-2 py-0.5 rounded text-xs font-medium border border-red-100">Absent</span>;
      case 'demi_journee': return <span className="text-blue-600 bg-blue-50 px-2 py-0.5 rounded text-xs font-medium border border-blue-100">Demi-journée</span>;
      case 'heures': return <span className="text-purple-600 bg-purple-50 px-2 py-0.5 rounded text-xs font-medium border border-purple-100">Heures</span>;
      case 'conge': return <span className="text-amber-600 bg-amber-50 px-2 py-0.5 rounded text-xs font-medium border border-amber-100">Congé</span>;
      case 'maladie': return <span className="text-orange-600 bg-orange-50 px-2 py-0.5 rounded text-xs font-medium border border-orange-100">Maladie</span>;
      default: return <span>{s}</span>;
    }
  };

  const formatEmployeeType = (et: string) => {
    const labels: Record<string, string> = {
      ouvrier: 'Ouvrier',
      employe_bureau: 'Employé bureau',
      chef_chantier: 'Chef chantier',
      chauffeur: 'Chauffeur',
      conducteur_engin: 'Conducteur engin',
      autre: 'Autre'
    };
    return labels[et] || et;
  };

  // Export CSV
  const handleExportCSV = () => {
    if (reports.length === 0) return;
    
    const headers = [
      "Date", "Projet", "Employé", "Téléphone", "Type employé", 
      "Statut présence", "Heures travaillées", "Fraction journée", "Notes"
    ];
    
    const rows = reports.map(r => {
      return [
        new Date(r.attendance_date).toLocaleDateString('fr-FR'),
        r.project_name,
        r.employee_name,
        r.employee_phone || '',
        formatEmployeeType(r.employee_type),
        r.presence_status,
        r.hours_worked.toString(),
        r.day_fraction.toString(),
        r.notes || ''
      ].map(v => `"${(v || '').toString().replace(/"/g, '""')}"`).join(';');
    });
    
    const csvContent = "\uFEFF" + headers.join(';') + '\n' + rows.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `presences_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Export PDF
  const handleExportPDF = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* VUE PRINCIPALE NORMALE (Cachée à l'impression) */}
      <div className="print:hidden space-y-6">
        
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-800">Pointage & Présence</h1>
            <p className="text-sm text-slate-500">Ajoutez, consultez et exportez les rapports de présence</p>
          </div>
        </div>

        {/* SECTION 1 : Présence du jour (Formulaire Rapide) */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-slate-800">Présence du jour</h2>
            {successMsg && (
              <span className="text-sm font-medium text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full flex items-center gap-1">
                <CheckCircle size={14} />
                {successMsg}
              </span>
            )}
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-8 gap-4 items-end">
            <div className="lg:col-span-1">
              <label className="block text-xs font-medium text-slate-500 mb-1">Date</label>
              <input 
                type="date"
                value={formDate}
                onChange={e => setFormDate(e.target.value)}
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 bg-white"
                disabled={isSubmitting}
              />
            </div>
            
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-500 mb-1">Projet <span className="text-red-500">*</span></label>
              <select 
                value={formProjectId}
                onChange={e => setFormProjectId(e.target.value)}
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 bg-white"
                disabled={isSubmitting}
              >
                <option value="">Sélectionner...</option>
                {projects.map(p => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-500 mb-1">Employé <span className="text-red-500">*</span></label>
              <select 
                value={formEmployeeId}
                onChange={e => setFormEmployeeId(e.target.value)}
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 bg-white disabled:bg-slate-50"
                disabled={isSubmitting || !formProjectId || formEligibleEmployees.length === 0}
              >
                <option value="">{formProjectId ? (formEligibleEmployees.length > 0 ? "Sélectionner..." : "Aucun employé dispo") : "Choisissez un projet"}</option>
                {formEligibleEmployees.map(e => (
                  <option key={e.id} value={e.id}>{e.full_name} {e.job_title ? `(${e.job_title})` : ''}</option>
                ))}
              </select>
            </div>
            
            <div className="lg:col-span-1">
              <label className="block text-xs font-medium text-slate-500 mb-1">Statut</label>
              <select 
                value={formStatus}
                onChange={e => setFormStatus(e.target.value)}
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 bg-white"
                disabled={isSubmitting}
              >
                <option value="present">Présent</option>
                <option value="absent">Absent</option>
                <option value="demi_journee">Demi-journée</option>
                <option value="heures">Heures</option>
                <option value="conge">Congé</option>
                <option value="maladie">Maladie</option>
              </select>
            </div>

            <div className="flex gap-2 lg:col-span-1">
              <div className="w-1/2">
                <label className="block text-xs font-medium text-slate-500 mb-1">Heures</label>
                <input 
                  type="number"
                  min="0"
                  step="0.5"
                  value={formHours}
                  onChange={e => setFormHours(e.target.value ? Number(e.target.value) : '')}
                  className="w-full text-sm px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 bg-white"
                  disabled={isSubmitting}
                />
              </div>
              <div className="w-1/2">
                <label className="block text-xs font-medium text-slate-500 mb-1">Fract.</label>
                <input 
                  type="number"
                  min="0"
                  max="1"
                  step="0.5"
                  value={formFraction}
                  onChange={e => setFormFraction(e.target.value ? Number(e.target.value) : '')}
                  className="w-full text-sm px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 bg-white"
                  disabled={isSubmitting}
                />
              </div>
            </div>

            <div className="lg:col-span-1 flex flex-col justify-end">
              <button
                onClick={handleSavePresence}
                disabled={isSubmitting || !formProjectId || !formEmployeeId || !formDate || !formStatus}
                className="w-full flex items-center justify-center gap-1 bg-blue-600 text-white px-3 py-2 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 text-sm font-medium h-[38px]"
              >
                {isSubmitting ? (
                  <span>Enregistrement...</span>
                ) : (
                  <>
                    <Plus size={16} />
                    <span>Ajouter</span>
                  </>
                )}
              </button>
            </div>
          </div>
          
          <div className="mt-3">
            <input 
              type="text"
              placeholder="Notes optionnelles (ex: Motif d'absence)"
              value={formNotes}
              onChange={e => setFormNotes(e.target.value)}
              className="w-full text-sm px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 bg-white"
              disabled={isSubmitting}
            />
          </div>
        </div>
        
        {/* SECTION 2 : Filtres */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2 text-slate-800 font-medium">
              <Filter size={18} />
              <h3>Filtres de l'historique</h3>
            </div>
            
            {/* Boutons d'export */}
            <div className="flex gap-2">
              <button
                onClick={handleExportCSV}
                disabled={reports.length === 0}
                className="flex items-center gap-2 bg-emerald-50 text-emerald-700 border border-emerald-200 px-3 py-2 rounded-lg hover:bg-emerald-100 transition-colors disabled:opacity-50 text-sm font-medium"
                title="Exporter Excel/CSV"
              >
                <FileSpreadsheet size={16} />
                <span className="hidden sm:inline">Excel</span>
              </button>
              <button
                onClick={handleExportPDF}
                disabled={reports.length === 0}
                className="flex items-center gap-2 bg-red-50 text-red-700 border border-red-200 px-3 py-2 rounded-lg hover:bg-red-100 transition-colors disabled:opacity-50 text-sm font-medium"
                title="Exporter PDF"
              >
                <FileText size={16} />
                <span className="hidden sm:inline">PDF</span>
              </button>
            </div>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Date début</label>
              <input 
                type="date"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Date fin</label>
              <input 
                type="date"
                value={endDate}
                onChange={e => setEndDate(e.target.value)}
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Projet</label>
              <select 
                value={projectId}
                onChange={e => setProjectId(e.target.value)}
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 bg-white"
              >
                <option value="">Tous les projets</option>
                {projects.map(p => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Employé</label>
              <select 
                value={employeeId}
                onChange={e => setEmployeeId(e.target.value)}
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 bg-white"
              >
                <option value="">Tous les employés</option>
                {employees.map(e => (
                  <option key={e.id} value={e.id}>{e.full_name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Statut Présence</label>
              <select 
                value={status}
                onChange={e => setStatus(e.target.value)}
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 bg-white"
              >
                <option value="tous">Tous</option>
                <option value="present">Présent</option>
                <option value="absent">Absent</option>
                <option value="demi_journee">Demi-journée</option>
                <option value="heures">Heures</option>
                <option value="conge">Congé</option>
                <option value="maladie">Maladie</option>
              </select>
            </div>
          </div>
        </div>

        {/* SECTION 3 : Summary Non-Financier */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col items-center text-center">
            <Users className="text-slate-400 mb-2" size={20} />
            <span className="text-2xl font-bold text-slate-700">{summary.totalLignes}</span>
            <span className="text-xs font-medium text-slate-500">Lignes pointées</span>
          </div>
          <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-100 shadow-sm flex flex-col items-center text-center">
            <CheckCircle className="text-emerald-500 mb-2" size={20} />
            <span className="text-2xl font-bold text-emerald-700">{summary.totalPresent}</span>
            <span className="text-xs font-medium text-emerald-600">Total Présents</span>
          </div>
          <div className="bg-red-50 p-4 rounded-xl border border-red-100 shadow-sm flex flex-col items-center text-center">
            <XCircle className="text-red-500 mb-2" size={20} />
            <span className="text-2xl font-bold text-red-700">{summary.totalAbsent}</span>
            <span className="text-xs font-medium text-red-600">Total Absents</span>
          </div>
          <div className="bg-blue-50 p-4 rounded-xl border border-blue-100 shadow-sm flex flex-col items-center text-center">
            <Clock className="text-blue-500 mb-2" size={20} />
            <span className="text-2xl font-bold text-blue-700">{summary.totalHours}</span>
            <span className="text-xs font-medium text-blue-600">Heures travaillées</span>
          </div>
          <div className="bg-amber-50 p-4 rounded-xl border border-amber-100 shadow-sm flex flex-col items-center text-center">
            <CalendarDays className="text-amber-500 mb-2" size={20} />
            <span className="text-2xl font-bold text-amber-700">{summary.totalCongeMaladie}</span>
            <span className="text-xs font-medium text-amber-600">Congés / Maladies</span>
          </div>
        </div>

        {/* SECTION 4 : Results Table */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden relative min-h-[300px]">
          {loading && (
            <div className="absolute inset-0 bg-white/60 backdrop-blur-sm flex justify-center items-center z-10">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            </div>
          )}
          
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold text-slate-600 whitespace-nowrap">Date</th>
                  <th className="px-4 py-3 font-semibold text-slate-600 whitespace-nowrap">Projet</th>
                  <th className="px-4 py-3 font-semibold text-slate-600 whitespace-nowrap">Employé</th>
                  <th className="px-4 py-3 font-semibold text-slate-600 whitespace-nowrap">Contact & Type</th>
                  <th className="px-4 py-3 font-semibold text-slate-600 whitespace-nowrap">Statut</th>
                  <th className="px-4 py-3 font-semibold text-slate-600 whitespace-nowrap text-right">Heures</th>
                  <th className="px-4 py-3 font-semibold text-slate-600 whitespace-nowrap text-right">Journée</th>
                  <th className="px-4 py-3 font-semibold text-slate-600">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reports.length === 0 && !loading ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                      Aucune présence trouvée pour ces filtres.
                    </td>
                  </tr>
                ) : (
                  reports.map(r => (
                    <tr key={r.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-3 text-slate-800 whitespace-nowrap">
                        {new Date(r.attendance_date).toLocaleDateString('fr-FR')}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-800">{r.project_name}</div>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {r.employee_name}
                      </td>
                      <td className="px-4 py-3">
                        {r.employee_phone && <div className="text-xs text-slate-600">{r.employee_phone}</div>}
                        <div className="text-xs text-slate-500">{formatEmployeeType(r.employee_type)}</div>
                      </td>
                      <td className="px-4 py-3">
                        {formatStatus(r.presence_status)}
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-slate-700">
                        {r.hours_worked > 0 ? r.hours_worked : '-'}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-600">
                        {r.day_fraction}
                      </td>
                      <td className="px-4 py-3 text-slate-600 truncate max-w-[150px]" title={r.notes || ''}>
                        {r.notes || '-'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* VUE IMPRESSION (Cachée en normal, visible à l'impression) */}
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
          <h1 className="text-2xl font-bold mb-2">Rapport de présence</h1>
          <div className="text-sm text-slate-600">
            <strong>Filtres appliqués :</strong>
            <ul className="list-disc ml-5 mt-1">
              <li>Période : {startDate ? new Date(startDate).toLocaleDateString('fr-FR') : 'Début'} au {endDate ? new Date(endDate).toLocaleDateString('fr-FR') : 'Aujourd\'hui'}</li>
              <li>Projet : {projectId === '' ? 'Tous' : projects.find(p => p.id === projectId)?.name || projectId}</li>
              <li>Employé : {employeeId === '' ? 'Tous' : employees.find(e => e.id === employeeId)?.full_name || employeeId}</li>
              <li>Statut : {status === 'tous' ? 'Tous' : status}</li>
            </ul>
          </div>
        </div>

        <div className="flex gap-4 mb-6">
          <div className="border border-slate-300 p-3 rounded flex-1">
            <div className="text-xs text-slate-500 uppercase">Lignes</div>
            <div className="text-xl font-bold">{summary.totalLignes}</div>
          </div>
          <div className="border border-slate-300 p-3 rounded flex-1">
            <div className="text-xs text-slate-500 uppercase">Présents</div>
            <div className="text-xl font-bold">{summary.totalPresent}</div>
          </div>
          <div className="border border-slate-300 p-3 rounded flex-1">
            <div className="text-xs text-slate-500 uppercase">Absents</div>
            <div className="text-xl font-bold">{summary.totalAbsent}</div>
          </div>
          <div className="border border-slate-300 p-3 rounded flex-1">
            <div className="text-xs text-slate-500 uppercase">Heures</div>
            <div className="text-xl font-bold">{summary.totalHours}</div>
          </div>
        </div>

        <table className="w-full text-left text-sm border-collapse border border-slate-300">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-slate-300 p-2 font-bold">Date</th>
              <th className="border border-slate-300 p-2 font-bold">Projet</th>
              <th className="border border-slate-300 p-2 font-bold">Employé</th>
              <th className="border border-slate-300 p-2 font-bold">Téléphone</th>
              <th className="border border-slate-300 p-2 font-bold">Type</th>
              <th className="border border-slate-300 p-2 font-bold">Statut</th>
              <th className="border border-slate-300 p-2 font-bold text-right">Heures</th>
              <th className="border border-slate-300 p-2 font-bold text-right">J.</th>
              <th className="border border-slate-300 p-2 font-bold">Notes</th>
            </tr>
          </thead>
          <tbody>
            {reports.map(r => (
              <tr key={r.id}>
                <td className="border border-slate-300 p-2 whitespace-nowrap">{new Date(r.attendance_date).toLocaleDateString('fr-FR')}</td>
                <td className="border border-slate-300 p-2">{r.project_name}</td>
                <td className="border border-slate-300 p-2">{r.employee_name}</td>
                <td className="border border-slate-300 p-2">{r.employee_phone || '-'}</td>
                <td className="border border-slate-300 p-2">{formatEmployeeType(r.employee_type)}</td>
                <td className="border border-slate-300 p-2">{r.presence_status}</td>
                <td className="border border-slate-300 p-2 text-right">{r.hours_worked > 0 ? r.hours_worked : '-'}</td>
                <td className="border border-slate-300 p-2 text-right">{r.day_fraction}</td>
                <td className="border border-slate-300 p-2">{r.notes || '-'}</td>
              </tr>
            ))}
            {reports.length === 0 && (
              <tr>
                <td colSpan={9} className="border border-slate-300 p-4 text-center">Aucune donnée</td>
              </tr>
            )}
          </tbody>
        </table>
        
        <div className="mt-4 text-xs text-slate-500 text-right">
          Généré le {new Date().toLocaleString('fr-FR')}
        </div>
      </div>
      
    </div>
  );
};
