import { z } from 'zod';
import * as fs from 'fs';
import * as path from 'path';
import { logger } from '../lib/logger.js';
import { progressService } from '../services/progress-service.js';
import { runAbapPipeline } from './abap-pipeline.js';

export const refactorAbapSchema = z.object({
  sap_connection_id: z.string().uuid().optional(),
  program_name: z.string().regex(/^[A-Z][A-Z0-9_]*$/, 'Invalid ABAP program name'),
  target_version: z.enum(['S4HANA_2021', 'S4HANA_2022', 'S4HANA_2023']),
  refactoring_scope: z.enum(['FULL', 'PARTIAL', 'ANALYSIS_ONLY']).optional().default('FULL'),
  include_tests: z.boolean().optional().default(true),
  preserve_comments: z.boolean().optional().default(true),
  provider: z.enum(['gemini', 'anthropic']).optional().default('gemini'),
  sourceCode: z.string().optional(),
  files: z.array(z.object({
    name: z.string(),
    content: z.string()
  })).optional(),
  jobId: z.string().optional(),
});

export type RefactorAbapInput = z.infer<typeof refactorAbapSchema>;

/**
 * ABAP Includes Linker - Industrialized Version
 * Consolidates Main + Includes with heavy syntax tolerance and disk fallback.
 */
