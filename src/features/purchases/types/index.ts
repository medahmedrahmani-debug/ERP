export type PurchaseRequestStatus = 'brouillon' | 'en_attente_directeur' | 'validee_directeur' | 'rejetee' | 'en_preparation_bon_commande' | 'convertie_bon_commande' | 'annulee';

export interface PurchaseRequest {
  id: string;
  company_id: string;
  request_number: string;
  project_id: string;
  phase_id?: string;
  requested_by?: string;
  request_date: string;
  status: PurchaseRequestStatus;
  total_estimated_amount: number;
  reason?: string;
  director_first_validated_by?: string;
  director_first_validated_at?: string;
  director_first_comment?: string;
  rejected_by?: string;
  rejected_at?: string;
  rejection_reason?: string;
  created_at: string;
  updated_at: string;
  
  // Relations
  project?: { id: string; name: string };
  phase?: { id: string; name: string };
  requester?: { id: string; full_name: string };
  items?: PurchaseRequestItem[];
}

export interface PurchaseRequestItem {
  id: string;
  purchase_request_id: string;
  item_name: string;
  quantity: number;
  unit: string;
  estimated_unit_price: number;
  estimated_total: number;
  notes?: string;
}

export type CommercialDocumentStatus = 'brouillon' | 'en_attente_validation_directeur' | 'valide_directeur' | 'envoye_fournisseur' | 'confirme_fournisseur' | 'annule';
export type PaymentStatus = 'non_paye' | 'paye';
export type ReceptionStatus = 'non_recu' | 'recu_partiellement' | 'recu_totalement';
export type SupplierFollowupStatus = 'a_contacter' | 'contacte' | 'en_negociation' | 'confirme_fournisseur' | 'livraison_prevue' | 'livre_partiellement' | 'livre_totalement' | 'probleme_fournisseur';

export interface PurchaseOrder {
  id: string;
  company_id: string;
  document_type: 'bon_commande_fournisseur';
  document_number: string;
  supplier_tier_id?: string;
  project_id?: string;
  phase_id?: string;
  source_purchase_request_id?: string;
  document_date: string;
  valid_until?: string;
  due_date?: string;
  document_status: CommercialDocumentStatus;
  payment_status: PaymentStatus;
  reception_status: ReceptionStatus;
  supplier_followup_status?: SupplierFollowupStatus;
  subtotal_ht: number;
  discount_amount: number;
  tax_amount: number;
  total_ttc: number;
  notes?: string;
  conditions?: string;
  pdf_url?: string;
  director_second_validated_by?: string;
  director_second_validated_at?: string;
  director_second_comment?: string;
  sent_to_supplier_at?: string;
  expected_delivery_date?: string;
  created_at: string;
  updated_at: string;

  // Relations
  supplier?: { id: string; name: string };
  project?: { id: string; name: string };
  phase?: { id: string; name: string };
  source_request?: { id: string; request_number: string };
  items?: PurchaseOrderItem[];
}

export interface PurchaseOrderItem {
  id: string;
  commercial_document_id: string;
  designation: string;
  description?: string;
  quantity: number;
  requested_quantity?: number;
  final_quantity?: number;
  unit?: string;
  unit_price_ht: number;
  discount_percent: number;
  tax_rate: number;
  total_ht: number;
  modification_reason?: string;
  sort_order: number;
}

export type PurchaseReceptionStatus = 'brouillon' | 'recu_partiellement' | 'recu_totalement' | 'annule';

export interface PurchaseReception {
  id: string;
  company_id: string;
  purchase_request_id?: string;
  bon_commande_id?: string;
  project_id: string;
  phase_id?: string;
  received_by?: string;
  reception_date: string;
  status: PurchaseReceptionStatus;
  notes?: string;
  created_at: string;
  updated_at: string;

  // Relations
  project?: { id: string; name: string };
  phase?: { id: string; name: string };
  bon_commande?: { id: string; document_number: string };
  receiver?: { id: string; full_name: string };
  items?: PurchaseReceptionItem[];
}

export interface PurchaseReceptionItem {
  id: string;
  reception_id: string;
  item_name: string;
  quantity_received: number;
  unit: string;
  unit_price: number;
  total_amount: number;
  stock_item_id?: string;
  creates_expense: boolean;
  notes?: string;
}

export interface GeneratedExpense {
  id: string;
  amount: number;
  expense_date: string;
  status: string;
  source_type: string;
  source_id: string;
  description?: string;
  category?: string;
  created_at?: string;
}
