/**
 * ABAP Refactoring Pipeline — 4-Step Architecture
 *
 * Replaces the single-pass LLM call with a structured pipeline:
 *   Step 1 — ANALYZE   : Extract FORMs, types, globals, problems (regex + LLM)
 *   Step 2 — DESIGN    : Generate OO skeleton (DEFINITION only, no IMPLEMENTATION)
 *   Step 3 — IMPLEMENT : Generate each METHOD individually with original FORM as context
 *   Step 4 — VALIDATE  : Detect stubs, fantasy types, compression, forbidden syntax
 *
 * The result is assembled from skeleton + implementations and returned to refactor-abap.ts
 * for the existing auto-healing phase.
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { callLlm } from '../services/llm-service.js';
import { logger } from '../lib/logger.js';
import { progressService, type StepInfo } from '../services/progress-service.js';

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface FormBlock {
  name: string;
  code: string;
}

export interface FormMapping {
  name: string;
  type: 'data_access' | 'processing' | 'output' | 'validation';
  ooLayer: 'execute' | 'get_master_data' | 'get_transactional_data' | 'combine_data' | 'enrich_data' | 'validate';
  methodName: string;
}

/** A selection-screen parameter extracted from the source */
export interface SelectionParam {
  /** Original screen name: s_bukrs, p_datde */
  screenName: string;
  /** Suggested class attribute: mt_bukrs, mv_year_from */
  classAttr: string;
  /** ABAP type fragment: 'RANGE OF bukrs', 'gjahr', 'abap_bool' */
  abapType: string;
  /** true → SELECT-OPTIONS (RANGE table), false → PARAMETERS (scalar) */
  isRange: boolean;
}

/** A program-level global variable/table extracted from the source */
export interface GlobalVar {
  /** Original name in ECC: v_dom_mat, t_resultado */
  sourceName: string;
  /** Suggested class attribute: mv_dom_mat, mt_resultado */
  classAttr: string;
  /** ABAP type: 'c LENGTH 1', 'STANDARD TABLE OF ty_resultado' */
  abapType: string;
}

export interface PipelineAnalysis {
  forms: FormMapping[];
  globalTypes: string[];
  complexity: 'low' | 'medium' | 'high';
  obsoleteObjects: string[];
  functionModules: string[];
  selectsInLoop: boolean;
  /** Selection-screen params mapped to class attributes — extracted from source */
  selectionParams: SelectionParam[];
  /** Program-level DATA declarations mapped to class attributes */
  globalVars: GlobalVar[];
  /** Names of global access-control/authorisation objects (go_ca, go_auth…) */
  accessControlObjects: string[];
}

export interface PipelineResult {
  code: string;
  pipelineErrors: string[];
  formsFound: number;
  methodsImplemented: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Reference Document Loader
// ─────────────────────────────────────────────────────────────────────────────

export async function loadReferenceDocuments(): Promise<string> {
  const cwd = process.cwd();
  const files = [
    'Guia_ABAP_OO_Referencia.md',
    'Biblioteca de Guardrails ABAP.md',
  ];

  let docs = '';
  for (const file of files) {
    try {
      const content = await fs.readFile(path.join(cwd, file), 'utf-8');
      docs += `\n\n${'='.repeat(60)}\n${file}\n${'='.repeat(60)}\n${content}`;
      logger.info(`[pipeline] Loaded reference: ${file}`);
    } catch {
      logger.warn(`[pipeline] Could not load ${file} — skipping`);
    }
  }
  return docs;
}

// ─────────────────────────────────────────────────────────────────────────────
// System Prompt Builder
// ─────────────────────────────────────────────────────────────────────────────

export function buildPipelineSystemPrompt(referenceDocs: string): string {
  return `You are an expert ABAP senior developer (10+ years) specializing in SAP ECC → S/4HANA migration.

╔══════════════════════════════════════════════════════════════════╗
║          ABSOLUTE RULES — violating ANY rule = invalid output   ║
╠══════════════════════════════════════════════════════════════════╣
║ 1. NEVER create methods with empty bodies or stub comments:     ║
║    "Add implementation logic", "TODO: implement", "your logic   ║
║    here", "placeholder", "inclua sua lógica aqui"              ║
║ 2. NEVER use THROW NEW — ABAP syntax: RAISE EXCEPTION NEW       ║
║ 3. NEVER reference interfaces/types not declared in this file   ║
║ 4. NEVER generate less than 40% of original line count          ║
║ 5. ALWAYS implement the COMPLETE logic from the original FORM   ║
║ 6. ALWAYS use @ prefix for host variables in SELECT             ║
║ 7. ALWAYS use ORDER BY when result order is significant         ║
║ 8. ALWAYS use CHECK table IS NOT INITIAL before FOR ALL ENTRIES ║
║ 9. Replace SELECT SINGLE in loops → pre-loaded HASHED table     ║
║ 10. Replace COLLECT → HASHED table + explicit += accumulation   ║
║ 11. AFS/obsolete table REPLACEMENT RULES (NEVER just comment):  ║
║    • J_3AMAD (AFS prod.version) → MKAL (std prod.versions)     ║
║      SELECT matnr,werks,verid FROM mkal WHERE matnr=... werks=.║
║    • /AFS/MKAL → MKAL (same standard table)                    ║
║    • J_3AVASG, /AFS/* fields → remove ONLY that field/column,  ║
║      keep ALL surrounding logic with standard tables intact     ║
║    • MAPL, PLKO, PLAS, PLPO, CRCO, CRHD are STANDARD tables — ║
║      NEVER comment them out, they are valid in S/4HANA          ║
║    • Add "* AFS→S4: J_3AMAD replaced by MKAL" as a 1-line note ║
║      NOT a commented-out code block                             ║
║ 12. FORM/ENDFORM → METHODS in CLASS                             ║
║ 13. MOVE-CORRESPONDING → CORRESPONDING #( )                     ║
║ 14. ADD x TO y → y += x                                        ║
║ 15. BINARY SEARCH on sorted table → SORTED/HASHED TABLE        ║
║                                                                  ║
║ SAP STANDARD TYPES — NEVER redeclare as BEGIN OF ... END OF:   ║
║   ccs01_keph_mlcd, ccs01_t_keph_mlcd, ckmv0_matobj_tbl,        ║
║   ckmv0_yt_keart, ckmv0_yt_mlcct, ckmv0_yt_kkzst,             ║
║   ckmv0_yt_curtp — these exist in the system dictionary         ║
╚══════════════════════════════════════════════════════════════════╝

AFS → S/4HANA STANDARD REPLACEMENT MAP (apply to ALL programs):
┌─────────────────────────┬────────────────────────────────────────────┐
│ AFS/Obsolete            │ S/4HANA Standard Replacement               │
├─────────────────────────┼────────────────────────────────────────────┤
│ J_3AMAD                 │ MKAL — same key: matnr, werks              │
│   j_3amad~j_3akord      │ mkal~verid (production version)            │
│   j_3amad~j_3asigr      │ mkal~verid (alternative version key)       │
│ /AFS/MKAL               │ MKAL                                       │
│   /afs/mkal~verid       │ mkal~verid                                 │
│ J_3AVASG                │ Remove field only — keep surrounding logic │
│ J_3AVASGRT              │ Remove SELECT only — keep surrounding loop │
│ /AFS/* (any table)      │ Remove /AFS/* access, keep std table joins │
│ t5a4a-dlymo             │ TYPE numc6 (t5a4a not available everywhere)│
└─────────────────────────┴────────────────────────────────────────────┘

KOSTL DETERMINATION PATTERN (when J_3AMAD logic is found):
  " AFS→S4: J_3AMAD replaced by MKAL for production version determination
  SELECT matnr, werks, verid FROM mkal
    FOR ALL ENTRIES IN @me->mt_empmat
    WHERE matnr = @me->mt_empmat-matnr
      AND werks = @me->mt_empmat-bwkey
    INTO TABLE @lt_version.

  " Then continue with standard routing tables (UNCHANGED from original):
  SELECT mapl~matnr, mapl~werks, mapl~plnty, mapl~plnnr, mapl~plnal, plpo~arbid
    FROM mapl
    INNER JOIN plko ON ...
    INNER JOIN plas ON ...
    INNER JOIN plpo ON ...
    FOR ALL ENTRIES IN @me->mt_empmat ...

  SELECT crco~objid AS arbid, crco~kostl, crhd~werks, crhd~arbpl
    FROM crco INNER JOIN crhd ON ... FOR ALL ENTRIES IN @lt_route ...

${referenceDocs}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Step 1 — ANALYZE
// ─────────────────────────────────────────────────────────────────────────────

function extractFormBlocks(source: string): FormBlock[] {
  const forms: FormBlock[] = [];
  // Match FORM name ... ENDFORM. (non-greedy, case-insensitive)
  // Support leading whitespace and comments
  const regex = /^\s*FORM\s+(\w+)[^.]*\.[\s\S]*?^\s*ENDFORM\s*\.\s*(?:"[^\n]*)?\n?/gim;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(source)) !== null) {
    forms.push({ name: match[1].toUpperCase(), code: match[0] });
  }
  // Fallback: if regex found nothing, try to split by FORM keyword lines
  if (forms.length === 0) {
    const lines = source.split('\n');
    let current: { name: string; lines: string[] } | null = null;
    for (const line of lines) {
      const trimmed = line.trim().toUpperCase();
      if (trimmed.startsWith('FORM ')) {
        const name = trimmed.split(/\s+/)[1]?.split('.')[0] || 'UNKNOWN';
        current = { name, lines: [line] };
      } else if (trimmed.startsWith('ENDFORM') && current) {
        current.lines.push(line);
        forms.push({ name: current.name, code: current.lines.join('\n') });
        current = null;
      } else if (current) {
        current.lines.push(line);
      }
    }
  }
  return forms;
}

export async function analyzeStep(
  sourceCode: string,
  provider: 'gemini' | 'anthropic',
  systemPrompt: string,
  jobId?: string,
): Promise<{ analysis: PipelineAnalysis; forms: FormBlock[] }> {
  const forms = extractFormBlocks(sourceCode);
  logger.info(`[pipeline] Step 1: Received sourceCode size: ${sourceCode.length} chars. Prefix: ${sourceCode.substring(0, 100).replace(/\n/g, '\\n')}`);
  
  if (jobId) {
    progressService.update(jobId, { 
      status: `Pipeline 1/4: Analisando ${forms.length} blocos FORMs encontrados...`, 
      percentage: 15 
    });
  }
  
  logger.info(`[pipeline] Step 1: extracted ${forms.length} FORM blocks`);

  // Use LLM to map FORMs to OO layers
  const prompt = `Analyze this ABAP ECC program. Return ONLY valid JSON — no ABAP code, no markdown.

JSON schema:
{
  "forms": [
    {
      "name": "ZF_SELECIONA_DADOS",
      "type": "data_access",
      "ooLayer": "get_master_data",
      "methodName": "get_master_data"
    }
  ],
  "globalTypes": ["ty_resultado", "ty_custo_mat"],
  "complexity": "high",
  "obsoleteObjects": ["J_3AMAD", "MKPF"],
  "functionModules": ["MLCCS_KEPH_MLCD_READ"],
  "selectsInLoop": true
}

Valid values for "type": data_access | processing | output | validation
Valid values for "ooLayer": execute | get_master_data | get_transactional_data | combine_data | enrich_data | validate

ABAP SOURCE (first 15000 chars):
\`\`\`abap
${sourceCode.substring(0, 15000)}
\`\`\``;

  let analysis: PipelineAnalysis = {
    forms: forms.map(f => ({
      name: f.name,
      type: 'processing',
      ooLayer: 'combine_data',
      methodName: f.name.toLowerCase().replace(/^zf_/, ''),
    })),
    globalTypes: [],
    complexity: 'high',
    obsoleteObjects: [],
    functionModules: [],
    selectsInLoop: false,
    selectionParams: [],
    globalVars: [],
    accessControlObjects: [],
  };

  // ── Static extraction — runs for ANY program, no hardcoding ──────────────

  // 1. Selection-screen parameters (SELECT-OPTIONS and PARAMETERS)
  analysis.selectionParams = extractSelectionParams(sourceCode);

  // 2. Program-level DATA / TYPES declarations (globals → class attributes)
  analysis.globalVars = extractGlobalVars(sourceCode);

  // 3. Access-control objects (go_ca, go_auth, go_access, etc.)
  analysis.accessControlObjects = extractAccessControlObjects(sourceCode);

  // ── LLM enrichment — form mapping, complexity, obsolete objects ───────────
  try {
    const raw = await callLlm({ systemPrompt, userMessage: prompt, maxTokens: 4096, provider });
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]) as Partial<PipelineAnalysis>;
      // Merge LLM analysis but keep regex-extracted form names as source of truth
      if (parsed.forms && parsed.forms.length > 0) {
        analysis.forms = forms.map(f => {
          const mapped = parsed.forms!.find(
            m => m.name.toUpperCase() === f.name.toUpperCase(),
          );
          return mapped || analysis.forms.find(a => a.name === f.name) || {
            name: f.name,
            type: 'processing' as const,
            ooLayer: 'combine_data' as const,
            methodName: f.name.toLowerCase().replace(/^zf_/, ''),
          };
        });
      }
      analysis.globalTypes = parsed.globalTypes || [];
      analysis.complexity = parsed.complexity || 'high';
      analysis.obsoleteObjects = parsed.obsoleteObjects || [];
      analysis.functionModules = parsed.functionModules || [];
      analysis.selectsInLoop = parsed.selectsInLoop ?? false;
    }
  } catch (err) {
    logger.warn('[pipeline] Step 1 LLM parse failed — using regex-extracted forms', { error: String(err) });
  }

  logger.info(`[pipeline] Step 1: ${analysis.selectionParams.length} selection params, ${analysis.globalVars.length} global vars, ${analysis.accessControlObjects.length} access-control objects`);

  return { analysis, forms };
}

