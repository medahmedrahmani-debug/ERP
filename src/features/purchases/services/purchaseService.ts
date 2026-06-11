import { supabase } from '../../../lib/supabase';
import type { 
  PurchaseRequest, PurchaseRequestItem, 
  PurchaseOrder,
  PurchaseReception, PurchaseReceptionItem, GeneratedExpense
} from '../types';

export const purchaseService = {
  // -----------------------------------------------------
  // DEMANDES D'ACHAT (DA)
  // -----------------------------------------------------
  async getPurchaseRequests(companyId: string) {
    const { data, error } = await supabase
      .from('purchase_requests')
      .select(`
        *,
        project:projects(id, name),
        phase:project_phases(id, name),
        requester:profiles!purchase_requests_requested_by_fkey(id, full_name),
        items:purchase_request_items(*)
      `)
      .eq('company_id', companyId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data as PurchaseRequest[];
  },

  async createPurchaseRequest(request: Partial<PurchaseRequest>, items: Partial<PurchaseRequestItem>[]) {
    // 1. Get next document number for DA
    const { data: requestNumber, error: rpcError } = await supabase.rpc('next_document_number', {
      p_document_type: 'purchase_request'
    });
    if (rpcError) throw rpcError;

    // 2. Insert Request
    const { data: newRequest, error: reqError } = await supabase
      .from('purchase_requests')
      .insert({
        ...request,
        request_number: requestNumber,
        status: 'brouillon'
      })
      .select()
      .single();
    if (reqError) throw reqError;

    // 3. Insert Items
    if (items && items.length > 0) {
      const itemsToInsert = items.map(item => ({
        ...item,
        purchase_request_id: newRequest.id,
        company_id: newRequest.company_id
      }));
      const { error: itemsError } = await supabase
        .from('purchase_request_items')
        .insert(itemsToInsert);
      if (itemsError) throw itemsError;
    }

    return newRequest;
  },

  async submitPurchaseRequest(id: string) {
    const { error } = await supabase
      .from('purchase_requests')
      .update({
        status: 'en_attente_directeur'
      })
      .eq('id', id);
    if (error) throw error;
  },

  async validatePurchaseRequestDir1(id: string, userId: string, comment?: string) {
    const { error } = await supabase
      .from('purchase_requests')
      .update({
        status: 'validee_directeur',
        director_first_validated_by: userId,
        director_first_validated_at: new Date().toISOString(),
        director_first_comment: comment
      })
      .eq('id', id);
    if (error) throw error;
  },

  async rejectPurchaseRequest(id: string, userId: string, comment?: string) {
    const { error } = await supabase
      .from('purchase_requests')
      .update({
        status: 'rejetee',
        director_first_validated_by: userId,
        director_first_validated_at: new Date().toISOString(),
        director_first_comment: comment
      })
      .eq('id', id);
    if (error) throw error;
  },

  // -----------------------------------------------------
  // BONS DE COMMANDE FOURNISSEUR (BCF)
  // -----------------------------------------------------
  async getPurchaseOrders(companyId: string) {
    const { data, error } = await supabase
      .from('commercial_documents')
      .select(`
        *,
        supplier:tiers!commercial_documents_supplier_tier_id_fkey(id, name),
        project:projects(id, name),
        phase:project_phases(id, name),
        source_request:purchase_requests!commercial_documents_source_purchase_request_id_fkey(id, request_number),
        items:commercial_document_items(*)
      `)
      .eq('company_id', companyId)
      .eq('document_type', 'bon_commande_fournisseur')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data as PurchaseOrder[];
  },

  async generateOrderFromRequest(
    requestId: string, 
    supplierId: string, 
    itemsPrices?: { request_item_id: string; unit_price_ht: number; tax_rate: number; discount_percent: number }[]
  ) {
    // 1. Fetch original request
    const { data: request, error: reqError } = await supabase
      .from('purchase_requests')
      .select('*, items:purchase_request_items(*)')
      .eq('id', requestId)
      .single();
    if (reqError) throw reqError;

    // 2. Get next document number for BC
    const { data: documentNumber, error: rpcError } = await supabase.rpc('next_document_number', {
      p_document_type: 'bon_commande_fournisseur'
    });
    if (rpcError) throw rpcError;

    // 3. Create commercial_document
    const { data: newOrder, error: orderError } = await supabase
      .from('commercial_documents')
      .insert({
        company_id: request.company_id,
        document_type: 'bon_commande_fournisseur',
        document_number: documentNumber,
        supplier_tier_id: supplierId,
        project_id: request.project_id,
        phase_id: request.phase_id,
        source_purchase_request_id: request.id,
        document_date: new Date().toISOString().split('T')[0],
        document_status: 'brouillon',
        payment_status: 'non_paye',
        reception_status: 'non_recu'
      })
      .select()
      .single();
    if (orderError) throw orderError;

    // 4. Create items
    if (request.items && request.items.length > 0) {
      const itemsToInsert = request.items.map((item: PurchaseRequestItem, index: number) => {
        const priceInfo = itemsPrices?.find(p => p.request_item_id === item.id) || {
          unit_price_ht: 0,
          tax_rate: 19,
          discount_percent: 0
        };
        return {
          company_id: request.company_id,
          commercial_document_id: newOrder.id,
          designation: item.item_name,
          quantity: item.quantity,
          requested_quantity: item.quantity,
          unit: item.unit,
          unit_price_ht: priceInfo.unit_price_ht,
          tax_rate: priceInfo.tax_rate,
          discount_percent: priceInfo.discount_percent,
          sort_order: index
        };
      });
      const { error: itemsError } = await supabase
        .from('commercial_document_items')
        .insert(itemsToInsert);
      if (itemsError) throw itemsError;
    }

    // 5. Update Request status
    const { error: updateReqError } = await supabase
      .from('purchase_requests')
      .update({ status: 'convertie_bon_commande' })
      .eq('id', requestId);
    if (updateReqError) throw updateReqError;

    return newOrder;
  },

  async submitOrderForDirectorValidation(id: string) {
    const { error } = await supabase
      .from('commercial_documents')
      .update({
        document_status: 'en_attente_validation_directeur'
      })
      .eq('id', id);
    if (error) throw error;
  },

  async validateOrderDir2(id: string, userId: string, comment?: string) {
    const { error } = await supabase
      .from('commercial_documents')
      .update({
        document_status: 'valide_directeur',
        director_second_validated_by: userId,
        director_second_validated_at: new Date().toISOString(),
        director_second_comment: comment
      })
      .eq('id', id);
    if (error) throw error;
  },

  // -----------------------------------------------------
  // RECEPTIONS (BR)
  // -----------------------------------------------------
  async getPurchaseReceptions(companyId: string) {
    const { data, error } = await supabase
      .from('purchase_receptions')
      .select(`
        *,
        project:projects(id, name),
        phase:project_phases(id, name),
        bon_commande:commercial_documents!purchase_receptions_bon_commande_id_fkey(id, document_number),
        receiver:profiles!purchase_receptions_received_by_fkey(id, full_name),
        items:purchase_reception_items(*)
      `)
      .eq('company_id', companyId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data as PurchaseReception[];
  },

  async createReception(reception: Partial<PurchaseReception>, items: Partial<PurchaseReceptionItem>[]) {
    // 1. Create Reception
    const { data: newReception, error: recError } = await supabase
      .from('purchase_receptions')
      .insert({
        ...reception,
        status: 'brouillon'
      })
      .select()
      .single();
    if (recError) throw recError;

    // 2. Create Items
    if (items && items.length > 0) {
      const itemsToInsert = items.map(item => ({
        ...item,
        reception_id: newReception.id,
        company_id: newReception.company_id
      }));
      const { error: itemsError } = await supabase
        .from('purchase_reception_items')
        .insert(itemsToInsert);
      if (itemsError) throw itemsError;
    }

    return newReception;
  },

  async confirmReception(id: string, isTotal: boolean, orderId: string) {
    const status = isTotal ? 'recu_totalement' : 'recu_partiellement';
    
    const { error: recError } = await supabase
      .from('purchase_receptions')
      .update({ status })
      .eq('id', id);
    if (recError) throw recError;

    const { error: orderError } = await supabase
      .from('commercial_documents')
      .update({ reception_status: status })
      .eq('id', orderId);
    if (orderError) throw orderError;
    
    // NB: La dépense est générée automatiquement par la BDD via trigger ici.
  },

  async getGeneratedExpense(receptionId: string) {
    const { data, error } = await supabase
      .from('expenses')
      .select('id, amount, expense_date, status, source_type, source_id')
      .eq('source_type', 'purchase_reception')
      .eq('source_id', receptionId)
      .maybeSingle();
      
    if (error) throw error;
    return data as GeneratedExpense | null;
  },

  async getPurchaseExpenses(companyId: string) {
    const { data, error } = await supabase
      .from('expenses')
      .select('*')
      .eq('company_id', companyId)
      .eq('source_type', 'purchase_reception')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data as GeneratedExpense[];
  },

  async getFullPurchaseChain(requestId: string) {
    // Fetch DA
    const { data: request, error: reqError } = await supabase
      .from('purchase_requests')
      .select('*, requester:profiles!purchase_requests_requested_by_fkey(id, full_name), project:projects(id, name)')
      .eq('id', requestId)
      .single();
    if (reqError) throw reqError;

    // Fetch BC
    const { data: order } = await supabase
      .from('commercial_documents')
      .select('*, supplier:tiers!commercial_documents_supplier_tier_id_fkey(id, name)')
      .eq('source_purchase_request_id', requestId)
      .maybeSingle();

    // Fetch BR (if BC exists)
    let reception = null;
    let expense = null;
    
    if (order) {
      const { data: br } = await supabase
        .from('purchase_receptions')
        .select('*')
        .eq('bon_commande_id', order.id)
        .maybeSingle();
      reception = br;

      if (reception) {
        const { data: exp } = await supabase
          .from('expenses')
          .select('*')
          .eq('source_type', 'purchase_reception')
          .eq('source_id', reception.id)
          .maybeSingle();
        expense = exp;
      }
    }

    return { request, order, reception, expense };
  }
};
