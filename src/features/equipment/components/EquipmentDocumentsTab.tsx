import { useState, useEffect, useRef } from 'react';
import { FileText, Download, Trash2, Upload } from 'lucide-react';
import { equipmentService } from '../services/equipmentService';
import type { EquipmentDocument } from '../types';

interface Props {
  equipmentId: string;
  companyId: string;
}

export const EquipmentDocumentsTab = ({ equipmentId, companyId }: Props) => {
  const [documents, setDocuments] = useState<EquipmentDocument[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Champs additionnels
  const [docType, setDocType] = useState('Carte Grise');
  const [expiryDate, setExpiryDate] = useState('');
  const [notes, setNotes] = useState('');

  const loadData = async () => {
    try {
      setLoading(true);
      const data = await equipmentService.getDocuments(equipmentId);
      setDocuments(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadData();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [equipmentId]);



  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      await equipmentService.uploadDocument(companyId, equipmentId, file, {
        document_name: file.name,
        document_type: docType || null,
        expiry_date: expiryDate || null,
        notes: notes || null
      });
      
      // Reset form
      setDocType('Carte Grise');
      setExpiryDate('');
      setNotes('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      
       
    loadData();
    } catch (err) {
      console.error(err);
      alert("Erreur lors de l'upload du document");
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (doc: EquipmentDocument) => {
    if (!window.confirm(`Supprimer le document ${doc.document_name} ?`)) return;
    try {
      await equipmentService.deleteDocument(doc.id, doc.document_url);
       
    loadData();
    } catch (err) {
      console.error(err);
      alert("Erreur lors de la suppression");
    }
  };

  const isExpired = (dateString: string | null) => {
    if (!dateString) return false;
    return new Date(dateString) < new Date();
  };

  if (loading) return <div className="p-4 text-slate-500">Chargement...</div>;

  return (
    <div className="space-y-6">
      <div className="bg-slate-50 p-5 rounded-xl border border-slate-200">
        <h3 className="font-medium text-slate-800 mb-4 flex items-center gap-2">
          <Upload size={18} />
          Ajouter un document
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Type de document</label>
            <input 
              type="text" 
              value={docType}
              onChange={e => setDocType(e.target.value)}
              className="w-full text-sm px-3 py-2 border border-slate-300 rounded focus:ring-2 focus:ring-blue-500"
              placeholder="Assurance, Carte grise..."
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Date d'expiration</label>
            <input 
              type="date" 
              value={expiryDate}
              onChange={e => setExpiryDate(e.target.value)}
              className="w-full text-sm px-3 py-2 border border-slate-300 rounded focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
            <input 
              type="text" 
              value={notes}
              onChange={e => setNotes(e.target.value)}
              className="w-full text-sm px-3 py-2 border border-slate-300 rounded focus:ring-2 focus:ring-blue-500"
              placeholder="Commentaire..."
            />
          </div>
          <div>
            <input 
              type="file" 
              className="hidden" 
              ref={fileInputRef}
              onChange={handleFileSelect}
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="w-full flex items-center justify-center gap-2 bg-blue-600 text-white px-4 py-2 rounded font-medium hover:bg-blue-700 disabled:opacity-50"
            >
              <Upload size={16} />
              {uploading ? 'Upload...' : 'Choisir un fichier'}
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {documents.length === 0 ? (
          <div className="col-span-full text-center p-8 text-slate-500 border border-dashed rounded-xl">
            Aucun document attaché à cet équipement.
          </div>
        ) : (
          documents.map(doc => (
            <div key={doc.id} className="border border-slate-200 rounded-xl p-4 flex flex-col hover:shadow-md transition-shadow bg-white relative">
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
                    <FileText size={24} />
                  </div>
                  <div>
                    <h4 className="font-medium text-slate-800 text-sm truncate max-w-[150px]" title={doc.document_name}>
                      {doc.document_name}
                    </h4>
                    <span className="text-xs text-slate-500">{doc.document_type || 'Document'}</span>
                  </div>
                </div>
                <button 
                  onClick={() => handleDelete(doc)}
                  className="text-slate-400 hover:text-red-500 transition-colors"
                  title="Supprimer"
                >
                  <Trash2 size={16} />
                </button>
              </div>
              
              <div className="text-xs text-slate-600 space-y-1 mb-4 flex-1">
                {doc.notes && <p className="line-clamp-2">📝 {doc.notes}</p>}
                {doc.expiry_date && (
                  <p className={isExpired(doc.expiry_date) ? 'text-red-600 font-medium' : 'text-emerald-600'}>
                    ⏳ Expire le : {new Date(doc.expiry_date).toLocaleDateString()}
                  </p>
                )}
              </div>

              <div className="mt-auto">
                <a 
                  href={doc.document_url} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 w-full px-3 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-lg text-sm font-medium transition-colors"
                >
                  <Download size={16} />
                  Télécharger
                </a>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
