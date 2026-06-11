import { supabase } from '../../../lib/supabase';
import type { CommercialDocument, CommercialDocumentItem, Company, DocumentType, FactureStatus, DevisStatus } from '../types';

export const commercialDocumentService = {
  /**
   * Get the company information for the PDF header
   */
  async getCompanyConfig(companyId: string): Promise<Company> {
    const { data, error } = await supabase
      .from('companies')
      .select('*')
      .eq('id', companyId)
      .single();

    if (error) throw error;
    return data;
  },

  /**
   * Get all commercial documents with relations
   */
  async getDocuments(companyId: string, type?: DocumentType): Promise<CommercialDocument[]> {
    let query = supabase
      .from('commercial_documents')
      .select(`
        *,
        client:tiers!commercial_documents_client_tier_id_fkey(id, name),
        project:projects(id, name),
        phase:project_phases(id, name),
        creator:profiles!commercial_documents_created_by_fkey(id, first_name, last_name)
      `)
      .eq('company_id', companyId)
      .order('created_at', { ascending: false });

    if (type) {
      query = query.eq('document_type', type);
    } else {
      query = query.in('document_type', ['devis_client', 'facture_client']);
    }

    const { data, error } = await query;
    if (error) throw error;
    return data;
  },

  /**
   * Get items for a document
   */
  async getDocumentItems(documentId: string): Promise<CommercialDocumentItem[]> {
    const { data, error } = await supabase
      .from('commercial_document_items')
      .select('*')
      .eq('commercial_document_id', documentId)
      .order('sort_order', { ascending: true });

    if (error) throw error;
    return data;
  },

  /**
   * Fetch next document number via RPC
   */
  async getNextDocumentNumber(type: DocumentType, date: string): Promise<string> {
    const { data, error } = await supabase.rpc('next_document_number', {
      p_document_type: type,
      p_date: date
    });

    if (error) throw error;
    return data;
  },

  /**
   * Create a new commercial document with its items
   */
  async createDocument(
    documentData: Partial<CommercialDocument>,
    items: Partial<CommercialDocumentItem>[]
  ): Promise<CommercialDocument> {
    // 1. Get next document number
    const number = await this.getNextDocumentNumber(
      documentData.document_type as DocumentType, 
      documentData.document_date || new Date().toISOString().split('T')[0]
    );

    const docPayload = {
      ...documentData,
      document_number: number,
    };

    // 2. Insert document
    const { data: doc, error: docError } = await supabase
      .from('commercial_documents')
      .insert(docPayload)
      .select()
      .single();

    if (docError) throw docError;

    // 3. Insert items
    if (items.length > 0) {
      const itemsPayload = items.map((item, index) => ({
        ...item,
        company_id: doc.company_id,
        commercial_document_id: doc.id,
        sort_order: index
      }));

      const { error: itemsError } = await supabase
        .from('commercial_document_items')
        .insert(itemsPayload);

      if (itemsError) throw itemsError;
    }

    return doc;
  },

  /**
   * Update an existing document and its items
   */
  async updateDocument(
    id: string,
    documentData: Partial<CommercialDocument>,
    items: Partial<CommercialDocumentItem>[]
  ): Promise<CommercialDocument> {
    // 1. Update document
    const { data: doc, error: docError } = await supabase
      .from('commercial_documents')
      .update(documentData)
      .eq('id', id)
      .select()
      .single();

    if (docError) throw docError;

    // 2. We delete existing items and insert new ones
    const { error: delError } = await supabase
      .from('commercial_document_items')
      .delete()
      .eq('commercial_document_id', id);
    
    if (delError) throw delError;

    // 3. Insert items
    if (items.length > 0) {
      const itemsPayload = items.map((item, index) => ({
        ...item,
        company_id: doc.company_id,
        commercial_document_id: doc.id,
        sort_order: index
      }));

      const { error: itemsError } = await supabase
        .from('commercial_document_items')
        .insert(itemsPayload);

      if (itemsError) throw itemsError;
    }

    return doc;
  },

  /**
   * Convert a devis to a facture
   */
  async convertToFacture(sourceDoc: CommercialDocument, sourceItems: CommercialDocumentItem[], date: string): Promise<CommercialDocument> {
    // 1. Mark devis as converti
    const { error: updateError } = await supabase
      .from('commercial_documents')
      .update({ document_status: 'converti_en_facture' })
      .eq('id', sourceDoc.id);

    if (updateError) throw updateError;

    // 2. Prepare new document payload
    const newDoc: Partial<CommercialDocument> = {
      company_id: sourceDoc.company_id,
      document_type: 'facture_client',
      client_tier_id: sourceDoc.client_tier_id,
      project_id: sourceDoc.project_id,
      phase_id: sourceDoc.phase_id,
      source_document_id: sourceDoc.id,
      document_date: date,
      document_status: 'brouillon',
      notes: sourceDoc.notes,
      conditions: sourceDoc.conditions,
    };

    // Prepare items without id, commercial_document_id, total_ht etc (will be recalculated)
    const newItems = sourceItems.map(item => ({
      designation: item.designation,
      description: item.description,
      quantity: item.quantity,
      unit: item.unit,
      unit_price_ht: item.unit_price_ht,
      discount_percent: item.discount_percent,
      tax_rate: item.tax_rate
    }));

    return this.createDocument(newDoc, newItems);
  },
  
  /**
   * Update the document status
   */
  async updateStatus(id: string, status: DevisStatus | FactureStatus): Promise<void> {
    const { error } = await supabase
      .from('commercial_documents')
      .update({ document_status: status })
      .eq('id', id);

    if (error) throw error;
  }
};
