import { useState, useEffect, useCallback } from 'react';
import { Plus, ShoppingCart, FileText, Clock, ArrowRight, Package, FilePlus, AlertTriangle, ListFilter, ClipboardList, PackageCheck, CheckCircle } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../contexts/AuthContext';
import { purchaseService } from '../services/purchaseService';
import type { PurchaseRequest, PurchaseOrder, GeneratedExpense, PurchaseReception } from '../types';
import { PurchaseFilters, defaultFilters } from './PurchaseFilters';
import type { PurchaseFilterState } from './PurchaseFilters';
import { PurchaseRequestModal } from './PurchaseRequestModal';
import { PurchaseOrderModal } from './PurchaseOrderModal';
import { PurchaseReceptionModal } from './PurchaseReceptionModal';
import { PurchaseDetailsPanel } from './PurchaseDetailsPanel';


const DELAY_THRESHOLD_DAYS = 3;

const getDelay = (dateString?: string | null) => {
  if (!dateString) return { text: '—', isLate: false };
  const d = new Date(dateString);
  const diffTime = Math.abs(new Date().getTime() - d.getTime());
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  if (diffDays > DELAY_THRESHOLD_DAYS) {
    return { text: `Retard +${diffDays - DELAY_THRESHOLD_DAYS} j`, isLate: true };
  }
  return { text: `${diffDays} j`, isLate: false };
};

const getCycleStatusDetails = (
  req: PurchaseRequest | null,
  order: PurchaseOrder | null,
  receptions: PurchaseReception[],
  expenses: GeneratedExpense[]
) => {
  const isDone = expenses.some(exp => exp.source_type === 'purchase_reception' && receptions.some(r => r.id === exp.source_id && r.bon_commande_id === order?.id));
  if (isDone) {
    return { actionText: 'Suivre paiement', responsable: 'Comptabilité', colorMode: 'purple', stateName: 'Dépense générée', delay: { text: '—', isLate: false }, isDone: true };
  }
  
  if (order) {
    const linkedReceptions = receptions.filter(r => r.bon_commande_id === order.id);
    if (order.reception_status === 'recu_totalement') {
      return { actionText: 'Suivre paiement', responsable: 'Comptabilité', colorMode: 'green', stateName: 'Réceptionné', delay: { text: '—', isLate: false }, isDone: true };
    }
    if (order.reception_status === 'recu_partiellement') {
      return { actionText: 'Réceptionner', responsable: 'Magasin', colorMode: 'orange', stateName: 'Réception partielle', delay: getDelay(linkedReceptions[0]?.reception_date || order.created_at), isDone: false };
    }
    if (['valide_directeur', 'envoye_fournisseur', 'confirme_fournisseur'].includes(order.document_status)) {
      return { actionText: 'Réceptionner', responsable: 'Magasin', colorMode: 'greenLight', stateName: 'Livraison attendue', delay: getDelay(order.director_second_validated_at || order.sent_to_supplier_at || order.updated_at), isDone: false };
    }
    if (order.document_status === 'en_attente_validation_directeur') {
      return { actionText: 'Valider BCF', responsable: 'Directeur', colorMode: 'blueDark', stateName: 'BCF à valider', delay: getDelay(order.created_at), isDone: false };
    }
    return { actionText: 'Soumettre validation BCF', responsable: 'Achat', colorMode: 'blue', stateName: 'BCF en préparation', delay: getDelay(order.created_at), isDone: false };
  }

  if (req) {
    if (req.status === 'validee_directeur') {
      return { actionText: 'Créer BCF', responsable: 'Achat', colorMode: 'indigo', stateName: 'À préparer en BCF', delay: getDelay(req.director_first_validated_at || req.updated_at), isDone: false };
    }
    if (req.status === 'en_attente_directeur') {
      return { actionText: 'Valider DA', responsable: 'Directeur', colorMode: 'orange', stateName: 'En attente Directeur', delay: getDelay(req.request_date || req.created_at), isDone: false };
    }
    if (req.status === 'brouillon') {
      return { actionText: 'Soumettre DA', responsable: 'Chef Chantier', colorMode: 'gray', stateName: 'Brouillon', delay: getDelay(req.created_at), isDone: false };
    }
    if (req.status === 'rejetee' || req.status === 'annulee') {
      return { actionText: '—', responsable: '—', colorMode: 'red', stateName: req.status === 'rejetee' ? 'Rejetée' : 'Annulée', delay: { text: '—', isLate: false }, isDone: true };
    }
    return { actionText: '—', responsable: '—', colorMode: 'gray', stateName: req.status, delay: { text: '—', isLate: false }, isDone: false };
  }
  return { actionText: '—', responsable: '—', colorMode: 'gray', stateName: 'Inconnu', delay: { text: '—', isLate: false }, isDone: false };
};

const getCycleState = (
  req: PurchaseRequest,
  orders: PurchaseOrder[],
  receptions: PurchaseReception[],
  expenses: GeneratedExpense[]
) => {
  const linkedOrder = orders.find(o => o.source_purchase_request_id === req.id);
  if (!linkedOrder) {
    if (req.status === 'validee_directeur') return 'À préparer en BCF';
    return req.status.charAt(0).toUpperCase() + req.status.slice(1).replace(/_/g, ' ');
  }

  const linkedReceptions = receptions.filter(r => r.bon_commande_id === linkedOrder.id);
  const linkedExpense = linkedReceptions.some(rec => 
    expenses.some(exp => exp.source_type === 'purchase_reception' && exp.source_id === rec.id)
  );

  if (linkedExpense) return 'Dépense générée';
  if (linkedOrder.reception_status === 'recu_totalement') return 'Réceptionné';
  if (linkedOrder.reception_status === 'recu_partiellement') return 'Réception partielle';
  if (['valide_directeur', 'envoye_fournisseur', 'confirme_fournisseur'].includes(linkedOrder.document_status)) return 'Livraison attendue';
  if (linkedOrder.document_status === 'en_attente_validation_directeur') return 'BCF à valider';
  if (req.status === 'convertie_bon_commande') return 'BCF en préparation';

  return req.status.charAt(0).toUpperCase() + req.status.slice(1).replace(/_/g, ' ');
};

interface Props {
  companyId: string;
}

