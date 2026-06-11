import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Save, Plus, CheckCircle, AlertTriangle, FileText, BarChart3, Edit, Building2, User } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { projectsService } from '../services/projectsService';
import type { Project, ProjectPhase, ProjectStatus, ProjectDashboardInfo } from '../types';

const STATUS_OPTIONS: { value: ProjectStatus, label: string }[] = [
  { value: 'brouillon', label: 'Brouillon' },
  { value: 'en_preparation', label: 'En préparation' },
  { value: 'en_cours', label: 'En cours' },
  { value: 'en_pause', label: 'En pause' },
  { value: 'termine', label: 'Terminé' },
  { value: 'cloture', label: 'Clôturé' },
  { value: 'annule', label: 'Annulé' }
];

const calculateProjectAutoProgress = (phases: ProjectPhase[]) => {
  const activePhases = phases.filter(p => p.status !== 'annule');
  if (activePhases.length === 0) return 0;
  
  const maxProgress = Math.max(...activePhases.map(p => Number(p.progress_percent) || 0));
  return Math.min(100, Math.max(0, maxProgress));
};

const getEffectiveProjectProgress = (p: Partial<Project>, autoProgress?: number) => {
  const auto = autoProgress !== undefined ? autoProgress : (Number(p.progress_auto) || 0);
  const manual = p.progress_manual;
  
  let val = (manual !== null && manual !== undefined) ? Number(manual) : auto;
  if (isNaN(val)) val = 0;
  return Math.min(100, Math.max(0, val));
};

