import { logger } from '../lib/logger.js';

export interface AfsField {
  field: string;
  s4Equivalent: string;
  note: string;
}

export interface ValidationResult {
  errors: string[];
  warnings: string[];
  afsFields: AfsField[];
}

// Known AFS → S/4HANA Fashion mapping table
const AFS_FIELD_MAP: Record<string, AfsField> = {
  j_3asize: {
    field: 'J_3ASIZE (e.g. J_1BNFLIN-J_3ASIZE)',
    s4Equivalent: 'SGT_SCAT',
    note: 'Depende do Segmentation Scenario ID configurado no sistema — não há valor universal',
  },
  j_3adefsi: {
    field: 'J_3ADEFSI (e.g. MARC-J_3ADEFSI)',
    s4Equivalent: 'Característica via FSH_MATMAS',
    note: 'Qual característica? Depende do customizing do Fashion Management',
  },
  j_3agend: {
    field: 'J_3AGEND (e.g. MARA-J_3AGEND)',
    s4Equivalent: 'Característica de classificação FSH_*',
    note: 'Requer saber o grupo de características configurado no Fashion Management',
  },
  j_3amadka: {
    field: 'J_3AMADKA (tabela)',
    s4Equivalent: 'FSH_MD_*',
    note: 'Novo namespace, estrutura incompatível — migração estrutural obrigatória',
  },
};

// Pattern for any remaining J_3A* field not in the map above
const AFS_GENERIC: AfsField = {
  field: 'J_3A* (campo AFS genérico)',
  s4Equivalent: 'SGT_SCAT / FSH_* namespace',
  note: 'Mapeamento depende do customizing do SAP Fashion Management no sistema destino',
};

// Detect /AFS/ namespace table references
const AFS_NAMESPACE: AfsField = {
  field: '/AFS/MVKE (ou outra tabela /AFS/)',
  s4Equivalent: '/FSH/MVKE ou FSH_*',
  note: 'A tabela inteira mudou de namespace — estrutura diferente; ajuste o JOIN/SELECT',
};

export class AbapValidator {

  /**
   * Remove lixo conversacional (introduções, descrições) e cercas Markdown.
   * Garante que o parser foque apenas em código ABAP legítimo.
   */
  static sanitizeCode(abapCode: string): string {
    // 1. Limpeza inicial de Markdown e Artefatos brutos
    let raw = abapCode.trim();
    
    // 2. TENTATIVA DE EXTRAÇÃO DE JSON (DEEP SCAN)
    // Buscamos o primeiro '{' e o último '}' para garantir que pegamos o objeto completo
    const firstBrace = raw.indexOf('{');
    const lastBrace = raw.lastIndexOf('}');
    
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
      const jsonCandidate = raw.substring(firstBrace, lastBrace + 1);
      try {
        const parsed = JSON.parse(jsonCandidate);
        // Prioridade de campos onde o Gemini coloca o código
        const code = parsed.code || parsed.abap_code || parsed.main_program || parsed.source;
        if (typeof code === 'string') {
          // Se for JSON, o código vem limpo. Retornamos direto.
          return code.trim();
        }
      } catch (e) {
        // Se falhar o parse do candidato a JSON, seguimos para o processamento de texto plano
      }
    }

