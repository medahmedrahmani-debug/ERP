export interface Tier {
  id: string;
  company_id: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  tax_number: string | null;
  main_contact_name: string | null;
  specialty: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  
  // Relations issues de Supabase
  tier_type_links?: { tier_types: TierType }[];
}

export interface TierType {
  id: string;
  code: string;
  label: string;
}

export interface TierTypeLink {
  id: string;
  company_id: string;
  tier_id: string;
  tier_type_id: string;
}

export interface TierContact {
  id: string;
  company_id: string;
  tier_id: string;
  full_name: string;
  position: string | null;
  phone: string | null;
  email: string | null;
  notes: string | null;
  is_primary: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface TierDocument {
  id: string;
  company_id: string;
  tier_id: string;
  document_name: string;
  document_url: string;
  document_type: string | null;
  uploaded_by: string | null;
  created_at?: string;
  updated_at?: string;
}
