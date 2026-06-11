import { useState, useEffect } from 'react';
import { X, CheckCircle, Clock, Circle, Info } from 'lucide-react';
import { purchaseService } from '../services/purchaseService';
import type { PurchaseRequest, PurchaseOrder, PurchaseReception, GeneratedExpense } from '../types';

interface Props {
  requestId: string;
  onClose: () => void;
}

interface PurchaseChain {
  request: PurchaseRequest | null;
  order: PurchaseOrder | null;
  reception: PurchaseReception | null;
  expense: GeneratedExpense | null;
}

export const PurchaseDetailsPanel = ({ requestId, onClose }: Props) => {
  const [loading, setLoading] = useState(true);
  const [chain, setChain] = useState<PurchaseChain | null>(null);

  useEffect(() => {
    const loadChain = async () => {
      try {
        setLoading(true);
        const data = await purchaseService.getFullPurchaseChain(requestId);
        setChain(data);
      } catch (err) {
        console.error("Erreur chargement détails:", err);
      } finally {
        setLoading(false);
      }
    };
    loadChain();
  }, [requestId]);

  if (loading) {
    return (
      <div className="fixed inset-0 bg-slate-900/50 flex justify-end z-50">
        <div className="bg-white w-full max-w-2xl h-full shadow-2xl animate-slide-left p-6 flex items-center justify-center">
          <div className="text-slate-500">Chargement des détails...</div>
        </div>
      </div>
    );
  }

  if (!chain || !chain.request) return null;

  const { request, order, reception, expense } = chain;

  // Déterminer l'état de chaque étape en cascade (de la fin vers le début)
  
  // Étape 7: Dépense générée
  const isExpDone = !!expense;
  
  // Étape 6: Réception
  const isBrTotal = !!(reception && reception.status === 'recu_totalement');
  const isBrPartial = !!(reception && reception.status === 'recu_partiellement');
  const isRecDone = isExpDone || isBrTotal;
  const isRecCurrent = !isRecDone && isBrPartial;
  
  // Étape 5: Commande envoyée
  const hasSentDate = !!order?.sent_to_supplier_at;
  const isOrderSentStatus = order?.document_status === 'envoye_fournisseur' || order?.document_status === 'confirme_fournisseur';
  const isSentDone = isRecDone || isRecCurrent || hasSentDate || isOrderSentStatus;
  const isSentCurrent = !isSentDone && order?.document_status === 'valide_directeur';
  
  // Étape 4: Validation BCF
  const isBcValidatedStatus = order?.document_status === 'valide_directeur';
  const isBcValDone = isSentDone || isSentCurrent || isBcValidatedStatus;
  const isBcValCurrent = !isBcValDone && (order?.document_status === 'brouillon' || order?.document_status === 'en_attente_validation_directeur');
  
  // Étape 3: BCF préparé
  const isBcPrepDone = !!order;
  const isBcPrepCurrent = !isBcPrepDone && (request.status === 'validee_directeur' || request.status === 'convertie_bon_commande');
  
  // Étape 2: Validation Directeur
  const isReqValidatedStatus = request.status === 'validee_directeur' || request.status === 'convertie_bon_commande';
  const isReqValDone = isBcPrepDone || isBcPrepCurrent || isReqValidatedStatus;
  const isReqValCurrent = !isReqValDone && request.status === 'en_attente_directeur';

  const formatDuration = (start?: string, end?: string, status?: string) => {
    if (status === 'upcoming') return '—';
    if (!start) {
      if (status === 'done') return 'Date non renseignée';
      return null;
    }
    
    if (status === 'done' && !end) {
      return 'Date non renseignée';
    }
    
    const startDate = new Date(start);
    const endDate = end ? new Date(end) : new Date();
    const diffMs = endDate.getTime() - startDate.getTime();
    if (diffMs < 0) return null;
    
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    const durationStr = diffDays > 0 
      ? `${diffDays} jour${diffDays > 1 ? 's' : ''}`
      : diffHours > 0 
        ? `${diffHours}h ${diffMins % 60}min`
        : `${diffMins} min`;

    if (status === 'current') {
      return `En attente depuis ${durationStr}`;
    }
    
    return durationStr;
  };

  const steps = [
    {
      id: 1,
      label: 'DA créée',
      status: 'done',
      date: request.created_at,
      durationLabel: null,
      durationText: null
    },
    {
      id: 2,
      label: 'Validation Directeur',
      status: isReqValDone ? 'done' : (isReqValCurrent ? 'current' : 'upcoming'),
      date: request.director_first_validated_at,
      durationLabel: 'depuis DA',
      durationText: formatDuration(request.created_at, request.director_first_validated_at, isReqValDone ? 'done' : (isReqValCurrent ? 'current' : 'upcoming'))
    },
    {
      id: 3,
      label: 'BCF préparé',
      status: isBcPrepDone ? 'done' : (isBcPrepCurrent ? 'current' : 'upcoming'),
      date: order?.created_at,
      durationLabel: 'depuis Validation Dir.',
      durationText: formatDuration(request.director_first_validated_at, order?.created_at, isBcPrepDone ? 'done' : (isBcPrepCurrent ? 'current' : 'upcoming'))
    },
    {
      id: 4,
      label: 'Validation BCF',
      status: isBcValDone ? 'done' : (isBcValCurrent ? 'current' : 'upcoming'),
      date: order?.director_second_validated_at,
      durationLabel: 'depuis BCF préparé',
      durationText: formatDuration(order?.created_at, order?.director_second_validated_at, isBcValDone ? 'done' : (isBcValCurrent ? 'current' : 'upcoming'))
    },
    {
      id: 5,
      label: 'Commande envoyée',
      status: isSentDone ? 'done' : (isSentCurrent ? 'current' : 'upcoming'),
      date: order?.sent_to_supplier_at,
      durationLabel: 'depuis Validation BCF',
      durationText: formatDuration(order?.director_second_validated_at, order?.sent_to_supplier_at, isSentDone ? 'done' : (isSentCurrent ? 'current' : 'upcoming'))
    },
    {
      id: 6,
      label: 'Réception',
      status: isRecDone ? 'done' : (isRecCurrent ? 'current' : 'upcoming'),
      date: reception?.created_at || reception?.reception_date,
      durationLabel: 'depuis Envoi FRS',
      durationText: formatDuration(order?.sent_to_supplier_at, reception?.created_at || reception?.reception_date, isRecDone ? 'done' : (isRecCurrent ? 'current' : 'upcoming'))
    },
    {
      id: 7,
      label: 'Dépense générée',
      status: isExpDone ? 'done' : 'upcoming',
      date: expense ? expense.created_at || expense.expense_date : undefined,
      durationLabel: 'depuis Réception',
      durationText: formatDuration(reception?.created_at || reception?.reception_date, expense ? expense.created_at || expense.expense_date : undefined, isExpDone ? 'done' : 'upcoming')
    }
  ];

  const getStepIcon = (status: string) => {
    if (status === 'done') return <CheckCircle className="text-emerald-500 bg-white rounded-full" size={24} />;
    if (status === 'current') return <Clock className="text-blue-500 bg-white rounded-full" size={24} />;
    return <Circle className="text-slate-300 bg-white rounded-full" size={24} />;
  };

  const getStepLineClass = (status: string, nextStatus?: string) => {
    if (status === 'done' && (nextStatus === 'done' || nextStatus === 'current')) return 'bg-emerald-500';
    return 'bg-slate-200';
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 flex justify-end z-50">
      <div className="bg-white w-full max-w-2xl h-full shadow-2xl animate-slide-left flex flex-col">
        
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-slate-200">
          <div>
            <h2 className="text-xl font-bold text-slate-800">Détail du cycle d'achat</h2>
            <p className="text-sm text-slate-500">Pipeline complet : {request.request_number}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-2 rounded-full hover:bg-slate-100 transition-colors">
            <X size={24} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-8">
          
          {/* Timeline Verticale */}
          <div className="bg-slate-50 p-6 rounded-xl border border-slate-200">
            <h3 className="font-semibold text-slate-800 mb-6">Progression de l'achat</h3>
            <div className="relative pl-3">
              {steps.map((step, index) => (
                <div key={step.id} className="mb-6 last:mb-0 relative">
                  {/* Ligne connectrice */}
                  {index < steps.length - 1 && (
                    <div className={`absolute left-3 top-6 bottom-[-24px] w-0.5 -ml-px ${getStepLineClass(step.status, steps[index + 1]?.status)}`} />
                  )}
                  
                  <div className="flex items-start gap-4">
                    <div className="relative z-10 flex-shrink-0 mt-0.5">
                      {getStepIcon(step.status)}
                    </div>
                    <div className="flex-1">
                      <div className={`font-medium ${step.status === 'done' ? 'text-slate-900' : step.status === 'current' ? 'text-blue-700' : 'text-slate-400'}`}>
                        {step.label}
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-center sm:gap-4 mt-1">
                        <div className="text-xs text-slate-500">
                          {step.status === 'done' ? 'Terminé' : step.status === 'current' ? 'En cours' : 'À venir'}
                          {step.date && step.status === 'done' && ` le ${new Date(step.date).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}`}
                        </div>
                        {step.durationText && (
                          <div className={`text-xs font-medium mt-1 sm:mt-0 ${step.status === 'current' ? 'text-orange-600' : 'text-slate-500'}`}>
                            {step.status === 'current' ? step.durationText : `Durée ${step.durationLabel} : ${step.durationText}`}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Détails Demande d'Achat */}
          <div className="space-y-4">
            <h3 className="font-semibold text-slate-800 border-b border-slate-200 pb-2">1. Demande d'Achat</h3>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <div className="text-slate-500 mb-1">N° Document</div>
                <div className="font-medium">{request.request_number}</div>
              </div>
              <div>
                <div className="text-slate-500 mb-1">Demandeur</div>
                <div className="font-medium">{request.requester?.full_name || '-'}</div>
              </div>
              <div>
                <div className="text-slate-500 mb-1">Projet / Phase</div>
                <div className="font-medium">{request.project?.name}</div>
              </div>
              <div>
                <div className="text-slate-500 mb-1">Valorisation</div>
                <div className="font-medium text-slate-600">Non valorisée</div>
              </div>
            </div>

            {/* Message Informative */}
            {isReqValidatedStatus && !order && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 flex items-start gap-3 mt-4">
                <Info className="text-blue-600 flex-shrink-0 mt-0.5" size={18} />
                <p className="text-sm text-blue-800">
                  Demande validée par le Directeur. Le Service Achat peut maintenant créer le Bon de Commande fournisseur avec prix et fournisseur.
                </p>
              </div>
            )}
          </div>

          {/* Détails Bon de Commande (si existe) */}
          {order && (
            <div className="space-y-4">
              <h3 className="font-semibold text-slate-800 border-b border-slate-200 pb-2">2. Bon de Commande</h3>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <div className="text-slate-500 mb-1">N° Document</div>
                  <div className="font-medium text-blue-600">{order.document_number}</div>
                </div>
                <div>
                  <div className="text-slate-500 mb-1">Fournisseur</div>
                  <div className="font-medium">{order.supplier?.name || '-'}</div>
                </div>
                <div>
                  <div className="text-slate-500 mb-1">Montant TTC</div>
                  <div className="font-medium text-slate-900">{Number(order.total_ttc).toLocaleString('fr-FR', { minimumFractionDigits: 3 })} TND</div>
                </div>
                <div>
                  <div className="text-slate-500 mb-1">Statut Paiement</div>
                  <div className="font-medium text-orange-600">{order.payment_status.replace(/_/g, ' ')}</div>
                </div>
              </div>
            </div>
          )}

          {/* Détails Réception (si existe) */}
          {reception && (
            <div className="space-y-4">
              <h3 className="font-semibold text-slate-800 border-b border-slate-200 pb-2">3. Réception</h3>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <div className="text-slate-500 mb-1">Date</div>
                  <div className="font-medium">{new Date(reception.reception_date).toLocaleDateString()}</div>
                </div>
                <div>
                  <div className="text-slate-500 mb-1">Statut</div>
                  <div className="font-medium text-emerald-600">{reception.status.replace(/_/g, ' ')}</div>
                </div>
              </div>
            </div>
          )}

          {/* Détails Dépense (si existe) */}
          {expense && (
            <div className="space-y-4">
              <h3 className="font-semibold text-slate-800 border-b border-slate-200 pb-2 flex items-center gap-2">
                4. Dépense Générée
                <span className="bg-purple-100 text-purple-700 text-xs px-2 py-0.5 rounded-full font-medium">Auto</span>
              </h3>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <div className="text-slate-500 mb-1">Date comptable</div>
                  <div className="font-medium">{new Date(expense.expense_date).toLocaleDateString()}</div>
                </div>
                <div>
                  <div className="text-slate-500 mb-1">Montant Dépense</div>
                  <div className="font-medium font-mono bg-slate-100 px-2 py-1 rounded inline-block">
                    {Number(expense.amount).toLocaleString('fr-FR', { minimumFractionDigits: 3 })}
                  </div>
                </div>
              </div>
              <p className="text-xs text-slate-500 mt-2 bg-slate-50 p-3 rounded-lg border border-slate-200">
                Cette dépense a été générée automatiquement par la base de données suite à la réception des articles. 
                Le paiement réel doit être traité dans le module Trésorerie.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
