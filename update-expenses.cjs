const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, 'src/features/purchases/components/PurchasesTab.tsx');
let content = fs.readFileSync(file, 'utf8');

// 1. Add info message
content = content.replace(
  '<div className="overflow-x-auto min-h-[400px]">',
  `{activeTab === 'expenses' && (
          <div className="bg-blue-50 text-blue-700 px-4 py-3 text-sm font-medium border-x border-b border-blue-200 flex items-center gap-2">
            Ces dépenses sont générées automatiquement après réception. Le paiement fournisseur reste traité dans le Module Paiements.
          </div>
        )}
        <div className="overflow-x-auto min-h-[400px]">`
);

// 2. Replace headers
const oldHeaders = `{activeTab === 'expenses' && (
                  <tr>
                    <th className="px-4 py-3 font-semibold text-slate-700">Date Comptable</th>
                    <th className="px-4 py-3 font-semibold text-slate-700">Type de Source</th>
                    <th className="px-4 py-3 font-semibold text-slate-700">Source ID</th>
                    <th className="px-4 py-3 font-semibold text-slate-700 text-right">Montant</th>
                    <th className="px-4 py-3 font-semibold text-slate-700 text-center">Statut</th>
                  </tr>
                )}`;

const newHeaders = `{activeTab === 'expenses' && (
                  <tr>
                    <th className="px-4 py-3 font-semibold text-slate-700">Date</th>
                    <th className="px-4 py-3 font-semibold text-slate-700">Désignation achat</th>
                    <th className="px-4 py-3 font-semibold text-slate-700">Projet / Phase</th>
                    <th className="px-4 py-3 font-semibold text-slate-700">Fournisseur</th>
                    <th className="px-4 py-3 font-semibold text-slate-700">Réf. BCF / BR</th>
                    <th className="px-4 py-3 font-semibold text-slate-700 text-right">Montant</th>
                    <th className="px-4 py-3 font-semibold text-slate-700 text-center">Statut dépense</th>
                    <th className="px-4 py-3 font-semibold text-slate-700 text-center">Paiement</th>
                    <th className="px-4 py-3 font-semibold text-slate-700 text-right">Actions</th>
                  </tr>
                )}`;
content = content.replace(oldHeaders, newHeaders);

// 3. Replace body
const oldBody = `{activeTab === 'expenses' && filteredExpenses.map(exp => (
                  <tr key={exp.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-slate-600">{new Date(exp.expense_date).toLocaleDateString()}</td>
                    <td className="px-4 py-3 text-slate-600">
                      <span className="bg-purple-100 text-purple-700 text-xs px-2 py-0.5 rounded-full font-medium">Auto (Réception)</span>
                    </td>
                    <td className="px-4 py-3 text-slate-600 font-mono text-xs">{exp.source_id.substring(0,8)}...</td>
                    <td className="px-4 py-3 font-medium text-slate-900 text-right">{Number(exp.amount).toLocaleString('fr-FR', { minimumFractionDigits: 3 })} TND</td>
                    <td className="px-4 py-3 text-center">
                      <span className="inline-flex px-2 py-1 rounded bg-slate-100 text-slate-600 text-xs font-medium border border-slate-200">
                        {exp.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                  </tr>
                ))}`;

const newBody = `{activeTab === 'expenses' && filteredExpenses.map(exp => {
                  let designation = "Réception achat";
                  let projectName = "-";
                  let supplierName = "-";
                  let refDocument = "-";
                  let sourceRequestId: string | undefined = undefined;

                  if (exp.source_type === 'purchase_reception') {
                    const linkedReception = receptions.find(r => r.id === exp.source_id);
                    const linkedOrder = orders.find(o => o.id === linkedReception?.bon_commande_id);
                    
                    if (linkedReception?.items && linkedReception.items.length > 0) {
                      designation = linkedReception.items.slice(0, 2).map(i => i.item_name).join(', ') + 
                                    (linkedReception.items.length > 2 ? '...' : '');
                    } else if (linkedOrder) {
                      designation = "Réception du " + linkedOrder.document_number;
                    }

                    projectName = linkedOrder?.project?.name || linkedReception?.project?.name || "-";
                    supplierName = linkedOrder?.supplier?.name || "-";
                    refDocument = linkedOrder?.document_number || "-";
                    sourceRequestId = linkedOrder?.source_purchase_request_id;
                  }

                  return (
                    <tr key={exp.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{new Date(exp.expense_date).toLocaleDateString()}</td>
                      <td className="px-4 py-3 font-medium text-slate-800">{designation}</td>
                      <td className="px-4 py-3 text-slate-600">{projectName}</td>
                      <td className="px-4 py-3 text-slate-600">{supplierName}</td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{refDocument}</td>
                      <td className="px-4 py-3 font-medium text-slate-900 text-right whitespace-nowrap">{Number(exp.amount).toLocaleString('fr-FR', { minimumFractionDigits: 3 })} TND</td>
                      <td className="px-4 py-3 text-center">
                        <span className="inline-flex px-2 py-1 rounded bg-slate-100 text-slate-600 text-xs font-medium border border-slate-200 whitespace-nowrap">
                          {exp.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className="inline-flex px-2 py-1 rounded bg-blue-50 text-blue-600 text-[10px] font-medium border border-blue-200 whitespace-nowrap">
                          À traiter dans Module Paiements
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-2">
                          {sourceRequestId && (
                            <button onClick={() => setSelectedRequestIdForDetails(sourceRequestId)} className="text-slate-600 hover:text-slate-800 text-xs font-medium bg-slate-100 px-2 py-1 rounded border border-slate-200 whitespace-nowrap">
                              Détails Pipeline
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}`;

content = content.replace(oldBody, newBody);

fs.writeFileSync(file, content);
console.log('Expenses tab updated successfully!');
