import { z } from 'zod';
import { callLlm } from '../services/llm-service.js';
import { logger } from '../lib/logger.js';
import { createStandardDoc, DocBuilderOptions } from '../utils/doc-utils.js';

export const generateFunctionalSpecSchema = z.object({
  input_type: z.enum(['TEXT', 'AUDIO_URL', 'DOCUMENT_URL']).optional().default('TEXT'),
  input_content: z.string().optional(),
  files: z.array(z.object({ name: z.string(), content: z.string() })).optional(),
  project_context: z.string().max(500).optional(),
  include_sections: z
    .array(z.enum(['OVERVIEW', 'BUSINESS_PROCESS', 'REQUIREMENTS', 'USE_CASES', 'ACCEPTANCE_CRITERIA', 'RISKS']))
    .optional()
    .default(['OVERVIEW', 'BUSINESS_PROCESS', 'REQUIREMENTS', 'USE_CASES', 'ACCEPTANCE_CRITERIA']),
});

export type GenerateFunctionalSpecInput = z.infer<typeof generateFunctionalSpecSchema>;

/**
 * Generates a full Functional Specification (EF/ET)
 */
export async function generateFunctionalSpec(input: GenerateFunctionalSpecInput) {
  const startTime = Date.now();
  
  // Build business context from files if they exist
  const filesContext = input.files?.length 
    ? `SOURCE CODE ANALYSIS:\n${input.files.map(f => `FILE: ${f.name}\n${f.content}`).join('\n\n')}`
    : '';

  logger.info('[generate_functional_spec] Starting', { hasFiles: !!input.files?.length, hasText: !!input.input_content });

  const systemPrompt = `You are a senior SAP functional analyst. Create a comprehensive functional specification document (EF/ET).
  
MANDATORY RULES:
1. All descriptive texts MUST be in PORTUGUESE (BRAZIL).
2. If source code is provided, analyze it to extract technical requirements, logic, and business rules.
3. Generate the COMPLETE JSON structure - never truncate.
4. Business process steps must include detailed descriptions.
5. Reuse existing SAP logic if code is provided (mentioning tables like ACDOCA, MARA, etc., as per S/4HANA standards).
6. SPECIAL FASHION RULE: If legacy AFS fields (J_3A*) or namespaces (/AFS/) are found in the source code, you MUST create a section called "Mapeamento AFS para S/4HANA Fashion" with a table containing: legacy field, S/4HANA equivalent (SGT_SCAT, FSH_*), and migration complexity.

JSON Structure (plain JSON only):
{
  "title": "Complete project title",
  "version": "1.0",
  "overview": { "description": "Full description", "business_value": "Business value" },
  "business_process": { "description": "Process description", "steps": [{ "step": 1, "description": "Step desc", "actor": "Role", "system": "SAP Module" }] },
  "afs_mapping": [ { "legacy_field": "string", "s4_equivalent": "string", "note": "string" } ],
  "requirements": [{ "id": "REQ-001", "type": "FUNCTIONAL|TECHNICAL", "description": "Description", "priority": "HIGH" }],
  "use_cases": [{ "id": "UC-001", "name": "Name", "actor": "Role", "precondition": "Preconditions", "main_flow": ["Step 1"], "postcondition": "Expected" }],
  "acceptance_criteria": [{ "criteria": "Condition", "test_method": "How to verify" }],
  "risks": [{ "risk": "Description", "probability": "LOW|MED|HIGH", "impact": "LOW|MED|HIGH", "mitigation": "Strategy" }]
}`;

  const userMessage = `Generate the specification based on:\n\nUSER DESCRIPTION: ${input.input_content || 'Not provided'}\n\n${filesContext}`;

  const rawResponse = await callLlm({
    systemPrompt,
    userMessage,
    maxTokens: 16384,
    jsonMode: true,
  });

  let specification: any = {};
  try {
    const jsonMatch = rawResponse.match(/\{[\s\S]*\}/);
    specification = jsonMatch ? JSON.parse(jsonMatch[0]) : { raw: rawResponse };
  } catch {
    specification = { raw: rawResponse };
  }

  const docBuffer = await generateWordDocument(specification);

  return {
    status: 'SUCCESS',
    operation_id: crypto.randomUUID(),
    specification,
    word_document: docBuffer.toString('base64'),
    execution_time_ms: Date.now() - startTime,
  };
}

/**
 * Generates a Technical Migration Guide after refactoring
 */