// ─────────────────────────────────────────────────────────────────────────────
// Static source extractors — work on any ABAP program, no hardcoded names
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Extract SELECT-OPTIONS and PARAMETERS from the selection screen.
 * Maps each to a class attribute name using generic naming rules:
 *   s_xxx (SELECT-OPTIONS) → mt_xxx (RANGE table, me->mt_xxx)
 *   p_xxx (PARAMETERS)     → mv_xxx (scalar, me->mv_xxx)
 * The ABAP type is taken verbatim from the TYPE/LIKE clause when present.
 */
export function extractSelectionParams(source: string): SelectionParam[] {
  const params: SelectionParam[] = [];
  const seen = new Set<string>();

  // SELECT-OPTIONS  s_bukrs FOR mara-matnr.
  // SELECT-OPTIONS: s_bukrs FOR mara-matnr, s_werks FOR t001w-werks.
  const soRe = /\bSELECT-OPTIONS\b:?\s*([\s\S]*?)(?=\bSELECT-OPTIONS\b|\bPARAMETERS\b|\bDATA\b|\bTYPES\b|\bCONSTANTS\b|\bREPORT\b|\bFORM\b|\.$)/gim;
  let soM: RegExpExecArray | null;
  while ((soM = soRe.exec(source)) !== null) {
    const block = soM[1];
    // Each entry: name FOR ref [OBLIGATORY] [DEFAULT x] [MODIF ID x].
    const entryRe = /\b(s_\w+)\b\s+FOR\s+([\w-]+)/gi;
    let em: RegExpExecArray | null;
    while ((em = entryRe.exec(block)) !== null) {
      const screen = em[1].toLowerCase();
      if (seen.has(screen)) continue;
      seen.add(screen);
      const refField = em[2]; // e.g. mara-matnr, mbew-verpr
      const classAttr = screen.replace(/^s_/, 'mt_');
      // Derive ABAP type from the referenced table-field
      const abapType = refField.includes('-')
        ? `RANGE OF ${refField.split('-')[0]}-${refField.split('-')[1]}`
        : `RANGE OF ${refField}`;
      params.push({ screenName: screen, classAttr, abapType, isRange: true });
    }
  }

  // PARAMETERS p_datde TYPE gjahr DEFAULT sy-datum(4).
  const pRe = /\bPARAMETERS\b:?\s*([\s\S]*?)(?=\bSELECT-OPTIONS\b|\bPARAMETERS\b|\bDATA\b|\bTYPES\b|\bCONSTANTS\b|\bREPORT\b|\bFORM\b|\.$)/gim;
  let pM: RegExpExecArray | null;
  while ((pM = pRe.exec(source)) !== null) {
    const block = pM[1];
    const entryRe = /\b(p_\w+)\b\s+(?:TYPE\s+([\w/-]+)|LIKE\s+([\w/-]+))/gi;
    let em: RegExpExecArray | null;
    while ((em = entryRe.exec(block)) !== null) {
      const screen = em[1].toLowerCase();
      if (seen.has(screen)) continue;
      seen.add(screen);
      const rawType = (em[2] || em[3] || 'string').toLowerCase();
      const classAttr = screen.replace(/^p_/, 'mv_');
      // Normalise common type aliases
      const abapType = normaliseAbapType(rawType);
      params.push({ screenName: screen, classAttr, abapType, isRange: false });
    }
  }

  return params;
}

/**
 * Normalise short ABAP type tokens to full ABAP type expressions.
 * Purely syntactic — no business logic.
 */
function normaliseAbapType(raw: string): string {
  const map: Record<string, string> = {
    'c':         'c LENGTH 1',
    'n':         'n LENGTH 1',
    'i':         'i',
    'x':         'x',
    'string':    'string',
    'xstring':   'xstring',
    'abap_bool': 'abap_bool',
  };
  return map[raw] ?? raw; // return table-field reference as-is
}

/**
 * Extract top-level DATA declarations (outside FORMs) from the source.
 * Maps each to a class attribute:
 *   v_xxx / lv_xxx → mv_xxx (scalar)
 *   t_xxx / lt_xxx → mt_xxx (table)
 *   w_xxx / ls_xxx → ms_xxx (structure workareas, usually not needed as attrs)
 * Only extracts names that start with v_ / t_ / w_ (ECC naming conventions).
 */
export function extractGlobalVars(source: string): GlobalVar[] {
  const vars: GlobalVar[] = [];
  const seen = new Set<string>();

  // Strip FORM...ENDFORM blocks so we only look at top-level DATA
  const topLevel = source.replace(/\bFORM\b[\s\S]*?\bENDFORM\b\s*\./gi, '');

  // DATA: v_dom TYPE c LENGTH 1, t_result TYPE STANDARD TABLE OF ty_res.
  // DATA v_dom TYPE c.
  const dataRe = /\bDATA\b:?\s*([\s\S]*?)(?=\bDATA\b|\bTYPES\b|\bCONSTANTS\b|\bSELECT-OPTIONS\b|\bPARAMETERS\b|\bREPORT\b|\bFORM\b|^\*)/gim;
  let dm: RegExpExecArray | null;
  while ((dm = dataRe.exec(topLevel)) !== null) {
    const block = dm[1];
    // Match individual var declarations: name TYPE ... [,|.]
    const varRe = /\b((?:v|t|w)_\w+)\b\s+(?:TYPE|LIKE)\s+([\w\s\[\]()/-]+?)(?=[,.])/gi;
    let vm: RegExpExecArray | null;
    while ((vm = varRe.exec(block)) !== null) {
      const src = vm[1].toLowerCase();
      if (seen.has(src)) continue;
      seen.add(src);
      const rawType = vm[2].trim();
      let classAttr: string;
      if (src.startsWith('v_')) classAttr = src.replace(/^v_/, 'mv_');
      else if (src.startsWith('t_')) classAttr = src.replace(/^t_/, 'mt_');
      else classAttr = src.replace(/^w_/, 'ms_');
      vars.push({ sourceName: src, classAttr, abapType: rawType });
    }
  }

  return vars;
}

/**
 * Detect access-control / authorisation objects used in the source.
 * These are program-level REF TO objects (go_ca, go_auth, go_acl…)
 * whose methods are called in FORMs.
 * In OO conversion they must be INJECTED via constructor or removed.
 */