function resolveIncludes(files: { name: string; content: string }[], jobId?: string): string {
  if (files.length === 0) return '';
  if (files.length === 1) return files[0].content;

  // Map to store content by Uppercase name (without extension)
  const fileMap = new Map(files.map(f => [f.name.toUpperCase().replace(/\..*$/, ''), f.content]));
  const usedFiles = new Set<string>();

  // 1. Identify MAIN program (REPORT/PROGRAM) - Ignore leading comments
  let mainFile = files.find(f => /^\s*(?:\*[^\n]*\n|\"[^\n]*\n|\s*)*REPORT\s+/mi.test(f.content));
  if (!mainFile) {
    mainFile = files[0];
    logger.warn('[linker] No REPORT statement found. Using first file as root.');
  }
  
  const mainName = mainFile.name.toUpperCase().replace(/\..*$/, '');
  usedFiles.add(mainName);
  logger.info(`[linker] Root file: ${mainName}`);

  let finalCode = mainFile.content;

  // 2. Multi-Pass Include Resolution
  // Matches "INCLUDE name." or "INCLUDE: n1, n2, n3."
  const includePattern = /\bINCLUDE\s*(:?)\s*([\s\S]*?)\./gim;

  finalCode = finalCode.replace(includePattern, (match, hasColon, namesContent) => {
    // Split by comma and clean up name
    const rawNames = namesContent
      .split(',')
      .map((n: string) => n.replace(/"[^\n]*/g, '').trim())
      .filter((n: string) => n.length > 0 && !n.includes('*'));

    let replacement = '';
    let anyInjected = false;

    for (const rawName of rawNames) {
      // Extract the name part ONLY (ignore spaces/newlines)
      const cleanName = rawName.split(/\s+/).filter((p: string) => p.length > 0)[0]?.toUpperCase();
      if (!cleanName) continue;

      let content = fileMap.get(cleanName);
      let source = 'UPLOAD';

      // Fallback: Local Disk Check (ZCO04 environment)
      if (!content || content.length === 0) {
        try {
          const workspaceRoot = 'c:/Users/neton/OneDrive/Projetos IA/Antigravit/dAIDesenv';
          const possiblePaths = [
            path.join(workspaceRoot, 'ZCO04', `${cleanName}.txt`),
            path.join(workspaceRoot, 'ZCO04', `${cleanName}.abap`),
            path.join(workspaceRoot, `${cleanName}.txt`),
          ];
          for (const p of possiblePaths) {
            if (fs.existsSync(p)) {
              const diskContent = fs.readFileSync(p, 'utf-8');
              if (diskContent.length > 0) {
                content = diskContent;
                source = 'DISK';
                break;
              }
            }
          }
        } catch (e) { /* silent */ }
      }

      if (content && content.length > 0) {
        logger.info(`[linker] Injected ${cleanName} from ${source} (${content.length} chars)`);
        usedFiles.add(cleanName);
        replacement += `\n\n* ── BEGIN OF ${cleanName} (${source}) ──\n` + content.trim() + `\n* ── END OF ${cleanName} ──\n\n`;
        anyInjected = true;
      } else {
        logger.warn(`[linker] Content NOT FOUND for ${cleanName}`);
      }
    }

    return anyInjected ? replacement : match;
  });

  // 3. Attachment of Orphans (Ensure ALL code is present)
  files.forEach(f => {
    const fileName = f.name.toUpperCase().replace(/\..*$/, '');
    if (!usedFiles.has(fileName)) {
      const content = f.content || '';
      if (content.length > 0) {
        logger.info(`[linker] Appending orphan: ${fileName} (${content.length} chars)`);
        finalCode += `\n\n* ── ORPHAN OBJECT: ${fileName} ──\n` + content + `\n* ── END ORPHAN ──\n`;
        usedFiles.add(fileName);
      }
    }
  });

  logger.info(`[linker] Final consolidation complete. Total size: ${finalCode.length}`);
  return finalCode;
}

export async function refactorAbap(input: RefactorAbapInput) {
  const { program_name, provider, jobId } = input;
  
  try {
    if (jobId) progressService.update(jobId, { status: 'Preparando unificação de arquivos...', percentage: 5 });

    let sourceCode = input.sourceCode || '';
    
    if (input.files && input.files.length > 0) {
      if (jobId) progressService.update(jobId, { status: 'Executando Pre-Processing Linker (Multi-Include)...', percentage: 7 });
      sourceCode = resolveIncludes(input.files, jobId);
    }

    if (!sourceCode) throw new Error('Nenhum código fonte detectado.');

    const pipelineResult = await runAbapPipeline({
      sourceCode,
      programName: program_name,
      provider: provider,
      jobId: jobId,
      additionalContext: `S/4HANA release targeted. Preserve comments: ${input.preserve_comments}.`
    });

    const inputLines = sourceCode.split('\n').filter(l => l.trim()).length;
    const outputLines = pipelineResult.code.split('\n').filter(l => l.trim()).length;

    // Build result in the format the frontend expects (abap_code field)
    const finalResult = {
      abap_code: pipelineResult.code,
      // refactoring_summary as object so the UI can render metrics
      refactoring_summary: {
        total_lines: inputLines,
        refactored_lines: outputLines,
        forms_found: pipelineResult.formsFound,
        methods_implemented: pipelineResult.methodsImplemented,
        pipeline_errors_count: pipelineResult.pipelineErrors.length,
        key_changes: [
          `${pipelineResult.formsFound} FORMs → ${pipelineResult.methodsImplemented} METHODs OO`,
          `Entrada: ${inputLines} linhas | Saída: ${outputLines} linhas`,
          ...(pipelineResult.pipelineErrors.length > 0
            ? [`⚠ ${pipelineResult.pipelineErrors.length} aviso(s) de validação — ver detalhes abaixo`]
            : ['✔ Validação sem erros críticos']),
        ],
      },
      pipeline_errors: pipelineResult.pipelineErrors,
    };

    // ← Bug fix: signal completion so SSE sends result to frontend
    if (jobId) {
      progressService.complete(jobId, finalResult, 'Concluído com sucesso');
    }

    return finalResult;

  } catch (error) {
    logger.error('Error in refactorAbap:', error);
    if (jobId) {
      progressService.complete(jobId, { status: 'ERROR', message: String(error) }, `Erro: ${error instanceof Error ? error.message : 'Erro desconhecido'}`);
    }
    throw error;
  }
}
