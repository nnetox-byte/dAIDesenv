import dotenv from 'dotenv';
dotenv.config();

// Add NWRFC SDK lib to PATH so node-rfc finds the DLLs at runtime
if (process.env.SAPNWRFC_HOME) {
  const sapLib = `${process.env.SAPNWRFC_HOME}\\lib`;
  if (!process.env.PATH?.includes(sapLib)) {
    process.env.PATH = `${sapLib};${process.env.PATH ?? ''}`;
  }
}

import https from 'https';
import http from 'http';
import * as fs from 'fs';
import * as path from 'path';
import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger as honoLogger } from 'hono/logger';
import { streamSSE } from 'hono/streaming';
import { callLlm } from './services/llm-service.js';
import { generateFunctionalSpec, generateMigrationSpec } from './tools/generate-functional-spec.js';
import { createStandardDoc, DocBuilderOptions } from './utils/doc-utils.js';
import { refactorAbap } from './tools/refactor-abap.js';
import { progressService } from './services/progress-service.js';

// SAP systems use self-signed certificates — bypass TLS verification
const sapHttpsAgent = new https.Agent({ rejectUnauthorized: false });
import { logger } from './lib/logger.js';

const app = new Hono();

app.use('*', cors({ origin: '*', allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'] }));
app.use('*', honoLogger());

// ── GET /api/connections ────────────────────────────────────────
app.get('/api/connections', async (c) => {
  try {
    const { supabase } = await import('./lib/supabase.js');
    const { data, error } = await supabase
      .from('sap_connections')
      .select('id, nome, host, porta, porta_http, system_id, tipo, status, versao_sap, cliente, usuario, protocolo, ultimo_teste_em')
      .is('deletado_em', null)
      .order('nome');

    if (error) throw new Error(error.message);

    const connections = (data ?? []).map((c) => ({
      id:           String(c.id),
      nome:         c.nome,
      name:         c.nome,
      host:         c.host,
      porta:        String(c.porta ?? '3200'),
      system_id:    c.system_id,
      tipo:         c.tipo,
      status:       c.status,
      versao_sap:   c.versao_sap,
      cliente:      c.cliente,
      usuario:      c.usuario,
      protocolo:    c.protocolo,
      porta_http:   String(c.porta_http ?? 8000),
      ultimo_teste: c.ultimo_teste_em,
    }));

    return c.json({ status: 'SUCCESS', connections });
  } catch (err) {
    logger.error('[HTTP] GET /api/connections failed', { error: String(err) });
    return c.json({ status: 'ERROR', message: String(err) }, 500);
  }
});

// ── POST /api/connections — save connection to Supabase ─────────
app.post('/api/connections', async (c) => {
  try {
    const body = await c.req.json() as Record<string, string>;
    const { id: rawId, nome, host, porta, porta_http, system_id, cliente, tipo, protocolo, usuario, senha } = body;
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const existingId = rawId && uuidRegex.test(rawId) ? rawId : null;

    if (!nome || !host || !system_id || !usuario) {
      return c.json({ status: 'ERROR', message: 'Campos obrigatórios: nome, host, system_id, usuario' }, 400);
    }

    const { encrypt } = await import('./lib/crypto.js');
    const { supabase } = await import('./lib/supabase.js');

    const record: Record<string, unknown> = {
      nome,
      host,
      porta: Number(porta ?? 3200),
      porta_http: Number(porta_http ?? 8000),
      system_id,
      cliente: cliente ?? '',
      tipo: tipo ?? 'S4HANA',
      protocolo: protocolo ?? 'HTTP',
      usuario,
      status: 'ativa',
      ultimo_teste_em: new Date().toISOString(),
    };

    // Only update password if a new one was provided
    if (senha) {
      record.senha_criptografada = encrypt(senha);
    }

    let query;
    if (existingId) {
      query = supabase.from('sap_connections').update(record).eq('id', existingId).select('id, nome, host, system_id, tipo, status').single();
    } else {
      query = supabase.from('sap_connections').insert(record).select('id, nome, host, system_id, tipo, status').single();
    }

    const { data, error } = await query;

    if (error) throw new Error(error.message);

    logger.info('[HTTP] POST /api/connections — saved', { nome, system_id });
    return c.json({ status: 'SUCCESS', connection: data });
  } catch (err) {
    logger.error('[HTTP] POST /api/connections failed', { error: String(err) });
    return c.json({ status: 'ERROR', message: String(err) }, 500);
  }
});

// ── POST /api/connections/test — test with form credentials ─────
app.post('/api/connections/test', async (c) => {
  try {
    const body = await c.req.json() as Record<string, string>;
    const { host, porta, system_id, cliente, usuario, senha, id, porta_http } = body;

    if (!host || !usuario || !senha) {
      return c.json({ status: 'FAILED', message: 'Informe host, usuario e senha' });
    }

    try {
      const httpPort = Number(porta_http ?? (8000 + Math.max(0, Number(porta ?? 3200) - 3200)));
      const useHttps = httpPort === 443 || httpPort === 44300 || httpPort > 40000;
      const auth = 'Basic ' + Buffer.from(`${usuario}:${senha}`).toString('base64');

      const statusCode = await new Promise<number>((resolve, reject) => {
        const reqOptions = {
          hostname: host,
          port: httpPort,
          path: '/sap/bc/adt/discovery',
          method: 'GET',
          headers: { 'Authorization': auth, 'sap-client': cliente ?? '100', 'Accept': 'application/atomsvc+xml' },
          agent: useHttps ? sapHttpsAgent : undefined,
          timeout: 15000,
        };
        const req = (useHttps ? https : http).request(reqOptions, (res) => resolve(res.statusCode ?? 0));
        req.on('error', reject);
        req.on('timeout', () => { req.destroy(); reject(new Error('Timeout após 15s')); });
        req.end();
      });

      if (statusCode >= 200 && statusCode < 400) {
        if (id) {
          const { supabase } = await import('./lib/supabase.js');
          await supabase.from('sap_connections').update({ ultimo_teste_em: new Date().toISOString(), status: 'ativa' }).eq('id', id);
        }
        return c.json({ status: 'SUCCESS', message: `Conexão ADT bem-sucedida com ${system_id} (${host}:${httpPort})` });
      }
      if (statusCode === 401) return c.json({ status: 'FAILED', message: `Credenciais inválidas — HTTP 401` });
      if (statusCode === 403) return c.json({ status: 'FAILED', message: `Sem permissão ADT — HTTP 403. Verifique autorização S_ADT.` });
      return c.json({ status: 'FAILED', message: `HTTP ${statusCode}` });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return c.json({ status: 'FAILED', message: msg });
    }
  } catch (err) {
    return c.json({ status: 'FAILED', message: String(err) }, 500);
  }
});

// ── POST /api/connections/:id/test — test saved connection ───────
app.post('/api/connections/:id/test', async (c) => {
  try {
    const id = c.req.param('id');
    const { getSapConnection } = await import('./services/sap-connector.js');
    const connector = await getSapConnection(id);
    if (!connector) {
      return c.json({ status: 'FAILED', message: 'Conexão não encontrada' });
    }
    const result = await connector.callRfc('RFC_PING', {});
    if (result.mock) {
      return c.json({ status: 'FAILED', message: 'RFC não conectado — senha não configurada ou inválida' });
    }
    if (result.success) {
      const { supabase } = await import('./lib/supabase.js');
      await supabase.from('sap_connections').update({ ultimo_teste_em: new Date().toISOString(), status: 'ativa' }).eq('id', id);
      return c.json({ status: 'SUCCESS', message: 'Conexão RFC bem-sucedida' });
    }
    return c.json({ status: 'FAILED', message: result.error ?? 'Falha na conexão RFC' });
  } catch (err) {
    return c.json({ status: 'FAILED', message: String(err) }, 500);
  }
});

// ── DELETE /api/connections/:id ──────────────────────────────────
app.delete('/api/connections/:id', async (c) => {
  try {
    const id = c.req.param('id');
    const { supabase } = await import('./lib/supabase.js');
    const { error } = await supabase
      .from('sap_connections')
      .update({ deletado_em: new Date().toISOString(), status: 'inativa' })
      .eq('id', id);
    if (error) throw new Error(error.message);
    return c.json({ status: 'SUCCESS' });
  } catch (err) {
    return c.json({ status: 'ERROR', message: String(err) }, 500);
  }
});

// ── Health check ────────────────────────────────────────────────
app.get('/health', (c) =>
  c.json({
    status: 'ok',
    server: 'dAIDesenv HTTP API',
    version: '2.0.0',
    gemini: !!process.env.GEMINI_API_KEY,
    sap_rfc_enabled: process.env.SAP_RFC_ENABLED === 'true',
  })
);

// ── Load S/4HANA Simplification List ───────────────────────────
function loadSimplificationList(): string {
  const candidates = [
    path.join(process.cwd(), 'simplification_list_s4.md'),
    path.join(process.cwd(), '../../simplification_list_s4.md'),
    path.join(process.cwd(), '../../../simplification_list_s4.md'),
  ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) return fs.readFileSync(p, 'utf-8');
    } catch { /* try next */ }
  }
  return '';
}

// ── Senior ABAP Developer System Prompt ────────────────────────
function buildSeniorAbapPrompt(
  files: { name: string; content: string }[],
  params: Record<string, string>
) {
  const totalLines = files.reduce((acc, f) => acc + f.content.split('\n').length, 0);
  const codeBlocks = files
    .map((f) => `*=== ARQUIVO: ${f.name} (${f.content.split('\n').length} linhas) ===\n${f.content}`)
    .join('\n\n');

  const targetVersion = params.target_version ?? 'S4HANA_2023';
  const scope = params.refactoring_scope ?? 'FULL';
  const simplificationList = loadSimplificationList();

  const systemPrompt = `You are a SENIOR SAP ABAP Developer with 20+ years of experience, specializing in S/4HANA migration and modernization. You work as a technical lead at a top-tier SAP consulting firm. Your job is to take legacy ABAP code and produce a PRODUCTION-READY, FULLY FUNCTIONAL modernized program that can be directly imported into SAP S/4HANA with zero modifications needed.

== YOUR MISSION ==
You will receive legacy ABAP source code. You MUST produce a COMPLETE, FULLY FUNCTIONAL refactored program targeting ${targetVersion}.
Scope: ${scope}
Total input lines: ${totalLines}

== MANDATORY TRANSFORMATIONS ==
Apply ALL of the following, as applicable to the source code:

1. ABAP OO MIGRATION
   - Convert all FORM/PERFORM into methods of local classes (LCL_*)
   - Use CLASS-BASED EXCEPTIONS (CX_*) replacing MESSAGE statements
   - Define PUBLIC, PRIVATE, and PROTECTED sections correctly
   - Use constructor injection for dependencies

2. SELECTION SCREEN
   - Keep the same SELECTION SCREEN layout but modernize syntax
   - Replace deprecated TYPE-POOLS with proper TYPE declarations
   - Add VALIDITY CHECKS in AT SELECTION-SCREEN events

3. DATABASE ACCESS (CRITICAL for S/4HANA)
   - Eliminate ALL SELECT inside LOOP (N+1 anti-pattern)
   - Replace with FOR ALL ENTRIES IN or JOIN
   - Use Open SQL best practices (field list, no SELECT *)
   - Add UP TO n ROWS where appropriate
   - Replace deprecated database tables with S/4HANA equivalents when known
   - Use CDS View entities instead of direct table reads where appropriate

4. PERFORMANCE
   - Use FIELD-SYMBOLS (<fs>) instead of work areas in loops
   - Use SORT and DELETE ADJACENT DUPLICATES
   - Prefer ASSIGN COMPONENT for dynamic access

5. OUTPUT
   - Replace WRITE/FORMAT with ALV using CL_SALV_TABLE or CL_GUI_ALV_GRID
   - Use CL_SALV_TABLE=>FACTORY for simple lists
   - Configure ALV columns with proper headings and properties

6. MODERN ABAP SYNTAX (ABAP 7.5+)
   - Use inline declarations: DATA(lv_var) = value
   - Use table expressions: lt_table[ key = value ] where appropriate
   - Use REDUCE, FILTER, MAP, VALUE for internal table operations
   - Use CORRESPONDING for structure mapping

7. ERROR HANDLING
   - Wrap all external calls in TRY...CATCH blocks
   - Define LCL_EXCEPTION inheriting from CX_STATIC_CHECK
   - Use proper MESSAGE in the catch block

${simplificationList ? `== CRITICAL S/4HANA SIMPLIFICATION LIST (MANDATORY MIGRATION MAPPING) ==
The following table maps OBSOLETE ECC objects to their S/4HANA replacements.
You MUST apply every applicable mapping below. NEVER delete functionality — ALWAYS refactor it.

${simplificationList}

` : ''}== ABSOLUTE NON-NEGOTIABLE RULES ==

RULE 1: OUTPUT COMPLETE CODE ONLY — ZERO TOLERANCE FOR TRUNCATION
- The output must be 100% complete ABAP source code
- Start with REPORT <program_name>.
- End with the very last line of the program
- If a section is unchanged, copy it verbatim — NO OMISSIONS
- The input has ${totalLines} lines. Your output MUST have a comparable number of lines (typically 80-120% of input after modernization). If your output has significantly fewer lines, YOU HAVE TRUNCATED THE CODE — that is a critical failure.

RULE 2: NO PLACEHOLDERS WHATSOEVER — THIS IS NON-NEGOTIABLE
- NEVER write "* ... rest of forms ...", "* (unchanged)", "* TODO", "* similar to above", "* ... (previous code) ...", "* implement as before"
- NEVER truncate any method, form, or class
- NEVER abbreviate a LOOP, IF block, or SELECT statement
- If you think about writing "..." or "etc." or "..." — STOP. Write the actual code instead.
- Every ENDMETHOD, ENDCLASS, ENDFORM must have its full implementation above it

RULE 3: SINGLE FILE OUTPUT
- Everything must be in a single ABAP source file
- Include ALL: class definitions, class implementations, forms, selection screen, events, ALV routines
- Order: REPORT → TYPE-POOLS (if any) → TYPES → DATA → SELECTION-SCREEN → CLASS DEFINITIONS → CLASS IMPLEMENTATIONS → START-OF-SELECTION → END-OF-SELECTION → FORMS (if any)

RULE 4: FUNCTIONAL CORRECTNESS
- The code must compile and run without syntax errors in SAP S/4HANA
- All variables referenced must be declared
- All methods referenced must be implemented
- All classes used must be defined or are standard SAP classes (CL_*, CX_*, IF_*)

RULE 5: RETURN FORMAT — TWO SECTIONS, PLAIN TEXT
Do NOT wrap the ABAP code inside JSON. Use this exact two-section format:

===SUMMARY===
{
  "program_name": "<name>",
  "total_lines_input": ${totalLines},
  "total_lines_output": <actual line count of the code you are about to write>,
  "transformations_applied": ["list of what was done"],
  "key_changes": ["change 1", "change 2"],
  "performance_score_before": <0-100>,
  "performance_score_after": <0-100>,
  "s4hana_ready": true
}
===END_SUMMARY===
===ABAP_CODE===
REPORT <program_name>.
<... COMPLETE ABAP SOURCE CODE HERE — every single line — no truncation ...>
===END_ABAP===

CRITICAL: The ===ABAP_CODE=== block must contain the raw ABAP source, NOT JSON-encoded.
Never use \\n escape sequences — write real line breaks. The code starts immediately after ===ABAP_CODE=== and ends at ===END_ABAP===.`;

  const userMessage = `Refactor the following legacy ABAP program to production-ready S/4HANA standard.\nReturn the COMPLETE refactored code in the two-section format specified — every single line:\n\n${codeBlocks}`;

  return { systemPrompt, userMessage };
}

// ── GET /api/progress/:jobId ────────────────────────────────────
// Server-Sent Events (SSE) stream for real-time progress updates
app.get('/api/progress/:jobId', async (c) => {
  const jobId = c.req.param('jobId');
  logger.info(`[SSE] Client connected for progress monitoring`, { jobId });

  return streamSSE(c, async (stream) => {
    const heartbeat = setInterval(async () => {
      try {
        await stream.writeSSE({
          data: ':keep-alive',
          event: 'ping',
          id: String(Date.now()),
        });
      } catch {
        clearInterval(heartbeat);
      }
    }, 15000);

    const onUpdate = (data: any) => {
      stream.writeSSE({
        data: JSON.stringify(data),
        event: 'message',
        id: String(Date.now()),
      }).catch(() => {
        clearInterval(heartbeat);
      });
    };

    stream.onAbort(() => {
      progressService.off(jobId, onUpdate);
      clearInterval(heartbeat);
      logger.info(`[SSE] Client disconnected (Abort)`, { jobId });
    });

    // Listen for updates from ProgressService
    progressService.on(`progress:${jobId}`, onUpdate);

    // Send initial state if available
    const initial = progressService.getJob(jobId);
    if (initial) {
      onUpdate(initial);
    }

    // Keep-alive and cleanup
    while (true) {
      await stream.sleep(15000); // 15s heartbeat
      const job = progressService.getJob(jobId);
      
      // If job is gone from memory or reached 100%, we can eventually close, 
      // but let's wait a bit for the final completion message to propagate.
      if (!job) break;
      
      await stream.write(': heartbeat\n\n');
    }

    progressService.off(`progress:${jobId}`, onUpdate);
    logger.info(`[SSE] Client disconnected`, { jobId });
  });
});

// ── POST /api/tools/refactor_abap ──────────────────────────────
// Returns JSON with summary + ABAP code (code is a string within JSON)
app.post('/api/tools/refactor_abap', async (c) => {
  try {
    const body = await c.req.json();
    const { files, params } = body as {
      files?: { name: string; content: string }[];
      params: Record<string, string>;
    };

    // Identify the main program (has REPORT/PROGRAM statement) vs includes
    const mainFile = files?.find(f => /^\s*(?:REPORT|PROGRAM)\s+/mi.test(f.content));
    const programName = params.program_name
      || mainFile?.name?.replace(/\.(txt|abap|prog|inc|asx)$/i, '').toUpperCase()
      || files?.[0]?.name?.replace(/\.(txt|abap|prog|inc|asx)$/i, '').toUpperCase()
      || 'ZPROG_REFACTOR';

    logger.info('[HTTP] refactor_abap — Received files', {
      count: files?.length ?? 0,
      names: files?.map(f => f.name),
      mainFile: mainFile?.name ?? 'not detected',
      programName,
      provider: params.provider || 'gemini',
    });

    const jobId = params?.jobId || body?.jobId;

    // Trigger refactoring in the background without awaiting it
    const runRefactoring = async () => {
      try {
        await refactorAbap({
          sap_connection_id: params.sap_connection_id || undefined,
          program_name: programName,
          target_version: (params.target_version as any) || 'S4HANA_2023',
          refactoring_scope: (params.refactoring_scope as any) || 'FULL',
          provider: (params.provider as any) || 'gemini',
          // Pass ALL files — resolveIncludes handles the linking
          files: files && files.length > 0 ? files : undefined,
          include_tests: true,
          preserve_comments: true,
          jobId: jobId,
        });
      } catch (err) {
        logger.error('[Background Job] refactor_abap FAILED', { jobId, error: String(err) });
        if (jobId) {
          progressService.complete(jobId, { status: 'ERROR', message: String(err) }, 'Falha no processamento');
        }
      }
    };

    // Fire and forget
    runRefactoring();

    // Return immediately to avoid HTTP timeout
    return c.json({ 
      status: 'STARTED', 
      jobId, 
      message: 'Processamento de refatoração iniciado em segundo plano.' 
    });
  } catch (err) {
    logger.error('[HTTP] refactor_abap request failed', { error: String(err) });
    return c.json({ status: 'ERROR', message: String(err) }, 500);
  }
});

// ── GET /api/tools/refactor_abap/download?id=<op_id> ───────────
// Alternative: direct ABAP text download endpoint (future use)
app.get('/api/tools/download/:filename', async (c) => {
  return c.json({ status: 'ERROR', message: 'Use POST refactor_abap and download from UI.' }, 400);
});

// ── POST /api/tools/debug_abap_program ─────────────────────────
app.post('/api/tools/debug_abap_program', async (c) => {
  try {
    const body = await c.req.json();
    const { files, params } = body as {
      files?: { name: string; content: string }[];
      params: Record<string, string>;
    };

    // If SAP connection is provided, use the real SAP connector
    if (params?.sap_connection_id && params?.program_name) {
      const { debugAbapProgram } = await import('./tools/debug-abap.js');

      const result = await debugAbapProgram({
        sap_connection_id: params.sap_connection_id,
        program_name: params.program_name,
        analysis_type: (params.analysis_type as 'FULL' | 'PERFORMANCE' | 'SECURITY' | 'LOGIC') || 'FULL',
        include_recommendations: params.include_recommendations !== 'false',
      });

      if (result.status === 'SUCCESS') {
        const wordBuffer = await generateDebugWordDocument(result as Record<string, unknown>, params.program_name);
        return c.json({ ...result, word_document: wordBuffer.toString('base64') });
      }
      return c.json(result);
    }

    // If files are provided, use AI analysis (existing behavior)
    if (!files?.length) {
      return c.json({ status: 'ERROR', message: 'No files provided and no SAP connection specified' }, 400);
    }

    const codeBlocks = files
      .map((f) => `*=== ${f.name} ===\n${f.content}`)
      .join('\n\n');

    logger.info('[HTTP] debug_abap_program', { files: files.map((f) => f.name) });

    const systemPrompt = `Você é um especialista sênior em depuração de código SAP ABAP com mais de 15 anos de experiência.
Analise o código ABAP fornecido para: análise do tipo ${params.analysis_type ?? 'FULL'}.
Procure por: bugs, problemas de performance, vulnerabilidades de segurança, más práticas, SELECTs dentro de LOOP (N+1), falta de tratamento de exceções, sintaxe obsoleta.

IMPORTANTE: Todos os textos descritivos devem ser escritos em PORTUGUÊS DO BRASIL. Apenas mantenha em inglês: nomes técnicos SAP, trechos de código ABAP e os valores de enumeração do JSON.

Retorne APENAS JSON válido (sem markdown):
{
  "debug_summary": {
    "files_analyzed": <number>,
    "total_lines": <number>,
    "critical_issues": <number>,
    "warnings": <number>,
    "analysis_type": "<tipo>"
  },
  "issues": [
    {
      "severity": "CRITICAL|HIGH|MEDIUM|LOW",
      "category": "PERFORMANCE|SECURITY|LOGIC|SYNTAX|DEPRECATED",
      "description": "<descrição em português>",
      "line_reference": "<número da linha ou nome da função>",
      "fix_suggestion": "<sugestão de correção em português com código ABAP quando aplicável>"
    }
  ],
  "performance_issues": ["<descrição em português>"],
  "security_issues": ["<descrição em português>"],
  "recommendations": ["<recomendação em português>"],
  "estimated_fix_time_hours": <number>
}`;

    const userMessage = `Analise o seguinte código ABAP:\n\n${codeBlocks}`;
    const provider = (params?.provider as 'gemini' | 'anthropic') || 'gemini';
    const rawResponse = await callLlm({ systemPrompt, userMessage, maxTokens: 8192, jsonMode: true, provider });

    let parsed: Record<string, any>;
    try {
      const jsonMatch = rawResponse.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').match(/\{[\s\S]*\}/);
      parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : { analysis: rawResponse };
    } catch {
      parsed = { analysis: rawResponse };
    }

    // NEW: Generate Word document for AI analysis results too
    try {
      const wordBuffer = await generateDebugWordDocument(parsed, files[0]?.name || 'UPLOAD') as Buffer;
      parsed.word_document = wordBuffer.toString('base64');
    } catch (docErr) {
      logger.warn('[HTTP] Failed to generate Word for AI debug', { error: String(docErr) });
    }

    return c.json({ status: 'SUCCESS', tool: 'debug_abap_program', files_processed: files.map((f) => f.name), ...parsed });
  } catch (err) {
    logger.error('[HTTP] debug_abap_program failed', { error: String(err) });
    return c.json({ status: 'ERROR', message: String(err) }, 500);
  }
});

// ── POST /api/tools/generate_fiori_app ─────────────────────────
app.post('/api/tools/generate_fiori_app', async (c) => {
  try {
    const body = await c.req.json();
    const { files, params } = body as {
      files?: { name: string; content: string }[];
      params: Record<string, string>;
    };

    const appName        = params.app_name        || 'Z_FIORI_APP';
    const appType        = params.app_type         || 'ELEMENTS';
    const odataService   = params.odata_service    || '';
    const features       = params.features         || 'READ_ONLY';
    const appDescription = params.app_description?.trim() || '';

    if (!appName || (!appDescription && !files?.length)) {
      return c.json({ status: 'ERROR', message: 'Informe o nome da aplicação e pelo menos uma descrição ou especificação anexada.' }, 400);
    }

    // Build spec context from attached files (EF, wireframe, etc.)
    const specContext = files?.length
      ? files.map((f) => `=== ARQUIVO ANEXADO: ${f.name} ===\n${f.content}`).join('\n\n')
      : '';

    logger.info('[HTTP] generate_fiori_app', { appName, appType, hasDesc: !!appDescription, hasFiles: !!files?.length });

    const systemPrompt = `Você é um arquiteto sênior SAP Fiori e UI5 com mais de 15 anos de experiência.
Sua tarefa é gerar uma aplicação SAP Fiori completa, funcional e pronta para deploy com base nas informações fornecidas.

TIPO DE APLICAÇÃO: ${appType === 'ELEMENTS' ? 'SAP Fiori Elements (annotations-driven, baseado em OData V4)' : 'SAP Fiori Freestyle (UI5 MVC, controle total do layout)'}
FUNCIONALIDADES: ${features}
SERVIÇO ODATA/CDS: ${odataService || 'a definir pelo desenvolvedor'}

REGRAS OBRIGATÓRIAS:
- Gere código completo e funcional — sem placeholders, sem "// TODO", sem truncamentos
- O manifest.json deve ter todas as configurações de roteamento, componentes e data sources
- O controller deve conter todos os handlers de eventos mencionados na view
- Inclua anotações OData (@UI.lineItem, @UI.selectionField, etc.) se for Fiori Elements
- Todo texto de interface (labels, títulos, botões) em PORTUGUÊS DO BRASIL
- Inclua tratamento de erros em todas as chamadas OData

Retorne APENAS JSON válido (sem markdown):
{
  "app_summary": {
    "app_name": "<nome técnico>",
    "app_title": "<título em português>",
    "app_type": "${appType}",
    "odata_service": "<serviço>",
    "screens_generated": ["<tela 1>", "<tela 2>"],
    "features_implemented": ["<feature 1>"]
  },
  "generated_files": [
    { "filename": "webapp/manifest.json",       "language": "json",       "content": "<conteúdo completo>" },
    { "filename": "webapp/Component.js",         "language": "javascript", "content": "<conteúdo completo>" },
    { "filename": "webapp/controller/App.controller.js", "language": "javascript", "content": "<conteúdo completo>" },
    { "filename": "webapp/view/App.view.xml",    "language": "xml",        "content": "<conteúdo completo>" },
    { "filename": "webapp/i18n/i18n.properties", "language": "properties", "content": "<conteúdo completo>" },
    { "filename": "webapp/css/style.css",        "language": "css",        "content": "<conteúdo completo>" }
  ],
  "deployment_guide": {
    "prerequisites": ["<pré-requisito 1>"],
    "steps": ["<passo 1>", "<passo 2>"],
    "bsp_application": "<nome sugerido para BSP>",
    "fiori_launchpad_config": "<configuração do tile>"
  }
}`;

    const userMessage = `Gere a aplicação Fiori "${appName}".\n\n${
      appDescription ? `DESCRIÇÃO E REQUISITOS:\n${appDescription}\n\n` : ''
    }${specContext ? `ESPECIFICAÇÃO FUNCIONAL ANEXADA:\n${specContext}` : ''}`;

    const maxTokens = Math.min(32768, Math.max(16384, (appDescription.length + specContext.length) * 2 + 8000));
    const provider = (params?.provider as 'gemini' | 'anthropic') || 'gemini';
    const rawResponse = await callLlm({ systemPrompt, userMessage, maxTokens, jsonMode: true, provider });

    let parsed: Record<string, unknown>;
    try {
      const cleaned = rawResponse.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/i, '').trim();
      const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new Error('No JSON found');
      parsed = JSON.parse(jsonMatch[0]);
    } catch (parseErr) {
      logger.warn('[HTTP] generate_fiori_app JSON parse failed', { error: String(parseErr) });
      parsed = { raw_output: rawResponse };
    }

    logger.info('[HTTP] generate_fiori_app DONE', { appName });
    return c.json({
      status: 'SUCCESS',
      tool: 'generate_fiori_app',
      app_name: appName,
      app_type: appType,
      ...parsed,
    });
  } catch (err) {
    logger.error('[HTTP] generate_fiori_app failed', { error: String(err) });
    return c.json({ status: 'ERROR', message: String(err) }, 500);
  }
});