    // 3. FALLBACK: Limpeza via Regex para Texto Plano ou JSON corrompido
    let sanitized = abapCode
      .replace(/\\n/g, '\n') // Unescape quebras de linha
      .replace(/\\t/g, '\t') // Unescape tabs
      .replace(/\\"/g, '"')  // Unescape aspas
      .replace(/```[a-z]*\s*/gi, '')
      .replace(/```\s*$/g, '')
      .trim();

    // Remove fragmentos iniciais de campo JSON (ex: "main_program": ")
    sanitized = sanitized
      .replace(/^[\s\S]*?"main_program":\s*"/i, '') 
      .replace(/^[\s\S]*?"code":\s*"/i, '')
      .replace(/^[\s\S]*?"source":\s*"/i, '')
      // Remove fragmentos finais de objeto JSON (ex: ", } )
      .replace(/"\s*,?\s*\}\s*$/g, '')
      .replace(/"\s*,?\s*\w*":\s*[\s\S]*$/, '') // Remove qualquer campo que venha após o código
      .replace(/^"/, '')                           
      .replace(/"$/, '')                           
      .trim();

    const lines = sanitized.split('\n');
    let firstAbapLine = -1;
    const abapMarkers = [
      /^REPORT\s/i, /^CLASS\s/i, /^INTERFACE\s/i, /^\*/, /^"/,
      /^DATA\s/i, /^TYPES\s/i, /^CONSTANTS\s/i, /^INCLUDE\s/i,
      /^FORM\s/i, /^TYPE-POOL\s/i
    ];

    for (let i = 0; i < lines.length; i++) {
      const trimmed = lines[i].trim();
      if (!trimmed) continue;
      if (abapMarkers.some((m) => m.test(trimmed))) {
        firstAbapLine = i;
        break;
      }
    }

    if (firstAbapLine !== -1) {
      sanitized = lines.slice(firstAbapLine).join('\n');
    }

    // 4. Truncar ruído pós-execução (ENDCLASS. / ENDFORM.)
    if (sanitized.includes('ENDCLASS.') || sanitized.includes('ENDFORM.')) {
      const lastAbapTerminator = Math.max(
        sanitized.toUpperCase().lastIndexOf('ENDCLASS.'),
        sanitized.toUpperCase().lastIndexOf('ENDFORM.')
      );

      if (lastAbapTerminator !== -1) {
          const afterEnd = sanitized.indexOf('.', lastAbapTerminator + 7);
          if (afterEnd !== -1) {
            sanitized = sanitized.substring(0, afterEnd + 1);
          } else {
            sanitized = sanitized.substring(0, lastAbapTerminator + 9);
          }
      }
    }

    // 5. Limpeza final de artefatos JSON residuais
    sanitized = sanitized
      .replace(/[\n\s]*["'\}\], ]+\s*$/g, '.') 
      .replace(/\.+$/g, '.') 
      .trim();

    return sanitized;
  }

  /**
   * Pure semantic validation — no abaplint, works for multi-object OO files.
   * Checks: forbidden syntax, obsolete tables, AFS fields, SELECT SINGLE in LOOP,
   * missing @ host variables, stub comments, empty methods.
   */
  static async validate(abapCode: string, _programName: string): Promise<ValidationResult> {
    const sanitizedCode = this.sanitizeCode(abapCode);
    const errors: string[] = [];
    const warnings: string[] = [];
    const afsFieldsFound = new Map<string, AfsField>();

    const codeLines = sanitizedCode.split(/\r?\n|\n/);
    let loopDepth = 0;

    codeLines.forEach((line, idx) => {
      const lineno = idx + 1;
      const trimmed = line.trim();

      // Skip comments
      if (trimmed.startsWith('*') || trimmed.startsWith('"')) return;
      const upper = trimmed.toUpperCase();
      const lower = trimmed.toLowerCase();

      // ── Track LOOP depth for SELECT SINGLE detection ────────────
      if (/^LOOP\s/.test(upper))   loopDepth++;
      if (/^ENDLOOP/.test(upper))  loopDepth = Math.max(0, loopDepth - 1);

      // ── CRITICAL syntax errors ───────────────────────────────────
      if (/\bTHROW\s+NEW\b/i.test(trimmed)) {
        errors.push(`- Line ${lineno}: [syntax_throw_new] CRITICAL: THROW NEW não existe em ABAP. Use RAISE EXCEPTION NEW.`);
      }

      if (/\bSELECT\.\.\.ENDSELECT\b/i.test(trimmed) || /^SELECT\s+\*.*ENDSELECT/i.test(trimmed)) {
        errors.push(`- Line ${lineno}: [perf_select_endselect] SELECT...ENDSELECT detectado. Use SELECT INTO TABLE com JOIN.`);
      }

      if (loopDepth > 0 && /^SELECT\s+SINGLE\b/.test(upper)) {
        errors.push(`- Line ${lineno}: [perf_select_in_loop] SELECT SINGLE dentro de LOOP. Use HASHED TABLE pré-carregada.`);
      }

      // Missing @ host variable in SELECT (heuristic: field reference without @)
      if (/^\s*(?:SELECT|FROM|WHERE|AND|OR)\s/i.test(trimmed)) {
        // Check for = variable without @ (simple heuristic, skip string literals)
        const missingAt = trimmed.match(/=\s*([a-z][a-z0-9_>-]+)\b(?!\s*@)/i);
        if (missingAt && !/^\s*(?:DATA|TYPES|CONSTANTS|FIELD-SYMBOL)/i.test(trimmed)) {
          // Only warn once per SELECT block to avoid noise
          warnings.push(`- Line ${lineno}: [syntax_host_var] Variável host sem prefixo @: verifique uso de @ em SELECT.`);
        }
      }

      // Stub/placeholder comments that signal unimplemented methods
      if (/add\s+implementation\s+logic|to\s+be\s+implemented|inclua\s+sua\s+lógica\s+aqui|your\s+logic\s+here|placeholder/i.test(trimmed)) {
        errors.push(`- Line ${lineno}: [stub_detected] Método com lógica não implementada detectado.`);
      }

      // ── Obsolete tables ──────────────────────────────────────────
      if (/\b(bsis|bsas|bsid|bsik|bsad|bsak|faglflext|glt0|coep|coej)\b/i.test(trimmed)) {
        errors.push(`- Line ${lineno}: [s4hana_obsolete_fi] CRITICAL: Tabela FI/CO obsoleta. Refatorar para ACDOCA.`);
      }
      if (/\b(mkpf|mseg)\b/i.test(trimmed)) {
        errors.push(`- Line ${lineno}: [s4hana_obsolete_mm] CRITICAL: MKPF/MSEG obsoletos. Refatorar para MATDOC.`);
      }
      if (/\b(knkk|knka)\b/i.test(trimmed)) {
        errors.push(`- Line ${lineno}: [s4hana_obsolete_credit] CRITICAL: KNKK obsoleto. Refatorar para FSCM Credit Management (UKMBP_CMS).`);
      }

      // ── AFS fields ───────────────────────────────────────────────
      const j3aMatch = lower.match(/j_3a([a-z0-9_]*)/i);
      if (j3aMatch) {
        const key = `j_3a${j3aMatch[1]}`;
        const mapped = AFS_FIELD_MAP[key] ?? { ...AFS_GENERIC, field: `J_3A${j3aMatch[1].toUpperCase()}` };
        afsFieldsFound.set(key, mapped);
        warnings.push(`- Line ${lineno}: [afs_manual_migration] Campo AFS '${key.toUpperCase()}' → ${mapped.s4Equivalent}. ${mapped.note}`);
      }
      if (/\/afs\//i.test(trimmed)) {
        afsFieldsFound.set('/afs/', AFS_NAMESPACE);
        warnings.push(`- Line ${lineno}: [afs_manual_migration] Tabela /AFS/ detectada. Migrar para /FSH/ ou FSH_*. ${AFS_NAMESPACE.note}`);
      }
    });

    // ── Empty METHOD blocks ──────────────────────────────────────
    const emptyMethods = [...sanitizedCode.matchAll(/METHOD\s+(\w+)\.\s*\n\s*ENDMETHOD\./gi)].map(m => m[1]);
    if (emptyMethods.length > 0) {
      errors.push(`- [empty_methods] Método(s) vazio(s) detectado(s): ${emptyMethods.join(', ')}`);
    }

    // ── Fantasy interface references ─────────────────────────────
    const ifaceRefs = [...sanitizedCode.matchAll(/\bTYPE\s+(zif_\w+)=>/gi)].map(m => m[1].toLowerCase());
    const ifaceDefs = [...sanitizedCode.matchAll(/INTERFACE\s+(zif_\w+)\b/gi)].map(m => m[1].toLowerCase());
    const phantoms = [...new Set(ifaceRefs.filter(r => !ifaceDefs.includes(r)))];
    if (phantoms.length > 0) {
      errors.push(`- [fantasy_interface] Interface(s) usada(s) mas não declarada(s): ${phantoms.join(', ')}`);
    }

    logger.info(`[abap_validator] validate(): ${errors.length} erros, ${warnings.length} avisos`);
    return { errors, warnings, afsFields: Array.from(afsFieldsFound.values()) };
  }

  static async autoHealMechanical(abapCode: string, _programName: string): Promise<string> {
    return this.sanitizeCode(abapCode);
  }
}
