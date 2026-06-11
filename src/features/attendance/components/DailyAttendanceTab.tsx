import { useState, useEffect } from 'react';
import { Save, AlertCircle, Users, Trash2, Calendar, MapPin, CheckCircle, XCircle } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { hrService } from '../../hr/services/hrService';
import { attendanceService } from '../services/attendanceService';
import type { Attendance, AttendanceItem, PresenceStatus, EmployeeForAttendance } from '../types';

export const DailyAttendanceTab = () => {
  const { profile } = useAuth();

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Form Data
  const [attendanceDate, setAttendanceDate] = useState(new Date().toISOString().split('T')[0]);
  const [projectId, setProjectId] = useState('');
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState<'brouillon' | 'valide' | 'annule'>('brouillon');

  // Related data
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  
  // Employees & Items
  const [availableEmployees, setAvailableEmployees] = useState<EmployeeForAttendance[]>([]);
  const [items, setItems] = useState<Partial<AttendanceItem>[]>([]);

  const [existingAttendanceId, setExistingAttendanceId] = useState<string | null>(null);
  const [historicalAttendances, setHistoricalAttendances] = useState<Attendance[]>([]);

  const fetchHistory = async () => {
    if (profile?.company_id) {
      try {
        const hist = await attendanceService.getAttendances(profile.company_id);
        setHistoricalAttendances(hist);
      } catch (err) {
        console.error("Erreur chargement historique:", err);
      }
    }
  };

  // Initial load
  useEffect(() => {
    if (profile?.company_id) {
      hrService.getActiveProjects(profile.company_id).then(setProjects).catch(console.error);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      fetchHistory();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.company_id]);

  const loadExistingAttendance = async (pId: string, date: string) => {
    if (!profile?.company_id || !pId) return;
    setLoading(true);
    try {
      const existing = await attendanceService.checkExistingAttendance(profile.company_id, pId, date);
      if (existing) {
        setExistingAttendanceId(existing.id);
        const { attendance, items: loadedItems } = await attendanceService.getAttendanceById(existing.id);
        setNotes(attendance.notes || '');
        setStatus(attendance.status);
        const availEmps = await attendanceService.getEmployeesForProjectAtDate(pId, date);
        setAvailableEmployees(availEmps);
        setItems(loadedItems);
      } else {
        setExistingAttendanceId(null);
        setNotes('');
        setStatus('brouillon');
        const availEmps = await attendanceService.getEmployeesForProjectAtDate(pId, date);
        setAvailableEmployees(availEmps);
        setItems([]);
      }
      setErrorMsg(null);
    } catch (err) {
      console.error("Erreur:", err);
      setErrorMsg("Erreur lors de la vérification du pointage.");
    } finally {
      setLoading(false);
    }
  };

  const handleDateChange = (newDate: string) => {
    setAttendanceDate(newDate);
    if (projectId) loadExistingAttendance(projectId, newDate);
  };

  const handleProjectChange = (newProjectId: string) => {
    setProjectId(newProjectId);
    if (newProjectId) {
      loadExistingAttendance(newProjectId, attendanceDate);
    } else {
      setAvailableEmployees([]);
      setItems([]);
      setExistingAttendanceId(null);
      setNotes('');
      setStatus('brouillon');
      setErrorMsg(null);
    }
  };

  const handleSelectAttendance = async (att: Attendance) => {
    setLoading(true);
    try {
      setAttendanceDate(att.attendance_date);
      setProjectId(att.project_id);

      if (!projects.some(p => p.id === att.project_id) && att.project?.name) {
        setProjects(prev => [...prev, { id: att.project_id, name: att.project!.name }]);
      }

      setExistingAttendanceId(att.id);
      
      const { attendance, items: loadedItems } = await attendanceService.getAttendanceById(att.id);
      setNotes(attendance.notes || '');
      setStatus(attendance.status);
      
      const availEmps = await attendanceService.getEmployeesForProjectAtDate(att.project_id, att.attendance_date);
      setAvailableEmployees(availEmps);
      
      setItems(loadedItems);
      setErrorMsg(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      console.error("Erreur lors du chargement de l'historique:", err);
      setErrorMsg("Erreur lors du chargement du pointage historique.");
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateItem = (employeeId: string, updates: Partial<AttendanceItem>) => {
    setItems(prev => prev.map(item => 
      item.employee_id === employeeId ? { ...item, ...updates } : item
    ));
  };

  const handleAddEmployee = (empId: string) => {
    if (!empId) return;
    if (items.some(i => i.employee_id === empId)) return;
    
    const emp = availableEmployees.find(e => e.id === empId);
    if (!emp) return;

    setItems([...items, {
      employee_id: emp.id,
      presence_status: 'present',
      hours_worked: 8,
      day_fraction: 1,
      notes: '',
      employee: { full_name: emp.full_name, job_title: emp.job_title }
    }]);
  };

  const handleImportTeam = () => {
    const unassigned = availableEmployees.filter(emp => !items.some(i => i.employee_id === emp.id));
    if (unassigned.length === 0) return;
    
    const newItems = unassigned.map(emp => ({
      employee_id: emp.id,
      presence_status: 'present' as PresenceStatus,
      hours_worked: 8,
      day_fraction: 1,
      notes: '',
      employee: { full_name: emp.full_name, job_title: emp.job_title }
    }));
    
    setItems([...items, ...newItems]);
  };

  const handleRemoveItem = async (itemId: string | undefined, employeeId: string) => {
    if (itemId) {
      if (!window.confirm("Cet employé a déjà été enregistré pour ce pointage. Voulez-vous vraiment le retirer définitivement ?")) {
        return;
      }
      try {
        await attendanceService.deleteAttendanceItem(itemId);
      } catch (err) {
        console.error("Erreur suppression ligne:", err);
        alert("Erreur lors de la suppression de la ligne.");
        return;
      }
    }
    setItems(items.filter(i => i.employee_id !== employeeId));
  };

  const markAll = (newStatus: PresenceStatus) => {
    setItems(prev => prev.map(item => ({
      ...item,
      presence_status: newStatus,
      hours_worked: newStatus === 'present' ? 8 : 0,
      day_fraction: newStatus === 'present' ? 1 : newStatus === 'demi_journee' ? 0.5 : 0
    })));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!profile?.company_id || !projectId) return;

    setErrorMsg(null);
    setSuccessMsg(null);
    setSaving(true);

    try {
      const attendanceData: Partial<Attendance> = {
        id: existingAttendanceId || undefined,
        project_id: projectId,
        attendance_date: attendanceDate,
        status: status,
        notes: notes || null
      };

      await attendanceService.saveAttendance(profile.company_id, profile.id, attendanceData, items);
      
      setSuccessMsg("Pointage enregistré avec succès.");
      fetchHistory();
      
      const existing = await attendanceService.checkExistingAttendance(profile.company_id, projectId, attendanceDate);
      if (existing) {
        setExistingAttendanceId(existing.id);
      }
    } catch (err: unknown) {
      console.error("Erreur sauvegarde:", err);
      if (err instanceof Error) {
        setErrorMsg(err.message || "Erreur lors de l'enregistrement du pointage.");
      } else {
        setErrorMsg("Erreur lors de l'enregistrement du pointage.");
      }
    } finally {
      setSaving(false);
      setTimeout(() => setSuccessMsg(null), 3000);
    }
  };

  const isReadOnly = status === 'valide';

  const getStatusBadge = (s: string) => {
    switch (s) {
      case 'valide':
        return <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-emerald-100 text-emerald-700 border border-emerald-200"><CheckCircle size={12}/> Validé</span>;
      case 'annule':
        return <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-red-100 text-red-700 border border-red-200"><XCircle size={12}/> Annulé</span>;
      default:
        return <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-amber-100 text-amber-700 border border-amber-200">Brouillon</span>;
    }
  };

  return (
    <div className="space-y-6">
      {(errorMsg || successMsg) && (
        <div className={`p-4 rounded-lg flex items-center gap-2 ${
          errorMsg ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'
        }`}>
          <AlertCircle size={20} />
          <p>{errorMsg || successMsg}</p>
        </div>
      )}

      {/* Cartes Projets du Jour */}
      <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
        <div className="flex items-center gap-4 mb-4">
          <label className="text-sm font-medium text-slate-700">Sélectionner la date :</label>
          <input
            type="date"
            disabled={saving}
            value={attendanceDate}
            onChange={(e) => handleDateChange(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 bg-white"
          />
        </div>
        
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {projects.map(p => {
            const histAtt = historicalAttendances.find(h => h.project_id === p.id && h.attendance_date === attendanceDate);
            const isSelected = projectId === p.id;
            
            return (
              <div 
                key={p.id}
                onClick={() => handleProjectChange(p.id)}
                className={`p-4 rounded-xl border cursor-pointer transition-all ${
                  isSelected 
                    ? 'border-blue-500 bg-blue-50 ring-1 ring-blue-500 shadow-sm' 
                    : 'border-slate-200 bg-white hover:border-blue-300 hover:shadow-sm'
                }`}
              >
                <div className="flex justify-between items-start mb-2">
                  <h3 className="font-semibold text-slate-800 line-clamp-1" title={p.name}>{p.name}</h3>
                  {histAtt ? getStatusBadge(histAtt.status) : (
                    <span className="text-xs text-slate-400 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                      Non créé
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-500 flex items-center gap-1">
                  <MapPin size={12} />
                  <span>Projet Actif</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {projectId && (
      <form onSubmit={handleSave} className="space-y-6">
        {/* EN TÊTE */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 relative">
          {loading && (
            <div className="absolute inset-0 bg-white/50 backdrop-blur-sm z-10 flex items-center justify-center rounded-xl">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            </div>
          )}
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="hidden">
              <input type="hidden" value={projectId} />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Statut</label>
              <select
                value={status}
                disabled={saving}
                onChange={(e) => setStatus(e.target.value as 'brouillon' | 'valide' | 'annule')}
                className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 bg-white disabled:bg-slate-50 disabled:text-slate-500"
              >
                <option value="brouillon">Brouillon</option>
                <option value="valide">Validé</option>
                <option value="annule">Annulé</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Notes générales</label>
              <textarea
                rows={1}
                disabled={isReadOnly || saving}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50 disabled:text-slate-500"
                placeholder="Conditions météo, incidents, observations..."
              />
            </div>
          </div>
        </div>

        {/* LIGNES EMPLOYÉS */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden relative">
          {loading && (
            <div className="absolute inset-0 bg-white/50 backdrop-blur-sm z-10 flex items-center justify-center">
            </div>
          )}
          
          {/* RÉSUMÉ EN TEMPS RÉEL */}
          <div className="bg-slate-800 text-white p-4 grid grid-cols-2 md:grid-cols-5 gap-4 text-sm">
            <div className="flex flex-col">
              <span className="text-slate-400">Total employés</span>
              <span className="font-semibold text-lg">{items.length}</span>
            </div>
            <div className="flex flex-col">
              <span className="text-emerald-400">Présents</span>
              <span className="font-semibold text-lg">{items.filter(i => i.presence_status === 'present').length}</span>
            </div>
            <div className="flex flex-col">
              <span className="text-red-400">Absents</span>
              <span className="font-semibold text-lg">{items.filter(i => i.presence_status === 'absent').length}</span>
            </div>
            <div className="flex flex-col">
              <span className="text-amber-400">Congé / Maladie</span>
              <span className="font-semibold text-lg">{items.filter(i => i.presence_status === 'conge' || i.presence_status === 'maladie').length}</span>
            </div>
            <div className="flex flex-col">
              <span className="text-blue-400">Heures totales</span>
              <span className="font-semibold text-lg">{items.reduce((sum, i) => sum + (i.hours_worked || 0), 0)} h</span>
            </div>
          </div>

          <div className="p-4 border-b border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Users className="text-slate-500" size={20} />
              <h2 className="text-lg font-medium text-slate-800">Grille de Pointage</h2>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {availableEmployees.filter(emp => !items.some(i => i.employee_id === emp.id)).length > 0 && (
                <>
                  <select
                    disabled={isReadOnly || saving}
                    onChange={(e) => {
                      handleAddEmployee(e.target.value);
                      e.target.value = '';
                    }}
                    className="px-3 py-1.5 text-sm border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 bg-white disabled:bg-slate-50 disabled:text-slate-500"
                  >
                    <option value="">+ Ajouter un employé...</option>
                    {availableEmployees
                      .filter(emp => !items.some(i => i.employee_id === emp.id))
                      .map(emp => (
                        <option key={emp.id} value={emp.id}>{emp.full_name}</option>
                      ))
                    }
                  </select>
                  <button
                    type="button"
                    onClick={handleImportTeam}
                    disabled={isReadOnly || saving}
                    className="px-3 py-1.5 text-sm bg-blue-50 text-blue-700 border border-blue-200 font-medium rounded hover:bg-blue-100 transition-colors disabled:opacity-50"
                  >
                    Importer l'équipe
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => markAll('present')}
                disabled={items.length === 0 || isReadOnly || saving}
                className="px-3 py-1.5 text-sm bg-emerald-100 text-emerald-700 font-medium rounded hover:bg-emerald-200 transition-colors disabled:opacity-50"
              >
                Tous présents
              </button>
              <button
                type="button"
                onClick={() => markAll('absent')}
                disabled={items.length === 0 || isReadOnly || saving}
                className="px-3 py-1.5 text-sm bg-red-100 text-red-700 font-medium rounded hover:bg-red-200 transition-colors disabled:opacity-50"
              >
                Tous absents
              </button>
            </div>
          </div>

          {items.length === 0 ? (
            <div className="p-8 text-center text-slate-500">
              La grille est vide. Veuillez ajouter un employé pour pointer sa présence.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-white border-b border-slate-200">
                    <th className="px-4 py-3 text-sm font-semibold text-slate-600">Employé</th>
                    <th className="px-4 py-3 text-sm font-semibold text-slate-600">Présence</th>
                    <th className="px-4 py-3 text-sm font-semibold text-slate-600 w-24">Heures</th>
                    <th className="px-4 py-3 text-sm font-semibold text-slate-600 w-24">Journée</th>
                    <th className="px-4 py-3 text-sm font-semibold text-slate-600">Notes</th>
                    <th className="px-4 py-3 text-sm font-semibold text-slate-600 w-16 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map(item => {
                    const empId = item.employee_id as string;
                    const empName = item.employee?.full_name || availableEmployees.find(e => e.id === empId)?.full_name || 'Inconnu';
                    const empJob = item.employee?.job_title || availableEmployees.find(e => e.id === empId)?.job_title || 'Non renseigné';
                    
                    const isAbsent = ['absent', 'conge', 'maladie'].includes(item.presence_status as string);

                    return (
                      <tr key={empId} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{empName}</div>
                          <div className="text-xs text-slate-500">{empJob}</div>
                        </td>
                        <td className="px-4 py-3">
                          <select
                            value={item.presence_status}
                            disabled={isReadOnly || saving}
                            onChange={(e) => {
                              const newStatus = e.target.value as PresenceStatus;
                              const isNowAbsent = ['absent', 'conge', 'maladie'].includes(newStatus);
                              handleUpdateItem(empId, { 
                                presence_status: newStatus,
                                hours_worked: isNowAbsent ? 0 : newStatus === 'demi_journee' ? 4 : 8,
                                day_fraction: isNowAbsent ? 0 : newStatus === 'demi_journee' ? 0.5 : 1
                              });
                            }}
                            className={`w-full px-2 py-1.5 text-sm border rounded-md focus:ring-2 focus:ring-blue-500 font-medium disabled:opacity-70 ${
                              item.presence_status === 'present' ? 'bg-emerald-50 border-emerald-200 text-emerald-700' :
                              item.presence_status === 'absent' ? 'bg-red-50 border-red-200 text-red-700' :
                              'bg-white border-slate-300 text-slate-700'
                            }`}
                          >
                            <option value="present">Présent</option>
                            <option value="absent">Absent</option>
                            <option value="demi_journee">Demi-journée</option>
                            <option value="heures">Heures</option>
                            <option value="conge">Congé</option>
                            <option value="maladie">Maladie</option>
                          </select>
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="number"
                            min="0"
                            step="0.5"
                            disabled={isAbsent || isReadOnly || saving}
                            value={item.hours_worked}
                            onChange={(e) => handleUpdateItem(empId, { hours_worked: parseFloat(e.target.value) || 0 })}
                            className="w-full px-2 py-1.5 text-sm border border-slate-300 rounded-md disabled:bg-slate-100 disabled:text-slate-400"
                          />
                          {item.hours_worked !== undefined && item.hours_worked > 12 && (
                            <div className="text-orange-500 flex items-center gap-1 mt-1 text-xs font-medium">
                              <AlertCircle size={12} />
                              <span>Nombre d'heures élevé, vérifiez la saisie.</span>
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="number"
                            min="0"
                            max="1"
                            step="0.25"
                            disabled={isAbsent || isReadOnly || saving}
                            value={item.day_fraction}
                            onChange={(e) => handleUpdateItem(empId, { day_fraction: parseFloat(e.target.value) || 0 })}
                            className="w-full px-2 py-1.5 text-sm border border-slate-300 rounded-md disabled:bg-slate-100 disabled:text-slate-400"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="text"
                            placeholder="Notes optionnelles..."
                            disabled={isReadOnly || saving}
                            value={item.notes || ''}
                            onChange={(e) => handleUpdateItem(empId, { notes: e.target.value })}
                            className="w-full px-2 py-1.5 text-sm border border-slate-300 rounded-md disabled:bg-slate-50 disabled:text-slate-500"
                          />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            disabled={isReadOnly || saving}
                            onClick={() => handleRemoveItem(item.id, empId)}
                            className="p-1.5 text-red-600 hover:bg-red-50 rounded transition-colors disabled:opacity-30 disabled:hover:bg-transparent"
                            title="Retirer du pointage"
                          >
                            <Trash2 size={16} />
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

        {/* ACTIONS */}
        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving || items.length === 0 || isReadOnly}
            className="flex items-center gap-2 bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
          >
            <Save size={20} />
            <span>{saving ? 'Enregistrement...' : 'Enregistrer le pointage'}</span>
          </button>
        </div>
      </form>
      )}

      {/* HISTORIQUE DU PROJET */}
      {!projectId && historicalAttendances.length > 0 && (
        <div className="mt-8 bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="p-6 border-b border-slate-200 bg-slate-50">
            <h2 className="text-lg font-bold text-slate-800">Historique récent (Tous les projets)</h2>
          </div>
          <div className="overflow-x-auto max-h-[400px] overflow-y-auto">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-white shadow-sm">
                <tr className="bg-white border-b border-slate-200">
                  <th className="px-6 py-4 text-sm font-semibold text-slate-600">Date</th>
                  <th className="px-6 py-4 text-sm font-semibold text-slate-600">Projet</th>
                  <th className="px-6 py-4 text-sm font-semibold text-slate-600">Statut</th>
                  <th className="px-6 py-4 text-sm font-semibold text-slate-600">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {historicalAttendances.slice(0, 10).map((att) => (
                  <tr 
                    key={att.id} 
                    className="hover:bg-blue-50 transition-colors cursor-pointer"
                    onClick={() => handleSelectAttendance(att)}
                  >
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2 font-medium text-slate-900">
                        <Calendar size={16} className="text-slate-400" />
                        {new Date(att.attendance_date).toLocaleDateString('fr-FR')}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2 font-medium text-slate-800">
                        <MapPin size={16} className="text-blue-500" />
                        {att.project?.name || 'Projet inconnu'}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      {getStatusBadge(att.status)}
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-sm text-slate-600 truncate max-w-[200px] block">
                        {att.notes || '-'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
