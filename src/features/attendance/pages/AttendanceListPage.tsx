import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Search, Calendar, MapPin, FileEdit, CheckCircle, XCircle } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { attendanceService } from '../services/attendanceService';
import { hrService } from '../../hr/services/hrService'; // Pour récupérer les projets
import type { Attendance } from '../types';

export const AttendanceListPage = () => {
  const navigate = useNavigate();
  const { profile } = useAuth();
  
  const [attendances, setAttendances] = useState<Attendance[]>([]);
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [projectFilter, setProjectFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');

  const loadData = async () => {
    if (!profile?.company_id) return;
    try {
      setLoading(true);
      const [attData, projData] = await Promise.all([
        attendanceService.getAttendances(profile.company_id),
        hrService.getActiveProjects(profile.company_id) // On réutilise hrService pour les projets
      ]);
      setAttendances(attData);
      setProjects(projData);
    } catch (error) {
      console.error("Erreur chargement pointages:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (profile?.company_id) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      loadData();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.company_id]);

  const filteredAttendances = attendances.filter(att => {
    if (projectFilter !== 'all' && att.project_id !== projectFilter) return false;
    if (dateFilter && att.attendance_date !== dateFilter) return false;
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      const matchProject = att.project?.name?.toLowerCase().includes(term);
      const matchPhase = att.phase?.name?.toLowerCase().includes(term);
      const matchNotes = att.notes?.toLowerCase().includes(term);
      return matchProject || matchPhase || matchNotes;
    }
    return true;
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'valide':
        return <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-emerald-100 text-emerald-700 border border-emerald-200"><CheckCircle size={12}/> Validé</span>;
      case 'annule':
        return <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-red-100 text-red-700 border border-red-200"><XCircle size={12}/> Annulé</span>;
      default:
        return <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-amber-100 text-amber-700 border border-amber-200">Brouillon</span>;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Pointage & Présence</h1>
          <p className="text-sm text-slate-500">Suivez la présence de vos équipes sur les chantiers</p>
        </div>
        <Link 
          to="/attendance/new"
          className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors"
        >
          <Plus size={20} />
          <span>Nouveau Pointage</span>
        </Link>
      </div>

      <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
            <input
              type="text"
              placeholder="Rechercher par projet, notes..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
          
          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
          >
            <option value="all">Tous les projets</option>
            {projects.map(p => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>

          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
          />
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-slate-500">Chargement des pointages...</div>
        ) : filteredAttendances.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <Calendar className="text-slate-400" size={24} />
            </div>
            <h3 className="text-lg font-medium text-slate-900 mb-2">Aucun pointage trouvé</h3>
            <p className="text-slate-500 mb-6">
              Commencez à enregistrer la présence de vos équipes.
            </p>
            <Link 
              to="/attendance/new"
              className="inline-flex items-center gap-2 bg-white border border-slate-300 text-slate-700 px-4 py-2 rounded-lg hover:bg-slate-50 transition-colors"
            >
              <Plus size={20} />
              <span>Créer un pointage</span>
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  <th className="px-6 py-4 text-sm font-semibold text-slate-600">Date</th>
                  <th className="px-6 py-4 text-sm font-semibold text-slate-600">Projet</th>
                  <th className="px-6 py-4 text-sm font-semibold text-slate-600">Statut</th>
                  <th className="px-6 py-4 text-sm font-semibold text-slate-600">Notes</th>
                  <th className="px-6 py-4 text-sm font-semibold text-slate-600 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAttendances.map((att) => (
                  <tr 
                    key={att.id} 
                    className="hover:bg-slate-50 transition-colors cursor-pointer"
                    onClick={() => navigate(`/attendance/${att.id}`)}
                  >
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2 font-medium text-slate-900">
                        <Calendar size={16} className="text-slate-400" />
                        {new Date(att.attendance_date).toLocaleDateString('fr-FR')}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2 font-medium text-slate-800">
                        <MapPin size={16} className="text-blue-500" />
                        {att.project?.name || 'Projet inconnu'}
                      </div>
                      {att.phase?.name && (
                        <div className="text-xs text-slate-500 ml-6 mt-1">
                          Phase: {att.phase.name}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      {getStatusBadge(att.status)}
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-sm text-slate-600 truncate max-w-[200px] block">
                        {att.notes || '-'}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex justify-end gap-2">
                        <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/attendance/${att.id}`);
                          }}
                          className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                          title="Modifier"
                        >
                          <FileEdit size={18} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
