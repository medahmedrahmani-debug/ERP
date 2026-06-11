import { useState, useEffect, useMemo } from 'react';
import { Filter } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { attendanceService } from '../services/attendanceService';
import { hrService } from '../../hr/services/hrService';
import type { AttendanceReportItem } from '../types';

export const AttendanceReportsTab = () => {
  const { profile } = useAuth();
  
  const [loading, setLoading] = useState(false);
  const [reports, setReports] = useState<AttendanceReportItem[]>([]);
  
  // Filters
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [projectId, setProjectId] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [status, setStatus] = useState('tous');
  
  // Lookups
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  const [employees, setEmployees] = useState<{ id: string; full_name: string }[]>([]);

  useEffect(() => {
    if (profile?.company_id) {
      hrService.getActiveProjects(profile.company_id).then(setProjects).catch(console.error);
      hrService.getEmployees(profile.company_id).then(setEmployees).catch(console.error);
    }
  }, [profile?.company_id]);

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
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadReports();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.company_id, startDate, endDate, projectId, employeeId, status]);

  // Aggregation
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

    return { totalPresent, totalAbsent, totalHours, totalCongeMaladie };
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

  return (
    <div className="space-y-6">
      
      {/* Filters */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <div className="flex items-center gap-2 mb-4 text-slate-800 font-medium">
          <Filter size={18} />
          <h3>Filtres de recherche</h3>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Date début</label>
            <input 
              type="date"
              value={startDate}
              onChange={e => setStartDate(e.target.value)}
              className="w-full text-sm px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Date fin</label>
            <input 
              type="date"
              value={endDate}
              onChange={e => setEndDate(e.target.value)}
              className="w-full text-sm px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500"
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

      {/* Summary */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-center">
          <span className="text-sm font-medium text-slate-500">Total Présences (Jours)</span>
          <span className="text-2xl font-bold text-emerald-600">{summary.totalPresent}</span>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-center">
          <span className="text-sm font-medium text-slate-500">Total Absences (Jours)</span>
          <span className="text-2xl font-bold text-red-600">{summary.totalAbsent}</span>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-center">
          <span className="text-sm font-medium text-slate-500">Congés / Maladies</span>
          <span className="text-2xl font-bold text-amber-600">{summary.totalCongeMaladie}</span>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-center">
          <span className="text-sm font-medium text-slate-500">Total Heures</span>
          <span className="text-2xl font-bold text-blue-600">{summary.totalHours} h</span>
        </div>
      </div>

      {/* Results Table */}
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
                <th className="px-4 py-3 font-semibold text-slate-600 whitespace-nowrap">Statut</th>
                <th className="px-4 py-3 font-semibold text-slate-600 whitespace-nowrap text-right">Heures</th>
                <th className="px-4 py-3 font-semibold text-slate-600 whitespace-nowrap text-right">Journée</th>
                <th className="px-4 py-3 font-semibold text-slate-600">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reports.length === 0 && !loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    Aucun résultat trouvé pour ces filtres.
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
                      {formatStatus(r.presence_status)}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-slate-700">
                      {r.hours_worked}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-600">
                      {r.day_fraction}
                    </td>
                    <td className="px-4 py-3 text-slate-600 truncate max-w-[200px]" title={r.notes || ''}>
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
  );
};
