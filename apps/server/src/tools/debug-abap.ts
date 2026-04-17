import { z } from 'zod';
import { getSapConnection } from '../services/sap-connector.js';
import { callLlm } from '../services/llm-service.js';
import { logger } from '../lib/logger.js';

export const debugAbapSchema = z.object({
  sap_connection_id: z.string().uuid(),
  program_name: z.string().regex(/^[A-Z][A-Z0-9_]*$/),
  analysis_type: z.enum(['FULL', 'PERFORMANCE', 'SECURITY', 'LOGIC']).optional().default('FULL'),
  include_recommendations: z.boolean().optional().default(true),
});

export type DebugAbapInput = z.infer<typeof debugAbapSchema>;

export async function debugAbapProgram(input: DebugAbapInput) {
  const startTime = Date.now();
  logger.info('[debug_abap_program] Starting', { program: input.program_name });

  const connector = await getSapConnection(input.sap_connection_id);
  if (!connector) {
    return {
      status: 'FAILED',
      error_code: 'CONNECTION_NOT_FOUND',
      error_message: `SAP connection ${input.sap_connection_id} not found`,
    };
  }

  const { code: sourceCode, isMock } = await connector.readAbapProgram(input.program_name);

  const analysisTypeGuide: Record<string, string> = {
    FULL: 'Analyze ALL aspects: logic errors, performance issues, security vulnerabilities, code quality',
    PERFORMANCE: 'Focus on: N+1 queries, SELECT inside LOOP, missing indexes, blocking FM calls, missing parallel processing',
    SECURITY: 'Focus on: SQL injection via concatenation, missing authority checks, hardcoded passwords, dangerous FM usage',
    LOGIC: 'Focus on: incorrect conditions, off-by-one errors, wrong data type handling, missing edge cases',
  };

  const systemPrompt = `Você é um especialista em revisão e depuração de código SAP ABAP com mais de 15 anos de experiência.
${analysisTypeGuide[input.analysis_type]}

IMPORTANTE: Todos os textos descritivos devem ser escritos em PORTUGUÊS DO BRASIL. Apenas mantenha em inglês: nomes técnicos SAP (tabelas, function modules, classes), trechos de código ABAP, e os valores de enumeração do JSON (REPORT, CLASS, FM, LOW, MEDIUM, HIGH, CRITICAL, LOGIC_ERROR, PERFORMANCE, SECURITY, CODE_QUALITY).

Analise o código ABAP fornecido e retorne um JSON com a seguinte estrutura:
{
  "program_info": { "type": "REPORT|CLASS|FM", "lines": N, "complexity": "LOW|MEDIUM|HIGH|CRITICAL" },
  "issues_found": [
    {
      "id": "BUG_001",
      "severity": "CRITICAL|HIGH|MEDIUM|LOW",
      "type": "LOGIC_ERROR|PERFORMANCE|SECURITY|CODE_QUALITY",
      "description": "<descrição do problema em português>",
      "location": { "line": N, "code": "<trecho do código>" },
      "problem": "<explicação detalhada do problema em português>",
      "fix": "<correção recomendada em português, com exemplos de código ABAP quando aplicável>",
      "estimated_improvement": "<melhoria esperada em português>"
    }
  ],
  "flow_diagram": { "description": "<descrição do fluxo em português>", "mermaid": "graph TD..." },
  "recommendations": [{ "priority": "HIGH|MEDIUM|LOW", "title": "<título em português>", "effort_hours": N, "expected_benefit": "<benefício em português>" }]
}`;

  const rawResponse = await callLlm({
    systemPrompt,
    userMessage: `Debug this ABAP program (${input.program_name}) - Analysis: ${input.analysis_type}:\n\n\`\`\`abap\n${sourceCode}\n\`\`\``,
    maxTokens: 8192,
  });

  let parsed: Record<string, unknown> = {};
  try {
    const jsonMatch = rawResponse.match(/\{[\s\S]*\}/);
    parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : {};
  } catch {
    parsed = { raw_analysis: rawResponse };
  }

  const executionTime = Date.now() - startTime;

  return {
    status: 'SUCCESS',
    operation_id: crypto.randomUUID(),
    program_name: input.program_name,
    analysis_type: input.analysis_type,
    execution_time_ms: executionTime,
    ...(isMock && { sap_warning: 'DADOS MOCK — RFC não conectado. O código analisado NÃO é o programa real do SAP. Use "Importar Arquivo" para analisar o código correto.' }),
    ...parsed,
  };
}
