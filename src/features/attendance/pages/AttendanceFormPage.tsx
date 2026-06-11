import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Save, ArrowLeft, AlertCircle, Users, Trash2 } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { hrService } from '../../hr/services/hrService';
import { attendanceService } from '../services/attendanceService';
import type { Attendance, AttendanceItem, PresenceStatus, EmployeeForAttendance } from '../types';

export const AttendanceFormPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const isNew = id === 'new';

  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Form Data
  const [attendanceDate, setAttendanceDate] = useState(new Date().toISOString().split('T')[0]);
  const [projectId, setProjectId] = useState('');
  const [phaseId, setPhaseId] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState<'brouillon' | 'valide' | 'annule'>('valide');

  // Related data
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  const [phases, setPhases] = useState<{ id: string; name: string }[]>([]);
  
  // Employees & Items
  const [availableEmployees, setAvailableEmployees] = useState<EmployeeForAttendance[]>([]);
  const [items, setItems] = useState<Partial<AttendanceItem>[]>([]);

  // Duplicate Check
  const [existingAttendanceId, setExistingAttendanceId] = useState<string | null>(null);

  const loadExistingData = async (attId: string, companyId: string) => {
    setLoading(true);
    try {
      const projs = await hrService.getActiveProjects(companyId);
      setProjects(projs);

      const { attendance, items: loadedItems } = await attendanceService.getAttendanceById(attId);
      
      setAttendanceDate(attendance.attendance_date);
      setProjectId(attendance.project_id);
      setPhaseId(attendance.phase_id);
      setNotes(attendance.notes || '');
      setStatus(attendance.status);

      if (attendance.project_id) {
        const phs = await hrService.getProjectPhases(attendance.project_id);
        setPhases(phs);
      }

      // On charge la réserve des employés affectés à ce projet et cette date
      const availEmps = await attendanceService.getEmployeesForProjectAtDate(attendance.project_id, attendance.attendance_date);
      setAvailableEmployees(availEmps);
      
      // On affiche UNIQUEMENT ceux qui sont déjà enregistrés dans items
      setItems(loadedItems);

    } catch (err) {
      console.error("Erreur chargement:", err);
      setErrorMsg("Erreur lors du chargement du pointage.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (profile?.company_id) {
      if (isNew) {
        hrService.getActiveProjects(profile.company_id).then(setProjects).catch(console.error);
      } else if (id) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        loadExistingData(id, profile.company_id);
      }
    }
  }, [id, isNew, profile?.company_id]);

  // Load phases and employees when Project or Date changes (only for NEW)
  useEffect(() => {
    if (!isNew || !profile?.company_id) return;
    
    if (projectId) {
      // Charger les phases
      hrService.getProjectPhases(projectId).then(setPhases).catch(console.error);
      
      // Vérifier les doublons
      attendanceService.checkExistingAttendance(profile.company_id, projectId, attendanceDate)
        .then(existing => {
          if (existing) {
            setExistingAttendanceId(existing.id);
            setErrorMsg(`Un pointage existe déjà pour ce projet et cette date.`);
            setAvailableEmployees([]);
            setItems([]);
          } else {
            setExistingAttendanceId(null);
            setErrorMsg(null);
            attendanceService.getEmployeesForProjectAtDate(projectId, attendanceDate)
              .then(emps => {
                setAvailableEmployees(emps);
                // Ne pas remplir automatiquement la grille
                if (isNew) {
                  setItems([]);
                }
              })
              .catch(console.error);
          }
        });
    } else {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPhases([]);
      setPhaseId(null);
      setAvailableEmployees([]);
      setItems([]);
      setExistingAttendanceId(null);
      setErrorMsg(null);
    }
  }, [projectId, phaseId, attendanceDate, isNew, profile?.company_id]);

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

  const markAll = (status: PresenceStatus) => {
    setItems(prev => prev.map(item => ({
      ...item,
      presence_status: status,
      hours_worked: status === 'present' ? 8 : 0,
      day_fraction: status === 'present' ? 1 : status === 'demi_journee' ? 0.5 : 0
    })));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!profile?.company_id) return;

    if (existingAttendanceId) {
      setErrorMsg("Impossible de sauvegarder : un pointage existe déjà. Veuillez plutôt modifier le pointage existant.");
      return;
    }

    if (!projectId) {
      setErrorMsg("Veuillez sélectionner un projet.");
      return;
    }

    setErrorMsg(null);
    setSuccessMsg(null);
    setSaving(true);

    try {
      const attendanceData: Partial<Attendance> = {
        id: isNew ? undefined : id,
        project_id: projectId,
        phase_id: phaseId || null,
        attendance_date: attendanceDate,
        status: status,
        notes: notes || null
      };

      await attendanceService.saveAttendance(profile.company_id, profile.id, attendanceData, items);
      
      setSuccessMsg("Pointage enregistré avec succès. Redirection...");
      setTimeout(() => navigate('/attendance'), 1000);
    } catch (err: unknown) {
      console.error("Erreur sauvegarde:", err);
      if (err instanceof Error) {
        setErrorMsg(err.message || "Erreur lors de l'enregistrement du pointage.");
      } else {
        setErrorMsg("Erreur lors de l'enregistrement du pointage.");
      }
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Chargement...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button 
            onClick={() => navigate('/attendance')}
            className="p-2 hover:bg-slate-100 rounded-full transition-colors text-slate-600"
          >
            <ArrowLeft size={20} />
          </button>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold text-slate-800">
                {isNew ? 'Nouveau Pointage' : 'Modifier le pointage'}
              </h1>
              {status === 'valide' && (
                <span className="bg-emerald-100 text-emerald-800 text-xs font-semibold px-2.5 py-0.5 rounded-full border border-emerald-200">
                  Validé
                </span>
              )}
            </div>
            <p className="text-sm text-slate-500">Enregistrement des présences journalières</p>
          </div>
        </div>
        
        {existingAttendanceId && (
          <button
            onClick={() => navigate(`/attendance/${existingAttendanceId}`)}
            className="bg-amber-100 text-amber-700 px-4 py-2 rounded-lg font-medium hover:bg-amber-200 transition-colors"
          >
            Ouvrir le pointage existant
          </button>
        )}
      </div>

      {(errorMsg || successMsg) && (
        <div className={`p-4 rounded-lg flex items-center gap-2 ${
          errorMsg ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'
        }`}>
          <AlertCircle size={20} />
          <p>{errorMsg || successMsg}</p>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* EN TÊTE */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Date du pointage *</label>
              <input
                type="date"
                required
                disabled={!isNew}
                value={attendanceDate}
                onChange={(e) => setAttendanceDate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50 disabled:text-slate-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Projet *</label>
              <select
                required
                disabled={!isNew}
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 bg-white disabled:bg-slate-50 disabled:text-slate-500"
              >
                <option value="">Sélectionner un projet</option>
                {projects.map(p => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Phase indicative (Optionnelle)</label>
              <select
                disabled={!isNew || !projectId || phases.length === 0 || status === 'valide'}
                value={phaseId || ''}
                onChange={(e) => setPhaseId(e.target.value || null)}
                className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 bg-white disabled:bg-slate-50 disabled:text-slate-500"
              >
                <option value="">{phases.length === 0 ? 'Aucune phase' : 'Sélectionner une phase'}</option>
                {phases.map(ph => (
                  <option key={ph.id} value={ph.id}>{ph.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Statut</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'brouillon' | 'valide' | 'annule')}
                className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 bg-white"
              >
                <option value="brouillon">Brouillon</option>
                <option value="valide">Validé</option>
                <option value="annule">Annulé</option>
              </select>
            </div>
            <div className="lg:col-span-4">
              <label className="block text-sm font-medium text-slate-700 mb-1">Notes générales</label>
              <textarea
                rows={2}
                disabled={status === 'valide'}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50 disabled:text-slate-500"
                placeholder="Conditions météo, incidents, observations..."
              />
            </div>
          </div>
        </div>

        {/* LIGNES EMPLOYÉS */}
        {projectId && !existingAttendanceId && (
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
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
                <h2 className="text-lg font-medium text-slate-800">Grille de Pointage ({items.length})</h2>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {availableEmployees.filter(emp => !items.some(i => i.employee_id === emp.id)).length > 0 && (
                  <>
                    <select
                      disabled={status === 'valide'}
                      onChange={(e) => {
                        handleAddEmployee(e.target.value);
                        e.target.value = ''; // reset select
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
                      disabled={status === 'valide'}
                      className="px-3 py-1.5 text-sm bg-blue-50 text-blue-700 border border-blue-200 font-medium rounded hover:bg-blue-100 transition-colors disabled:opacity-50"
                    >
                      Importer l'équipe
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => markAll('present')}
                  disabled={items.length === 0 || status === 'valide'}
                  className="px-3 py-1.5 text-sm bg-emerald-100 text-emerald-700 font-medium rounded hover:bg-emerald-200 transition-colors disabled:opacity-50"
                >
                  Tous présents
                </button>
                <button
                  type="button"
                  onClick={() => markAll('absent')}
                  disabled={items.length === 0 || status === 'valide'}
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
                              disabled={status === 'valide'}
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
                              disabled={isAbsent || status === 'valide'}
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
                              disabled={isAbsent || status === 'valide'}
                              value={item.day_fraction}
                              onChange={(e) => handleUpdateItem(empId, { day_fraction: parseFloat(e.target.value) || 0 })}
                              className="w-full px-2 py-1.5 text-sm border border-slate-300 rounded-md disabled:bg-slate-100 disabled:text-slate-400"
                            />
                          </td>
                          <td className="px-4 py-3">
                            <input
                              type="text"
                              placeholder="Notes optionnelles..."
                              disabled={status === 'valide'}
                              value={item.notes || ''}
                              onChange={(e) => handleUpdateItem(empId, { notes: e.target.value })}
                              className="w-full px-2 py-1.5 text-sm border border-slate-300 rounded-md disabled:bg-slate-50 disabled:text-slate-500"
                            />
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              disabled={status === 'valide'}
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
        )}

        {/* ACTIONS */}
        <div className="flex justify-end gap-3 pt-4">
          <button
            type="button"
            onClick={() => navigate('/attendance')}
            className="px-4 py-2 text-slate-600 hover:text-slate-800 font-medium transition-colors"
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={saving || existingAttendanceId !== null || items.length === 0 || status === 'valide'}
            className="flex items-center gap-2 bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
          >
            <Save size={20} />
            <span>{saving ? 'Enregistrement...' : 'Enregistrer le pointage'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
