import { useState } from 'react';
import { X, AlertCircle } from 'lucide-react';
import type { Expense, ExpenseStatus } from '../types';
import { expenseService } from '../services/expenseService';
import { useAuth } from '../../../contexts/AuthContext';

interface Props {
  expense: Expense;
  onClose: () => void;
  onSave: () => void;
}

export const ExpenseValidationModal = ({ expense, onClose, onSave }: Props) => {
  const { profile } = useAuth();
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!profile) return null;

  const handleAction = async (newStatus: ExpenseStatus, isReject: boolean = false) => {
    setSaving(true);
    setErrorMsg('');

    try {
      const updates: Partial<Expense> = {};
      
      if (isReject) {
        updates.rejected_by = profile.id;
        updates.rejected_at = new Date().toISOString();
        updates.rejection_reason = comment;
      } else {
        if (newStatus === 'en_attente_directeur') {
          updates.chef_chantier_validated_by = profile.id;
          updates.chef_chantier_validated_at = new Date().toISOString();
          updates.chef_chantier_comment = comment;
        } else if (newStatus === 'validee') {
          updates.director_validated_by = profile.id;
          updates.director_validated_at = new Date().toISOString();
          updates.director_comment = comment;
          
          // Vérification de sécurité avant envoi au backend
          if (!expense.justificatif_url) {
            throw new Error("Validation impossible : le justificatif est obligatoire pour la validation finale.");
          }
          if (!expense.chef_chantier_validated_by && !updates.chef_chantier_validated_by) {
            // Si le directeur valide directement, on force aussi sa validation en tant que chef pour respecter le CHECK DB
            updates.chef_chantier_validated_by = profile.id;
            updates.chef_chantier_validated_at = new Date().toISOString();
          }
        }
      }

      await expenseService.updateStatus(expense.id, newStatus, updates);
      onSave();
    } catch (err: unknown) {
      console.error(err);
      if (err instanceof Error) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg("Erreur inattendue lors de la validation.");
      }
    } finally {
      setSaving(false);
    }
  };

  const renderActions = () => {
    const userRole = profile.roles?.name;
    const isCreator = profile.id === expense.created_by;

    switch (expense.status) {
      case 'brouillon': {
        const canSubmit = userRole === 'Admin' || isCreator;
        if (!canSubmit) {
          return <span className="text-sm font-medium text-slate-500 py-2">Action réservée au créateur ou à l'Admin.</span>;
        }
        return (
          <>
            <button
              onClick={() => handleAction('en_attente_chef_chantier')}
              disabled={saving}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium"
            >
              Soumettre au Chef de Chantier
            </button>
            <button
              onClick={() => handleAction('annulee', true)}
              disabled={saving}
              className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 font-medium"
            >
              Annuler la dépense
            </button>
          </>
        );
      }
      case 'en_attente_chef_chantier': {
        const canValidateChef = userRole === 'Admin' || userRole === 'Chef Chantier';
        if (!canValidateChef) {
          return <span className="text-sm font-medium text-amber-600 py-2">Action réservée au rôle Chef Chantier.</span>;
        }
        return (
          <>
            <button
              onClick={() => handleAction('en_attente_directeur')}
              disabled={saving}
              className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 font-medium"
            >
              Valider (Chef)
            </button>
            <button
              onClick={() => handleAction('rejetee', true)}
              disabled={saving || !comment}
              className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 font-medium disabled:opacity-50"
              title={!comment ? "Un commentaire est requis pour rejeter" : ""}
            >
              Rejeter
            </button>
          </>
        );
      }
      case 'en_attente_directeur': {
        const canValidateDirector = userRole === 'Admin' || userRole === 'Directeur';
        if (!canValidateDirector) {
          return <span className="text-sm font-medium text-orange-600 py-2">Action réservée au rôle Directeur.</span>;
        }
        return (
          <>
            <button
              onClick={() => handleAction('validee')}
              disabled={saving || !expense.justificatif_url}
              className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 font-medium disabled:opacity-50"
              title={!expense.justificatif_url ? "Le justificatif est obligatoire pour valider" : ""}
            >
              Valider (Directeur)
            </button>
            <button
              onClick={() => handleAction('rejetee', true)}
              disabled={saving || !comment}
              className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 font-medium disabled:opacity-50"
              title={!comment ? "Un commentaire est requis pour rejeter" : ""}
            >
              Rejeter
            </button>
          </>
        );
      }
      default:
        return null;
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-lg overflow-hidden flex flex-col">
        <div className="flex justify-between items-center p-6 border-b border-slate-100">
          <h2 className="text-xl font-bold text-slate-800">
            Validation de la dépense
          </h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 transition-colors">
            <X size={24} />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {errorMsg && (
            <div className="p-3 bg-red-50 text-red-600 border border-red-100 rounded-lg text-sm flex gap-2 items-start">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4 text-sm bg-slate-50 p-4 rounded-lg">
            <div>
              <span className="text-slate-500 block mb-1">Montant</span>
              <span className="font-semibold text-slate-900">{expense.amount.toLocaleString('fr-FR')} TND</span>
            </div>
            <div>
              <span className="text-slate-500 block mb-1">Date</span>
              <span className="font-semibold text-slate-900">{new Date(expense.expense_date).toLocaleDateString()}</span>
            </div>
            <div className="col-span-2">
              <span className="text-slate-500 block mb-1">Statut actuel</span>
              <span className="font-semibold text-blue-600">{expense.status.replace(/_/g, ' ').toUpperCase()}</span>
            </div>
          </div>

          {!expense.justificatif_url && expense.status === 'en_attente_directeur' && (
            <div className="p-3 bg-amber-50 text-amber-800 border border-amber-100 rounded-lg text-sm flex gap-2">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              <span>Un justificatif doit être uploadé avant la validation finale par le directeur.</span>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Commentaire (Requis pour rejet)</label>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={3}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              placeholder="Ajouter une note ou un motif de rejet..."
            />
          </div>
        </div>

        <div className="flex justify-end gap-3 p-6 border-t border-slate-100 bg-slate-50">
          <button
            onClick={onClose}
            className="px-4 py-2 text-slate-600 hover:text-slate-800 font-medium transition-colors"
          >
            Fermer
          </button>
          {renderActions()}
        </div>
      </div>
    </div>
  );
};
