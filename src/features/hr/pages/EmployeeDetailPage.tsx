import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Save, ArrowLeft, Briefcase, Calendar, AlertCircle, Plus, MapPin } from 'lucide-react';
import { hrService } from '../services/hrService';
import type { Employee, EmployeeProjectAssignment, EmployeeType, PaymentType } from '../types';
import { useAuth } from '../../../contexts/AuthContext';

export const EmployeeDetailPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const isNew = id === 'new';

  const [activeTab, setActiveTab] = useState<'general' | 'assignments'>('general');
  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // General tab state
  const [employee, setEmployee] = useState<Partial<Employee>>({
    full_name: '',
    phone: '',
    cin: '',
    job_title: '',
    employee_type: 'ouvrier',
    payment_type: 'journalier',
    daily_rate: null,
    monthly_salary: null,
    hourly_rate: null,
    is_active: true,
    notes: ''
  });

  // Assignments tab state
  const [assignments, setAssignments] = useState<EmployeeProjectAssignment[]>([]);
  const [projects, setProjects] = useState<{ id: string; name: string; status: string }[]>([]);
  const [phases, setPhases] = useState<{ id: string; name: string }[]>([]);
  
  const [showAssignForm, setShowAssignForm] = useState(false);
  const [editingAssignment, setEditingAssignment] = useState<Partial<EmployeeProjectAssignment> | null>(null);

  // Initial assignment state
  const [initialAssignment, setInitialAssignment] = useState({
    active: false,
    project_id: '',
    phase_id: null as string | null,
    start_date: new Date().toISOString().split('T')[0],
    notes: ''
  });
  const [initialPhases, setInitialPhases] = useState<{ id: string; name: string }[]>([]);

  const loadData = async (empId: string, compId: string) => {
    setLoading(true);
    try {
      const [empData, assignsData, projsData] = await Promise.all([
        hrService.getEmployee(empId),
        hrService.getEmployeeAssignments(empId),
        hrService.getActiveProjects(compId)
      ]);
      setEmployee(empData);
      setAssignments(assignsData);
      setProjects(projsData);
    } catch (err) {
      console.error("Erreur chargement employé:", err);
      setErrorMsg("Impossible de charger les données de l'employé.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (profile?.company_id) {
      if (!isNew && id) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        loadData(id, profile.company_id);
      } else {
        hrService.getActiveProjects(profile.company_id).then(setProjects).catch(console.error);
      }
    }
  }, [id, profile?.company_id, isNew]);

  // When selected project changes in standard assignment form
  useEffect(() => {
    if (editingAssignment?.project_id) {
      hrService.getProjectPhases(editingAssignment.project_id).then(setPhases).catch(console.error);
    } else {
      // Réinitialisation volontaire du champ phase lorsque le projet sélectionné change.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPhases([]);
    }
  }, [editingAssignment?.project_id]);

  // When selected project changes in initial assignment
  useEffect(() => {
    if (initialAssignment.project_id) {
      hrService.getProjectPhases(initialAssignment.project_id).then(setInitialPhases).catch(console.error);
    } else {
      // Réinitialisation volontaire du champ phase lorsque le projet sélectionné change.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setInitialPhases([]);
      setInitialAssignment(prev => ({ ...prev, phase_id: null }));
    }
  }, [initialAssignment.project_id]);

  const isActiveAssignment = (assignment: EmployeeProjectAssignment | Partial<EmployeeProjectAssignment>) => {
    if (!assignment.end_date) return true;
    const today = new Date().toISOString().split('T')[0];
    return assignment.end_date > today;
  };

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!profile?.company_id) return;

    if (isNew && initialAssignment.active && !initialAssignment.project_id) {
      setErrorMsg("Veuillez sélectionner un projet pour l'affectation initiale, ou décocher la case.");
      return;
    }

    setErrorMsg(null);
    setSuccessMsg(null);
    setSaving(true);

    try {
      if (isNew) {
        const created = await hrService.createEmployee(profile.company_id, employee);
        
        if (initialAssignment.active && initialAssignment.project_id) {
          try {
            await hrService.createAssignment(profile.company_id, {
              employee_id: created.id,
              project_id: initialAssignment.project_id,
              phase_id: initialAssignment.phase_id,
              start_date: initialAssignment.start_date,
              notes: initialAssignment.notes
            });
            setSuccessMsg("Employé et affectation créés avec succès. Redirection...");
            setTimeout(() => navigate('/rh/employees'), 1000);
          } catch (assignErr) {
            console.error("Erreur création affectation initiale:", assignErr);
            setErrorMsg("Employé créé, mais l’affectation n’a pas été enregistrée.");
            // On bascule la route sans rediriger pour passer en mode édition et éviter un doublon
            navigate(`/rh/employees/${created.id}`, { replace: true });
            setSaving(false);
          }
        } else {
          setSuccessMsg("Employé créé avec succès. Redirection...");
          setTimeout(() => navigate('/rh/employees'), 1000);
        }
      } else if (id) {
        await hrService.updateEmployee(id, employee);
        setSuccessMsg("Modifications enregistrées avec succès. Retour à la liste...");
        setTimeout(() => navigate('/rh/employees'), 1000);
      }
    } catch (err) {
      console.error("Erreur sauvegarde:", err);
      setErrorMsg("Erreur lors de l'enregistrement de l'employé.");
      setSaving(false);
    }
  };

  const handleSaveAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile?.company_id || !id || !editingAssignment?.project_id) return;

    // Check for existing active assignment
    if (!editingAssignment.id && isActiveAssignment(editingAssignment)) {
      const hasActive = assignments.some(isActiveAssignment);
      if (hasActive) {
        const confirm = window.confirm("Cet employé a déjà une affectation active. Voulez-vous ajouter une autre affectation ?");
        if (!confirm) return;
      }
    }

    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      if (editingAssignment.id) {
        const updated = await hrService.updateAssignment(editingAssignment.id, editingAssignment);
        setAssignments(prev => prev.map(a => a.id === updated.id ? updated : a));
      } else {
        const created = await hrService.createAssignment(profile.company_id, {
          ...editingAssignment,
          employee_id: id
        });
        setAssignments(prev => [created, ...prev]);
      }
      setShowAssignForm(false);
      setEditingAssignment(null);
      setSuccessMsg("Affectation enregistrée.");
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err) {
      console.error("Erreur sauvegarde affectation:", err);
      setErrorMsg("Erreur lors de l'enregistrement de l'affectation.");
    }
  };

  const terminateAssignment = async (assignment: EmployeeProjectAssignment) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const today = new Date().toISOString().split('T')[0];
      const updated = await hrService.updateAssignment(assignment.id, { end_date: today });
      setAssignments(prev => prev.map(a => a.id === updated.id ? updated : a));
      setSuccessMsg("Affectation terminée avec succès.");
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err) {
      console.error("Erreur clôture affectation:", err);
      setErrorMsg("Erreur lors de la clôture de l'affectation.");
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Chargement...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <button 
          onClick={() => navigate('/rh/employees')}
          className="p-2 hover:bg-slate-100 rounded-full transition-colors text-slate-600"
        >
          <ArrowLeft size={20} />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-slate-800">
            {isNew ? 'Nouvel Employé' : employee.full_name}
          </h1>
          <p className="text-sm text-slate-500">
            {isNew ? 'Création d\'une fiche personnel' : employee.job_title || 'Gestion de l\'employé'}
          </p>
        </div>
      </div>

      {(errorMsg || successMsg) && (
        <div className={`p-4 rounded-lg flex items-center gap-2 ${
          errorMsg ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'
        }`}>
          <AlertCircle size={20} />
          <p>{errorMsg || successMsg}</p>
        </div>
      )}

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        {!isNew && (
          <div className="flex border-b border-slate-200">
            <button
              onClick={() => setActiveTab('general')}
              className={`flex-1 sm:flex-none px-6 py-4 text-sm font-medium border-b-2 transition-colors ${
                activeTab === 'general'
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              Informations Générales
            </button>
            <button
              onClick={() => setActiveTab('assignments')}
              className={`flex-1 sm:flex-none px-6 py-4 text-sm font-medium border-b-2 transition-colors ${
                activeTab === 'assignments'
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              Affectations Projets
            </button>
          </div>
        )}

        <div className="p-6">
          {/* TAB: GENERAL */}
          {activeTab === 'general' && (
            <form onSubmit={handleSaveGeneral} className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Nom Complet *</label>
                  <input
                    type="text"
                    required
                    value={employee.full_name || ''}
                    onChange={e => setEmployee({ ...employee, full_name: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Téléphone</label>
                  <input
                    type="tel"
                    value={employee.phone || ''}
                    onChange={e => setEmployee({ ...employee, phone: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Fonction / Poste</label>
                  <input
                    type="text"
                    value={employee.job_title || ''}
                    onChange={e => setEmployee({ ...employee, job_title: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Type d'employé *</label>
                  <select
                    required
                    value={employee.employee_type || 'ouvrier'}
                    onChange={e => setEmployee({ ...employee, employee_type: e.target.value as EmployeeType })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 bg-white"
                  >
                    <option value="ouvrier">Ouvrier</option>
                    <option value="employe_bureau">Employé de bureau</option>
                    <option value="chef_chantier">Chef de chantier</option>
                    <option value="chauffeur">Chauffeur</option>
                    <option value="conducteur_engin">Conducteur d'engin</option>
                    <option value="autre">Autre</option>
                  </select>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200">
                <h3 className="text-lg font-medium text-slate-800 mb-4">Rémunération</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Type de rémunération *</label>
                    <select
                      required
                      value={employee.payment_type || 'journalier'}
                      onChange={e => {
                        const newType = e.target.value as PaymentType;
                        setEmployee({ 
                          ...employee, 
                          payment_type: newType,
                          daily_rate: newType !== 'journalier' ? null : employee.daily_rate,
                          monthly_salary: newType !== 'mensuel' ? null : employee.monthly_salary,
                          hourly_rate: newType !== 'horaire' ? null : employee.hourly_rate
                        });
                      }}
                      className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 bg-white"
                    >
                      <option value="journalier">Journalier</option>
                      <option value="mensuel">Mensuel</option>
                      <option value="horaire">Horaire</option>
                    </select>
                  </div>
                  <div>
                    {employee.payment_type === 'journalier' && (
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Taux Journalier (TND)</label>
                        <input
                          type="number"
                          step="0.001"
                          min="0"
                          value={employee.daily_rate ?? ''}
                          onChange={e => setEmployee({ ...employee, daily_rate: e.target.value ? parseFloat(e.target.value) : null })}
                          className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    )}
                    {employee.payment_type === 'mensuel' && (
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Salaire Mensuel (TND)</label>
                        <input
                          type="number"
                          step="0.001"
                          min="0"
                          value={employee.monthly_salary ?? ''}
                          onChange={e => setEmployee({ ...employee, monthly_salary: e.target.value ? parseFloat(e.target.value) : null })}
                          className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    )}
                    {employee.payment_type === 'horaire' && (
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Taux Horaire (TND)</label>
                        <input
                          type="number"
                          step="0.001"
                          min="0"
                          value={employee.hourly_rate ?? ''}
                          onChange={e => setEmployee({ ...employee, hourly_rate: e.target.value ? parseFloat(e.target.value) : null })}
                          className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">CIN</label>
                    <input
                      type="text"
                      value={employee.cin || ''}
                      onChange={e => setEmployee({ ...employee, cin: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="flex items-center gap-2 mt-6 cursor-pointer w-max">
                      <input
                        type="checkbox"
                        checked={employee.is_active ?? true}
                        onChange={e => setEmployee({ ...employee, is_active: e.target.checked })}
                        className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                      />
                      <span className="text-sm font-medium text-slate-700">Employé actif</span>
                    </label>
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-slate-700 mb-1">Notes internes</label>
                    <textarea
                      rows={3}
                      value={employee.notes || ''}
                      onChange={e => setEmployee({ ...employee, notes: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>
              </div>

              {/* Initial Assignment Section for New Employee */}
              {isNew && (
                <div className="pt-6 border-t border-slate-200">
                  <div className="bg-slate-50 p-6 rounded-lg border border-slate-200">
                    <div className="flex items-center gap-3 mb-4">
                      <Briefcase className="text-blue-600" size={24} />
                      <h3 className="text-lg font-medium text-slate-800">Affectation initiale optionnelle</h3>
                    </div>
                    
                    <label className="flex items-center gap-2 mb-6 cursor-pointer w-max">
                      <input
                        type="checkbox"
                        checked={initialAssignment.active}
                        onChange={e => setInitialAssignment({ ...initialAssignment, active: e.target.checked })}
                        className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                      />
                      <span className="text-sm font-medium text-slate-800">Affecter cet employé maintenant</span>
                    </label>

                    {initialAssignment.active && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-sm font-medium text-slate-700 mb-1">Projet *</label>
                          <select
                            required={initialAssignment.active}
                            value={initialAssignment.project_id}
                            onChange={e => setInitialAssignment({ ...initialAssignment, project_id: e.target.value })}
                            className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 bg-white"
                          >
                            <option value="">Sélectionner un projet</option>
                            {projects.map(p => (
                              <option key={p.id} value={p.id}>{p.name} ({p.status})</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-slate-700 mb-1">Phase indicative (optionnelle)</label>
                          <select
                            value={initialAssignment.phase_id || ''}
                            onChange={e => setInitialAssignment({ ...initialAssignment, phase_id: e.target.value || null })}
                            disabled={!initialAssignment.project_id || initialPhases.length === 0}
                            className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white disabled:bg-slate-100 disabled:text-slate-500 focus:ring-2 focus:ring-blue-500"
                          >
                            <option value="">{initialPhases.length === 0 ? 'Aucune phase' : 'Sélectionner une phase'}</option>
                            {initialPhases.map(ph => (
                              <option key={ph.id} value={ph.id}>{ph.name}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-slate-700 mb-1">Date de début</label>
                          <input
                            type="date"
                            value={initialAssignment.start_date}
                            onChange={e => setInitialAssignment({ ...initialAssignment, start_date: e.target.value })}
                            className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500"
                          />
                        </div>
                        <div className="md:col-span-2">
                          <label className="block text-sm font-medium text-slate-700 mb-1">Rôle / Notes d'affectation</label>
                          <input
                            type="text"
                            value={initialAssignment.notes}
                            onChange={e => setInitialAssignment({ ...initialAssignment, notes: e.target.value })}
                            placeholder="Ex: Chef d'équipe, Conducteur pelle..."
                            className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="pt-6 border-t border-slate-200 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => navigate('/rh/employees')}
                  className="px-4 py-2 text-slate-600 hover:text-slate-800 font-medium transition-colors"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex items-center gap-2 bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
                >
                  <Save size={20} />
                  <span>{saving ? 'Enregistrement...' : 'Enregistrer'}</span>
                </button>
              </div>
            </form>
          )}

          {/* TAB: ASSIGNMENTS */}
          {activeTab === 'assignments' && !isNew && (
            <div className="space-y-6">
              <div className="flex justify-between items-center">
                <h3 className="text-lg font-medium text-slate-800">Historique des affectations</h3>
                <button
                  onClick={() => {
                    const activeAssignExists = assignments.some(isActiveAssignment);
                    if (activeAssignExists) {
                      const proceed = window.confirm("Cet employé a déjà une affectation active. Voulez-vous ajouter une autre affectation ?");
                      if (!proceed) return;
                    }
                    setEditingAssignment({ project_id: '', phase_id: null, start_date: new Date().toISOString().split('T')[0], end_date: null, notes: '' });
                    setShowAssignForm(true);
                  }}
                  className="text-white bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 transition-colors"
                >
                  <Plus size={16} />
                  Ajouter Affectation
                </button>
              </div>

              {showAssignForm && editingAssignment && (
                <form onSubmit={handleSaveAssignment} className="bg-slate-50 p-6 rounded-lg border border-slate-200 shadow-sm">
                  <h4 className="font-medium text-slate-800 mb-4 text-lg">
                    {editingAssignment.id ? 'Modifier l\'affectation' : 'Nouvelle affectation'}
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">Projet *</label>
                      <select
                        required
                        value={editingAssignment.project_id || ''}
                        onChange={e => setEditingAssignment({ ...editingAssignment, project_id: e.target.value, phase_id: null })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="">Sélectionner un projet</option>
                        {projects.map(p => (
                          <option key={p.id} value={p.id}>{p.name} ({p.status})</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">Phase indicative (optionnelle)</label>
                      <select
                        value={editingAssignment.phase_id || ''}
                        onChange={e => setEditingAssignment({ ...editingAssignment, phase_id: e.target.value || null })}
                        disabled={!editingAssignment.project_id || phases.length === 0}
                        className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white disabled:bg-slate-100 disabled:text-slate-500 focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="">{phases.length === 0 ? 'Aucune phase' : 'Sélectionner une phase'}</option>
                        {phases.map(ph => (
                          <option key={ph.id} value={ph.id}>{ph.name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">Date de début</label>
                      <input
                        type="date"
                        value={editingAssignment.start_date || ''}
                        onChange={e => setEditingAssignment({ ...editingAssignment, start_date: e.target.value || null })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">Date de fin</label>
                      <input
                        type="date"
                        value={editingAssignment.end_date || ''}
                        onChange={e => setEditingAssignment({ ...editingAssignment, end_date: e.target.value || null })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-sm font-medium text-slate-700 mb-1">Rôle / Notes d'affectation</label>
                      <input
                        type="text"
                        value={editingAssignment.notes || ''}
                        onChange={e => setEditingAssignment({ ...editingAssignment, notes: e.target.value })}
                        placeholder="Ex: Chef d'équipe, Conducteur pelle..."
                        className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>
                  <div className="mt-6 flex justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => { setShowAssignForm(false); setEditingAssignment(null); }}
                      className="px-4 py-2 text-slate-600 hover:bg-slate-200 rounded-lg text-sm font-medium transition-colors"
                    >
                      Annuler
                    </button>
                    <button
                      type="submit"
                      className="px-6 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors shadow-sm"
                    >
                      Enregistrer l'affectation
                    </button>
                  </div>
                </form>
              )}

              {assignments.length === 0 ? (
                <div className="p-12 text-center bg-slate-50 rounded-xl border border-slate-200">
                  <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center mx-auto mb-4 shadow-sm border border-slate-100">
                    <MapPin className="text-slate-400" size={24} />
                  </div>
                  <p className="text-slate-600 font-medium">Aucune affectation pour le moment.</p>
                  <p className="text-slate-500 text-sm mt-1">Vous pouvez affecter cet employé à un projet.</p>
                </div>
              ) : (
                <div className="grid gap-4">
                  {assignments.map(assign => {
                    const active = isActiveAssignment(assign);
                    return (
                      <div key={assign.id} className={`p-5 border rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4 transition-all ${active ? 'border-blue-200 bg-blue-50/30 shadow-sm' : 'border-slate-200 bg-slate-50 opacity-90'}`}>
                        <div>
                          <div className="flex items-center gap-3 mb-2">
                            <div className={`p-2 rounded-lg ${active ? 'bg-blue-100 text-blue-600' : 'bg-slate-200 text-slate-500'}`}>
                              <Briefcase size={20} />
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-800 text-lg">
                                  {assign.project?.name || 'Projet inconnu'}
                                </span>
                                {active ? (
                                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-700 uppercase tracking-wide border border-emerald-200">
                                    Active
                                  </span>
                                ) : (
                                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-200 text-slate-600 uppercase tracking-wide border border-slate-300">
                                    Terminée
                                  </span>
                                )}
                              </div>
                              {assign.phase?.name && <div className="text-sm text-slate-600 font-medium">Phase: {assign.phase.name}</div>}
                            </div>
                          </div>
                          <div className="pl-12">
                            <div className="text-sm text-slate-600 flex items-center gap-2 mb-1">
                              <Calendar size={14} className="text-slate-400" />
                              <span>
                                Du <span className="font-medium">{assign.start_date ? new Date(assign.start_date).toLocaleDateString('fr-FR') : '-'}</span> au <span className="font-medium">{assign.end_date ? new Date(assign.end_date).toLocaleDateString('fr-FR') : 'Présent'}</span>
                              </span>
                            </div>
                            {assign.notes && (
                              <p className="text-sm text-slate-500 mt-2 bg-white px-3 py-2 rounded border border-slate-100">
                                <span className="font-medium">Rôle / Notes :</span> {assign.notes}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-3 md:pl-4 md:border-l md:border-slate-200 self-stretch md:flex-col md:justify-center">
                          <button
                            onClick={() => { setEditingAssignment(assign); setShowAssignForm(true); }}
                            className="text-sm text-slate-700 hover:text-blue-600 font-medium px-4 py-2 hover:bg-slate-100 rounded-lg transition-colors w-full text-center"
                          >
                            Modifier
                          </button>
                          {active && (
                            <button
                              onClick={() => terminateAssignment(assign)}
                              className="text-sm text-red-600 hover:text-red-700 font-medium bg-red-50 hover:bg-red-100 border border-red-100 px-4 py-2 rounded-lg transition-colors w-full text-center"
                            >
                              Terminer
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
