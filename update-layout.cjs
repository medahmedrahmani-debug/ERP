const fs = require('fs');
const file = 'src/features/purchases/components/PurchasesTab.tsx';
let content = fs.readFileSync(file, 'utf8');

// 1. Roles renaming to fit width
content = content.replace(/'Comptabilité \/ Paiements'/g, "'Comptabilité'");
content = content.replace(/'Service Achat'/g, "'Achat'");
content = content.replace(/'Magasinier \/ Chantier'/g, "'Magasin'");

// 2. Reduce padding and font-size on table headers and cells globally
content = content.replace(/<th className="px-4 py-3 /g, '<th className="px-2 py-2 text-xs whitespace-nowrap ');
content = content.replace(/<td className="px-4 py-3/g, '<td className="px-2 py-2 text-[13px]');

// 3. Container wrapping
content = content.replace(/<div className="overflow-x-auto min-h-\[400px\]">/, '<div className="overflow-x-auto min-h-[400px] w-full">');
content = content.replace(/<table className="w-full text-left text-sm">/, '<table className="w-full min-w-max text-left text-[13px]">');

// 4. DA specific truncation adjustments
// Projeto/Phase column
const oldProjDa = `<td className="px-2 py-2 text-[13px]">
                      <div className="text-slate-800 font-medium whitespace-nowrap truncate max-w-[120px]" title={req.project?.name}>{req.project?.name || 'Générale'}</div>
                      {req.phase?.name && <div className="text-slate-500 text-xs">↳ {req.phase.name}</div>}
                    </td>`;
const newProjDa = `<td className="px-2 py-2 text-[13px]">
                      <div className="text-slate-800 font-medium truncate max-w-[120px]" title={req.project?.name}>{req.project?.name || 'Générale'}</div>
                      {req.phase?.name && <div className="text-slate-500 text-[11px] truncate max-w-[120px]">↳ {req.phase.name}</div>}
                    </td>`;
content = content.replace(oldProjDa, newProjDa);

// Demandeur column
const oldDemDa = `<td className="px-2 py-2 text-[13px] text-slate-600">{req.requester?.full_name || '-'}</td>`;
const newDemDa = `<td className="px-2 py-2 text-[13px] text-slate-600"><div className="truncate max-w-[100px]" title={req.requester?.full_name}>{req.requester?.full_name || '-'}</div></td>`;
content = content.replace(oldDemDa, newDemDa);

// Valorisation column DA
content = content.replace(/<span className="inline-flex px-2 py-1 rounded bg-emerald-50 text-emerald-700 text-xs font-medium border border-emerald-200"/g, 
  '<span className="inline-flex px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[11px] font-medium border border-emerald-200 whitespace-nowrap"');
content = content.replace(/<span className="inline-flex px-2 py-1 rounded bg-slate-100 text-slate-500 text-xs font-medium border border-slate-200"/g,
  '<span className="inline-flex px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[11px] font-medium border border-slate-200 whitespace-nowrap"');

// 5. Orders table formatting
content = content.replace(/<td className="px-2 py-2 text-\[13px\] font-medium text-blue-700">\{order.document_number\}<\/td>/g,
  '<td className="px-2 py-2 text-[13px] font-medium text-blue-700 whitespace-nowrap">{order.document_number}</td>');
content = content.replace(/<td className="px-2 py-2 text-\[13px\] text-slate-600">\{new Date\(order.document_date\).toLocaleDateString\(\)\}<\/td>/g,
  '<td className="px-2 py-2 text-[13px] text-slate-600 whitespace-nowrap">{new Date(order.document_date).toLocaleDateString()}</td>');
content = content.replace(/<td className="px-2 py-2 text-\[13px\] text-slate-600">\{order.supplier\?.name \|\| '-'\}<\/td>/g,
  '<td className="px-2 py-2 text-[13px] text-slate-600"><div className="truncate max-w-[140px]" title={order.supplier?.name}>{order.supplier?.name || \'-\'}</div></td>');
content = content.replace(/<td className="px-2 py-2 text-\[13px\] text-slate-600">\{order.project\?.name \|\| '-'\}<\/td>/g,
  '<td className="px-2 py-2 text-[13px] text-slate-600"><div className="truncate max-w-[140px]" title={order.project?.name}>{order.project?.name || \'-\'}</div></td>');
content = content.replace(/<td className="px-2 py-2 text-\[13px\] font-medium text-slate-900 text-right">\{Number/g,
  '<td className="px-2 py-2 text-[13px] font-medium text-slate-900 text-right whitespace-nowrap">{Number');

// 6. Receptions table formatting
content = content.replace(/<td className="px-2 py-2 text-\[13px\] font-medium text-emerald-700">\{order.document_number\}<\/td>/g,
  '<td className="px-2 py-2 text-[13px] font-medium text-emerald-700 whitespace-nowrap">{order.document_number}</td>');

// 7. Expenses table formatting
content = content.replace(/<td className="px-2 py-2 text-\[13px\] text-slate-600 whitespace-nowrap">\{new Date\(exp.expense_date\).toLocaleDateString\(\)\}<\/td>/g,
  '<td className="px-2 py-2 text-[13px] text-slate-600 whitespace-nowrap">{new Date(exp.expense_date).toLocaleDateString()}</td>');
content = content.replace(/<td className="px-2 py-2 text-\[13px\] font-medium text-slate-800">\{designation\}<\/td>/g,
  '<td className="px-2 py-2 text-[13px] font-medium text-slate-800"><div className="truncate max-w-[150px]" title={designation}>{designation}</div></td>');
content = content.replace(/<td className="px-2 py-2 text-\[13px\] text-slate-600">\{projectName\}<\/td>/g,
  '<td className="px-2 py-2 text-[13px] text-slate-600"><div className="truncate max-w-[120px]" title={projectName}>{projectName}</div></td>');
content = content.replace(/<td className="px-2 py-2 text-\[13px\] text-slate-600">\{supplierName\}<\/td>/g,
  '<td className="px-2 py-2 text-[13px] text-slate-600"><div className="truncate max-w-[120px]" title={supplierName}>{supplierName}</div></td>');

// Additional adjustments to keep action buttons well aligned and compact
content = content.replace(/<div className="flex justify-end gap-2">/g, '<div className="flex justify-end gap-1.5 whitespace-nowrap">');
content = content.replace(/px-2 py-1 rounded/g, 'px-2 py-1 rounded whitespace-nowrap');

fs.writeFileSync(file, content);
console.log('Layout Overhaul completed.');
