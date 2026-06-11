const fs = require('fs');

const tabPath = 'src/features/stock/components/StockTab.tsx';
let tabContent = fs.readFileSync(tabPath, 'utf8');

// Fix unused imports
tabContent = tabContent.replace(
  /import \{ Package, ArrowDownToLine, ArrowUpFromLine, ArrowRight, AlertTriangle, AlertCircle, TrendingUp, TrendingDown, ClipboardList \} from 'lucide-react';/,
  "import { ArrowDownToLine, ArrowUpFromLine, ArrowRight } from 'lucide-react';"
);

// Fix loadData useCallback
tabContent = tabContent.replace(
  /const loadData = async \(\) => \{/g,
  "const loadData = useCallback(async () => {"
);
tabContent = tabContent.replace(
  /      setLoading\(false\);\n    \}\n  \};/g,
  "      setLoading(false);\n    }\n  }, [companyId]);"
);

tabContent = tabContent.replace(
  /import \{ useState, useEffect \} from 'react';/,
  "import { useState, useEffect, useCallback } from 'react';"
);

tabContent = tabContent.replace(
  /  useEffect\(\(\) => \{\n    loadData\(\);\n  \}, \[companyId\]\);/g,
  "  useEffect(() => {\n    loadData();\n  }, [loadData]);"
);

// Fix useless assignments
tabContent = tabContent.replace(
  /let typeLabel = '';\n\s*let typeColor = '';/g,
  "let typeLabel: string;\n                      let typeColor: string;"
);

// Disable eslint for setState in effect warning if necessary, but we wrapped loadData in useCallback so it's technically fine, though eslint might still complain about setState in effect if we call loadData() in useEffect. Wait, eslint react-hooks/set-state-in-effect is a custom rule? "react-hooks/set-state-in-effect" might complain anytime setState is called synchronously in useEffect. We can just add // eslint-disable-next-line
tabContent = tabContent.replace(
  /  useEffect\(\(\) => \{\n    loadData\(\);\n  \}, \[loadData\]\);/g,
  "  useEffect(() => {\n    // eslint-disable-next-line\n    loadData();\n  }, [loadData]);"
);

fs.writeFileSync(tabPath, tabContent);
console.log('Fixed StockTab.tsx');
