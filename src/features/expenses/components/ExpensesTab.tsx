import { useState, useEffect } from 'react';
import ExcelJS from 'exceljs';
import { Plus, FileText, CheckCircle2, Clock, XCircle, AlertTriangle, Download, Printer, Wallet, FileCheck } from 'lucide-react';
import type { Expense, ExpenseCategory, Project, ProjectPhase } from '../types';
import { ExpenseFilters } from './ExpenseFilters';
import { ExpenseFormModal } from './ExpenseFormModal';
import { ExpenseValidationModal } from './ExpenseValidationModal';
import { expenseService } from '../services/expenseService';

interface Props {
  companyId: string;
  expenses: Expense[];
  categories: ExpenseCategory[];
  loading: boolean;
  onRefresh: () => void;
}

export const ExpensesTab = ({ companyId, expenses, categories, loading, onRefresh }: Props) => {
  // Filtres
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [sourceFilter, setSourceFilter] = useState('ALL');
  const [projectFilter, setProjectFilter] = useState('ALL');
  const [phaseFilter, setPhaseFilter] = useState('ALL');
  const [periodFilter, setPeriodFilter] = useState('ALL');
  const [dateStart, setDateStart] = useState('');
  const [dateEnd, setDateEnd] = useState('');
  const [justificatifFilter, setJustificatifFilter] = useState('ALL');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');

  // Données de références
  const [projects, setProjects] = useState<Project[]>([]);
  const [phases, setPhases] = useState<ProjectPhase[]>([]);

  // Modals
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [selectedExpenseForEdit, setSelectedExpenseForEdit] = useState<Expense | undefined>(undefined);
  const [selectedExpenseForValidation, setSelectedExpenseForValidation] = useState<Expense | undefined>(undefined);

  useEffect(() => {
    const fetchProjects = async () => {
      try {
        const data = await expenseService.getProjects(companyId);
        setProjects(data);
      } catch (err) {
        console.error("Erreur projets:", err);
      }
    };
    fetchProjects();
  }, [companyId]);

  useEffect(() => {
    if (projectFilter === 'ALL' || projectFilter === 'NONE') {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPhases([]);
      setPhaseFilter('ALL');
      return;
    }
    const fetchPhases = async () => {
      try {
        const data = await expenseService.getProjectPhases(projectFilter);
        setPhases(data);
        if (phaseFilter !== 'ALL' && phaseFilter !== 'NONE' && !data.find(p => p.id === phaseFilter)) {
          setPhaseFilter('ALL');
        }
      } catch (err) {
        console.error("Erreur phases:", err);
      }
    };
    fetchPhases();
  }, [projectFilter, phaseFilter]);

  const handleAdd = () => {
    setSelectedExpenseForEdit(undefined);
    setIsFormOpen(true);
  };

  const handleEdit = (expense: Expense) => {
    setSelectedExpenseForEdit(expense);
    setIsFormOpen(true);
  };

  const getStatusBadge = (status: string) => {
    switch(status) {
      case 'brouillon': return <span className="inline-flex items-center gap-1.5 bg-slate-100 text-slate-600 px-2.5 py-1 rounded-full text-xs font-medium"><FileText size={12}/> Brouillon</span>;
      case 'en_attente_chef_chantier': return <span className="inline-flex items-center gap-1.5 bg-orange-50 text-orange-700 px-2.5 py-1 rounded-full text-xs font-medium border border-orange-200"><Clock size={12}/> Attente Chef Chantier</span>;
      case 'en_attente_directeur': return <span className="inline-flex items-center gap-1.5 bg-orange-50 text-orange-700 px-2.5 py-1 rounded-full text-xs font-medium border border-orange-200"><Clock size={12}/> Attente Direction</span>;
      case 'validee': return <span className="inline-flex items-center gap-1.5 bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-full text-xs font-medium border border-emerald-200"><CheckCircle2 size={12}/> Validée</span>;
      case 'rejetee': return <span className="inline-flex items-center gap-1.5 bg-red-50 text-red-700 px-2.5 py-1 rounded-full text-xs font-medium border border-red-200"><XCircle size={12}/> Rejetée</span>;
      case 'annulee': return <span className="inline-flex items-center gap-1.5 bg-slate-100 text-slate-500 px-2.5 py-1 rounded-full text-xs font-medium border border-slate-200"><XCircle size={12}/> Annulée</span>;
      default: return <span className="bg-slate-100 text-slate-800 px-2.5 py-1 rounded-full text-xs">{status}</span>;
    }
  };

  const filteredExpenses = expenses.filter(exp => {
    // Search
    const matchSearch = exp.description?.toLowerCase().includes(searchTerm.toLowerCase()) || 
                        exp.project?.name.toLowerCase().includes(searchTerm.toLowerCase());
    // Status
    const matchStatus = statusFilter === 'ALL' || exp.status === statusFilter;
    // Category
    const matchCategory = categoryFilter === 'ALL' || exp.category_id === categoryFilter;
    // Source
    const matchSource = sourceFilter === 'ALL' || exp.source_type === sourceFilter;
    // Project
    const matchProject = projectFilter === 'ALL' || 
                         (projectFilter === 'NONE' && exp.project_id === null) || 
                         exp.project_id === projectFilter;
    // Phase
    const matchPhase = phaseFilter === 'ALL' || 
                       (phaseFilter === 'NONE' && exp.phase_id === null) || 
                       exp.phase_id === phaseFilter;
    // Justificatif
    const matchJustif = justificatifFilter === 'ALL' || 
                        (justificatifFilter === 'WITH' && !!exp.justificatif_url) ||
                        (justificatifFilter === 'WITHOUT' && !exp.justificatif_url);
    // Amount
    const amountVal = Number(exp.amount) || 0;
    const matchMin = !minAmount || amountVal >= Number(minAmount);
    const matchMax = !maxAmount || amountVal <= Number(maxAmount);
    // Period
    let matchPeriod = true;
    if (periodFilter !== 'ALL') {
      const expDate = new Date(exp.expense_date);
      const today = new Date();
      today.setHours(0,0,0,0);
      if (periodFilter === 'TODAY') {
        matchPeriod = expDate.getTime() === today.getTime();
      } else if (periodFilter === 'WEEK') {
        const startOfWeek = new Date(today);
        startOfWeek.setDate(today.getDate() - today.getDay() + (today.getDay() === 0 ? -6 : 1)); // Lundi
        matchPeriod = expDate >= startOfWeek;
      } else if (periodFilter === 'MONTH') {
        matchPeriod = expDate.getMonth() === today.getMonth() && expDate.getFullYear() === today.getFullYear();
      } else if (periodFilter === 'CUSTOM') {
        if (dateStart) matchPeriod = matchPeriod && expDate >= new Date(dateStart);
        if (dateEnd) matchPeriod = matchPeriod && expDate <= new Date(dateEnd);
      }
    }

    return matchSearch && matchStatus && matchCategory && matchSource && matchProject && matchPhase && matchJustif && matchMin && matchMax && matchPeriod;
  });

  // KPI Calculations (on filtered expenses, ignoring annulee for amounts unless explicitly showing them)
  const totalFiltre = filteredExpenses.filter(e => e.status !== 'annulee').reduce((sum, e) => sum + Number(e.amount), 0);
  const totalAttenteAmount = filteredExpenses.filter(e => e.status === 'en_attente_chef_chantier' || e.status === 'en_attente_directeur').reduce((sum, e) => sum + Number(e.amount), 0);
  const countAttenteChef = filteredExpenses.filter(e => e.status === 'en_attente_chef_chantier').length;
  const countValidees = filteredExpenses.filter(e => e.status === 'validee').length;
  const countSansJustif = filteredExpenses.filter(e => !e.justificatif_url).length;

  const handleExportExcel = async () => {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Dépenses');

    // 1. Titre du rapport
    worksheet.mergeCells('A1:I1');
    const titleCell = worksheet.getCell('A1');
    titleCell.value = 'Rapport des dépenses';
    titleCell.font = { name: 'Arial', size: 16, bold: true };
    titleCell.alignment = { vertical: 'middle', horizontal: 'center' };

    // 2. Date d'export
    worksheet.mergeCells('A2:I2');
    const dateCell = worksheet.getCell('A2');
    dateCell.value = `Exporté le : ${new Date().toLocaleDateString()}`;
    dateCell.font = { name: 'Arial', size: 11, italic: true };
    dateCell.alignment = { vertical: 'middle', horizontal: 'center' };

    // Espace
    worksheet.addRow([]);

    // 3. Résumé
    worksheet.getCell('A4').value = 'Résumé :';
    worksheet.getCell('A4').font = { bold: true };
    worksheet.getCell('B4').value = `${filteredExpenses.length} dépenses`;
    worksheet.getCell('A5').value = 'Total filtré :';
    worksheet.getCell('B5').value = totalFiltre;
    worksheet.getCell('B5').numFmt = '#,##0.000 "TND"';
    worksheet.getCell('A6').value = 'Validées :';
    worksheet.getCell('B6').value = countValidees;
    worksheet.getCell('D4').value = 'En attente :';
    worksheet.getCell('E4').value = countAttenteChef;
    worksheet.getCell('D5').value = 'Sans justificatif :';
    worksheet.getCell('E5').value = countSansJustif;

    // Espace
    worksheet.addRow([]);
    worksheet.addRow([]);

    // 4. Ligne d'en-tête du tableau
    const headerRowIdx = 9;
    const headers = ['Date', 'Description', 'Montant TND', 'Projet', 'Phase', 'Catégorie', 'Source', 'Justificatif', 'Statut'];
    const headerRow = worksheet.getRow(headerRowIdx);
    headerRow.values = headers;
    
    headerRow.eachCell((cell) => {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF1E3A8A' } // Bleu foncé
      };
      cell.font = { color: { argb: 'FFFFFFFF' }, bold: true };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' }
      };
    });

    // 5. Largeurs colonnes
    worksheet.columns = [
      { width: 14 }, // Date
      { width: 30 }, // Description
      { width: 16 }, // Montant
      { width: 26 }, // Projet
      { width: 22 }, // Phase
      { width: 24 }, // Catégorie
      { width: 18 }, // Source
      { width: 14 }, // Justificatif
      { width: 20 }, // Statut
    ];

    // 6. Données
    filteredExpenses.forEach((e) => {
      const row = worksheet.addRow([
        new Date(e.expense_date).toLocaleDateString(),
        e.description || '',
        Number(e.amount),
        e.project?.name || '',
        e.phase?.name || '',
        e.category?.name || '',
        e.source_type === 'direct_expense' ? 'Dépense Directe' : e.source_type,
        e.justificatif_url ? 'Oui' : 'Non',
        e.status
      ]);

      row.eachCell((cell, colNumber) => {
        cell.alignment = { vertical: 'middle', wrapText: true };
        if (colNumber === 3) { // Montant
          cell.alignment = { vertical: 'middle', horizontal: 'right' };
          cell.numFmt = '#,##0.000 "TND"';
        }
        if (colNumber === 1 || colNumber === 9) { // Date et Statut
          cell.alignment = { vertical: 'middle', horizontal: 'center' };
        }
        cell.border = {
          top: { style: 'thin' },
          left: { style: 'thin' },
          bottom: { style: 'thin' },
          right: { style: 'thin' }
        };
      });
    });

    // 8. Figer l'en-tête
    worksheet.views = [
      { state: 'frozen', ySplit: headerRowIdx }
    ];

    // 9. Export
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `rapport_depenses_${new Date().toISOString().split('T')[0]}.xlsx`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="w-full relative">
      <div className="print:hidden space-y-4">
      <div className="flex justify-between items-center bg-white p-4 rounded-xl border border-slate-200 shadow-sm print:hidden">
        <div>
          <h3 className="font-semibold text-slate-800">Liste des dépenses</h3>
          <p className="text-sm text-slate-500">Suivi et validation des dépenses directes et générales</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleExportExcel}
            className="flex items-center gap-2 bg-emerald-50 text-emerald-700 px-3 py-1.5 rounded-lg hover:bg-emerald-100 transition-colors font-medium text-sm"
          >
            <Download size={16} />
            <span>Excel</span>
          </button>
          <button
            onClick={handlePrint}
            className="flex items-center gap-2 bg-slate-50 text-slate-700 px-3 py-1.5 rounded-lg hover:bg-slate-100 border border-slate-200 transition-colors font-medium text-sm"
          >
            <Printer size={16} />
            <span>PDF</span>
          </button>
          <button
            onClick={handleAdd}
            className="flex items-center gap-2 bg-blue-600 text-white px-4 py-1.5 rounded-lg hover:bg-blue-700 transition-colors shadow-sm font-medium text-sm ml-2"
          >
            <Plus size={16} />
            <span>Saisir une dépense</span>
          </button>
        </div>
      </div>


      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
        <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 shadow-sm flex items-center gap-3">
          <div className="p-2 bg-slate-200 rounded-lg text-slate-600"><Wallet size={18} /></div>
          <div>
            <h4 className="text-xs text-slate-500 font-medium">Total dépenses filtrées</h4>
            <p className="text-lg font-bold text-slate-800">{totalFiltre.toLocaleString('fr-FR', { minimumFractionDigits: 3 })} TND</p>
          </div>
        </div>
        <div className="bg-orange-50 p-3 rounded-xl border border-orange-100 shadow-sm flex items-center gap-3">
          <div className="p-2 bg-orange-200 rounded-lg text-orange-700"><Clock size={18} /></div>
          <div>
            <h4 className="text-xs text-orange-600 font-medium">Montant en attente</h4>
            <p className="text-lg font-bold text-orange-700">{totalAttenteAmount.toLocaleString('fr-FR', { minimumFractionDigits: 3 })} TND</p>
          </div>
        </div>
        <div className="bg-orange-50 p-3 rounded-xl border border-orange-100 shadow-sm flex items-center gap-3">
          <div className="p-2 bg-orange-200 rounded-lg text-orange-700"><Clock size={18} /></div>
          <div>
            <h4 className="text-xs text-orange-600 font-medium">Attente Chef</h4>
            <p className="text-lg font-bold text-orange-700">{countAttenteChef}</p>
          </div>
        </div>
        <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-100 shadow-sm flex items-center gap-3">
          <div className="p-2 bg-emerald-200 rounded-lg text-emerald-700"><CheckCircle2 size={18} /></div>
          <div>
            <h4 className="text-xs text-emerald-600 font-medium">Dépenses validées</h4>
            <p className="text-lg font-bold text-emerald-700">{countValidees}</p>
          </div>
        </div>
        <div className="bg-red-50 p-3 rounded-xl border border-red-100 shadow-sm flex items-center gap-3">
          <div className="p-2 bg-red-200 rounded-lg text-red-700"><AlertTriangle size={18} /></div>
          <div>
            <h4 className="text-xs text-red-600 font-medium">Sans justificatif</h4>
            <p className="text-lg font-bold text-red-700">{countSansJustif}</p>
          </div>
        </div>
      </div>

      <ExpenseFilters 
        searchTerm={searchTerm} setSearchTerm={setSearchTerm}
        statusFilter={statusFilter} setStatusFilter={setStatusFilter}
        categoryFilter={categoryFilter} setCategoryFilter={setCategoryFilter}
        sourceFilter={sourceFilter} setSourceFilter={setSourceFilter}
        projectFilter={projectFilter} setProjectFilter={setProjectFilter}
        phaseFilter={phaseFilter} setPhaseFilter={setPhaseFilter}
        periodFilter={periodFilter} setPeriodFilter={setPeriodFilter}
        dateStart={dateStart} setDateStart={setDateStart}
        dateEnd={dateEnd} setDateEnd={setDateEnd}
        justificatifFilter={justificatifFilter} setJustificatifFilter={setJustificatifFilter}
        minAmount={minAmount} setMinAmount={setMinAmount}
        maxAmount={maxAmount} setMaxAmount={setMaxAmount}
        categories={categories}
        projects={projects}
        phases={phases}
      />

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        {/* Ligne résumé */}
        <div className="bg-slate-50 px-4 py-2 border-b border-slate-200 flex justify-between items-center text-sm">
          <span className="text-slate-600 font-medium">
            {filteredExpenses.length} {filteredExpenses.length > 1 ? 'dépenses trouvées' : 'dépense trouvée'}
          </span>
          <span className="text-slate-800 font-bold">
            Total : {totalFiltre.toLocaleString('fr-FR', { minimumFractionDigits: 3 })} TND
          </span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-slate-500">Chargement des dépenses...</div>
        ) : filteredExpenses.length === 0 ? (
          <div className="p-8 text-center text-slate-500">Aucune dépense trouvée avec ces critères.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-white border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold text-slate-700">Date</th>
                  <th className="px-4 py-3 font-semibold text-slate-700">Description</th>
                  <th className="px-4 py-3 font-semibold text-slate-700">Montant</th>
                  <th className="px-4 py-3 font-semibold text-slate-700">Projet / Phase</th>
                  <th className="px-4 py-3 font-semibold text-slate-700">Catégorie</th>
                  <th className="px-4 py-3 font-semibold text-slate-700">Justificatif</th>
                  <th className="px-4 py-3 font-semibold text-slate-700">Statut</th>
                  <th className="px-4 py-3 font-semibold text-slate-700 text-right print:hidden">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredExpenses.map(expense => (
                  <tr key={expense.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                      {new Date(expense.expense_date).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900 max-w-[200px] truncate" title={expense.description || ''}>
                        {expense.description || '-'}
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5">
                         {expense.source_type === 'direct_expense' ? 'Dépense Directe' : expense.source_type.replace(/_/g, ' ')}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-800 whitespace-nowrap">
                      {Number(expense.amount).toLocaleString('fr-FR', { minimumFractionDigits: 3 })} TND
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {expense.project?.name ? (
                        <>
                          <div className="font-medium text-slate-800 truncate max-w-[150px]">{expense.project.name}</div>
                          {expense.phase?.name ? (
                            <div className="text-xs text-slate-500 mt-0.5 truncate max-w-[150px]">↳ {expense.phase.name}</div>
                          ) : (
                            <div className="text-xs text-slate-400 mt-0.5">Générale projet</div>
                          )}
                        </>
                      ) : (
                        <span className="text-slate-400 italic">Générale entreprise</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {expense.category?.name || '-'}
                    </td>
                    <td className="px-4 py-3">
                      {expense.justificatif_url ? (
                        <a href={expense.justificatif_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 px-2 py-1 rounded bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors text-xs font-medium" title="Voir le justificatif">
                          <FileCheck size={14} />
                          Joint
                        </a>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-red-50 text-red-600 text-xs font-medium" title="Aucun justificatif">
                          <AlertTriangle size={14} />
                          Manquant
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {getStatusBadge(expense.status)}
                    </td>
                    <td className="px-4 py-3 text-right print:hidden">
                      <button
                        onClick={() => handleEdit(expense)}
                        className="text-blue-600 hover:text-blue-800 text-sm font-medium px-3 py-1 hover:bg-blue-50 rounded transition-colors"
                      >
                        Détails
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {isFormOpen && (
        <ExpenseFormModal
          companyId={companyId}
          expense={selectedExpenseForEdit}
          categories={categories}
          onClose={() => setIsFormOpen(false)}
          onSave={() => {
            setIsFormOpen(false);
            onRefresh();
          }}
        />
      )}

      {selectedExpenseForValidation && (
        <ExpenseValidationModal
          expense={selectedExpenseForValidation}
          onClose={() => setSelectedExpenseForValidation(undefined)}
          onSave={() => {
            setSelectedExpenseForValidation(undefined);
            onRefresh();
          }}
        />
      )}
      </div>

      {/* SECTION IMPRESSION PDF */}
      <div className="hidden print:block w-full bg-white text-slate-900 font-sans">
        <style>{`
          @media print {
            @page { size: A4 landscape; margin: 10mm; }
            body { -webkit-print-color-adjust: exact; print-color-adjust: exact; background: white; }
            nav, header, aside, #sidebar { display: none !important; }
          }
        `}</style>
        
        {/* Titre */}
        <div className="text-center mb-6">
          <h1 className="text-2xl font-bold text-slate-900 uppercase tracking-wide">Rapport des dépenses</h1>
          <p className="text-sm text-slate-500 mt-1">Exporté le : {new Date().toLocaleDateString('fr-FR')}</p>
        </div>

        {/* Filtres actifs */}
        <div className="mb-6 p-4 border border-slate-200 rounded-lg bg-slate-50 text-sm">
          <h3 className="font-bold text-slate-700 mb-2">Filtres appliqués :</h3>
          <div className="grid grid-cols-4 gap-2 text-slate-600">
            <div><span className="font-medium">Période:</span> {periodFilter} {periodFilter === 'CUSTOM' ? `(${dateStart} - ${dateEnd})` : ''}</div>
            <div><span className="font-medium">Projet:</span> {projectFilter === 'ALL' ? 'Tous' : projectFilter === 'NONE' ? 'Sans projet' : projects.find(p => p.id === projectFilter)?.name || projectFilter}</div>
            <div><span className="font-medium">Phase:</span> {phaseFilter === 'ALL' ? 'Toutes' : phaseFilter === 'NONE' ? 'Sans phase' : phases.find(p => p.id === phaseFilter)?.name || phaseFilter}</div>
            <div><span className="font-medium">Statut:</span> {statusFilter === 'ALL' ? 'Tous' : statusFilter}</div>
            <div><span className="font-medium">Catégorie:</span> {categoryFilter === 'ALL' ? 'Toutes' : categories.find(c => c.id === categoryFilter)?.name || categoryFilter}</div>
            <div><span className="font-medium">Source:</span> {sourceFilter === 'ALL' ? 'Toutes' : sourceFilter}</div>
            <div><span className="font-medium">Justificatif:</span> {justificatifFilter === 'ALL' ? 'Tous' : justificatifFilter}</div>
            <div><span className="font-medium">Montant:</span> {minAmount || '0'} - {maxAmount || 'Max'} TND</div>
          </div>
        </div>

        {/* Résumé KPI */}
        <div className="mb-6 grid grid-cols-5 gap-4">
          <div className="border border-slate-200 p-3 rounded-lg text-center">
            <div className="text-xs text-slate-500 uppercase">Dépenses</div>
            <div className="font-bold text-lg">{filteredExpenses.length}</div>
          </div>
          <div className="border border-slate-200 p-3 rounded-lg text-center">
            <div className="text-xs text-slate-500 uppercase">Total filtré</div>
            <div className="font-bold text-lg">{totalFiltre.toLocaleString('fr-FR', { minimumFractionDigits: 3 })} TND</div>
          </div>
          <div className="border border-slate-200 p-3 rounded-lg text-center">
            <div className="text-xs text-slate-500 uppercase">En attente</div>
            <div className="font-bold text-lg">{totalAttenteAmount.toLocaleString('fr-FR', { minimumFractionDigits: 3 })} TND</div>
          </div>
          <div className="border border-slate-200 p-3 rounded-lg text-center">
            <div className="text-xs text-slate-500 uppercase">Validées</div>
            <div className="font-bold text-lg">{countValidees}</div>
          </div>
          <div className="border border-slate-200 p-3 rounded-lg text-center">
            <div className="text-xs text-slate-500 uppercase">Sans justif.</div>
            <div className="font-bold text-lg">{countSansJustif}</div>
          </div>
        </div>

        {/* Tableau */}
        <table className="w-full text-left text-sm border-collapse">
          <thead>
            <tr className="bg-blue-900 text-white">
              <th className="border border-slate-300 px-2 py-1.5 font-semibold text-center">Date</th>
              <th className="border border-slate-300 px-2 py-1.5 font-semibold text-center">Description</th>
              <th className="border border-slate-300 px-2 py-1.5 font-semibold text-center">Montant TND</th>
              <th className="border border-slate-300 px-2 py-1.5 font-semibold text-center">Projet / Phase</th>
              <th className="border border-slate-300 px-2 py-1.5 font-semibold text-center">Catégorie</th>
              <th className="border border-slate-300 px-2 py-1.5 font-semibold text-center">Source</th>
              <th className="border border-slate-300 px-2 py-1.5 font-semibold text-center">Justificatif</th>
              <th className="border border-slate-300 px-2 py-1.5 font-semibold text-center">Statut</th>
            </tr>
          </thead>
          <tbody>
            {filteredExpenses.map(expense => (
              <tr key={expense.id} className="break-inside-avoid">
                <td className="border border-slate-300 px-2 py-1.5 text-center">{new Date(expense.expense_date).toLocaleDateString('fr-FR')}</td>
                <td className="border border-slate-300 px-2 py-1.5">{expense.description || '-'}</td>
                <td className="border border-slate-300 px-2 py-1.5 text-right font-medium">{Number(expense.amount).toLocaleString('fr-FR', { minimumFractionDigits: 3 })}</td>
                <td className="border border-slate-300 px-2 py-1.5">
                  {expense.project?.name || 'Générale entreprise'}
                  {expense.phase?.name && ` ↳ ${expense.phase.name}`}
                </td>
                <td className="border border-slate-300 px-2 py-1.5">{expense.category?.name || '-'}</td>
                <td className="border border-slate-300 px-2 py-1.5">{expense.source_type === 'direct_expense' ? 'Dépense Directe' : expense.source_type.replace(/_/g, ' ')}</td>
                <td className="border border-slate-300 px-2 py-1.5 text-center">{expense.justificatif_url ? 'Joint' : 'Manquant'}</td>
                <td className="border border-slate-300 px-2 py-1.5 text-center capitalize">{expense.status.replace(/_/g, ' ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
