import { supabase } from '../../../lib/supabase';
import type { Tier, TierType, TierContact, TierDocument } from '../types';

export const tiersService = {
  // Types
  async getTierTypes() {
    const { data, error } = await supabase.from('tier_types').select('*').order('label');
    if (error) throw error;
    return data as TierType[];
  },

  // Tiers
  async getTiers(companyId: string, statusFilter: 'actifs' | 'inactifs' | 'tous' = 'actifs') {
    let query = supabase
      .from('tiers')
      .select('*, tier_type_links(tier_types(*))')
      .eq('company_id', companyId);

    if (statusFilter === 'actifs') {
      query = query.eq('is_active', true);
    } else if (statusFilter === 'inactifs') {
      query = query.eq('is_active', false);
    }

    const { data, error } = await query.order('name');
      
    if (error) throw error;
    return data as Tier[];
  },

  async getTier(id: string) {
    const { data, error } = await supabase
      .from('tiers')
      .select('*, tier_type_links(tier_types(*)), tier_contacts(*), tier_documents(*)')
      .eq('id', id)
      .single();
      
    if (error) throw error;
    return data as Tier & { tier_contacts: TierContact[], tier_documents: TierDocument[] };
  },

  async createTier(companyId: string, tierData: Partial<Tier>, typeIds: string[]) {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { tier_type_links, tier_contacts, tier_documents, ...insertData } = tierData as Record<string, unknown>;
    
    const { data: tier, error } = await supabase
      .from('tiers')
      .insert([{ ...insertData, company_id: companyId }])
      .select()
      .single();
      
    if (error) throw error;
    
    if (typeIds.length > 0) {
      const links = typeIds.map(typeId => ({
        company_id: companyId,
        tier_id: tier.id,
        tier_type_id: typeId
      }));
      const { error: linkError } = await supabase.from('tier_type_links').insert(links);
      if (linkError) throw linkError;
    }
    
    return tier as Tier;
  },

  async updateTier(id: string, tierData: Partial<Tier>, typeIds?: string[]) {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { tier_type_links, tier_contacts, tier_documents, ...updateData } = tierData as Record<string, unknown>;

    const { data: tier, error } = await supabase
      .from('tiers')
      .update(updateData)
      .eq('id', id)
      .select()
      .single();
      
    if (error) throw error;
    
    if (typeIds) {
      await supabase.from('tier_type_links').delete().eq('tier_id', id);
      if (typeIds.length > 0) {
        const links = typeIds.map(typeId => ({
          company_id: tier.company_id,
          tier_id: id,
          tier_type_id: typeId
        }));
        await supabase.from('tier_type_links').insert(links);
      }
    }
    
    return tier as Tier;
  },

  async toggleTierStatus(id: string, isActive: boolean) {
    const { error } = await supabase
      .from('tiers')
      .update({ is_active: isActive })
      .eq('id', id);
    if (error) throw error;
  },

  async deleteTier(id: string) {
    await this.toggleTierStatus(id, false);
  },

  async checkTierUsage(id: string): Promise<boolean> {
    const [projects, docs, expenses] = await Promise.all([
      supabase.from('projects').select('id').eq('client_tier_id', id).limit(1),
      supabase.from('commercial_documents').select('id').or(`client_tier_id.eq.${id},supplier_tier_id.eq.${id}`).limit(1),
      supabase.from('expenses').select('id').eq('tier_id', id).limit(1)
    ]);
    
    return (projects.data && projects.data.length > 0) || 
           (docs.data && docs.data.length > 0) || 
           (expenses.data && expenses.data.length > 0) || false;
  },

  // Contacts
  async createContact(contactData: Partial<TierContact>) {
    const { data, error } = await supabase
      .from('tier_contacts')
      .insert([contactData])
      .select()
      .single();
    if (error) throw error;
    return data as TierContact;
  },
  
  async updateContact(id: string, contactData: Partial<TierContact>) {
    const { data, error } = await supabase
      .from('tier_contacts')
      .update(contactData)
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data as TierContact;
  },

  async deleteContact(id: string) {
    const { error } = await supabase.from('tier_contacts').delete().eq('id', id);
    if (error) throw error;
  },

  // Documents
  async uploadDocument(companyId: string, tierId: string, file: File, documentType: string, uploadedBy: string) {
    const fileExt = file.name.split('.').pop();
    const fileName = `${companyId}/${tierId}/${Math.random().toString(36).substring(2)}.${fileExt}`;
    const filePath = `${fileName}`;

    const { error: uploadError } = await supabase.storage
      .from('documents-tiers')
      .upload(filePath, file);

    if (uploadError) throw uploadError;

    const { data: urlData } = supabase.storage
      .from('documents-tiers')
      .getPublicUrl(filePath);

    const docData: Partial<TierDocument> = {
      company_id: companyId,
      tier_id: tierId,
      document_name: file.name,
      document_url: urlData.publicUrl,
      document_type: documentType,
      uploaded_by: uploadedBy
    };

    const { data, error } = await supabase
      .from('tier_documents')
      .insert([docData])
      .select()
      .single();

    if (error) throw error;
    return data as TierDocument;
  },
  
  async deleteDocument(id: string) {
    const { error } = await supabase.from('tier_documents').delete().eq('id', id);
    if (error) throw error;
  },

  // Helper pour corriger les anciens liens Supabase obsolètes (et gérer les buckets privés)
  async getCorrectDocumentUrl(storedUrl: string) {
    if (!storedUrl) return '';
    try {
      if (storedUrl.includes('/documents-tiers/')) {
        const path = storedUrl.split('/documents-tiers/')[1];
        if (path) {
          // Essayer de générer une signedUrl pour les buckets privés
          const { data: signedData, error } = await supabase.storage.from('documents-tiers').createSignedUrl(path, 3600);
          if (!error && signedData?.signedUrl) {
            return signedData.signedUrl;
          }
          // Fallback sur publicUrl
          const { data } = supabase.storage.from('documents-tiers').getPublicUrl(path);
          return data.publicUrl;
        }
      }
      return storedUrl;
    } catch (error) {
      console.error("Erreur lors de la reconstruction de l'URL du document:", error);
      return storedUrl;
    }
  }
};
