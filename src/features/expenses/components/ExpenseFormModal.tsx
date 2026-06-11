import { useState, useEffect } from 'react';
import { X, Upload } from 'lucide-react';
import type { Expense, ExpenseCategory, Project, ProjectPhase } from '../types';
import { expenseService } from '../services/expenseService';

interface Props {
  companyId: string;
  expense?: Expense;
  categories: ExpenseCategory[];
  onClose: () => void;
  onSave: () => void;
}

export const ExpenseFormModal = ({ companyId, expense, categories, onClose, onSave }: Props) => {
  const [amount, setAmount] = useState(expense?.amount?.toString() || '');
  const [expenseDate, setExpenseDate] = useState(expense?.expense_date || new Date().toISOString().split('T')[0]);
  const [categoryId, setCategoryId] = useState(expense?.category_id || '');
  const [description, setDescription] = useState(expense?.description || '');
  
  const [projectId, setProjectId] = useState(expense?.project_id || '');
  const [phaseId, setPhaseId] = useState(expense?.phase_id || '');
  
  const [projects, setProjects] = useState<Project[]>([]);
  const [phases, setPhases] = useState<ProjectPhase[]>([]);

  const [file, setFile] = useState<File | null>(null);
  
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const isReadOnly = expense && expense.source_type !== 'direct_expense';

  useEffect(() => {
    const fetchProjects = async () => {
      try {
        const data = await expenseService.getProjects(companyId);
        setProjects(data);
      } catch (err) {
        console.error("Erreur lors du chargement des projets:", err);
      }
    };
    fetchProjects();
  }, [companyId]);

  useEffect(() => {
    if (!projectId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPhases([]);
      setPhaseId('');
      return;
    }
    const fetchPhases = async () => {
      try {
        const data = await expenseService.getProjectPhases(projectId);
        setPhases(data);
        // Si la phase actuelle n'appartient pas au nouveau projet, on la réinitialise
        if (phaseId && !data.find(p => p.id === phaseId)) {
          setPhaseId('');
        }
      } catch (err) {
        console.error("Erreur lors du chargement des phases:", err);
      }
    };
    fetchPhases();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    if (!amount || Number(amount) <= 0) {
      setErrorMsg("Le montant doit être supérieur à 0");
      return;
    }

    setSaving(true);
    setErrorMsg('');
    try {
      // 1. Sauvegarder la dépense d'abord
      const savedExpense = await expenseService.saveExpense({
        id: expense?.id,
        company_id: companyId,
        amount: Number(amount),
        expense_date: expenseDate,
        category_id: categoryId || null,
        description: description || null,
        project_id: projectId || null,
        phase_id: projectId && phaseId ? phaseId : null,
        // Les champs restrictifs (source_type=direct_expense, payment_method=non_paye) sont forcés dans le service
      });

      // 2. Upload du fichier s'il y en a un
      if (file) {
        setUploading(true);
        const url = await expenseService.uploadJustificatif(file, companyId, savedExpense.id);
        // 3. Mettre à jour la dépense avec l'URL
        await expenseService.saveExpense({ id: savedExpense.id, justificatif_url: url });
      }

      onSave();
    } catch (err: unknown) {
      console.error(err);
      if (err instanceof Error) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg("Erreur inattendue lors de la sauvegarde.");
      }
    } finally {
      setSaving(false);
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex justify-between items-center p-6 border-b border-slate-100 shrink-0">
          <h2 className="text-xl font-bold text-slate-800">
            {expense ? (isReadOnly ? "Détails de la dépense dérivée" : "Modifier la dépense") : "Nouvelle dépense directe"}
          </h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 transition-colors">
            <X size={24} />
          </button>
        </div>

        <div className="overflow-y-auto p-6">
          {errorMsg && (
            <div className="mb-4 p-3 bg-red-50 text-red-600 border border-red-100 rounded-lg text-sm">
              {errorMsg}
            </div>
          )}

          {isReadOnly && (
            <div className="mb-6 p-4 bg-amber-50 text-amber-800 border border-amber-100 rounded-lg text-sm">
              Cette dépense provient d'une autre opération (<strong>{expense?.source_type}</strong>). Elle est affichée en lecture seule pour garantir l'intégrité des données.
            </div>
          )}

          <form id="expenseForm" onSubmit={handleSubmit} className="space-y-4">
            
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Projet / Chantier</label>
                <select
                  disabled={isReadOnly}
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50 disabled:text-slate-500"
                >
                  <option value="">Dépense générale entreprise</option>
                  {projects.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Phase</label>
                <select
                  disabled={isReadOnly || !projectId}
                  value={phaseId}
                  onChange={(e) => setPhaseId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50 disabled:text-slate-500"
                >
                  <option value="">Aucune phase</option>
                  {phases.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Montant (TND) *</label>
                <input
                  type="number"
                  step="0.001"
                  required
                  disabled={isReadOnly}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50 disabled:text-slate-500"
                  placeholder="0.000"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Date *</label>
                <input
                  type="date"
                  required
                  disabled={isReadOnly}
                  value={expenseDate}
                  onChange={(e) => setExpenseDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50 disabled:text-slate-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Catégorie</label>
              <select
                disabled={isReadOnly}
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50 disabled:text-slate-500"
              >
                <option value="">Sélectionner une catégorie...</option>
                {categories.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
              <textarea
                disabled={isReadOnly}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50 disabled:text-slate-500"
                placeholder="Détails de la dépense..."
              />
            </div>

            {!isReadOnly && (
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Justificatif</label>
                {expense?.justificatif_url ? (
                  <div className="flex items-center gap-2 mt-1">
                    <a href={expense.justificatif_url} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline text-sm">
                      Voir le justificatif actuel
                    </a>
                    <span className="text-slate-400 text-xs">(Sélectionnez un nouveau fichier pour le remplacer)</span>
                  </div>
                ) : null}
                <div className="mt-2 flex items-center justify-center w-full">
                  <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-slate-300 border-dashed rounded-lg cursor-pointer bg-slate-50 hover:bg-slate-100">
                    <div className="flex flex-col items-center justify-center pt-5 pb-6">
                      <Upload className="w-8 h-8 mb-2 text-slate-400" />
                      <p className="mb-2 text-sm text-slate-500">
                        <span className="font-semibold">Cliquez pour uploader</span> ou glissez-déposez
                      </p>
                      {file && <p className="text-xs text-blue-600 font-medium">{file.name}</p>}
                    </div>
                    <input 
                      type="file" 
                      className="hidden" 
                      onChange={(e) => setFile(e.target.files?.[0] || null)}
                      accept=".pdf,.jpg,.jpeg,.png"
                    />
                  </label>
                </div>
              </div>
            )}
            
            {isReadOnly && expense?.justificatif_url && (
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Justificatif</label>
                <a href={expense.justificatif_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-blue-600 bg-blue-50 px-3 py-2 rounded-lg hover:bg-blue-100 transition-colors text-sm font-medium">
                  <Upload size={16} />
                  Consulter le document
                </a>
              </div>
            )}

            <div className="p-3 bg-blue-50 rounded-lg text-xs text-blue-800 flex flex-col gap-1">
              <p><strong>Note :</strong> Cette dépense sera créée en statut <em>Brouillon</em>.</p>
              <p>Elle n'aura <strong>aucun impact</strong> sur la trésorerie. La méthode de paiement est fixée à "Non payé" par défaut.</p>
            </div>
          </form>
        </div>

        <div className="flex justify-end gap-3 p-6 border-t border-slate-100 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-slate-600 hover:text-slate-800 font-medium transition-colors"
          >
            Fermer
          </button>
          {!isReadOnly && (
            <button
              type="submit"
              form="expenseForm"
              disabled={saving || uploading}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium transition-colors disabled:opacity-50"
            >
              {uploading ? 'Upload en cours...' : saving ? 'Enregistrement...' : 'Enregistrer'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
