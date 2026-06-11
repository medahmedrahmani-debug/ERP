const fs = require('fs');

const servicePath = 'src/features/stock/services/stockService.ts';
let serviceContent = fs.readFileSync(servicePath, 'utf8');

serviceContent = serviceContent.replace(/async async createMovement/g, 'async createMovement');
serviceContent = serviceContent.replace(/saveItem\(item: any\)/g, 'saveItem(item: Partial<StockItem>)');
serviceContent = serviceContent.replace(/saveLocation\(location: any\)/g, 'saveLocation(location: Partial<StockLocation>)');

if (!serviceContent.includes('import type { StockMovement, StockBalance, GeneratedExpense }')) {
  serviceContent = serviceContent.replace(
    /import type \{ StockMovement, StockBalance, GeneratedExpense \} from '\.\.\/types';/,
    "import type { StockMovement, StockBalance, GeneratedExpense, StockItem, StockLocation } from '../types';"
  );
} else if (!serviceContent.includes('StockItem, StockLocation')) {
  serviceContent = serviceContent.replace(
    /import type \{ StockMovement, StockBalance, GeneratedExpense \} from '\.\.\/types';/,
    "import type { StockMovement, StockBalance, GeneratedExpense, StockItem, StockLocation } from '../types';"
  );
}

fs.writeFileSync(servicePath, serviceContent);

const modalPath = 'src/features/stock/components/StockMovementModal.tsx';
let modalContent = fs.readFileSync(modalPath, 'utf8');

modalContent = modalContent.replace(/const loadProjects = async \(\) => \{/g, 'const loadProjects = useCallback(async () => {');
modalContent = modalContent.replace(/if \(ph\) setPhases\(ph\);\n  \};/g, 'if (ph) setPhases(ph);\n  }, [companyId]);');

modalContent = modalContent.replace(
  /import \{ useState, useEffect \} from 'react';/,
  "import { useState, useEffect, useCallback } from 'react';"
);

modalContent = modalContent.replace(
  /  useEffect\(\(\) => \{\n    if \(mode === 'out'\) \{\n      loadProjects\(\);\n    \}\n  \}, \[mode\]\);/g,
  "  useEffect(() => {\n    if (mode === 'out') {\n      // eslint-disable-next-line\n      loadProjects();\n    }\n  }, [mode, loadProjects]);"
);

fs.writeFileSync(modalPath, modalContent);
console.log('Fixed stockService and StockMovementModal');
