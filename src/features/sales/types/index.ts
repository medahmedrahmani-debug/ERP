import type { Tier } from '../../tiers/types';
import type { Project, ProjectPhase } from '../../projects/types';
import type { UserProfile } from '../../../contexts/AuthContext';

export interface Company {
  id: string;
  name: string;
  matricule_fiscal?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  logo_url?: string | null;
  default_currency: string;
  pdf_header?: string | null;
  pdf_footer?: string | null;
}

export type DocumentType = 'devis_client' | 'facture_client';

export type DevisStatus = 'brouillon' | 'envoye' | 'accepte' | 'refuse' | 'expire' | 'annule' | 'converti_en_facture';
export type FactureStatus = 'brouillon' | 'en_attente' | 'acceptee' | 'en_retard' | 'annulee';

export interface CommercialDocument {
  id: string;
  company_id: string;
  document_type: DocumentType;
  document_number: string;
  client_tier_id?: string | null;
  supplier_tier_id?: string | null;
  project_id?: string | null;
  phase_id?: string | null;
  source_document_id?: string | null;
  source_purchase_request_id?: string | null;
  document_date: string;
  valid_until?: string | null;
  due_date?: string | null;
  document_status: DevisStatus | FactureStatus | string;
  payment_status?: string | null;
  reception_status?: string | null;
  supplier_followup_status?: string | null;
  subtotal_ht: number;
  discount_amount: number;
  tax_amount: number;
  total_ttc: number;
  notes?: string | null;
  conditions?: string | null;
  pdf_url?: string | null;
  pdf_generated_at?: string | null;
  created_by?: string | null;
  updated_by?: string | null;
  created_at: string;
  updated_at: string;

  // Joined relations
  client?: Tier;
  project?: Project;
  phase?: ProjectPhase;
  source_document?: CommercialDocument;
  creator?: UserProfile;
}

export interface CommercialDocumentItem {
  id: string;
  company_id: string;
  commercial_document_id: string;
  designation: string;
  description?: string | null;
  quantity: number;
  unit?: string | null;
  unit_price_ht: number;
  discount_percent: number;
  tax_rate: number;
  total_ht: number;
  sort_order: number;
  created_at: string;
}