export const ProjectDetailPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();
  
  const isNew = id === 'new';
  
  const [activeTab, setActiveTab] = useState<'general' | 'phases' | 'dashboard'>('general');
  const [isLoading, setIsLoading] = useState(!isNew);
  const [isSaving, setIsSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  
  const [project, setProject] = useState<Partial<Project>>({
    code: '',
    name: '',
    budget_planned: 0,
    progress_auto: 0,
    progress_final: 0,
    status: 'brouillon'
  });
  
  const [clients, setClients] = useState<{ id: string, name: string, tax_number?: string | null, is_active: boolean }[]>([]);
  const [profiles, setProfiles] = useState<{ id: string, full_name: string, is_active: boolean }[]>([]);
  
  const [phases, setPhases] = useState<ProjectPhase[]>([]);
  const [showPhaseForm, setShowPhaseForm] = useState(false);
  const [editingPhase, setEditingPhase] = useState<Partial<ProjectPhase> | null>(null);
  
  const [dashboard, setDashboard] = useState<ProjectDashboardInfo | null>(null);

  useEffect(() => {
    if (!profile?.company_id) return;

    const loadData = async () => {
      try {
        const [clientsData, profilesData] = await Promise.all([
          projectsService.getClients(profile.company_id),
          projectsService.getProfiles(profile.company_id)
        ]);
        setClients(clientsData);
        setProfiles(profilesData);

        if (!isNew && id) {
          const projectData = await projectsService.getProject(id);
          setProject(projectData);
          
          const phasesData = await projectsService.getPhases(id);
          setPhases(phasesData);
          
          const dashData = await projectsService.getDashboardInfo(id);
          setDashboard(dashData);
        }
      } catch (error) {
        console.error("Erreur chargement projet:", error);
        setErrorMessage("Impossible de charger les données du projet.");
      } finally {
        setIsLoading(false);
      }
    };
    
    loadData();
  }, [id, isNew, profile?.company_id]);

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile?.company_id) return;
    
    setSuccessMessage(null);
    setErrorMessage(null);
    setIsSaving(true);
    
    try {
      const finalVal = getEffectiveProjectProgress(project);
      
      const payloadToSave = {
        ...project,
        progress_final: finalVal
      };

      if (isNew) {
        await projectsService.createProject(profile.company_id, payloadToSave);
        setSuccessMessage("Projet créé avec succès. Redirection...");
        setTimeout(() => navigate('/projects'), 1500);
      } else if (id) {
        await projectsService.updateProject(id, payloadToSave);
        setSuccessMessage("Modifications enregistrées avec succès.");
        setTimeout(() => setSuccessMessage(null), 3000);
      }
    } catch (err) {
      const error = err as Error;
      console.error("Erreur enregistrement:", error);
      setErrorMessage(`Erreur lors de l'enregistrement : ${error.message || 'Erreur inconnue'}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSavePhase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !profile?.company_id || !editingPhase?.name) return;

    try {
      let newPhasesList: ProjectPhase[];
      if (editingPhase.id) {
        const updated = await projectsService.updatePhase(editingPhase.id, editingPhase);
        newPhasesList = phases.map(p => p.id === updated.id ? updated : p);
      } else {
        const newPhase = await projectsService.createPhase(profile.company_id, id, {
          ...editingPhase,
          sort_order: phases.length
        });
        newPhasesList = [...phases, newPhase];
      }
      setPhases(newPhasesList);
      
      const newAutoProgress = calculateProjectAutoProgress(newPhasesList);
      const newFinalProgress = getEffectiveProjectProgress(project, newAutoProgress);
      
      await projectsService.updateProject(id, {
        progress_auto: newAutoProgress,
        progress_final: newFinalProgress
      });
      
      setProject(prev => ({
        ...prev,
        progress_auto: newAutoProgress,
        progress_final: newFinalProgress
      }));

      const dashData = await projectsService.getDashboardInfo(id);
      setDashboard(dashData);

      setSuccessMessage("Phase ajoutée/modifiée.");
      setTimeout(() => setSuccessMessage(null), 3000);
      setShowPhaseForm(false);
      setEditingPhase(null);
    } catch (err) {
      console.error("Erreur phase:", err);
      setErrorMessage("Erreur lors de l'enregistrement de la phase.");
    }
  };

  if (isLoading) {
    return <div className="p-8 text-center text-slate-500">Chargement...</div>;
  }

  const availableClients = clients.filter(c => c.is_active || c.id === project.client_tier_id);
  const availableProfiles = profiles.filter(p => p.is_active || p.id === project.responsible_user_id);

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <button 
          onClick={() => navigate('/projects')}
          className="p-2 hover:bg-slate-200 rounded-full transition-colors text-slate-600"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {isNew ? 'Nouveau Projet' : `[${project.code}] ${project.name}`}
          </h1>
        </div>
      </div>

      {successMessage && (
        <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-md flex items-center gap-3">
          <CheckCircle className="w-5 h-5" />
          <span>{successMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-md flex items-center gap-3">
          <AlertTriangle className="w-5 h-5" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="border-b border-slate-200">
        <nav className="flex gap-4">
          <button
            onClick={() => setActiveTab('general')}
            className={`py-3 px-4 font-medium text-sm border-b-2 transition-colors ${
              activeTab === 'general' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            Général
          </button>
          {!isNew && (
            <>
              <button
                onClick={() => setActiveTab('phases')}
                className={`py-3 px-4 font-medium text-sm border-b-2 transition-colors flex items-center gap-2 ${
                  activeTab === 'phases' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                <FileText className="w-4 h-4" />
                Phases ({phases.length})
              </button>
              <button
                onClick={() => setActiveTab('dashboard')}
                className={`py-3 px-4 font-medium text-sm border-b-2 transition-colors flex items-center gap-2 ${
                  activeTab === 'dashboard' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                <BarChart3 className="w-4 h-4" />
                Tableau de bord
              </button>
            </>
          )}
        </nav>
      </div>

      {/* Tab Content */}
      <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6">
        
        {/* --- ONGLET GENERAL --- */}
        {activeTab === 'general' && (
          <form onSubmit={handleSaveGeneral} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Code projet *</label>
                <input
                  type="text"
                  required
                  value={project.code || ''}
                  onChange={e => setProject({...project, code: e.target.value})}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500"
                  placeholder="EX: PRJ-2026-001"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Nom du projet *</label>
                <input
                  type="text"
                  required
                  value={project.name || ''}
                  onChange={e => setProject({...project, name: e.target.value})}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Client</label>
                <div className="relative">
                  <Building2 className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <select
                    value={project.client_tier_id || ''}
                    onChange={e => setProject({...project, client_tier_id: e.target.value || undefined})}
                    className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 bg-white"
                  >
                    <option value="">Sélectionner un client</option>
                    {availableClients.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.name}{c.tax_number ? ` - Matricule: ${c.tax_number}` : ''}{!c.is_active ? ' (Inactif)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Responsable</label>
                <div className="relative">
                  <User className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <select
                    value={project.responsible_user_id || ''}
                    onChange={e => setProject({...project, responsible_user_id: e.target.value || undefined})}
                    className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 bg-white"
                  >
                    <option value="">Sélectionner un responsable</option>
                    {availableProfiles.map(p => (
                      <option key={p.id} value={p.id}>
                        {p.full_name} {!p.is_active ? '(Inactif)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Localisation</label>
                <input
                  type="text"
                  value={project.location || ''}
                  onChange={e => setProject({...project, location: e.target.value})}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Type de projet (texte libre)</label>
                <input
                  type="text"
                  value={project.project_type || ''}
                  onChange={e => setProject({...project, project_type: e.target.value})}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Date de début</label>
                <input
                  type="date"
                  value={project.start_date || ''}
                  onChange={e => setProject({...project, start_date: e.target.value})}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Date de fin prévue</label>
                <input
                  type="date"
                  value={project.planned_end_date || ''}
                  onChange={e => setProject({...project, planned_end_date: e.target.value})}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Statut *</label>
                <select
                  required
                  value={project.status || 'brouillon'}
                  onChange={e => setProject({...project, status: e.target.value as ProjectStatus})}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 bg-white"
                >
                  {STATUS_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Budget Prévu (TND)</label>
                <input
                  type="number"
                  step="0.001"
                  min="0"
                  value={project.budget_planned || 0}
                  onChange={e => setProject({...project, budget_planned: parseFloat(e.target.value)})}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="md:col-span-2 border-t pt-4 mt-2">
                <h3 className="font-semibold text-slate-800 mb-4">Avancement Global</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Avancement affiché (%)</label>
                    <input
                      type="number"
                      disabled
                      value={getEffectiveProjectProgress(project)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-md bg-slate-50 text-slate-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Correction manuelle globale (%)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      value={project.progress_manual ?? ''}
                      onChange={e => {
                        const val = e.target.value;
                        setProject({
                          ...project,
                          progress_manual: (val === '' ? null : parseFloat(val)) as unknown as number
                        });
                      }}
                      className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Calcul automatique depuis phases (%)</label>
                    <input
                      type="number"
                      disabled
                      value={project.progress_auto ?? 0}
                      className="w-full px-3 py-2 border border-slate-300 rounded-md bg-slate-50 text-slate-500"
                    />
                  </div>
                </div>
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-slate-700 mb-1">Description / Notes</label>
                <textarea
                  value={project.description || ''}
                  onChange={e => setProject({...project, description: e.target.value})}
                  rows={3}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500"
                />
              </div>

            </div>

            <div className="flex justify-end pt-4 border-t border-slate-200">
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-2 bg-blue-600 text-white px-6 py-2 rounded-md hover:bg-blue-700 transition-colors disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{isSaving ? 'Enregistrement...' : 'Enregistrer'}</span>
              </button>
            </div>
          </form>
        )}

        {/* --- ONGLET PHASES --- */}
        {activeTab === 'phases' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <button 
                onClick={() => { setEditingPhase({ status: 'brouillon', progress_percent: 0, budget_planned: 0 }); setShowPhaseForm(true); }}
                className="inline-flex items-center gap-2 bg-slate-100 text-slate-700 px-4 py-2 rounded-md hover:bg-slate-200 transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Ajouter une phase</span>
              </button>
            </div>
            
            {showPhaseForm && editingPhase && (
              <form onSubmit={handleSavePhase} className="bg-slate-50 p-4 rounded-lg border border-slate-200 space-y-4">
                <h3 className="font-medium text-slate-900">{editingPhase.id ? 'Modifier la phase' : 'Nouvelle phase'}</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Nom *</label>
                    <input type="text" required value={editingPhase.name || ''} onChange={e => setEditingPhase({...editingPhase, name: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-md" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Statut *</label>
                    <select value={editingPhase.status || 'brouillon'} onChange={e => setEditingPhase({...editingPhase, status: e.target.value as ProjectStatus})} className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white">
                      {STATUS_OPTIONS.map(opt => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Date début</label>
                    <input type="date" value={editingPhase.start_date || ''} onChange={e => setEditingPhase({...editingPhase, start_date: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-md" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Date fin</label>
                    <input type="date" value={editingPhase.planned_end_date || ''} onChange={e => setEditingPhase({...editingPhase, planned_end_date: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-md" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Budget prévu</label>
                    <input type="number" step="0.001" min="0" value={editingPhase.budget_planned || 0} onChange={e => setEditingPhase({...editingPhase, budget_planned: parseFloat(e.target.value)})} className="w-full px-3 py-2 border border-slate-300 rounded-md" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Avancement global atteint (%)</label>
                    <p className="text-xs text-slate-500 mb-1">Cette valeur représente l'avancement global atteint par le projet à cette phase.</p>
                    <input type="number" step="0.01" min="0" max="100" value={editingPhase.progress_percent ?? 0} onChange={e => setEditingPhase({...editingPhase, progress_percent: parseFloat(e.target.value)})} className="w-full px-3 py-2 border border-slate-300 rounded-md" />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
                    <textarea rows={2} value={editingPhase.description || ''} onChange={e => setEditingPhase({...editingPhase, description: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-md" />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-slate-700 mb-1">Observations</label>
                    <textarea rows={2} value={editingPhase.observation || ''} onChange={e => setEditingPhase({...editingPhase, observation: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-md" />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => { setShowPhaseForm(false); setEditingPhase(null); }} className="px-4 py-2 text-slate-600 hover:bg-slate-200 rounded-md transition-colors">Annuler</button>
                  <button type="submit" className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 transition-colors">Enregistrer</button>
                </div>
              </form>
            )}

            {!showPhaseForm && phases.length === 0 ? (
              <p className="text-slate-500 text-center py-8">Aucune phase enregistrée pour ce projet.</p>
            ) : !showPhaseForm && (
              <div className="space-y-3">
                {phases.map(phase => (
                  <div key={phase.id} className="border border-slate-200 rounded-lg p-4 flex justify-between items-center hover:bg-slate-50">
                    <div>
                      <h4 className="font-semibold text-slate-900">{phase.name}</h4>
                      <div className="flex items-center gap-3 text-sm text-slate-500 mt-1">
                        <span className="uppercase text-[10px] tracking-wider font-bold bg-slate-200 text-slate-700 px-2 py-0.5 rounded">
                          {STATUS_OPTIONS.find(o => o.value === phase.status)?.label || phase.status}
                        </span>
                        <span>Budget: {Number(phase.budget_planned).toLocaleString('fr-TN')} TND</span>
                        <span>Avancement: {phase.progress_percent ?? 0}%</span>
                      </div>
                    </div>
                    <button 
                      onClick={() => { setEditingPhase(phase); setShowPhaseForm(true); }}
                      className="p-2 text-blue-600 hover:bg-blue-50 rounded"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* --- ONGLET DASHBOARD --- */}
        {activeTab === 'dashboard' && dashboard && (
          <div className="space-y-6">
            <h2 className="text-lg font-semibold text-slate-900">Synthèse Financière et Avancement</h2>
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 border border-slate-200 rounded-lg bg-slate-50">
                <p className="text-sm text-slate-500 mb-1">Budget Prévu Total</p>
                <p className="text-2xl font-bold text-slate-900">{dashboard.totalBudget.toLocaleString('fr-TN')} TND</p>
              </div>
              <div className="p-4 border border-slate-200 rounded-lg bg-slate-50">
                <p className="text-sm text-slate-500 mb-1">Dépenses Cumulées</p>
                <p className="text-2xl font-bold text-red-600">{dashboard.totalExpenses > 0 ? dashboard.totalExpenses.toLocaleString('fr-TN') : '0'} TND</p>
              </div>
              <div className="p-4 border border-slate-200 rounded-lg bg-slate-50">
                <p className="text-sm text-slate-500 mb-1">Écart (Budget - Dépenses)</p>
                <p className={`text-2xl font-bold ${dashboard.totalBudget - dashboard.totalExpenses >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                  {(dashboard.totalBudget - dashboard.totalExpenses).toLocaleString('fr-TN')} TND
                </p>
              </div>
              <div className="p-4 border border-slate-200 rounded-lg bg-slate-50">
                <p className="text-sm text-slate-500 mb-1">Avancement Global</p>
                <div className="flex flex-col">
                  <p className="text-2xl font-bold text-blue-600">{getEffectiveProjectProgress(project)}%</p>
                  <p className="text-xs text-slate-500 mt-1">Calculé depuis phases: {project.progress_auto ?? 0}%</p>
                </div>
              </div>
            </div>

            <div className="mt-8">
              <h3 className="font-medium text-slate-900 mb-2">Statistiques des phases</h3>
              <p className="text-sm text-slate-600">
                Ce projet est découpé en <strong>{dashboard.phaseCount} phase(s)</strong>.
              </p>
            </div>
            
            {!dashboard.totalExpenses && (
              <div className="bg-blue-50 text-blue-700 p-4 rounded-md text-sm">
                Aucune dépense enregistrée sur ce projet pour le moment.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