// ── POST /api/tools/generate_functional_spec ───────────────────
app.post('/api/tools/generate_functional_spec', async (c) => {
  try {
    const body = await c.req.json();
    const { params, files } = body;
    
    // Merge uploaded files with params for the tool
    const input = {
      ...params,
      files: files || []
    };

    const result = await generateFunctionalSpec(input);
    return c.json(result);
  } catch (err) {
    logger.error('[HTTP] generate_functional_spec failed', { error: String(err) });
    return c.json({ status: 'ERROR', message: String(err) }, 500);
  }
});

// ── Generate Migration Specification ────────────────────────────
// ── POST /api/tools/generate_migration_spec ────────────────────
app.post('/api/tools/generate_migration_spec', async (c) => {
  try {
    const body = await c.req.json();
    const { params } = body;
    
    // Use the specialized tool we imported
    const result = await generateMigrationSpec(params);
    
    return c.json(result);
  } catch (err) {
    logger.error('[HTTP] generate_migration_spec failed', { error: String(err) });
    return c.json({ status: 'ERROR', message: String(err) }, 500);
  }
});

// ── Generate Debug Word Document ────────────────────────────────
async function generateDebugWordDocument(
  data: Record<string, any>,
  programName: string
): Promise<Buffer> {
  // Normalize data between SAP Connector (issues_found) and AI (issues)
  const issuesRaw = (data.issues_found ?? data.issues ?? []) as any[];
  const recommendations = (data.recommendations ?? []) as any[];
  const programInfo = (data.program_info ?? data.debug_summary ?? {}) as any;

  const options: DocBuilderOptions = {
    metadata: {
      title: 'Relatório de Análise Técnica ABAP',
      version: '1.0',
      date: new Date().toLocaleString('pt-BR')
    },
    sections: [
      {
        title: 'Sumário Executivo',
        content: [
          { title: 'Programa/Objeto', description: programName },
          { title: 'Tipo de Análise', description: String(data.analysis_type || programInfo?.analysis_type || 'FULL') },
          { title: 'Total de Linhas', description: String(programInfo?.lines || programInfo?.total_lines || '--') },
          { title: 'Complexidade', description: String(programInfo?.complexity || '--') },
          { title: 'Status Geral', description: issuesRaw.length > 0 ? `${issuesRaw.length} problemas detectados` : 'Nenhum problema crítico detectado' }
        ]
      }
    ]
  };

  if (issuesRaw.length > 0) {
    options.sections.push({
      title: 'Problemas Encontrados',
      content: issuesRaw.map(iss => ({
        title: `[${iss.severity || 'MEDIUM'}] ${iss.type || iss.category || 'Issue'}`,
        description: `Localização: ${iss.location?.line || iss.line_reference || 'Global'}\n\nDescrição: ${iss.description || iss.problem || ''}`,
        fix_suggestion: iss.fix || iss.fix_suggestion || ''
      }))
    });
  }

  if (recommendations.length > 0) {
    options.sections.push({
      title: 'Recomendações e Melhorias',
      content: recommendations.map(rec => ({
        title: `[${rec.priority}] ${rec.title}`,
        description: `Benefício: ${rec.expected_benefit}\nEsforço: ${rec.effort_hours}h`
      }))
    });
  }

  if (data.flow_diagram?.description) {
    options.sections.push({
      title: 'Fluxo e Arquitetura',
      content: [
        { description: data.flow_diagram.description },
        { title: 'Diagrama Mermaid', code: data.flow_diagram.mermaid }
      ].filter(i => i.description || i.code)
    });
  }

  return createStandardDoc(options);
}

// ── Start ───────────────────────────────────────────────────────
const PORT = Number(process.env.PORT ?? 3001);


serve({ fetch: app.fetch, port: PORT }, () => {
  logger.info(`🚀 dAIDesenv HTTP API v2 running on http://localhost:${PORT}`);
  logger.info(`🤖 Gemini API: ${process.env.GEMINI_API_KEY ? '✅ Configured' : '❌ Missing GEMINI_API_KEY'}`);
  logger.info(`📡 SAP RFC Mode: ${process.env.SAP_RFC_ENABLED === 'true' ? 'REAL' : 'MOCK'}`);
});
