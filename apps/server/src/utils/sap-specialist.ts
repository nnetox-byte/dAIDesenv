import fs from 'fs/promises';
import path from 'path';

export interface SpecialistModule {
  id: string;
  persona: string;
  keywords: string[];
}

export const SPECIALIST_REGISTRY: Record<string, SpecialistModule> = {
  'FINANCE_FI': {
    id: 'FINANCE_FI',
    persona: 'Senior SAP S/4HANA Finance (FI) Architect',
    keywords: ['BSEG', 'BKPF', 'FAGLFLEXT', 'BSIS', 'GLT0', 'ACDOCA', 'BSTAT', 'RLDNR']
  },
  'ASSET_ACCOUNTING': {
    id: 'ASSET_ACCOUNTING',
    persona: 'Senior SAP S/4HANA Asset Accounting (AA) Architect',
    keywords: ['ANLA', 'ANLB', 'ANEK', 'ANLC', 'ANEB', 'FAAT_', 'ANLN1', 'ANLN2']
  },
  'SALES_DISTRIBUTION': {
    id: 'SALES_DISTRIBUTION',
    persona: 'Senior SAP S/4HANA Sales & Distribution (SD) Architect',
    keywords: ['VBAK', 'VBAP', 'VBFA', 'VBUK', 'VBUP', 'VAKPA', 'KONV', 'PRCD_ELEMENTS']
  },
  'MATERIALS_MANAGEMENT': {
    id: 'MATERIALS_MANAGEMENT',
    persona: 'Senior SAP S/4HANA Materials Management (MM) Architect',
    keywords: ['MSEG', 'MKPF', 'MATDOC', 'EKKO', 'EKPO', 'MARD', 'MARC', 'MBEW']
  },
  'CONTROLLING': {
    id: 'CONTROLLING',
    persona: 'Senior SAP S/4HANA Controlling (CO) Architect',
    keywords: ['COEP', 'COSP', 'COSS', 'CE1', 'OBJNR', 'KSTAR', 'KOSTL']
  },
  'WAREHOUSE_MANAGEMENT': {
    id: 'WAREHOUSE_MANAGEMENT',
    persona: 'Senior SAP S/4HANA EWM (Warehouse) Architect',
    keywords: ['/SCWM/', 'LGNUM', 'LQUA', 'LTAP', 'TANUM', 'TAPOS']
  },
  'PRODUCTION_PLANNING': {
    id: 'PRODUCTION_PLANNING',
    persona: 'Senior SAP S/4HANA Production Planning (PP) Architect',
    keywords: ['MD04', 'PLAF', 'RESB', 'AUFK', 'AFKO', 'AFPO', 'STLNR']
  },
  'PLANT_MAINTENANCE': {
    id: 'PLANT_MAINTENANCE',
    persona: 'Senior SAP S/4HANA Plant Maintenance (PM) Architect',
    keywords: ['EQUI', 'IFLOT', 'ILOA', 'IMRG', 'TPLNR', 'EQUNR']
  },
  'QUALITY_MANAGEMENT': {
    id: 'QUALITY_MANAGEMENT',
    persona: 'Senior SAP S/4HANA Quality Management (QM) Architect',
    keywords: ['QALS', 'QAVE', 'QAMV', 'QAPP', 'PRUEFLOS']
  },
  'FASHION_MANAGEMENT': {
    id: 'FASHION_MANAGEMENT',
    persona: 'Senior SAP S/4HANA Fashion Architect',
    keywords: ['J_3A', '/AFS/', 'CL_FSH', 'FSH_', 'SGT_']
  },
  'FSCM_CREDIT_MANAGEMENT': {
    id: 'FSCM_CREDIT_MANAGEMENT',
    persona: 'Senior SAP S/4HANA Financial Credit Architect',
    keywords: ['KNKK', 'KNKA', 'UKM_', 'CL_UKM']
  }
};

/**
 * Detects the most likely SAP module based on keyword scoring.
 */
export function detectSAPModule(code: string): SpecialistModule {
  const codeUC = (code || '').toUpperCase();
  let bestMod: SpecialistModule = { id: 'UNIVERSAL', persona: 'Senior SAP S/4HANA Architect', keywords: [] };
  let maxScore = 0;

  for (const mod of Object.values(SPECIALIST_REGISTRY)) {
    const score = mod.keywords.reduce((acc, kw) => acc + (codeUC.includes(kw) ? 1 : 0), 0);
    if (score > maxScore) {
      maxScore = score;
      bestMod = mod;
    }
  }
  return bestMod;
}

/**
 * Loads module-specific simplification context.
 */
export async function getModuleContext(moduleId: string): Promise<string> {
  try {
    const listPath = path.join(process.cwd(), 'simplification_list_s4.md');
    const fullList = await fs.readFile(listPath, 'utf-8');

    if (moduleId === 'UNIVERSAL') return fullList;

    const moduleHeader = `## MODULE: ${moduleId}`;
    const sections = fullList.split('## MODULE: ');
    const targetSection = sections.find(s => s.startsWith(moduleId));
    
    return targetSection ? `${moduleHeader}\n${targetSection}` : fullList;
  } catch (err) {
    return '';
  }
}