export const PurchasesTab = ({ companyId }: Props) => {
  const { profile } = useAuth();
  const [activeTab, setActiveTab] = useState<'requests' | 'orders' | 'receptions' | 'expenses'>('requests');
  
  // Data
  const [requests, setRequests] = useState<PurchaseRequest[]>([]);
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [expenses, setExpenses] = useState<GeneratedExpense[]>([]);
  const [receptions, setReceptions] = useState<PurchaseReception[]>([]);
  const [projects, setProjects] = useState<{ id: string; name: string; status: string }[]>([]);
  const [phases, setPhases] = useState<{ id: string; project_id: string; name: string }[]>([]);
  const [suppliers, setSuppliers] = useState<{ id: string; name: string; is_active: boolean }[]>([]);

  // UI State
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState<PurchaseFilterState>(defaultFilters);
  const [quickFilter, setQuickFilter] = useState<'all' | 'todo' | 'to_prepare' | 'to_receive' | 'done' | 'late'>('all');
  
  // Modals
  const [isRequestModalOpen, setIsRequestModalOpen] = useState(false);
  const [selectedRequestForOrder, setSelectedRequestForOrder] = useState<PurchaseRequest | null>(null);
  const [selectedOrderForReception, setSelectedOrderForReception] = useState<PurchaseOrder | null>(null);
  const [selectedRequestIdForDetails, setSelectedRequestIdForDetails] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      
      // Load references once
      if (projects.length === 0) {
        const [projectsData, phasesData, suppliersData] = await Promise.all([
          supabase.from('projects').select('id, name, status').eq('company_id', companyId),
          supabase.from('project_phases').select('id, project_id, name'),
          supabase.from('tiers').select('id, name, is_active').eq('company_id', companyId)
        ]);
        if (projectsData.data) setProjects(projectsData.data);
        if (phasesData.data) setPhases(phasesData.data);
        if (suppliersData.data) setSuppliers(suppliersData.data);
      }

      // Load all data globally for KPIs
      const [reqData, ordData, expData, recData] = await Promise.all([
        purchaseService.getPurchaseRequests(companyId),
        purchaseService.getPurchaseOrders(companyId),
        purchaseService.getPurchaseExpenses(companyId),
        purchaseService.getPurchaseReceptions(companyId)
      ]);
      
      setRequests(reqData);
      setOrders(ordData);
      setExpenses(expData);
      setReceptions(recData);
    } catch (err) {
      console.error("Erreur chargement Achats:", err);
    } finally {
      setLoading(false);
    }
  }, [companyId, projects.length]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadData();
  }, [loadData]);

  const handleValidateDA = async (request: PurchaseRequest) => {
    if (!profile) return;
    if (confirm(`Voulez-vous valider la demande ${request.request_number} ?`)) {
      try {
        await purchaseService.validatePurchaseRequestDir1(request.id, profile.id);
        loadData();
      } catch (err) {
        console.error(err);
        alert("Erreur lors de la validation");
      }
    }
  };

  const handleSubmitDA = async (request: PurchaseRequest) => {
    if (!profile) return;
    if (confirm(`Voulez-vous soumettre la demande ${request.request_number} au Directeur ?`)) {
      try {
        await purchaseService.submitPurchaseRequest(request.id);
        loadData();
      } catch (err) {
        console.error(err);
        alert("Erreur lors de la soumission");
      }
    }
  };

  const handleRejectDA = async (request: PurchaseRequest) => {
    if (!profile) return;
    const reason = prompt(`Raison du rejet de la demande ${request.request_number} :`);
    if (reason !== null) {
      try {
        await purchaseService.rejectPurchaseRequest(request.id, profile.id, reason);
        loadData();
      } catch (err) {
        console.error(err);
        alert("Erreur lors du rejet");
      }
    }
  };

  const handleSubmitBCF = async (order: PurchaseOrder) => {
    if (confirm(`Voulez-vous soumettre le bon de commande ${order.document_number} à la validation du Directeur ?`)) {
      try {
        await purchaseService.submitOrderForDirectorValidation(order.id);
        loadData();
      } catch (err) {
        console.error(err);
        alert("Erreur lors de la soumission");
      }
    }
  };

  const handleValidateBC = async (order: PurchaseOrder) => {
    if (!profile) return;
    if (confirm(`Voulez-vous valider le bon de commande ${order.document_number} ?`)) {
      try {
        await purchaseService.validateOrderDir2(order.id, profile.id);
        loadData();
      } catch (err) {
        console.error(err);
        alert("Erreur lors de la validation");
      }
    }
  };

  // --- FILTERING LOGIC ---
  const applyFilters = (item: unknown, dateField?: string, amountField?: string) => {
    const record = item as Record<string, unknown>;
    // 1. Date Range
    if (dateField && filters.dateRange !== 'all') {
      const itemDate = new Date(record[dateField] as unknown as string);
      const today = new Date();
      if (filters.dateRange === 'today') {
        if (itemDate.toDateString() !== today.toDateString()) return false;
      } else if (filters.dateRange === 'week') {
        const firstDay = new Date(today.setDate(today.getDate() - today.getDay()));
        if (itemDate < firstDay) return false;
      } else if (filters.dateRange === 'month') {
        if (itemDate.getMonth() !== today.getMonth() || itemDate.getFullYear() !== today.getFullYear()) return false;
      } else if (filters.dateRange === 'year') {
        if (itemDate.getFullYear() !== today.getFullYear()) return false;
      } else if (filters.dateRange === 'custom') {
        if (filters.startDate && new Date(itemDate) < new Date(filters.startDate)) return false;
        if (filters.endDate && new Date(itemDate) > new Date(filters.endDate)) return false;
      }
    }

    // 2. Amount Range
    if (amountField) {
      const amount = Number(record[amountField]);
      if (filters.minAmount && amount < Number(filters.minAmount)) return false;
      if (filters.maxAmount && amount > Number(filters.maxAmount)) return false;
    }

    // 3. Project
    if (filters.projectId && record.project_id !== filters.projectId) return false;

    // 4. Supplier
    if (filters.supplierId && record.supplier_id !== filters.supplierId) return false;

    return true;
  };

  const filteredRequests = requests.filter(req => {
    if (!applyFilters(req, 'request_date')) return false;
    const cycleState = getCycleState(req, orders, receptions, expenses);
    const linkedOrder = orders.find(o => o.source_purchase_request_id === req.id);
    
    // Cycle state
    if (filters.cycleState && cycleState !== filters.cycleState) return false;
    
    // Valuation
    if (filters.valuation !== 'all') {
      if (filters.valuation === 'valorisee' && !linkedOrder) return false;
      if (filters.valuation === 'non_valorisee' && linkedOrder) return false;
    }

    // Has expense
    if (filters.hasExpense !== 'all') {
      if (filters.hasExpense === 'yes' && cycleState !== 'Dépense générée') return false;
      if (filters.hasExpense === 'no' && cycleState === 'Dépense générée') return false;
    }

    // Search term
    if (filters.searchTerm) {
      const search = filters.searchTerm.toLowerCase();
      const hasItemMatch = req.items?.some(i => i.item_name.toLowerCase().includes(search));
      if (!req.request_number?.toLowerCase().includes(search) &&
          !req.project?.name?.toLowerCase().includes(search) &&
          !req.requester?.full_name?.toLowerCase().includes(search) &&
          !cycleState.toLowerCase().includes(search) &&
          !hasItemMatch
      ) return false;
    }

    const details = getCycleStatusDetails(req, linkedOrder || null, receptions, expenses);
    if (quickFilter === 'todo') {
      if (!['Brouillon', 'En attente Directeur', 'BCF en préparation', 'BCF à valider'].includes(details.stateName)) return false;
    } else if (quickFilter === 'to_prepare') {
      if (details.stateName !== 'À préparer en BCF') return false;
    } else if (quickFilter === 'to_receive') {
      if (details.stateName !== 'Livraison attendue' && details.stateName !== 'Réception partielle') return false;
    } else if (quickFilter === 'done') {
      if (!details.isDone) return false;
    } else if (quickFilter === 'late') {
      if (!details.delay.isLate || details.isDone) return false;
    }

    return true;
  });

  const filteredOrdersAll = orders.filter(o => {
    if (!applyFilters(o, 'document_date', 'total_ttc')) return false;
    
    if (filters.documentStatus && o.document_status !== filters.documentStatus) return false;
    if (filters.receptionStatus && o.reception_status !== filters.receptionStatus) return false;

    if (filters.searchTerm) {
      const search = filters.searchTerm.toLowerCase();
      if (!o.document_number?.toLowerCase().includes(search) &&
          !o.project?.name?.toLowerCase().includes(search) &&
          !o.supplier?.name?.toLowerCase().includes(search)
      ) return false;
    }

    const req = requests.find(r => r.id === o.source_purchase_request_id) || null;
    const details = getCycleStatusDetails(req, o, receptions, expenses);
    if (quickFilter === 'todo') {
      if (!['BCF en préparation', 'BCF à valider'].includes(details.stateName)) return false;
    } else if (quickFilter === 'to_prepare') {
      return false; // BCF is already prepared
    } else if (quickFilter === 'to_receive') {
      if (details.stateName !== 'Livraison attendue' && details.stateName !== 'Réception partielle') return false;
    } else if (quickFilter === 'done') {
      if (!details.isDone) return false;
    } else if (quickFilter === 'late') {
      if (!details.delay.isLate || details.isDone) return false;
    }

    return true;
  });

  const filteredOrders = filteredOrdersAll.filter(o => o.document_status === 'brouillon' || o.document_status === 'en_attente_validation_directeur');
  
  const filteredPendingDeliveries = filteredOrdersAll.filter(o => 
    ['valide_directeur', 'envoye_fournisseur', 'confirme_fournisseur'].includes(o.document_status) && 
    ['non_recu', 'recu_partiellement'].includes(o.reception_status)
  );

  const filteredExpenses = expenses.filter(exp => {
    if (!applyFilters(exp, 'expense_date', 'amount')) return false;
    if (filters.expenseStatus && exp.status !== filters.expenseStatus) return false;
    
    // supplier check via source_id -> reception -> order -> supplier
    if (filters.supplierId || filters.projectId || filters.searchTerm) {
      const linkedRec = receptions.find(r => r.id === exp.source_id);
      const linkedOrd = orders.find(o => o.id === linkedRec?.bon_commande_id);
      
      if (filters.supplierId && linkedOrd?.supplier?.id !== filters.supplierId) return false;
      if (filters.projectId && linkedOrd?.project?.id !== filters.projectId) return false;

      if (filters.searchTerm) {
        const search = filters.searchTerm.toLowerCase();
        if (!exp.id.toLowerCase().includes(search) &&
            !linkedOrd?.supplier?.name?.toLowerCase().includes(search) &&
            !linkedOrd?.project?.name?.toLowerCase().includes(search)
        ) return false;
      }
    }
    return true;
  });

  // Dynamic Summary
  let summaryText = "";
  if (activeTab === 'requests') {
    const totalVal = filteredRequests.reduce((acc, req) => {
      const order = orders.find(o => o.source_purchase_request_id === req.id);
      return acc + (order ? Number(order.total_ttc) : 0);
    }, 0);
    summaryText = `${filteredRequests.length} documents trouvés — Total valorisé : ${totalVal.toLocaleString('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} TND`;
  } else if (activeTab === 'orders') {
    const totalTtc = filteredOrders.reduce((acc, o) => acc + Number(o.total_ttc), 0);
    summaryText = `${filteredOrders.length} documents trouvés — Total : ${totalTtc.toLocaleString('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} TND`;
  } else if (activeTab === 'receptions') {
    const totalTtc = filteredPendingDeliveries.reduce((acc, o) => acc + Number(o.total_ttc), 0);
    summaryText = `${filteredPendingDeliveries.length} livraisons trouvées — Total commande : ${totalTtc.toLocaleString('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} TND`;
  } else if (activeTab === 'expenses') {
    const totalExp = filteredExpenses.reduce((acc, e) => acc + Number(e.amount), 0);
    summaryText = `${filteredExpenses.length} dépenses trouvées — Total généré : ${totalExp.toLocaleString('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} TND`;
  }
  // --- END FILTERING LOGIC ---

  const hasActiveFilters = Object.entries(filters).some(([k, v]) => {
    if (k === 'valuation' || k === 'hasExpense' || k === 'dateRange') return v !== 'all';
    return v !== '';
  }) || quickFilter !== 'all';

  const stats = {
    requestsWaiting: (hasActiveFilters ? filteredRequests : requests).filter(r => r.status === 'en_attente_directeur').length,
    requestsToPrepare: (hasActiveFilters ? filteredRequests : requests).filter(r => r.status === 'validee_directeur').length,
    ordersWaiting: (hasActiveFilters ? filteredOrdersAll : orders).filter(o => o.document_status === 'en_attente_validation_directeur').length,
    ordersPendingDelivery: hasActiveFilters ? filteredPendingDeliveries.length : orders.filter(o => 
      ['valide_directeur', 'envoye_fournisseur', 'confirme_fournisseur'].includes(o.document_status) && 
      ['non_recu', 'recu_partiellement'].includes(o.reception_status)
    ).length,
    expensesGenerated: (hasActiveFilters ? filteredExpenses : expenses).filter(e => e.source_type === 'purchase_reception').length,
    lateItems: (hasActiveFilters ? filteredRequests : requests).filter(r => {
      const o = orders.find(ord => ord.source_purchase_request_id === r.id) || null;
      const d = getCycleStatusDetails(r, o, receptions, expenses);
      return d.delay.isLate && !d.isDone;
    }).length
  };



  return (
    <div className="space-y-4">
      {/* En-tête et KPI */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex justify-between items-center">
        <div>
          <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
            <ShoppingCart className="text-blue-600" />
            Module Achats (V1)
          </h2>
          <p className="text-sm text-slate-500">Gérez le cycle complet des achats : demande chantier, validation, bon de commande fournisseur, réception et génération automatique des dépenses.</p>
        </div>
        
        {activeTab === 'requests' && (
          <button
            onClick={() => setIsRequestModalOpen(true)}
            className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors shadow-sm font-medium"
          >
            <Plus size={18} />
            <span>Nouvelle Demande d'Achat</span>
          </button>
        )}
      </div>

      {/* Pipeline Principal Horizontal */}
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <h3 className="text-sm font-bold text-slate-800 mb-6 flex items-center gap-2"><ArrowRight className="text-blue-500" size={16}/> Pipeline Achats (Flux Métier)</h3>
        <div className="flex items-center min-w-max px-4">
          {[
            { label: 'DA créée', sub: 'Chef Chantier' },
            { label: 'Validation DA', sub: 'Directeur' },
            { label: 'BCF préparé', sub: 'Achat' },
            { label: 'Validation BCF', sub: 'Directeur' },
            { label: 'Envoi Fournisseur', sub: 'Achat' },
            { label: 'Réception', sub: 'Chantier/Magasin' },
            { label: 'Dépense', sub: 'Générée Auto' }
          ].map((step, index, arr) => (
            <div key={index} className="flex items-center">
              <div className="flex flex-col items-center w-24">
                <div className="w-8 h-8 rounded-full bg-slate-100 border-2 border-slate-300 flex items-center justify-center text-xs font-bold text-slate-500 mb-2">
                  {index + 1}
                </div>
                <div className="text-xs font-semibold text-slate-700 text-center">{step.label}</div>
                <div className="text-[10px] text-slate-500 text-center">{step.sub}</div>
              </div>
              {index < arr.length - 1 && (
                <div className="w-12 sm:w-16 h-0.5 bg-slate-200 -mt-6"></div>
              )}
            </div>
          ))}
        </div>
      </div>

      
      <div className="flex items-center gap-2 mb-2">
        <span className={`text-xs font-semibold px-2 py-1 rounded whitespace-nowrap-full ${hasActiveFilters ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-600'}`}>
          {hasActiveFilters ? '📊 Vue filtrée' : '🌍 Vue globale'}
        </span>
        {hasActiveFilters && (
          <button onClick={() => { setFilters(defaultFilters); setQuickFilter('all'); }} className="text-xs text-blue-600 hover:underline">
            Réinitialiser les filtres
          </button>
        )}
      </div>
      <div className="grid grid-cols-2 md:grid-cols-6 gap-4">

        <div className="bg-orange-50 p-3 rounded-xl border border-orange-100 flex items-center gap-3">
          <div className="p-2 bg-orange-100 text-orange-600 rounded-lg"><Clock size={20} /></div>
          <div>
            <div className="text-xs text-orange-600 font-medium leading-tight">DA en attente (Dir 1)<br/><span className="text-[10px] opacity-75">À suivre aujourd’hui</span></div>
            <div className="text-xl font-bold text-orange-800">{stats.requestsWaiting}</div>
          </div>
        </div>
        <div 
          className="bg-indigo-50 p-3 rounded-xl border border-indigo-100 flex items-center gap-3 cursor-pointer hover:shadow-md transition-shadow"
          onClick={() => setActiveTab('orders')}
        >
          <div className="p-2 bg-indigo-100 text-indigo-600 rounded-lg"><FilePlus size={20} /></div>
          <div>
            <div className="text-xs text-indigo-600 font-medium leading-tight">BCF à préparer<br/><span className="text-[10px] opacity-75">Action Service Achat</span></div>
            <div className="text-xl font-bold text-indigo-800">{stats.requestsToPrepare}</div>
          </div>
        </div>
        <div className="bg-blue-50 p-3 rounded-xl border border-blue-100 flex items-center gap-3">
          <div className="p-2 bg-blue-100 text-blue-600 rounded-lg"><FileText size={20} /></div>
          <div>
            <div className="text-xs text-blue-600 font-medium leading-tight">BCF à valider (Dir 2)<br/><span className="text-[10px] opacity-75">À valider par la Direction</span></div>
            <div className="text-xl font-bold text-blue-800">{stats.ordersWaiting}</div>
          </div>
        </div>
        <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-100 flex items-center gap-3">
          <div className="p-2 bg-emerald-100 text-emerald-600 rounded-lg"><Package size={20} /></div>
          <div>
            <div className="text-xs text-emerald-600 font-medium leading-tight">Livraisons attendues<br/><span className="text-[10px] opacity-75">À réceptionner</span></div>
            <div className="text-xl font-bold text-emerald-800">{stats.ordersPendingDelivery}</div>
          </div>
        </div>
        <div className="bg-purple-50 p-3 rounded-xl border border-purple-100 flex items-center gap-3">
          <div className="p-2 bg-purple-100 text-purple-600 rounded-lg"><FileText size={20} /></div>
          <div>
            <div className="text-xs text-purple-600 font-medium leading-tight">Dépenses générées<br/><span className="text-[10px] opacity-75">Après réception</span></div>
            <div className="text-xl font-bold text-purple-800">{stats.expensesGenerated}</div>
          </div>
        </div>
        <div className="bg-red-50 p-3 rounded-xl border border-red-100 flex items-center gap-3">
          <div className="p-2 bg-red-100 text-red-600 rounded-lg"><AlertTriangle size={20} /></div>
          <div>
            <div className="text-xs text-red-600 font-medium leading-tight">Retards / Blocages<br/><span className="text-[10px] opacity-75">Nécessite attention</span></div>
            <div className="text-xl font-bold text-red-800">{stats.lateItems}</div>
          </div>
        </div>
      </div>
      
      {/* Filtres rapides */}
      <div className="flex items-center gap-3 overflow-x-auto pb-2 mt-4 border-b border-slate-100 mb-4 px-2">
        <span className="text-sm font-bold text-slate-700 whitespace-nowrap mr-2">Vue rapide :</span>
        {[
          { id: 'all', label: 'Tous', icon: ListFilter, colorClass: 'slate' },
          { id: 'todo', label: 'À traiter', icon: ClipboardList, colorClass: 'orange' },
          { id: 'to_prepare', label: 'À préparer', icon: FilePlus, colorClass: 'indigo' },
          { id: 'to_receive', label: 'À réceptionner', icon: PackageCheck, colorClass: 'emerald' },
          { id: 'done', label: 'Terminés', icon: CheckCircle, colorClass: 'purple' },
          { id: 'late', label: 'En retard', icon: AlertTriangle, colorClass: 'red' }
        ].map(qf => {
          const Icon = qf.icon;
          const isActive = quickFilter === qf.id;
          
          let bgClass = "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100";
          if (isActive) {
            if (qf.colorClass === 'slate') bgClass = "bg-slate-700 text-white border-slate-700 shadow-md";
            if (qf.colorClass === 'orange') bgClass = "bg-orange-600 text-white border-orange-600 shadow-md";
            if (qf.colorClass === 'indigo') bgClass = "bg-indigo-600 text-white border-indigo-600 shadow-md";
            if (qf.colorClass === 'emerald') bgClass = "bg-emerald-600 text-white border-emerald-600 shadow-md";
            if (qf.colorClass === 'purple') bgClass = "bg-purple-600 text-white border-purple-600 shadow-md";
            if (qf.colorClass === 'red') bgClass = "bg-red-600 text-white border-red-600 shadow-md";
          }

          return (
            <button
              key={qf.id}
              onClick={() => setQuickFilter(qf.id as 'all' | 'todo' | 'to_prepare' | 'to_receive' | 'done' | 'late')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all border ${bgClass}`}
            >
              <Icon size={14} className={isActive ? 'opacity-100' : 'opacity-50'} />
              {qf.label}
            </button>
          );
        })}
      </div>

      {/* Navigation Onglets */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="flex border-b border-slate-200">
          <button
            onClick={() => setActiveTab('requests')}
            className={`flex-1 py-3 text-sm font-medium text-center transition-colors ${activeTab === 'requests' ? 'bg-blue-50 text-blue-700 border-b-2 border-blue-600' : 'text-slate-600 hover:bg-slate-50'}`}
          >
            Demandes d'Achat (DA)
          </button>
          <button
            onClick={() => setActiveTab('orders')}
            className={`flex-1 py-3 text-sm font-medium text-center transition-colors ${activeTab === 'orders' ? 'bg-blue-50 text-blue-700 border-b-2 border-blue-600' : 'text-slate-600 hover:bg-slate-50'}`}
          >
            Bons de Commande (BCF)
          </button>
          <button
            onClick={() => setActiveTab('receptions')}
            className={`flex-1 py-3 text-sm font-medium text-center transition-colors ${activeTab === 'receptions' ? 'bg-emerald-50 text-emerald-700 border-b-2 border-emerald-600' : 'text-slate-600 hover:bg-slate-50'}`}
          >
            Livraisons attendues
          </button>
          <button
            onClick={() => setActiveTab('expenses')}
            className={`flex-1 py-3 text-sm font-medium text-center transition-colors ${activeTab === 'expenses' ? 'bg-purple-50 text-purple-700 border-b-2 border-purple-600' : 'text-slate-600 hover:bg-slate-50'}`}
          >
            Dépenses générées
          </button>
        </div>

        
        <PurchaseFilters 
          activeTab={activeTab}
          projects={projects}
          suppliers={suppliers}
          filters={filters}
          onChange={setFilters}
        />
        
        {/* Dynamic Summary */}
        <div className="bg-slate-50 border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 text-center">
          {summaryText}
        </div>
{/* CONTENU */}
        {activeTab === 'expenses' && (
          <div className="bg-blue-50 text-blue-700 px-4 py-3 text-sm font-medium border-x border-b border-blue-200 flex items-center gap-2">
            Ces dépenses sont générées automatiquement après réception. Le paiement fournisseur reste traité dans le Module Paiements.
          </div>
        )}
        <div className="overflow-x-auto min-h-[400px] w-full">
          {loading ? (
            <div className="p-8 text-center text-slate-500">Chargement des données...</div>
          ) : (
            <table className="w-full min-w-max text-left text-[13px]">
              <thead className="bg-slate-50 border-b border-slate-200">
                {activeTab === 'requests' && (
                  <tr>
                    <th className="px-2 py-2 text-xs whitespace-nowrap font-semibold text-slate-700">N° DA</th>
                    <th className="px-2 py-2 text-xs whitespace-nowrap font-semibold text-slate-700">Date</th>
                    <th className="px-2 py-2 text-xs whitespace-nowrap font-semibold text-slate-700">Désignation achat</th>
                    <th className="px-2 py-2 text-xs whitespace-nowrap font-semibold text-slate-700">Projet / Phase</th>
                    <th className="px-2 py-2 text-xs whitespace-nowrap font-semibold text-slate-700">Demandeur</th>
                    <th className="px-2 py-2 text-xs whitespace-nowrap font-semibold text-slate-700 text-right">Valorisation</th>
                    <th className="px-2 py-2 text-xs whitespace-nowrap font-semibold text-slate-700 text-center">État du cycle</th>
                    <th className="px-2 py-2 text-xs whitespace-nowrap font-semibold text-slate-700 text-center">Action attendue</th>
                    <th className="px-2 py-2 text-xs whitespace-nowrap font-semibold text-slate-700">Responsable actuel</th>
                    <th className="px-2 py-2 text-xs whitespace-nowrap font-semibold text-slate-700 text-center">Durée / Retard</th>
                    <th className="px-2 py-2 text-xs whitespace-nowrap font-semibold text-slate-700 text-right">Actions</th>
                  </tr>
                )}
                {activeTab === 'orders' && (
                  <tr>
                    <th className="px-2 py-2 text-xs whitespace-nowrap font-semibold text-slate-700">Référence</th>
                    <th className="px-2 py-2 text-xs whitespace-nowrap font-semibold text-slate-700">Date</th>
                    <th className="px-2 py-2 text-xs whitespace-nowrap font-semibold text-slate-700">Fournisseur</th>
                    <th className="px-2 py-2 text-xs whitespace-nowrap font-semibold text-slate-700">Projet</th>
                    <th className="px-2 py-2 text-xs whitespace-nowrap font-semibold text-slate-700 text-right">Total TTC</th>
                    <th className="px-2 py-2 text-xs whitespace-nowrap font-semibold text-slate-700 text-center">Statut Doc.</th>
                    <th className="px-2 py-2 text-xs whitespace-nowrap font-semibold text-slate-700 text-center">Paiement</th>
                    <th className="px-2 py-2 text-xs whitespace-nowrap font-semibold text-slate-700 text-right">Actions</th>
                  </tr>
                )}
                {activeTab === 'receptions' && (
                  <tr>
                    <th className="px-2 py-2 text-xs whitespace-nowrap font-semibold text-slate-700">Référence</th>
                    <th className="px-2 py-2 text-xs whitespace-nowrap font-semibold text-slate-700">Date</th>
                    <th className="px-2 py-2 text-xs whitespace-nowrap font-semibold text-slate-700">Fournisseur</th>
                    <th className="px-2 py-2 text-xs whitespace-nowrap font-semibold text-slate-700">Projet</th>
                    <th className="px-2 py-2 text-xs whitespace-nowrap font-semibold text-slate-700 text-center">Statut Doc.</th>
                    <th className="px-2 py-2 text-xs whitespace-nowrap font-semibold text-slate-700 text-center">Statut Réception</th>
                    <th className="px-2 py-2 text-xs whitespace-nowrap font-semibold text-slate-700 text-right">Actions</th>
                  </tr>
                )}
                {activeTab === 'expenses' && (
                  <tr>
                    <th className="px-2 py-2 text-xs whitespace-nowrap font-semibold text-slate-700">Date</th>
                    <th className="px-2 py-2 text-xs whitespace-nowrap font-semibold text-slate-700">Désignation achat</th>
                    <th className="px-2 py-2 text-xs whitespace-nowrap font-semibold text-slate-700">Projet / Phase</th>
                    <th className="px-2 py-2 text-xs whitespace-nowrap font-semibold text-slate-700">Fournisseur</th>
                    <th className="px-2 py-2 text-xs whitespace-nowrap font-semibold text-slate-700">Réf. BCF / BR</th>
                    <th className="px-2 py-2 text-xs whitespace-nowrap font-semibold text-slate-700 text-right">Montant</th>
                    <th className="px-2 py-2 text-xs whitespace-nowrap font-semibold text-slate-700 text-center">Statut dépense</th>
                    <th className="px-2 py-2 text-xs whitespace-nowrap font-semibold text-slate-700 text-center">Paiement</th>
                    <th className="px-2 py-2 text-xs whitespace-nowrap font-semibold text-slate-700 text-right">Actions</th>
                  </tr>
                )}
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeTab === 'requests' && filteredRequests.map(req => {
                  const linkedOrder = orders.find(o => o.source_purchase_request_id === req.id);
                  const d = getCycleStatusDetails(req, linkedOrder || null, receptions, expenses);
                  
                  let stateStyle = 'bg-slate-100 text-slate-700 border-slate-200';
                  if (d.colorMode === 'purple') stateStyle = 'bg-purple-50 text-purple-700 border-purple-200';
                  else if (d.colorMode === 'green') stateStyle = 'bg-emerald-50 text-emerald-700 border-emerald-200';
                  else if (d.colorMode === 'greenLight') stateStyle = 'bg-emerald-50 text-emerald-600 border-emerald-200';
                  else if (d.colorMode === 'orange') stateStyle = 'bg-orange-50 text-orange-700 border-orange-200';
                  else if (d.colorMode === 'blue') stateStyle = 'bg-blue-50 text-blue-700 border-blue-200';
                  else if (d.colorMode === 'blueDark') stateStyle = 'bg-blue-100 text-blue-800 border-blue-300';
                  else if (d.colorMode === 'indigo') stateStyle = 'bg-indigo-50 text-indigo-700 border-indigo-200';
                  else if (d.colorMode === 'red') stateStyle = 'bg-red-50 text-red-700 border-red-200';

                  let designation = "Achat non détaillé";
                  if (req.items && req.items.length > 0) {
                    designation = req.items.slice(0, 2).map(i => i.item_name).join(', ') + (req.items.length > 2 ? ', ...' : '');
                  }

                  return (
                  <tr key={req.id} className="hover:bg-slate-50">
                    <td className="px-2 py-2 text-[13px] font-medium">
                      <a href="#" className="text-blue-600 hover:underline">{req.request_number}</a>
                    </td>
                    <td className="px-2 py-2 text-[13px] text-slate-600 whitespace-nowrap">{new Date(req.request_date).toLocaleDateString()}</td>
                    <td className="px-2 py-2 text-[13px] text-slate-700 font-medium max-w-[150px] truncate" title={designation}>{designation}</td>
                    <td className="px-2 py-2 text-[13px]">
                      <div className="text-slate-800 font-medium truncate max-w-[120px]" title={req.project?.name}>{req.project?.name || 'Générale'}</div>
                      {req.phase?.name && <div className="text-slate-500 text-[11px] truncate max-w-[120px]">↳ {req.phase.name}</div>}
                    </td>
                    <td className="px-2 py-2 text-[13px] text-slate-600"><div className="truncate max-w-[100px]" title={req.requester?.full_name}>{req.requester?.full_name || '-'}</div></td>
                    <td className="px-2 py-2 text-[13px] text-right whitespace-nowrap">
                      {linkedOrder ? (
                        <span className="inline-flex px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[11px] font-medium border border-emerald-200 whitespace-nowrap" title="Prix du BCF lié">
                          {Number(linkedOrder.total_ttc).toLocaleString('fr-FR', { minimumFractionDigits: 3 })} TND
                        </span>
                      ) : (
                        <span className="inline-flex px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[11px] font-medium border border-slate-200 whitespace-nowrap" title="Prix ajouté lors du BCF">
                          Non valorisée
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-2 text-[13px] text-center whitespace-nowrap">
                      <span className={`inline-flex px-2 py-1 rounded whitespace-nowrap-full text-xs font-medium border ${stateStyle}`}>
                        {d.stateName}
                      </span>
                    </td>
                    <td className="px-2 py-2 text-[13px] text-center whitespace-nowrap">
                      <span className={`text-xs font-semibold ${d.isDone ? 'text-slate-400' : 'text-slate-700'}`}>{d.actionText}</span>
                    </td>
                    <td className="px-2 py-2 text-[13px] text-slate-600 text-sm whitespace-nowrap">
                      {d.responsable}
                    </td>
                    <td className="px-2 py-2 text-[13px] text-center whitespace-nowrap">
                      <span className={`text-xs font-medium ${d.delay.isLate ? 'text-red-600' : 'text-slate-500'}`}>{d.delay.text}</span>
                    </td>
                    <td className="px-2 py-2 text-[13px] text-right whitespace-nowrap">
                      <div className="flex justify-end gap-1.5 whitespace-nowrap">
                        <button onClick={() => setSelectedRequestIdForDetails(req.id)} className="text-slate-600 hover:text-slate-800 text-xs font-medium bg-slate-100 px-2 py-1 rounded whitespace-nowrap border border-slate-200">
                          Voir cycle
                        </button>
                        
                        {req.status === 'brouillon' && (
                          <button onClick={() => handleSubmitDA(req)} className="text-blue-600 hover:text-blue-800 text-xs font-medium bg-blue-50 px-2 py-1 rounded whitespace-nowrap border border-blue-200">
                            Soumettre au Directeur
                          </button>
                        )}
                        
                        {req.status === 'en_attente_directeur' && (profile?.roles?.name === 'Admin' || profile?.roles?.name === 'Directeur') && (
                          <>
                            <button onClick={() => handleValidateDA(req)} className="text-emerald-600 hover:text-emerald-800 text-xs font-medium bg-emerald-50 px-2 py-1 rounded whitespace-nowrap border border-emerald-200">
                              Valider Directeur
                            </button>
                            <button onClick={() => handleRejectDA(req)} className="text-red-600 hover:text-red-800 text-xs font-medium bg-red-50 px-2 py-1 rounded whitespace-nowrap border border-red-200">
                              Rejeter
                            </button>
                          </>
                        )}

                        {req.status === 'validee_directeur' && !linkedOrder && (
                          <button onClick={() => setSelectedRequestForOrder(req)} className="text-indigo-600 hover:text-indigo-800 text-xs font-medium bg-indigo-50 px-2 py-1 rounded whitespace-nowrap border border-indigo-200">
                            Créer BCF
                          </button>
                        )}
                        {d.actionText === 'Réceptionner' && linkedOrder && (
                          <button onClick={() => setSelectedOrderForReception(linkedOrder)} className="text-emerald-600 hover:text-emerald-800 text-xs font-medium bg-emerald-50 px-2 py-1 rounded whitespace-nowrap border border-emerald-200">
                            Réceptionner
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )})}

                {activeTab === 'orders' && (
                  <>
                    {/* DA validées à convertir */}
                    {filteredRequests.filter(r => r.status === 'validee_directeur').map(req => (
                        <tr key={`req-${req.id}`} className="hover:bg-blue-50/50 bg-blue-50/20 border-l-4 border-l-blue-400">
                          <td className="px-2 py-2 text-[13px] font-medium text-blue-700">{req.request_number}</td>
                          <td className="px-2 py-2 text-[13px] text-slate-600">{new Date(req.director_first_validated_at || req.created_at).toLocaleDateString()}</td>
                          <td className="px-2 py-2 text-[13px] text-slate-400 italic">À choisir</td>
                          <td className="px-2 py-2 text-[13px] text-slate-600">{req.project?.name || '-'}</td>
                          <td className="px-2 py-2 text-[13px] font-medium text-slate-400 italic text-right">À valoriser</td>
                          <td className="px-2 py-2 text-[13px] text-center">
                            <span className="inline-flex px-2 py-1 rounded whitespace-nowrap-full text-xs font-medium border bg-blue-50 text-blue-700 border-blue-200">
                              À préparer en BCF
                            </span>
                          </td>
                          <td className="px-2 py-2 text-[13px] text-center">
                            <span className="inline-flex px-2 py-1 rounded whitespace-nowrap bg-slate-100 text-slate-400 text-xs font-medium border border-slate-200">
                              -
                            </span>
                          </td>
                          <td className="px-2 py-2 text-[13px] text-right">
                            <div className="flex justify-end gap-1.5 whitespace-nowrap">
                              <button onClick={() => setSelectedRequestForOrder(req)} className="bg-blue-600 text-white hover:bg-blue-700 text-xs font-medium px-3 py-1.5 rounded flex items-center gap-1.5 shadow-sm transition-colors">
                                <FileText size={14}/> Générer BCF
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}

                    {/* BCF existants */}
                    {orders
                  .filter(o => ['brouillon', 'en_attente_validation_directeur'].includes(o.document_status))
                  .filter(o => o.document_number?.toLowerCase().includes(filters.searchTerm.toLowerCase()))
                  .map(order => (
                  <tr key={order.id} className="hover:bg-slate-50">
                    <td className="px-2 py-2 text-[13px] font-medium text-blue-700 whitespace-nowrap">{order.document_number}</td>
                    <td className="px-2 py-2 text-[13px] text-slate-600 whitespace-nowrap">{new Date(order.document_date).toLocaleDateString()}</td>
                    <td className="px-2 py-2 text-[13px] text-slate-600"><div className="truncate max-w-[140px]" title={order.supplier?.name}>{order.supplier?.name || '-'}</div></td>
                    <td className="px-2 py-2 text-[13px] text-slate-600"><div className="truncate max-w-[140px]" title={order.project?.name}>{order.project?.name || '-'}</div></td>
                    <td className="px-2 py-2 text-[13px] font-medium text-slate-900 text-right whitespace-nowrap">{Number(order.total_ttc).toLocaleString('fr-FR', { minimumFractionDigits: 3 })}</td>
                    <td className="px-2 py-2 text-[13px] text-center">
                      <span className={`inline-flex px-2 py-1 rounded whitespace-nowrap-full text-xs font-medium border ${
                        order.document_status === 'valide_directeur' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                        order.document_status === 'en_attente_validation_directeur' ? 'bg-orange-50 text-orange-700 border-orange-200' :
                        'bg-slate-100 text-slate-700 border-slate-200'
                      }`}>
                        {order.document_status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-2 py-2 text-[13px] text-center">
                      <span className="inline-flex px-2 py-1 rounded whitespace-nowrap bg-slate-100 text-slate-600 text-xs font-medium border border-slate-200">
                        {order.payment_status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-2 py-2 text-[13px] text-right">
                      <div className="flex justify-end gap-1.5 whitespace-nowrap">
                        {order.document_status === 'brouillon' && (
                          <button onClick={() => handleSubmitBCF(order)} className="text-blue-600 hover:text-blue-800 text-xs font-medium bg-blue-50 px-2 py-1 rounded whitespace-nowrap border border-blue-200">
                            Soumettre validation BCF
                          </button>
                        )}

                        {order.document_status === 'en_attente_validation_directeur' && (
                          <button onClick={() => handleValidateBC(order)} className="text-emerald-600 hover:text-emerald-800 text-xs font-medium bg-emerald-50 px-2 py-1 rounded whitespace-nowrap border border-emerald-200">
                            Valider D2
                          </button>
                        )}

                        {order.source_purchase_request_id && (
                          <button onClick={() => setSelectedRequestIdForDetails(order.source_purchase_request_id!)} className="text-slate-600 hover:text-slate-800 text-xs font-medium bg-slate-100 px-2 py-1 rounded whitespace-nowrap border border-slate-200">
                            Détails Pipeline
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                  </>
                )}

                {activeTab === 'receptions' && filteredPendingDeliveries.map(order => (
                  <tr key={order.id} className="hover:bg-slate-50">
                    <td className="px-2 py-2 text-[13px] font-medium text-emerald-700 whitespace-nowrap">{order.document_number}</td>
                    <td className="px-2 py-2 text-[13px] text-slate-600 whitespace-nowrap">{new Date(order.document_date).toLocaleDateString()}</td>
                    <td className="px-2 py-2 text-[13px] text-slate-600"><div className="truncate max-w-[140px]" title={order.supplier?.name}>{order.supplier?.name || '-'}</div></td>
                    <td className="px-2 py-2 text-[13px] text-slate-600"><div className="truncate max-w-[140px]" title={order.project?.name}>{order.project?.name || '-'}</div></td>
                    <td className="px-2 py-2 text-[13px] text-center">
                      <span className="inline-flex px-2 py-1 rounded whitespace-nowrap-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
                        {order.document_status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-2 py-2 text-[13px] text-center">
                      <span className={`inline-flex px-2 py-1 rounded whitespace-nowrap-full text-xs font-medium border ${
                        order.reception_status === 'recu_partiellement' ? 'bg-orange-50 text-orange-700 border-orange-200' :
                        'bg-red-50 text-red-700 border-red-200'
                      }`}>
                        {order.reception_status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-2 py-2 text-[13px] text-right">
                      <div className="flex justify-end gap-1.5 whitespace-nowrap">
                        <button onClick={() => setSelectedOrderForReception(order)} className="text-indigo-600 hover:text-indigo-800 text-xs font-medium bg-indigo-50 px-3 py-1.5 rounded flex items-center gap-1.5 inline-flex shadow-sm transition-colors border border-indigo-200">
                          <Package size={14}/> Réceptionner
                        </button>
                        {order.source_purchase_request_id && (
                          <button onClick={() => setSelectedRequestIdForDetails(order.source_purchase_request_id!)} className="text-slate-600 hover:text-slate-800 text-xs font-medium bg-slate-100 px-2 py-1 rounded whitespace-nowrap border border-slate-200">
                            Détails Pipeline
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}

                {activeTab === 'expenses' && filteredExpenses.map(exp => {
                  let designation = "Réception achat";
                  let projectName = "-";
                  let supplierName = "-";
                  let refDocument = "-";
                  let sourceRequestId: string | undefined = undefined;

                  if (exp.source_type === 'purchase_reception') {
                    const linkedReception = receptions.find(r => r.id === exp.source_id);
                    const linkedOrder = orders.find(o => o.id === linkedReception?.bon_commande_id);
                    
                    if (linkedReception?.items && linkedReception.items.length > 0) {
                      designation = linkedReception.items.slice(0, 2).map(i => i.item_name).join(', ') + 
                                    (linkedReception.items.length > 2 ? '...' : '');
                    } else if (linkedOrder) {
                      designation = "Réception du " + linkedOrder.document_number;
                    }

                    projectName = linkedOrder?.project?.name || linkedReception?.project?.name || "-";
                    supplierName = linkedOrder?.supplier?.name || "-";
                    refDocument = linkedOrder?.document_number || "-";
                    sourceRequestId = linkedOrder?.source_purchase_request_id;
                  }

                  return (
                    <tr key={exp.id} className="hover:bg-slate-50">
                      <td className="px-2 py-2 text-[13px] text-slate-600 whitespace-nowrap">{new Date(exp.expense_date).toLocaleDateString()}</td>
                      <td className="px-2 py-2 text-[13px] font-medium text-slate-800"><div className="truncate max-w-[150px]" title={designation}>{designation}</div></td>
                      <td className="px-2 py-2 text-[13px] text-slate-600"><div className="truncate max-w-[120px]" title={projectName}>{projectName}</div></td>
                      <td className="px-2 py-2 text-[13px] text-slate-600"><div className="truncate max-w-[120px]" title={supplierName}>{supplierName}</div></td>
                      <td className="px-2 py-2 text-[13px] text-slate-600 whitespace-nowrap">{refDocument}</td>
                      <td className="px-2 py-2 text-[13px] font-medium text-slate-900 text-right whitespace-nowrap">{Number(exp.amount).toLocaleString('fr-FR', { minimumFractionDigits: 3 })} TND</td>
                      <td className="px-2 py-2 text-[13px] text-center">
                        <span className="inline-flex px-2 py-1 rounded whitespace-nowrap bg-slate-100 text-slate-600 text-xs font-medium border border-slate-200 whitespace-nowrap">
                          {exp.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="px-2 py-2 text-[13px] text-center">
                        <span className="inline-flex px-2 py-1 rounded whitespace-nowrap bg-blue-50 text-blue-600 text-[10px] font-medium border border-blue-200 whitespace-nowrap">
                          À traiter dans Module Paiements
                        </span>
                      </td>
                      <td className="px-2 py-2 text-[13px] text-right">
                        <div className="flex justify-end gap-1.5 whitespace-nowrap">
                          {sourceRequestId && (
                            <button onClick={() => setSelectedRequestIdForDetails(sourceRequestId)} className="text-slate-600 hover:text-slate-800 text-xs font-medium bg-slate-100 px-2 py-1 rounded whitespace-nowrap border border-slate-200 whitespace-nowrap">
                              Détails Pipeline
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          
          
          {((activeTab === 'requests' && filteredRequests.length === 0) || 
            (activeTab === 'orders' && filteredOrdersAll.filter(o => o.document_status === 'brouillon' || o.document_status === 'en_attente_validation_directeur').length === 0 && filteredRequests.filter(r => r.status === 'validee_directeur').length === 0) || 
            (activeTab === 'receptions' && filteredPendingDeliveries.length === 0) || 
            (activeTab === 'expenses' && filteredExpenses.length === 0)) && !loading && (
            <div className="flex flex-col items-center justify-center p-12 bg-white rounded-b-xl border-t border-slate-100">
              <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mb-4">
                <FileText className="text-slate-400" size={32} />
              </div>
              <h3 className="text-lg font-bold text-slate-800 mb-1">Aucun document trouvé</h3>
              <p className="text-sm text-slate-500 text-center max-w-md mb-6">
                Modifiez vos filtres ou réinitialisez la recherche pour afficher les achats.
              </p>
              <button onClick={() => { setFilters(defaultFilters); setQuickFilter('all'); }} className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium px-4 py-2 rounded-lg transition-colors text-sm">
                Réinitialiser les filtres
              </button>
            </div>
          )}

        </div>
      </div>

      {isRequestModalOpen && (
        <PurchaseRequestModal
          companyId={companyId}
          projects={projects}
          phases={phases}
          onClose={() => setIsRequestModalOpen(false)}
          onSave={() => {
            setIsRequestModalOpen(false);
            loadData();
          }}
        />
      )}

      {selectedRequestForOrder && (
        <PurchaseOrderModal
          request={selectedRequestForOrder}
          suppliers={suppliers}
          onClose={() => setSelectedRequestForOrder(null)}
          onSave={() => {
            setSelectedRequestForOrder(null);
            setActiveTab('orders'); // Auto switch tab to see new PO
            loadData();
          }}
        />
      )}

      {selectedOrderForReception && (
        <PurchaseReceptionModal
          companyId={companyId}
          order={selectedOrderForReception}
          onClose={() => setSelectedOrderForReception(null)}
          onSave={() => {
            setSelectedOrderForReception(null);
            setActiveTab('receptions'); // Auto switch tab to see reception
            loadData();
          }}
        />
      )}

      {selectedRequestIdForDetails && (
        <PurchaseDetailsPanel
          requestId={selectedRequestIdForDetails}
          onClose={() => setSelectedRequestIdForDetails(null)}
        />
      )}

    </div>
  );
};