export async function generateMigrationSpec(input: any) {
  const startTime = Date.now();
  logger.info('[generate_migration_spec] Generating universal modular guide (Refactored)');

  // 1. Unified Specialist Detection
  const { detectSAPModule, getModuleContext } = await import('../utils/sap-specialist.js');
  const selectedModule = detectSAPModule(input.original_code || '');
  const selectedModuleName = selectedModule.id;
  const personaName = selectedModule.persona;

  const systemPrompt = `You are the ${personaName} and Lead Developer. Your goal is to produce a Technical Migration Guide for the MODULE: ${selectedModuleName}.
  
MANDATORY ARCHITECT RULES:
1. Language: PORTUGUESE (BRAZIL).
2. ROLE: You are the specialist for ${selectedModuleName}. Propose the solution based EXCLUSIVELY on S/4HANA Best Practices for this domain.
3. CODE-FIRST: Every manual action MUST include a "PROPOSTA DE CÓDIGO" block using modern ABAP (7.5+) syntax.
4. GUARDRAILS: Strictly follow the ABAP Guardrails (host variables @, commas, inline declarations, classes OO).
5. MODULE ISOLATION: Only include rules and mappings relevant to ${selectedModuleName}. IGNORE other modules.

JSON Structure:
{
  "title": "Technical Migration Guide - [Program Name]",
  "specialist": "${personaName}",
  "module": "${selectedModuleName}",
  "executive_summary": "High-level architectural goal for ${selectedModuleName} in S/4HANA...",
  "automated_changes": ["Modernize syntax", "Class OO refactoring"],
  "manual_actions": [
    {
      "title": "Mapping De/Para for ${selectedModuleName}",
      "description": "Why this is critical for the ${selectedModuleName} domain...",
      "code_proposal": "SELECT ... FROM ... INTO @DATA(...) ..."
    }
  ],
  "testing_plan": ["Domain-specific test cases for ${selectedModuleName}"]
}`;

  const userMessage = `MANUAL_GUIDE_TABLE (Findings): ${JSON.stringify(input.migration_guide || {})}\n\n` +
                      `Original Code Summary: ${input.original_code?.substring(0, 3000)}...\n\n` +
                      `Refactored Code: ${input.refactored_code?.substring(0, 5000)}...\n\n` +
                      `Known Errors/Warnings: ${JSON.stringify(input.unresolved_errors)}`;

  let simplificationList = '';
  let abapGuardrails = '';
  try {
    const fs = await import('fs/promises');
    const path = await import('path');
    const guardrailsPath = path.join(process.cwd(), 'Biblioteca de Guardrails ABAP.md');
    
    // 2. Load context via shared utility
    simplificationList = await getModuleContext(selectedModuleName);
    abapGuardrails = await fs.readFile(guardrailsPath, 'utf-8');
  } catch (err) {
    logger.warn('[generate_migration_spec] Could not read reference files', { error: String(err) });
  }

  const rawResponse = await callLlm({
    systemPrompt: `${systemPrompt}\n\n--- ABAP GUARDRAILS ---\n${abapGuardrails}\n\n--- TARGET MODULE CONTEXT (${selectedModuleName}) ---\n${simplificationList}`,
    userMessage,
    maxTokens: 16384,
    jsonMode: true,
    provider: input.provider || 'gemini'
  });

  let specification: any = {};
  try {
    const jsonMatch = rawResponse.match(/\{[\s\S]*\}/);
    specification = jsonMatch ? JSON.parse(jsonMatch[0]) : { raw: rawResponse };
  } catch {
    specification = { raw: rawResponse };
  }

  const docBuffer = await generateFunctionalSpecWord(specification);

  return {
    status: 'SUCCESS',
    specification,
    word_document: docBuffer.toString('base64'),
    execution_time_ms: Date.now() - startTime,
  };
}

/**
 * Maps the AI JSON to a standard document structure
 */
async function generateFunctionalSpecWord(spec: any): Promise<Buffer> {
  const options: DocBuilderOptions = {
    metadata: {
      title: spec.title || 'Especificação Funcional / Técnica',
      version: spec.version || '1.0',
    },
    sections: []
  };

  if (spec.overview) {
    options.sections.push({
      title: 'Visão Geral e Valor de Negócio',
      content: [
        { title: 'Descrição', description: spec.overview.description },
        { title: 'Valor para o Negócio', description: spec.overview.business_value }
      ]
    });
  }

  if (spec.business_process) {
    options.sections.push({
      title: 'Processo de Negócio',
      content: [
        { description: spec.business_process.description },
        ...(spec.business_process.steps || [])
      ]
    });
  }

  if (spec.afs_mapping && spec.afs_mapping.length > 0) {
    options.sections.push({
      title: 'Mapeamento AFS para S/4HANA Fashion',
      content: spec.afs_mapping.map((m: any) => ({
        title: `Campo: ${m.legacy_field} -> ${m.s4_equivalent}`,
        description: m.note
      }))
    });
  }
  
  if (spec.requirements) {
    options.sections.push({
      title: 'Requisitos Técnicos e Funcionais',
      content: spec.requirements.map((r: any) => `[${r.id}] (${r.type}) ${r.description} - Prioridade: ${r.priority}`)
    });
  }

  if (spec.use_cases) {
    options.sections.push({
      title: 'Casos de Uso',
      content: spec.use_cases.map((uc: any) => ({
        title: `${uc.id}: ${uc.name}`,
        description: `Ator: ${uc.actor}\nPré-condição: ${uc.precondition}\nFluxo Principal: ${Array.isArray(uc.main_flow) ? uc.main_flow.join(' -> ') : uc.main_flow}\nPós-condição: ${uc.postcondition}`
      }))
    });
  }

  if (spec.acceptance_criteria) {
    options.sections.push({
      title: 'Critérios de Aceitação',
      content: spec.acceptance_criteria.map((ac: any) => `Critério: ${ac.criteria} | Método de Teste: ${ac.test_method}`)
    });
  }

  if (spec.risks) {
    options.sections.push({
      title: 'Riscos e Mitigação',
      content: spec.risks.map((r: any) => `Risco: ${r.risk} (Probabilidade: ${r.probability}, Impacto: ${r.impact}) - Mitigação: ${r.mitigation}`)
    });
  }

  // Handle migration spec if called from there
  if (spec.executive_summary) {
    options.sections.push({ title: 'Resumo Executivo', content: spec.executive_summary });
  }
  if (spec.manual_actions) {
    options.sections.push({ title: 'Ações Manuais Necessárias', content: spec.manual_actions });
  }

  return createStandardDoc(options);
}