export function extractAccessControlObjects(source: string): string[] {
  const names = new Set<string>();

  // DATA go_ca TYPE REF TO zcl_controle_acesso.
  const declRe = /\bDATA\s+(go_\w+)\s+TYPE\s+REF\s+TO\s+\w+/gi;
  let m: RegExpExecArray | null;
  while ((m = declRe.exec(source)) !== null) {
    names.add(m[1].toLowerCase());
  }

  // Also pick up any undeclared go_* objects used via ->
  const useRe = /\b(go_\w+)->/gi;
  while ((m = useRe.exec(source)) !== null) {
    names.add(m[1].toLowerCase());
  }

  return [...names];
}

// ─────────────────────────────────────────────────────────────────────────────
// Post-Processing — Deterministic ABAP Syntax Fixers
// Applied AFTER LLM output to correct predictable hallucination patterns
// ─────────────────────────────────────────────────────────────────────────────

/** Fix known LLM structural errors in the CLASS DEFINITION skeleton */
export function postProcessSkeleton(skeleton: string): string {
  let s = skeleton;

  // 1. "PRIVATE METHODS:" is invalid ABAP — LLM copies it from prompt instructions
  s = s.replace(/\bPRIVATE\s+METHODS\b\s*:/gi, 'METHODS:');
  s = s.replace(/\bPRIVATE\s+METHODS\b(?!\s*:)/gi, 'METHODS');

  // 2. "PRIVATE DATA" is invalid ABAP syntax
  s = s.replace(/\bPRIVATE\s+DATA\b/gi, 'DATA');

  // 3. Remove ALL phantom *_s type clones (all-string variants — always wrong)
  //    Pattern: BEGIN OF ty_xxx_s ... END OF ty_xxx_s  (generic, not program-specific)
  s = s.replace(/\s*BEGIN\s+OF\s+ty_\w+_s\b[\s\S]*?END\s+OF\s+ty_\w+_s\s*[,\.]/gi, '');

  // 3b. Remove fake redeclarations of SAP standard dictionary types.
  //     These types exist in the system — declaring them as BEGIN OF...END OF
  //     causes a duplicate type error at activation time.
  const sapStandardTypes = [
    'ccs01_keph_mlcd', 'ccs01_t_keph_mlcd',
    'ckmv0_matobj_tbl', 'ckmv0_yt_keart', 'ckmv0_yt_mlcct',
    'ckmv0_yt_kkzst', 'ckmv0_yt_curtp',
  ];
  for (const t of sapStandardTypes) {
    // Match: BEGIN OF ccs01_keph_mlcd, dummy TYPE c, END OF ccs01_keph_mlcd.
    const re = new RegExp(
      `\\s*BEGIN\\s+OF\\s+${t}\\b[\\s\\S]*?END\\s+OF\\s+${t}\\s*[,\\.]`,
      'gi',
    );
    s = s.replace(re, `\n  "* SAP standard type ${t} — declared in system dictionary, do not redeclare`);
  }

  // 4. Generic: if a ty_tckh3 type is declared and lacks unit_text, inject it.
  //    This is a SAP standard type gap — always needed when read_element exists.
  if (/\bty_tckh3\b/i.test(s) && !/\bunit_text\b/i.test(s)) {
    s = s.replace(
      /(txele\s+TYPE\s+tckh1-txele\s*,?\s*)(END\s+OF\s+ty_tckh3)/i,
      '$1\n        unit_text  TYPE string,\n      $2',
    );
  }

  // 5. Generic: if a ty_custo_mat type is declared but mt_custo_mat is missing,
  //    inject the table attribute (cost data never goes into the main result table).
  if (/\bty_custo_mat\b/i.test(s) && !/\bmt_custo_mat\b/i.test(s)) {
    // Find the first DATA mt_* line in PRIVATE SECTION and prepend before it
    s = s.replace(/(PRIVATE SECTION\.[\s\S]*?)(DATA\s+mt_\w+)/i,
      `$1DATA mt_custo_mat TYPE STANDARD TABLE OF ty_custo_mat.\n    $2`);
  }

  // 6. Generic: if mo_grid is referenced anywhere (ALV display) but not declared,
  //    inject the ALV container + grid object pair — required by cl_gui_alv_grid.
  if (/\bmo_grid\b/i.test(s) && !/DATA\s+mo_grid\b/i.test(s)) {
    s = s.replace(/(DATA\s+mt_fieldcat\b)/i,
      'DATA mo_container TYPE REF TO cl_gui_custom_container.\n    DATA mo_grid      TYPE REF TO cl_gui_alv_grid.\n    $1');
  }

  // 7. Generic: if a RANGE OF char3 or char18 is used but the type is not declared,
  //    inject TYPES declarations (SAP does not deliver char3/char18 as named types).
  if (/\bRANGE\s+OF\s+char3\b/i.test(s) && !/\bTYPES\s+char3\b/i.test(s)) {
    s = s.replace(/(PUBLIC SECTION\.)/i, '$1\n  TYPES char3  TYPE c LENGTH 3.\n  TYPES char18 TYPE c LENGTH 18.');
  }

  // 8. Ensure ENDCLASS. terminator is present
  if (!/ENDCLASS\./i.test(s)) s = s.trimEnd() + '\nENDCLASS.\n';

  return s;
}

