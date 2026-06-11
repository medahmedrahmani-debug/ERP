import { useEffect, useState } from 'react';
import { X, Building2, Phone, Mail, MapPin, Edit, FileText, User as UserIcon } from 'lucide-react';
import { tiersService } from '../services/tiersService';
import type { Tier, TierContact, TierDocument } from '../types';

interface TierQuickViewProps {
  tierId: string;
  onClose: () => void;
  onEdit: (id: string) => void;
  onStatusChange?: () => void;
}

export const TierQuickView = ({ tierId, onClose, onEdit, onStatusChange }: TierQuickViewProps) => {
  const [tier, setTier] = useState<(Tier & { tier_contacts: TierContact[], tier_documents: TierDocument[] }) | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isToggling, setIsToggling] = useState(false);

  useEffect(() => {
    const loadTier = async () => {
      setIsLoading(true);
      try {
        const data = await tiersService.getTier(tierId);
        setTier(data);
      } catch (error) {
        console.error("Erreur chargement tiers:", error);
      } finally {
        setIsLoading(false);
      }
    };
    loadTier();
  }, [tierId]);

  const handleOpenDocument = async (e: React.MouseEvent, oldUrl: string) => {
    e.preventDefault();
    const newUrl = await tiersService.getCorrectDocumentUrl(oldUrl);
    console.log("OLD URL:", oldUrl);
    console.log("NEW URL:", newUrl);
    window.open(newUrl, '_blank');
  };

  const handleToggleStatus = async () => {
    if (!tier) return;
    setIsToggling(true);
    try {
      const newStatus = !tier.is_active;
      
      if (!newStatus) {
        const inUse = await tiersService.checkTierUsage(tier.id);
        if (inUse) {
          alert("Ce tiers est déjà utilisé dans des documents existants.\nLa désactivation n'affectera pas l'historique.");
        }
      }

      await tiersService.toggleTierStatus(tier.id, newStatus);
      setTier({ ...tier, is_active: newStatus });
      if (onStatusChange) onStatusChange();
    } catch (error) {
      console.error("Erreur lors du changement de statut:", error);
      alert("Erreur lors du changement de statut.");
    } finally {
      setIsToggling(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/20 backdrop-blur-sm" onClick={onClose}>
      <div 
        className="w-full max-w-md bg-white h-full shadow-2xl overflow-y-auto transform transition-transform"
        onClick={e => e.stopPropagation()}
      >
        {isLoading ? (
          <div className="p-8 text-center text-slate-500">Chargement...</div>
        ) : tier ? (
          <div className="flex flex-col min-h-full">
            <div className="p-6 border-b border-slate-100 flex justify-between items-start sticky top-0 bg-white/90 backdrop-blur z-10">
              <div>
                <div className="flex items-center gap-3">
                  <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                    <Building2 className="w-5 h-5 text-slate-400" />
                    {tier.name}
                  </h2>
                  <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                    tier.is_active ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'
                  }`}>
                    {tier.is_active ? 'Actif' : 'Inactif'}
                  </span>
                </div>
                {tier.tax_number && <p className="text-sm text-slate-500 mt-1">Matricule : {tier.tax_number}</p>}
              </div>
              <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-8 flex-1">
              
              {/* Types */}
              {tier.tier_type_links && tier.tier_type_links.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Types</h3>
                  <div className="flex flex-wrap gap-2">
                    {tier.tier_type_links.map(link => (
                      <span key={link.tier_types.id} className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-blue-50 text-blue-700 border border-blue-100">
                        {link.tier_types.label}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Contact info */}
              <div>
                <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Coordonnées</h3>
                <div className="space-y-3 text-sm text-slate-600">
                  {tier.phone && (
                    <div className="flex items-center gap-3">
                      <Phone className="w-4 h-4 text-slate-400" />
                      <span>{tier.phone}</span>
                    </div>
                  )}
                  {tier.email && (
                    <div className="flex items-center gap-3">
                      <Mail className="w-4 h-4 text-slate-400" />
                      <a href={`mailto:${tier.email}`} className="text-blue-600 hover:underline">{tier.email}</a>
                    </div>
                  )}
                  {tier.address && (
                    <div className="flex items-start gap-3">
                      <MapPin className="w-4 h-4 text-slate-400 mt-0.5" />
                      <span className="whitespace-pre-line">{tier.address}</span>
                    </div>
                  )}
                  {tier.specialty && (
                    <div className="flex items-center gap-3 mt-4">
                      <span className="font-medium text-slate-700">Spécialité :</span>
                      <span>{tier.specialty}</span>
                    </div>
                  )}
                  {tier.main_contact_name && (
                    <div className="flex items-center gap-3">
                      <span className="font-medium text-slate-700">Contact principal :</span>
                      <span>{tier.main_contact_name}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Contacts liés */}
              {tier.tier_contacts && tier.tier_contacts.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Contacts liés ({tier.tier_contacts.length})</h3>
                  <div className="space-y-3">
                    {tier.tier_contacts.map(c => (
                      <div key={c.id} className="flex items-start gap-3 p-3 bg-slate-50 rounded-lg border border-slate-100">
                        <UserIcon className="w-8 h-8 text-slate-300 shrink-0" />
                        <div>
                          <div className="font-medium text-slate-900 flex items-center gap-2">
                            {c.full_name}
                            {c.is_primary && <span className="text-[10px] uppercase bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded">Principal</span>}
                          </div>
                          <div className="text-xs text-slate-500">{c.position || 'Poste non défini'}</div>
                          {(c.phone || c.email) && (
                            <div className="mt-1 text-xs text-slate-600 space-y-0.5">
                              {c.phone && <div>📞 {c.phone}</div>}
                              {c.email && <div>✉️ {c.email}</div>}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Documents liés */}
              {tier.tier_documents && tier.tier_documents.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Documents ({tier.tier_documents.length})</h3>
                  <div className="space-y-2">
                    {tier.tier_documents.map(d => (
                      <a key={d.id} href="#" onClick={(e) => handleOpenDocument(e, d.document_url)} className="flex items-center gap-3 p-3 hover:bg-slate-50 rounded-lg border border-slate-100 transition-colors group">
                        <FileText className="w-5 h-5 text-blue-500 group-hover:text-blue-600" />
                        <div className="overflow-hidden">
                          <div className="font-medium text-sm text-slate-700 group-hover:text-blue-600 truncate">{d.document_name}</div>
                          <div className="text-xs text-slate-400 uppercase mt-0.5">{d.document_type || 'autre'}</div>
                        </div>
                      </a>
                    ))}
                  </div>
                </div>
              )}

            </div>

            <div className="p-6 border-t border-slate-100 bg-white sticky bottom-0 z-10 flex gap-3">
              <button 
                onClick={handleToggleStatus} 
                disabled={isToggling}
                className={`flex-1 flex justify-center items-center gap-2 px-4 py-2.5 rounded-md transition-colors font-medium ${
                  tier.is_active 
                    ? 'bg-slate-100 text-slate-700 hover:bg-slate-200' 
                    : 'bg-green-100 text-green-700 hover:bg-green-200'
                } disabled:opacity-50`}
              >
                <span>{isToggling ? '...' : tier.is_active ? 'Désactiver' : 'Réactiver'}</span>
              </button>
              <button onClick={() => onEdit(tier.id)} className="flex-1 flex justify-center items-center gap-2 bg-blue-600 text-white px-4 py-2.5 rounded-md hover:bg-blue-700 transition-colors font-medium">
                <Edit className="w-4 h-4" />
                <span>Modifier</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="p-8 text-center text-slate-500">Tiers introuvable.</div>
        )}
      </div>
    </div>
  );
};