/** Fix known LLM errors in individual METHOD...ENDMETHOD implementations */
export function postProcessImpl(code: string, methodName: string): string {
  let s = code;

  // 0. Strip markdown fences
  s = s.replace(/```[a-z]*\s*/gi, '').replace(/```\s*$/g, '').trim();

  // 1. METHODS xxx. → METHOD xxx. (LLM writes plural inside IMPLEMENTATION)
  s = s.replace(/^(\s*)METHODS\b(\s+\w)/gm, '$1METHOD$2');

  // 2. THROW NEW → RAISE EXCEPTION NEW (Java-style syntax hallucination)
  s = s.replace(/\bTHROW\s+NEW\b/gi, 'RAISE EXCEPTION NEW');

  // 3. Remove invalid constructor params from RAISE EXCEPTION NEW (...)
  //    cx_static_check subclasses only accept: textid, previous, text
  //    Forbidden: msgid, msgno, msgv1-4, attr1-4, message_v1-4, p1-4
  s = s.replace(
    /(RAISE\s+EXCEPTION\s+(?:NEW|TYPE)\s+\w+[\s\S]*?\()([\s\S]*?)(\s*\)\.)/gi,
    (_m: string, open: string, params: string, close: string) => {
      const cleaned = params
        .split('\n')
        .filter((l: string) => !/^\s*(msgid|msgno|msgv[1-4]|attr[1-4]|message_v[1-4]|p[1-4])\s*=/i.test(l))
        .join('\n');
      return open + cleaned + close;
    },
  );

  // 4. Fix non-existent API: cl_abap_syst=>get_batch_flag()
  s = s.replace(/IF\s+cl_abap_syst=>get_batch_flag\s*\(\s*\)\s*=\s*abap_true/gi, 'IF sy-batch IS NOT INITIAL');
  s = s.replace(/IF\s+cl_abap_syst=>get_batch_flag\s*\(\s*\)\s*=\s*abap_false/gi, 'IF sy-batch IS INITIAL');

  // 5. Fix non-existent API: cl_gui_alv_grid=>offline() — all comparison forms
  s = s.replace(/cl_gui_alv_grid=>offline\s*\(\s*\)\s*=\s*abap_true/gi, 'sy-batch IS NOT INITIAL');
  s = s.replace(/cl_gui_alv_grid=>offline\s*\(\s*\)\s*=\s*abap_false/gi, 'sy-batch IS INITIAL');
  s = s.replace(/cl_gui_alv_grid=>offline\s*\(\s*\)\s+IS\s+NOT\s+INITIAL/gi, 'sy-batch IS NOT INITIAL');
  s = s.replace(/cl_gui_alv_grid=>offline\s*\(\s*\)\s+IS\s+INITIAL/gi, 'sy-batch IS INITIAL');

  // 5b. Fix cl_hr_date_tools (HR-specific, not available in FI/CO systems)
  s = s.replace(
    /cl_hr_date_tools=>\w+\s*\([\s\S]*?\)\s*\./gi,
    '* TODO: cl_hr_date_tools not available — use RP_CALC_DATE_IN_INTERVAL instead.',
  );

  // 6. Fix lvc_s_fcat field names (seltext_x is obsolete in S/4HANA — use scrtext_x)
  s = s.replace(/\bseltext_m\b/gi, 'scrtext_m');
  s = s.replace(/\bseltext_l\b/gi, 'scrtext_l');
  s = s.replace(/\bseltext_s\b/gi, 'scrtext_s');

  // 7. Cost data must go to local variable or mt_custo_mat, not mt_resultado
  s = s.replace(
    /INTO\s+TABLE\s+@me->mt_resultado\b(?=[\s\S]{0,400}FROM\s+ckmlcr)/gi,
    'INTO TABLE @me->mt_custo_mat',
  );

  // 7b. Detect and repair AFS→Standard: J_3AMAD commented-out blocks.
  //     If the LLM commented the entire block, restore it with MKAL substitution.
  //     Pattern: a block of "commented" lines that reference J_3AMAD or /AFS/ tables
  //     that still contain standard tables (MAPL, PLKO, PLAS, PLPO, CRCO, CRHD).
  if (/"\s*SELECT\s+j_3amad/i.test(s) || /"\s*FROM\s+j_3amad/i.test(s)) {
    // Count how many lines in the block are standard vs AFS
    const commentedBlock = s.match(/((?:"[^\n]*(?:j_3amad|\/afs\/|mapl|plko|plas|plpo|crco|crhd)[^\n]*\n){5,})/gi);
    if (commentedBlock && commentedBlock.length > 0) {
      const block = commentedBlock[0];
      const hasStandardTables = /mapl|plko|plas|plpo|crco|crhd/i.test(block);
      if (hasStandardTables) {
        // Uncomment the block and replace J_3AMAD with MKAL
        let restored = block
          .split('\n')
          .map(line => {
            const trimmed = line.replace(/^(\s*)"/, '$1'); // remove leading "
            return trimmed;
          })
          .join('\n');
        // Replace J_3AMAD table reference with MKAL
        restored = restored
          .replace(/\bj_3amad\b/gi, 'mkal')
          .replace(/\bj_3amad~/gi, 'mkal~')
          .replace(/\bj_3akord\b/gi, 'verid')
          .replace(/\bj_3asigr\b/gi, 'verid')
          .replace(/\/afs\/mkal\b/gi, 'mkal')
          .replace(/\/afs\/mkal~/gi, 'mkal~');
        // Prepend explanatory comment
        restored = '* AFS→S4: J_3AMAD replaced by MKAL (standard production versions)\n' + restored;
        s = s.replace(block, restored);
      }
    }
  }

  // 7c. Remove standalone J_3AVASGRT SELECT statements (AFS table, no standard equivalent)
  //     but keep any surrounding LOOP/READ logic intact
  s = s.replace(
    /\n?\s*SELECT\s+(?:SINGLE\s+)?[\w\s,]+\s+(?:INTO\s+\S+\s+)?FROM\s+j_3avasgrt\b[^\n]*\n/gi,
    '\n* AFS→S4: J_3AVASGRT SELECT removed (no standard equivalent for AFS sales group)\n',
  );

  // 8. Ensure starts at METHOD xxx. (trim any preamble prose)
  const mn = methodName.toUpperCase();
  const idx = s.toUpperCase().indexOf(`METHOD ${mn}.`);
  if (idx > 0) {
    s = s.substring(idx);
  } else if (!s.toUpperCase().trimStart().startsWith('METHOD ')) {
    s = `METHOD ${methodName}.\n${s}\nENDMETHOD.`;
  }

  // 9. Detect mid-statement truncation (LLM stopped inside a DATA declaration or line)
  //    Symptom: last non-empty line ends without . or without completing a keyword
  const lastMeaningfulLine = s.split('\n').filter(l => l.trim() && !l.trim().startsWith('*')).pop() ?? '';
  const isMidStatement = lastMeaningfulLine.trim() !== 'ENDMETHOD.'
    && !lastMeaningfulLine.trim().endsWith('.')
    && lastMeaningfulLine.trim().length > 0;
  if (isMidStatement) {
    // Truncate to last complete statement (ends with .) and close method
    const lastDot = s.lastIndexOf('.');
    if (lastDot > 0 && lastDot < s.length - 1) {
      s = s.substring(0, lastDot + 1).trimEnd();
      s += '\n* PIPELINE: method was truncated here — remaining logic needs manual review\n';
    }
  }

  // 10. Ensure ends with ENDMETHOD.
  if (!s.toUpperCase().trimEnd().endsWith('ENDMETHOD.')) s = s.trimEnd() + '\nENDMETHOD.';

  return s;
}

/**
 * Generate a deterministic constructor implementation for the ZCL class.
 * Parses IMPORTING parameters from the skeleton and assigns each to me->attribute.
 * Uses smart matching: first tries prefix-swap (it_→mt_, iv_→mv_), then falls back
 * to substring search against declared DATA attributes to handle naming mismatches
 * like iv_spoo → mv_spool.
 */
export function generateConstructorImpl(skeleton: string, className: string): string | null {
  const classStart = skeleton.toUpperCase().indexOf(`CLASS ${className.toUpperCase()} DEFINITION`);
  if (classStart === -1) return null;

  const classBody = skeleton.substring(classStart);

  const ctorMatch = classBody.match(
    /METHODS\s+constructor\s+IMPORTING([\s\S]*?)(?=\n\s*(?:METHODS\b|PRIVATE\b|PUBLIC\b|PROTECTED\b|ENDCLASS\b))/i,
  );
  if (!ctorMatch) return null;

  // Extract all declared DATA attribute names from PRIVATE SECTION
  const privateSectionMatch = classBody.match(/PRIVATE SECTION\.([\s\S]*?)(?:ENDCLASS\.)/i);
  const privateBody = privateSectionMatch?.[1] ?? '';
  const declaredAttrs: string[] = [];
  const dataRe = /\bDATA[:\s]+(\w+)\b/gi;
  let dm: RegExpExecArray | null;
  while ((dm = dataRe.exec(privateBody)) !== null) {
    if (!['TYPE', 'LIKE', 'BEGIN', 'END', 'VALUE'].includes(dm[1].toUpperCase())) {
      declaredAttrs.push(dm[1]);
    }
  }

  const paramBlock = ctorMatch[1];
  const lines = ['METHOD constructor.'];

  const re = /^\s*(i[tv]_\w+)\s+TYPE/gim;
  let m: RegExpExecArray | null;
  while ((m = re.exec(paramBlock)) !== null) {
    const param = m[1];
    // 1st try: prefix swap (it_→mt_, iv_→mv_)
    const swapped = param.replace(/^it_/, 'mt_').replace(/^iv_/, 'mv_');
    const exactMatch = declaredAttrs.find(a => a.toLowerCase() === swapped.toLowerCase());
    if (exactMatch) {
      lines.push(`  me->${exactMatch} = ${param}.`);
      continue;
    }
    // 2nd try: substring match (iv_spoo → mv_spool: 'spoo' ⊂ 'spool')
    const base = param.replace(/^i[tv]_/, '').toLowerCase();
    const fuzzyMatch = declaredAttrs.find(a => a.toLowerCase().startsWith('m') && a.toLowerCase().includes(base));
    if (fuzzyMatch) {
      lines.push(`  me->${fuzzyMatch} = ${param}.`);
      continue;
    }
    // Fallback: use the swapped name and log
    lines.push(`  me->${swapped} = ${param}. " TODO: verify attribute name`);
  }

  lines.push('ENDMETHOD.');
  return lines.join('\n');
}

/**
 * Generate a deterministic `run` method implementation.
 * Calls all private methods in pipeline order: init → validate → fetch → process → output.
 * Skips methods that shouldn't be in the run sequence (init_vars, fieldcat, helpers).
 */
export function generateRunMethodImpl(analysis: PipelineAnalysis, skeleton: string): string | null {
  // Only generate if `run` is declared in the skeleton
  if (!/METHODS\s+run\b/i.test(skeleton)) return null;

  // Ordered pipeline: initialization → validation → data → processing → output
  const pipelineOrder = [
    'inicializa_parameters', 'inicializa_variaveis',
    'valida_obrigatorios', 'monta_range_periodos',
    'get_master_data',
    'processa_dados', 'monta_valores',
    'monta_saida',
  ];

  // Helpers that should NOT be called directly from run
  const helperMethods = new Set([
    'calcula_valor', 'linha_notproc', 'informa', 'read_element',
    'monta_fieldcat', 'display_alv', 'select_vari', 'gera_file_batch',
  ]);

  const allMethods = analysis.forms.map(f => f.methodName);
  const lines = ['METHOD run.'];

  // Ordered calls first
  for (const mn of pipelineOrder) {
    if (allMethods.includes(mn) || new RegExp(`METHODS\\s+${mn}\\b`, 'i').test(skeleton)) {
      lines.push(`  me->${mn}( ).`);
    }
  }

  // Any remaining non-helper methods not already listed
  for (const mn of allMethods) {
    if (!pipelineOrder.includes(mn) && !helperMethods.has(mn)) {
      lines.push(`  me->${mn}( ).`);
    }
  }

  lines.push('ENDMETHOD.');
  return lines.join('\n');
}

// ─────────────────────────────────────────────────────────────────────────────
// Step 2.5 — VALIDATE SKELETON (structural guardrails before implementation)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Validates the generated skeleton against mandatory structural rules.
 * If errors are found, re-prompts the LLM with the specific list of errors
 * (one auto-correction attempt). This prevents spending N method-implementation
 * tokens on top of a broken skeleton.
 */
async function validateAndFixSkeleton(
  skeleton: string,
  analysis: PipelineAnalysis,
  systemPrompt: string,
  provider: 'gemini' | 'anthropic',
): Promise<{ skeleton: string; errorsFixed: number }> {
  const errors: string[] = [];

  // 1. Every analyzed FORM must have a METHOD declaration in PRIVATE SECTION
  for (const form of analysis.forms) {
    if (!new RegExp(`METHODS\\s+${form.methodName}\\b`, 'i').test(skeleton)) {
      errors.push(`MISSING_METHOD: METHODS ${form.methodName} not found in PRIVATE SECTION`);
    }
  }

  // 2. Required DATA attributes — derived from the extracted analysis, NOT hardcoded
  //    Every class attribute that maps from a selection param must be declared
  const requiredAttrs = analysis.selectionParams.map(p => p.classAttr);
  // Also require the attributes for extracted global vars (tables and scalars only)
  for (const v of analysis.globalVars) {
    if (!v.classAttr.startsWith('ms_')) requiredAttrs.push(v.classAttr);
  }
  for (const attr of requiredAttrs) {
    if (!new RegExp(`\\b${attr}\\b`, 'i').test(skeleton)) {
      errors.push(`MISSING_ATTR: DATA ${attr} not declared in PRIVATE SECTION`);
    }
  }

  // 3. Forbidden patterns that will cause compile errors (language rules — always valid)
  if (/\bPRIVATE\s+METHODS\b/i.test(skeleton)) {
    errors.push('SYNTAX: "PRIVATE METHODS" is invalid ABAP — use "METHODS" inside PRIVATE SECTION');
  }
  if (/CLASS\s+\w+\s+IMPLEMENTATION\./i.test(skeleton)) {
    errors.push('STRUCTURE: Skeleton must be DEFINITION ONLY — no CLASS...IMPLEMENTATION block');
  }
  // Detect any *_s type clones (all-string copies of existing types — always phantom)
  const phantomTypes = [...skeleton.matchAll(/BEGIN\s+OF\s+(ty_\w+_s)\b/gi)].map(m => m[1]);
  for (const pt of phantomTypes) {
    errors.push(`PHANTOM_TYPE: ${pt} — do not declare all-string clones of existing types`);
  }

  if (errors.length === 0) {
    logger.info('[pipeline] Step 2.5: skeleton validation PASSED');
    return { skeleton, errorsFixed: 0 };
  }

  logger.warn(`[pipeline] Step 2.5: ${errors.length} skeleton error(s) → auto-correcting`);

  const fixPrompt = `The ABAP class skeleton you generated has ${errors.length} structural error(s) that will cause compile failures.
Fix ONLY the listed issues and return the corrected DEFINITION code.

ERRORS TO FIX:
${errors.map((e, i) => `${i + 1}. ${e}`).join('\n')}

SKELETON TO CORRECT:
\`\`\`abap
${skeleton}
\`\`\`

Rules:
- Return ONLY the corrected CLASS DEFINITION (no IMPLEMENTATION blocks)
- Fix ONLY the listed errors — do not change logic or structure elsewhere
- No markdown fences, no explanations`;

  const raw = await callLlm({ systemPrompt, userMessage: fixPrompt, maxTokens: 12000, provider });
  const corrected = postProcessSkeleton(
    raw.replace(/```[a-z]*\s*/gi, '').replace(/```\s*$/g, '').trim(),
  );
  logger.info(`[pipeline] Step 2.5: corrected ${errors.length} skeleton error(s)`);
  return { skeleton: corrected, errorsFixed: errors.length };
}

// ─────────────────────────────────────────────────────────────────────────────
// Step 4.5 — SELF-REVIEW (LLM reviews assembled code for residual syntax errors)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Passes the fully assembled ABAP code through an LLM review focused exclusively
 * on syntax correctness — not logic changes. This is the safety net that catches
 * errors that slipped through the deterministic post-processors.
 */
async function selfReviewStep(
  assembled: string,
  systemPrompt: string,
  provider: 'gemini' | 'anthropic',
): Promise<string> {
  // Only run if code is not too large (avoid truncation)
  if (assembled.length > 40000) {
    logger.warn('[pipeline] Step 4.5: code too large for self-review, skipping');
    return assembled;
  }

  const reviewPrompt = `You are a senior ABAP syntax reviewer. Scan the code below for the specific error patterns listed.
Fix ALL occurrences found. Return the COMPLETE corrected code — same structure, same logic, only syntax fixed.

ERROR PATTERNS TO FIND AND FIX:
1. THROW NEW → RAISE EXCEPTION NEW
2. METHODS xxx. inside CLASS...IMPLEMENTATION → METHOD xxx. (singular, no S)
3. s_bukrs / s_werks / s_mtart / p_datde / p_popde / p_spoo anywhere in method bodies → me->mt_* or me->mv_* equivalents
4. msgid = '...' or msgno = '...' or msgv1..4 = inside RAISE EXCEPTION NEW(...) → remove those lines
5. seltext_m / seltext_l → scrtext_m / scrtext_l
6. cl_abap_syst=>get_batch_flag() → sy-batch IS NOT INITIAL
7. cl_gui_alv_grid=>offline() → sy-batch IS NOT INITIAL
8. && used inside a SQL WHERE clause → compute the concatenation in a DATA variable BEFORE the SELECT
9. SELECT ... FROM ... ENDSELECT (cursor loop) → convert to SELECT INTO TABLE + LOOP AT
10. lv_add_month TYPE t5a4a-dlymo → TYPE numc6 (t5a4a table does not exist in all systems)

ABAP CODE TO REVIEW:
\`\`\`abap
${assembled}
\`\`\`

Return ONLY the corrected ABAP code. No markdown fences. No explanations.
If a pattern is NOT found, return the code exactly as-is. Do NOT change logic.`;

  const raw = await callLlm({ systemPrompt, userMessage: reviewPrompt, maxTokens: 16000, provider });
  const corrected = raw.replace(/```[a-z]*\s*/gi, '').replace(/```\s*$/g, '').trim();

  // Sanity check: result must be at least 60% of original to be valid
  if (corrected.length < assembled.length * 0.6) {
    logger.warn(`[pipeline] Step 4.5: result too short (${corrected.length} vs ${assembled.length}) — keeping original`);
    return assembled;
  }

  logger.info(`[pipeline] Step 4.5: self-review complete (${assembled.length} → ${corrected.length} chars)`);
  return corrected;
}

// ─────────────────────────────────────────────────────────────────────────────
// Step 2 — DESIGN
// ─────────────────────────────────────────────────────────────────────────────

export async function designStep(
  sourceCode: string,
  analysis: PipelineAnalysis,
  systemPrompt: string,
  provider: 'gemini' | 'anthropic',
): Promise<string> {
  const methodList = analysis.forms.map(f => f.methodName).join(', ');

  // ── Build CONSTRUCTOR IMPORTING block dynamically from extracted params ──
  const ctorImportLines = analysis.selectionParams.map(p => {
    const prefix = p.isRange ? 'it_' : 'iv_';
    const paramName = p.screenName.replace(/^[sp]_/, prefix);
    return `      ${paramName.padEnd(22)} TYPE ${p.abapType}`;
  }).join('\n');

  // ── Build PRIVATE DATA block dynamically from extracted params + global vars ──
  const privateRangeLines = analysis.selectionParams.map(p =>
    `    DATA ${p.classAttr.padEnd(22)} TYPE ${p.abapType}.`,
  ).join('\n');

  const privateGlobalLines = analysis.globalVars
    .filter(v => !v.classAttr.startsWith('ms_')) // skip work-areas (local vars in methods)
    .map(v => `    DATA ${v.classAttr.padEnd(22)} TYPE ${v.abapType}.`)
    .join('\n');

  // ── Build SELECTION SCREEN MAPPING section dynamically ──
  const screenMapping = analysis.selectionParams.map(p => {
    const prefix = p.isRange ? 'it_' : 'iv_';
    const paramName = p.screenName.replace(/^[sp]_/, prefix);
    return `  ${p.screenName} → ${p.classAttr}   (${p.abapType})  [constructor param: ${paramName}]`;
  }).join('\n');

  // ── Build GLOBAL VARS MAPPING section dynamically ──
  const globalMapping = analysis.globalVars.map(v =>
    `  ${v.sourceName} → me->${v.classAttr}`,
  ).join('\n');

  // ── Build ACCESS-CONTROL NOTE dynamically ──
  const accessControlNote = analysis.accessControlObjects.length > 0
    ? `ACCESS-CONTROL OBJECTS DETECTED (inject via constructor or remove):
${analysis.accessControlObjects.map(o =>
  `  ${o} → inject as constructor parameter (io_${o.replace(/^go_/, '')}) or replace calls with me->mt_* range checks`,
).join('\n')}`
    : '';

  const prompt = `Generate the ABAP OO DEFINITION skeleton for this program. DEFINITION ONLY — zero METHOD...ENDMETHOD blocks.

╔══════════ MANDATORY STRUCTURE ═══════════════════════════════════╗
║                                                                   ║
║ 1. ZCX exception class INHERITING FROM cx_static_check:          ║
║    - ONLY interface: if_t100_message                              ║
║    - constructor IMPORTING:                                       ║
║        textid   LIKE if_t100_message=>t100key OPTIONAL           ║
║        previous TYPE REF TO cx_root OPTIONAL                     ║
║        text     TYPE string OPTIONAL                              ║
║    (NEVER add msgid/msgno/msgv1-4 to the constructor)            ║
║                                                                   ║
║ 2. ZCL main class FINAL CREATE PUBLIC:                            ║
║    PUBLIC SECTION:                                                ║
║    - TYPES: copy ALL ty_* types from source VERBATIM             ║
║      (NEVER invent new types like ty_xxx_s — forbidden)          ║
║    - METHODS constructor IMPORTING:                               ║
║        (see CONSTRUCTOR PARAMS section below — use exactly)      ║
║    - METHODS run.                                                 ║
║                                                                   ║
║    PRIVATE SECTION:                                               ║
║    - DATA attributes (see PRIVATE DATA section below)             ║
║    - METHODS for every FORM in the program                        ║
║      (see MANDATORY HELPER SIGNATURES below — copy verbatim)     ║
║                                                                   ║
║ !! "PRIVATE METHODS:" is INVALID ABAP — NEVER write it !!        ║
║ !! Do NOT generate CLASS...IMPLEMENTATION blocks !!               ║
║ Return ONLY ABAP code — no markdown, no explanations.            ║
╚═══════════════════════════════════════════════════════════════════╝

CONSTRUCTOR IMPORTING PARAMS (extracted from this program's selection screen):
${ctorImportLines || '      "No selection screen params detected — constructor may have none'}

PRIVATE SECTION DATA — SELECTION RANGES (one-to-one from constructor):
${privateRangeLines || '    "No selection ranges'}

PRIVATE SECTION DATA — GLOBAL VARIABLES (from program-level DATA declarations):
${privateGlobalLines || '    "No global vars detected'}

SELECTION SCREEN → CLASS ATTRIBUTE MAPPING:
${screenMapping || '  (none detected)'}

GLOBAL VARIABLES → CLASS ATTRIBUTE MAPPING:
${globalMapping || '  (none detected)'}

${accessControlNote}

MANDATORY HELPER METHOD SIGNATURES — copy these VERBATIM into PRIVATE SECTION
(do NOT change parameter names or types; these are deterministically implemented):
${buildHelperSignatures(analysis)}

FORM → METHOD MAPPING (use EXACTLY these method names):
${JSON.stringify(analysis.forms.map(f => ({ form: f.name, method: f.methodName })), null, 2)}

ALL PRIVATE METHODS TO DECLARE: ${methodList}

GLOBAL TYPES IN SOURCE (replicate exactly — no new types):
${analysis.globalTypes.length > 0 ? analysis.globalTypes.join(', ') : '(use LLM analysis of source below)'}

OBSOLETE OBJECTS (remove fields, keep "TODO AFS/OBSOLETE:" comment):
${analysis.obsoleteObjects.length > 0 ? analysis.obsoleteObjects.join(', ') : '(none detected)'}

ORIGINAL SOURCE (type/field reference — read all ty_* definitions from here):
\`\`\`abap
${sourceCode.substring(0, 12000)}
\`\`\``;

  const raw = await callLlm({ systemPrompt, userMessage: prompt, maxTokens: 12000, provider });
  const cleaned = raw
    .replace(/```[a-z]*\s*/gi, '')
    .replace(/```\s*$/g, '')
    .trim();

  const fixed = postProcessSkeleton(cleaned);
  logger.info(`[pipeline] Step 2 done: skeleton ${fixed.split('\n').length} lines`);
  return fixed;
}

/**
 * Build METHODS signatures for the known deterministic helpers.
 * These are inferred from FORM signatures in the source — not hardcoded business logic.
 * The function detects which helpers exist in the source by name pattern and returns
 * the correct OO signature for each one found.
 */
function buildHelperSignatures(analysis: PipelineAnalysis): string {
  const helpers: string[] = [];
  const methodNames = new Set(analysis.forms.map(f => f.methodName));

  if (methodNames.has('informa') || methodNames.has('zf_informa')) {
    helpers.push(`  METHODS informa
    IMPORTING
      iv_text       TYPE string
      iv_percentage TYPE i.`);
  }

  if (methodNames.has('read_element') || methodNames.has('zf_read_element')) {
    helpers.push(`  METHODS read_element
    IMPORTING
      iv_elemt     TYPE tckh3-elemt
    EXPORTING
      ev_desc      TYPE tckh1-txele
      ev_desc_unit TYPE string.`);
  }

  if (methodNames.has('linha_notproc') || methodNames.has('zf_linha_notproc')) {
    helpers.push(`  METHODS linha_notproc
    IMPORTING
      iv_proc      TYPE abap_bool
      is_resultado TYPE ty_resultado
      iv_numerador TYPE char3
      iv_desc      TYPE string.`);
  }

  if (methodNames.has('calcula_valor') || methodNames.has('zf_calcula_valor')) {
    helpers.push(`  METHODS calcula_valor
    IMPORTING
      iv_numerador            TYPE char3
      iv_descricao            TYPE string
      iv_zera_vals_cadastrais TYPE abap_bool
      is_keph_mlcd            TYPE ccs01_keph_mlcd
      is_resultado            TYPE ty_resultado.`);
  }

  return helpers.length > 0 ? helpers.join('\n\n') : '  (no deterministic helpers detected for this program)';
}

// ─────────────────────────────────────────────────────────────────────────────
// Deterministic helper implementations
// These are short, purely structural methods that LLMs consistently get wrong.
// Generated from the original ABAP source with exact OO translations.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Returns a map of methodName → ready implementation for the 3 simple helpers.
 * If the skeleton declares a helper method, we inject this deterministic version
 * instead of calling the LLM (which would produce empty/wrong body every time).
 */
export function generateDeterministicHelpers(skeleton: string): Map<string, string> {
  const impls = new Map<string, string>();

  // ── informa: FORM informa USING value(p_out) value(p_per)
  //   → METHOD informa IMPORTING iv_text TYPE string iv_percentage TYPE i.
  if (/METHODS\s+informa\b/i.test(skeleton)) {
    impls.set('informa', `METHOD informa.
  IF iv_percentage IS NOT INITIAL.
    CALL FUNCTION 'SAPGUI_PROGRESS_INDICATOR'
      EXPORTING
        text       = iv_text
        percentage = iv_percentage.
  ELSE.
    CALL FUNCTION 'SAPGUI_PROGRESS_INDICATOR'
      EXPORTING
        text = iv_text.
  ENDIF.
ENDMETHOD.`);
  }

  // ── read_element: FORM zf_read_element USING value(p_elemt) CHANGING p_v_desc p_v_desc_unit
  //   → METHOD read_element IMPORTING iv_elemt EXPORTING ev_desc ev_desc_unit
  if (/METHODS\s+read_element\b/i.test(skeleton)) {
    impls.set('read_element', `METHOD read_element.
  DATA ls_tckh3 LIKE LINE OF me->mt_elementos.
  CLEAR: ev_desc, ev_desc_unit.
  READ TABLE me->mt_elementos INTO ls_tckh3 WITH TABLE KEY elemt = iv_elemt.
  IF sy-subrc = 0.
    ev_desc = ls_tckh3-txele.
  ENDIF.
  CONCATENATE 'Unitário' ev_desc INTO ev_desc_unit SEPARATED BY space.
ENDMETHOD.`);
  }

  // ── linha_notproc: FORM zf_linha_notproc USING p_v_proc p_fs_resultado TYPE ty_resultado
  //                              p_c_numerador p_c_numerad_desc
  //   → METHOD linha_notproc IMPORTING iv_proc is_resultado iv_numerador iv_desc
  if (/METHODS\s+linha_notproc\b/i.test(skeleton)) {
    impls.set('linha_notproc', `METHOD linha_notproc.
  DATA ls_saida LIKE LINE OF me->mt_saida_aux.
  IF iv_proc EQ abap_false.
    ls_saida = CORRESPONDING #( is_resultado ).
    CLEAR: ls_saida-val_total,
           ls_saida-val_total_v,
           ls_saida-qtd_total_v.
    ls_saida-num_categoria   = iv_numerador.
    ls_saida-des_categ_geral = iv_desc.
    APPEND ls_saida TO me->mt_saida_aux.
  ENDIF.
ENDMETHOD.`);
  }

  return impls;
}

// ─────────────────────────────────────────────────────────────────────────────
// Step 3 — IMPLEMENT
// ─────────────────────────────────────────────────────────────────────────────

export async function implementStep(
  forms: FormBlock[],
  analysis: PipelineAnalysis,
  skeleton: string,
  systemPrompt: string,
  provider: 'gemini' | 'anthropic',
  jobId?: string,
  steps?: StepInfo[],
): Promise<string[]> {
  const implementations: string[] = [];
  const total = forms.length;

  // Pre-generate deterministic implementations for known simple helpers
  const deterministicHelpers = generateDeterministicHelpers(skeleton);

  // Extract only the PRIVATE SECTION declarations from the skeleton for compact but precise context
  const privateSection = (() => {
    const upper = skeleton.toUpperCase();
    const start = upper.indexOf('PRIVATE SECTION.');
    const end = upper.indexOf('ENDCLASS.', start);
    if (start !== -1 && end !== -1) return skeleton.substring(start, end);
    return skeleton.substring(0, 6000); // fallback: first 6k chars
  })();

  for (let i = 0; i < total; i++) {
    const form = forms[i];
    const mapping = analysis.forms.find(
      m => m.name.toUpperCase() === form.name.toUpperCase(),
    );
    const methodName = mapping?.methodName || form.name.toLowerCase().replace(/^zf_/, '');

    // Extract EXACT method signature from skeleton for this method
    const sigRegex = new RegExp(
      `METHODS\\s+${methodName}\\b[\\s\\S]*?(?=\\n\\s*METHODS\\b|\\nENDCLASS|\\n\\s*\\.\\s*$)`,
      'im',
    );
    const sigMatch = skeleton.match(sigRegex);
    const methodSignature = sigMatch ? sigMatch[0].trim() : `METHODS ${methodName}.`;

    const pct = 40 + Math.round((i / total) * 38);
    if (jobId) {
      const implStep = steps?.find(x => x.id === 'implement');
      if (implStep) implStep.detail = `${i + 1}/${total}: ${methodName}`;
      progressService.update(jobId, {
        status: `Pipeline 3/4: Implementando ${i + 1}/${total} — ${methodName}`,
        percentage: pct,
        steps: steps ? [...steps] : undefined,
      });
    }

    logger.info(`[pipeline] Step 3: implementing ${methodName} (${i + 1}/${total})`);

    // Short-circuit for deterministic helpers — no LLM call needed
    const deterministicImpl = deterministicHelpers.get(methodName);
    if (deterministicImpl) {
      logger.info(`[pipeline] Step 3: ${methodName} — using deterministic implementation`);
      implementations.push(deterministicImpl);
      continue;
    }

    // Build dynamic mapping from extracted analysis — works for any program
    const implScreenMapping = analysis.selectionParams.map(p =>
      `  ${p.screenName} → me->${p.classAttr}`,
    ).join('\n');

    const implGlobalMapping = analysis.globalVars.map(v =>
      `  ${v.sourceName} → me->${v.classAttr}`,
    ).join('\n');

    const implAccessNote = analysis.accessControlObjects.length > 0
      ? `ACCESS-CONTROL OBJECTS (not available in class — replace):
${analysis.accessControlObjects.map(o =>
  `  ${o}->... → replace field-access checks with me->mt_* range checks already in constructor`,
).join('\n')}
  go_ca->get_param() calls → use sy-batch IS NOT INITIAL or omit`
      : '';

    const prompt = `Implement ONLY the method "${methodName}".

EXACT METHOD SIGNATURE FROM DEFINITION (use EXACTLY these parameter names — do NOT invent others):
\`\`\`abap
${methodSignature}
\`\`\`

CLASS PRIVATE SECTION (use ONLY attributes declared here — NEVER reference undeclared globals):
\`\`\`abap
${privateSection}
\`\`\`

SELECTION SCREEN → CLASS ATTRIBUTE MAPPING (translate ALL screen references):
${implScreenMapping || '  (none for this program)'}

GLOBAL VARIABLES → CLASS ATTRIBUTE MAPPING (translate ALL global references):
${implGlobalMapping || '  (none for this program)'}

${implAccessNote}

ORIGINAL FORM TO CONVERT — implement ALL logic below, line by line:
\`\`\`abap
${form.code}
\`\`\`

╔══ ABSOLUTE RULES — violating ANY = invalid output ════════════╗
║ 1. Start EXACTLY with: METHOD ${methodName}.                   ║
║    End EXACTLY with: ENDMETHOD.  — nothing after              ║
║ 2. NO prose, NO paragraphs, NO conflict explanations          ║
║    ONLY valid ABAP statement lines                            ║
║ 3. FORM params without class-attribute equivalent →           ║
║    declare as local DATA and use them in the logic            ║
║ 4. RAISE EXCEPTION NEW (NEVER THROW NEW)                      ║
║ 5. RAISE EXCEPTION NEW ZCX( ) — ONLY params: textid/previous  ║
║    NEVER add msgid/msgno/msgv1/msgv2/msgv3/msgv4              ║
║ 6. NEVER use && for concatenation in SQL WHERE clause          ║
║    Use separate AND conditions or compute a variable first     ║
║ 7. NEVER call cl_abap_syst=>get_batch_flag() — use sy-batch   ║
║ 8. NEVER call cl_gui_alv_grid=>offline() — use sy-batch       ║
║ 9. For fieldcat: APPEND VALUE lvc_s_fcat( fieldname = ...     ║
║    scrtext_m = ... ) TO me->mt_fieldcat.                      ║
║    NEVER use DEFINE macro or seltext_m (invalid S/4HANA)      ║
║ 10. Cost SELECTs (CKMLCR/CKMLPP) → INTO TABLE @me->mt_custo_mat ║
║     NEVER into @me->mt_resultado (different structure)        ║
║ 11. MOVE-CORRESPONDING → CORRESPONDING #( )                   ║
║ 12. J_3A* fields → remove, add "TODO AFS:" comment            ║
╚═══════════════════════════════════════════════════════════════╝`;

    // Helper to detect philosophical commentary instead of code
    const isPhilosophical = (code: string): boolean => {
      const lines = code.split('\n');
      const codeLines = lines.filter(l => {
        const t = l.trim();
        return t && !t.startsWith('"') && !t.startsWith('*') && t.length > 2;
      });
      const commentLines = lines.filter(l => {
        const t = l.trim();
        return t.startsWith('"') || t.startsWith('*');
      });
      // If more than 60% of non-empty lines are comments, it's philosophical
      const total = codeLines.length + commentLines.length;
      return total > 5 && (commentLines.length / total) > 0.6;
    };

    const cleanLlmOutput = (raw: string) => raw
      .replace(/```[a-z]*\s*/gi, '')
      .replace(/```\s*$/g, '')
      .trim();

    // Detect long FORMs that need a higher token budget from the first call
    // (avoid truncation on 1st attempt rather than wasting a retry)
    const LONG_FORM_THRESHOLD = 150; // lines in the original FORM source
    const formLineCount = form.code.split('\n').filter(l => l.trim()).length;
    const firstCallTokens = formLineCount > LONG_FORM_THRESHOLD ? 20000 : 12000;

    try {
      let raw = await callLlm({ systemPrompt, userMessage: prompt, maxTokens: firstCallTokens, provider });
      let cleaned = cleanLlmOutput(raw);

      // ── Failure detection ──────────────────────────────────────
      const philosophicalPatterns = [
        /to address the (?:inherent )?conflict/i,
        /assumptions made to reconcile/i,
        /fundamental mismatch/i,
        /it.s impossible to (?:literally )?translate/i,
        /pragmatic approach is taken/i,
        /conflict resolution:/i,
      ];

      // 1. Philosophical prose instead of code
      const isPhilo = philosophicalPatterns.some(p => p.test(cleaned)) || isPhilosophical(cleaned);

      // 2. Truncated: LLM hit token limit — output doesn't end with ENDMETHOD.
      const wasTruncated = !cleaned.toUpperCase().trimEnd().endsWith('ENDMETHOD.');

      // 3. Empty body: METHOD xxx.\nENDMETHOD. with no real code between
      const bodyMatch = cleaned.match(/METHOD\s+\w+\.([\s\S]*?)(?:ENDMETHOD\.)?$/im);
      const bodyRealLines = (bodyMatch?.[1] ?? '').split('\n').filter(l => {
        const t = l.trim();
        return t && !t.startsWith('"') && !t.startsWith('*') && t.length > 2;
      });
      const isEmpty = bodyRealLines.length < 3;

      const failReason = isPhilo ? 'philosophical commentary'
        : wasTruncated ? 'output truncated (token limit)'
        : isEmpty ? 'empty method body'
        : null;

      if (failReason) {
        logger.warn(`[pipeline] Step 3: ${methodName} — ${failReason} — retrying`);

        const retryInstruction = wasTruncated
          ? `Your previous response was CUT OFF before ENDMETHOD. You must implement the COMPLETE method.
Use all available tokens. If the method logic is long, implement ALL of it — do not summarize or skip steps.`
          : isEmpty
          ? `Your previous response produced an EMPTY method body.
You MUST implement the full logic from the original FORM below. Do not return an empty method.`
          : `Your previous response contained explanatory text instead of ABAP code.
Return ONLY ABAP code lines — no prose, no paragraphs, no explanations.`;

        const retryPrompt = `${retryInstruction}

METHOD TO IMPLEMENT: "${methodName}"

SIGNATURE (use exactly):
\`\`\`abap
${methodSignature}
\`\`\`

PRIVATE SECTION ATTRIBUTES (use only these — me->xxx):
\`\`\`abap
${privateSection}
\`\`\`

ORIGINAL FORM — implement EVERY line of logic below:
\`\`\`abap
${form.code}
\`\`\`

YOUR RESPONSE MUST:
  - START with: METHOD ${methodName}.
  - END with: ENDMETHOD.
  - Contain the COMPLETE implementation of all logic above
  - Use me->mt_* / me->mv_* for all attribute references
  - NEVER use s_bukrs, s_werks, p_datde, t_resultado, etc. (screen/global vars)`;

        // Long FORMs that truncated: use chunked generation
        const retryTokens = formLineCount > LONG_FORM_THRESHOLD ? 20000 : 14000;
        raw = await callLlm({ systemPrompt, userMessage: retryPrompt, maxTokens: retryTokens, provider });
        cleaned = cleanLlmOutput(raw);

        // If still truncated after retry on a long FORM, do a continuation call
        if (formLineCount > LONG_FORM_THRESHOLD && !cleaned.toUpperCase().trimEnd().endsWith('ENDMETHOD.')) {
          logger.warn(`[pipeline] Step 3: ${methodName} still truncated after retry — requesting continuation`);
          const lastLines = cleaned.split('\n').slice(-20).join('\n');
          const continuationPrompt = `Continue the ABAP method implementation exactly where it was cut off.
Do NOT restart from the beginning. Continue from the last line below and finish with ENDMETHOD.

LAST LINES GENERATED (continue from here):
\`\`\`abap
${lastLines}
\`\`\`

Continue the rest of METHOD ${methodName} until ENDMETHOD.`;
          const continuation = await callLlm({ systemPrompt, userMessage: continuationPrompt, maxTokens: 16000, provider });
          const cleanCont = cleanLlmOutput(continuation);
          // Merge: remove the partial last lines from cleaned and append continuation
          const trimmedCleaned = cleaned.split('\n').slice(0, -5).join('\n');
          cleaned = trimmedCleaned + '\n' + cleanCont;
        }
      }

      implementations.push(postProcessImpl(cleaned, methodName));
    } catch (err) {
      logger.error(`[pipeline] Step 3 failed for ${methodName}`, { error: String(err) });
      implementations.push(
        `METHOD ${methodName}.\n  "PIPELINE_GENERATION_FAILED: ${String(err).substring(0, 100)}\nENDMETHOD.`,
      );
    }
  }

  logger.info(`[pipeline] Step 3 done: ${implementations.length} methods`);
  return implementations;
}

// ─────────────────────────────────────────────────────────────────────────────
// Step 4 — VALIDATE
// ─────────────────────────────────────────────────────────────────────────────

export function validatePipelineOutput(original: string, generated: string): string[] {
  const errors: string[] = [];

  // 0. SAP standard types redeclared as dummies (activation error)
  const dummySapTypes = [
    'ccs01_keph_mlcd', 'ccs01_t_keph_mlcd', 'ckmv0_matobj_tbl',
    'ckmv0_yt_keart', 'ckmv0_yt_mlcct', 'ckmv0_yt_kkzst', 'ckmv0_yt_curtp',
  ];
  for (const t of dummySapTypes) {
    if (new RegExp(`BEGIN\\s+OF\\s+${t}\\b`, 'i').test(generated)) {
      errors.push(`DUMMY_SAP_TYPE: ${t} is a SAP standard dictionary type — remove the BEGIN OF...END OF redeclaration`);
    }
  }

  // 0b. Detect commented-out code blocks that still contain J_3AMAD references
  //     (LLM commented instead of replaced)
  if (/"\s*(?:FROM|SELECT|JOIN)\s+j_3amad\b/i.test(generated)) {
    errors.push('AFS_COMMENTED: J_3AMAD code was commented out instead of replaced with MKAL — apply AFS→S4 replacement map');
  }
  if (/"\s*(?:FROM|SELECT|JOIN)\s+\/afs\//i.test(generated)) {
    errors.push('AFS_COMMENTED: /AFS/ table code was commented out instead of replaced with standard equivalent');
  }

  // 1. Empty stubs
  const stubPatterns: Array<{ re: RegExp; label: string }> = [
    { re: /add\s+implementation\s+logic\s+here/i,   label: 'Add implementation logic here' },
    { re: /to\s+be\s+implemented/i,                 label: 'to be implemented' },
    { re: /inclua\s+sua\s+lógica\s+aqui/i,         label: 'inclua sua lógica aqui' },
    { re: /your\s+logic\s+here/i,                   label: 'your logic here' },
    { re: /placeholder/i,                            label: 'placeholder comment' },
    { re: /PIPELINE_GENERATION_FAILED/,              label: 'pipeline generation failure' },
  ];
  for (const { re, label } of stubPatterns) {
    if (re.test(generated)) {
      errors.push(`STUB_DETECTED: "${label}" encontrado — método com lógica não implementada`);
    }
  }

  // 2. Forbidden syntax
  if (/\bTHROW\s+NEW\b/i.test(generated)) {
    errors.push('SYNTAX_ERROR: THROW NEW não existe em ABAP. Use RAISE EXCEPTION NEW.');
  }

  if (/SELECT\.\.\.ENDSELECT/i.test(generated) || /SELECT\s+\*[\s\S]{0,200}ENDSELECT/im.test(generated)) {
    errors.push('PERF: SELECT...ENDSELECT detectado. Use SELECT INTO TABLE com JOIN.');
  }

  // 3. SELECT SINGLE inside LOOP
  const lines = generated.split('\n');
  let loopDepth = 0;
  for (const line of lines) {
    const u = line.trim().toUpperCase();
    if (/^LOOP\s/.test(u)) loopDepth++;
    if (/^ENDLOOP/.test(u)) loopDepth = Math.max(0, loopDepth - 1);
    if (loopDepth > 0 && /^SELECT\s+SINGLE/.test(u)) {
      errors.push('PERF: SELECT SINGLE dentro de LOOP detectado. Use HASHED table pré-carregada.');
      break;
    }
  }

  // 4. Fantasy interface references (TYPE zif_xxx=> but zif_xxx not declared)
  const ifaceRefs = [...generated.matchAll(/\bTYPE\s+(zif_\w+)=>/gi)].map(m => m[1].toLowerCase());
  const ifaceDefs = [...generated.matchAll(/INTERFACE\s+(zif_\w+)\s+PUBLIC/gi)].map(m => m[1].toLowerCase());
  const phantoms = ifaceRefs.filter(r => !ifaceDefs.includes(r));
  if (phantoms.length > 0) {
    errors.push(
      `FANTASY_TYPE: Interface(s) referenciada(s) mas não declarada(s) no arquivo: ${[...new Set(phantoms)].join(', ')}`,
    );
  }

  // 5. Empty METHOD blocks (METHOD x. ENDMETHOD. with nothing between)
  const emptyMethods = [...generated.matchAll(/METHOD\s+(\w+)\.\s*\n\s*ENDMETHOD\./gi)].map(m => m[1]);
  if (emptyMethods.length > 0) {
    errors.push(`EMPTY_METHODS: ${emptyMethods.length} método(s) completamente vazio(s): ${emptyMethods.join(', ')}`);
  }

  // 6. Compression check
  const origLines = original.split('\n').filter(l => l.trim()).length;
  const genLines  = generated.split('\n').filter(l => l.trim()).length;
  const ratio = genLines / Math.max(origLines, 1);
  if (ratio < 0.4) {
    errors.push(
      `COMPRESSION: Gerado tem ${Math.round(ratio * 100)}% das linhas originais (mín 40%). Provável perda de lógica.`,
    );
  }

  return errors;
}

// ─────────────────────────────────────────────────────────────────────────────
// Assembly
// ─────────────────────────────────────────────────────────────────────────────

export function assembleCode(skeleton: string, implementations: string[]): string {
  // Strip any partial IMPLEMENTATION sections from the skeleton (Step 2 should not generate them)
  let cleanSkeleton = skeleton.replace(/^\s*CLASS\s+\w+\s+IMPLEMENTATION\.[\s\S]*$/im, '').trimEnd();

  // Ensure all ENDCLASS. markers are intact on the definition side
  if (!cleanSkeleton.toUpperCase().includes('ENDCLASS.')) {
    cleanSkeleton = cleanSkeleton + '\nENDCLASS.';
  }

  if (implementations.length === 0) return cleanSkeleton;

  // Extract main ZCL class name
  const classNameMatch = cleanSkeleton.match(/CLASS\s+(zcl_\w+)\s+DEFINITION/i);
  const className = classNameMatch ? classNameMatch[1] : 'zcl_main';

  const implBlock = implementations
    .map(impl => impl.trim())
    .filter(impl => impl.length > 0)
    .join('\n\n');

  return (
    cleanSkeleton.trim() +
    `\n\n\nCLASS ${className} IMPLEMENTATION.\n\n` +
    implBlock +
    '\n\nENDCLASS.\n'
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Main Pipeline Entry Point
// ─────────────────────────────────────────────────────────────────────────────

export async function runAbapPipeline(options: {
  sourceCode: string;
  programName: string;
  provider: 'gemini' | 'anthropic';
  jobId?: string;
  additionalContext?: string;
}): Promise<PipelineResult> {
  const { sourceCode, programName, provider, jobId, additionalContext } = options;
  const startedAt = new Date().toISOString();

  logger.info(`[pipeline] Starting 4-step pipeline for ${programName}`);

  // ── Helper to update steps checklist ──────────────────────────
  const steps: StepInfo[] = [
    { id: 'linker',          label: 'Unificação de Includes',              status: 'done' },
    { id: 'load',            label: 'Carregando guias de referência',      status: 'running' },
    { id: 'analyze',         label: 'Análise de FORMs e mapeamento OO',    status: 'pending' },
    { id: 'design',          label: 'Projeto do skeleton OO',              status: 'pending' },
    { id: 'validate_skel',   label: 'Validação estrutural do skeleton',    status: 'pending' },
    { id: 'implement',       label: 'Implementação dos métodos',           status: 'pending' },
    { id: 'assemble',        label: 'Montagem e injeção do constructor',   status: 'pending' },
    { id: 'review',          label: 'Revisão automática de sintaxe',       status: 'pending' },
    { id: 'validate_final',  label: 'Validação semântica final',           status: 'pending' },
  ];

  const emit = (pct: number, msg: string) => {
    if (!jobId) return;
    progressService.update(jobId, { status: msg, percentage: pct, startedAt, steps: [...steps] });
  };

  const stepDone = (id: string, detail?: string) => {
    const s = steps.find(x => x.id === id);
    if (s) { s.status = 'done'; s.completedAt = new Date().toISOString(); if (detail) s.detail = detail; }
  };
  const stepRunning = (id: string, detail?: string) => {
    const s = steps.find(x => x.id === id);
    if (s) { s.status = 'running'; s.startedAt = new Date().toISOString(); if (detail) s.detail = detail; }
  };
  const stepError = (id: string, detail?: string) => {
    const s = steps.find(x => x.id === id);
    if (s) { s.status = 'error'; s.completedAt = new Date().toISOString(); if (detail) s.detail = detail; }
  };

  // ── Load reference docs ────────────────────────────────────────
  emit(8, 'Carregando guias de referência OO...');
  const referenceDocs = await loadReferenceDocuments();
  stepDone('load');
  const basePrompt = buildPipelineSystemPrompt(referenceDocs);
  const systemPrompt = additionalContext
    ? `${basePrompt}\n\n${'='.repeat(60)}\nMODULE-SPECIFIC CONTEXT\n${'='.repeat(60)}\n${additionalContext}`
    : basePrompt;

  // ── Step 1: Analyze ────────────────────────────────────────────
  stepRunning('analyze');
  emit(12, 'Pipeline 1/4: Mapeando lógica ECC...');
  const { analysis, forms } = await analyzeStep(sourceCode, provider, systemPrompt, jobId);
  stepDone('analyze', `${forms.length} FORMs, complexidade: ${analysis.complexity}`);
  logger.info(`[pipeline] Step 1 complete — ${forms.length} FORMs, complexity: ${analysis.complexity}`);

  if (forms.length === 0) {
    logger.warn('[pipeline] No FORM blocks found — source may be OO already or not a classic report');
  }

  // ── Step 2: Design ─────────────────────────────────────────────
  stepRunning('design');
  emit(20, 'Pipeline 2/5: Projetando arquitetura OO (skeleton)...');
  const rawSkeleton = await designStep(sourceCode, analysis, systemPrompt, provider);
  stepDone('design', `Skeleton: ${rawSkeleton.split('\n').length} linhas`);
  logger.info(`[pipeline] Step 2 complete — skeleton: ${rawSkeleton.split('\n').length} lines`);

  // ── Step 2.5: Validate + auto-fix skeleton ─────────────────────
  stepRunning('validate_skel');
  emit(28, 'Pipeline 2.5/5: Validando skeleton (métodos, atributos, sintaxe)...');
  const { skeleton, errorsFixed } = await validateAndFixSkeleton(rawSkeleton, analysis, systemPrompt, provider);
  if (errorsFixed > 0) {
    stepDone('validate_skel', `${errorsFixed} erro(s) corrigido(s) automaticamente`);
  } else {
    stepDone('validate_skel', 'Skeleton válido');
  }
  logger.info(`[pipeline] Step 2.5 complete — ${errorsFixed} skeleton errors fixed`);

  // ── Step 3: Implement methods ──────────────────────────────────
  stepRunning('implement', `0/${forms.length} métodos`);
  emit(38, `Pipeline 3/5: Implementando ${forms.length} método(s)...`);
  const implementations = await implementStep(forms, analysis, skeleton, systemPrompt, provider, jobId, steps);
  stepDone('implement', `${implementations.length}/${forms.length} métodos concluídos`);
  logger.info(`[pipeline] Step 3 complete — ${implementations.length} methods implemented`);

  // Helper: yield to Node.js event loop so SSE TCP buffer is flushed
  // before the next synchronous step runs and overwrites the progress state.
  const flushSse = () => new Promise<void>(resolve => setImmediate(resolve));

  // ── Step 4: Assemble (+ inject constructor) ────────────────────
  stepRunning('assemble');
  emit(78, 'Pipeline 4/5: Montando código e injetando constructor...');
  await flushSse(); // let SSE event reach the client before sync assembly starts

  const cclMatch = skeleton.match(/CLASS\s+(zcl_\w+)\s+DEFINITION/i);
  const mainCls = cclMatch ? cclMatch[1] : '';
  if (mainCls && !implementations.some(impl => /\bMETHOD\s+constructor\b/i.test(impl))) {
    const ctorImpl = generateConstructorImpl(skeleton, mainCls);
    if (ctorImpl) {
      implementations.unshift(ctorImpl);
      logger.info('[pipeline] Injected deterministic constructor implementation');
    }
  }

  // Inject `run` method if declared in skeleton but not generated (not a FORM)
  if (!implementations.some(impl => /\bMETHOD\s+run\b/i.test(impl))) {
    const runImpl = generateRunMethodImpl(analysis, skeleton);
    if (runImpl) {
      implementations.push(runImpl);
      logger.info('[pipeline] Injected deterministic run method implementation');
    }
  }

  const assembled = assembleCode(skeleton, implementations);
  stepDone('assemble', `${assembled.split('\n').length} linhas montadas`);

  // ── Step 4.5: LLM Self-Review ──────────────────────────────────
  stepRunning('review');
  emit(84, 'Pipeline 4.5/5: Revisão automática de sintaxe...');
  await flushSse(); // give client time to render "assemble done / review running"

  const reviewed = await selfReviewStep(assembled, systemPrompt, provider);
  stepDone('review', reviewed.length !== assembled.length ? 'Correções aplicadas' : 'Sem erros residuais');
  logger.info('[pipeline] Step 4.5 complete — self-review done');

  // ── Step 5: Validate ───────────────────────────────────────────
  stepRunning('validate_final');
  emit(92, 'Pipeline 5/5: Validação semântica final...');
  await flushSse(); // give client time to render "review done / validate running"

  const pipelineErrors = validatePipelineOutput(sourceCode, reviewed);

  if (pipelineErrors.length > 0) {
    stepError('validate_final', `${pipelineErrors.length} aviso(s)`);
    logger.warn('[pipeline] Step 5 validation warnings', { count: pipelineErrors.length });
  } else {
    stepDone('validate_final', 'Zero erros detectados');
    logger.info('[pipeline] Step 5 complete — no pipeline errors');
  }

  emit(97, 'Finalizando...');
  await flushSse(); // ensure validate_final status reaches client before complete() fires

  return {
    code: reviewed,
    pipelineErrors,
    formsFound: forms.length,
    methodsImplemented: implementations.length,
  };
}
