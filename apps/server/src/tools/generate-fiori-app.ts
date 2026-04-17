import { z } from 'zod';
import { getSapConnection } from '../services/sap-connector.js';
import { callLlm } from '../services/llm-service.js';
import { logger } from '../lib/logger.js';

export const generateFioriAppSchema = z.object({
  sap_connection_id: z.string().uuid(),
  app_name: z.string().min(3).max(100),
  app_type: z.enum(['ELEMENTS', 'FREESTYLE']),
  data_source: z.object({
    type: z.enum(['ODATA', 'RFC', 'CDS']),
    service_name: z.string(),
    rfc_function: z.string().optional(),
  }),
  features: z
    .array(z.enum(['CREATE', 'READ', 'UPDATE', 'DELETE', 'EXPORT', 'PRINT', 'SEARCH']))
    .optional()
    .default(['READ', 'SEARCH']),
  ui_framework: z.enum(['UI5', 'REACT', 'ANGULAR']).optional().default('UI5'),
  include_authentication: z.boolean().optional().default(true),
  include_responsive: z.boolean().optional().default(true),
});

export type GenerateFioriAppInput = z.infer<typeof generateFioriAppSchema>;

export async function generateFioriApp(input: GenerateFioriAppInput) {
  const startTime = Date.now();
  logger.info('[generate_fiori_app] Starting', { app: input.app_name, type: input.app_type });

  const connector = await getSapConnection(input.sap_connection_id);
  if (!connector) {
    return {
      status: 'FAILED',
      error_code: 'CONNECTION_NOT_FOUND',
      error_message: `SAP connection ${input.sap_connection_id} not found`,
    };
  }

  const systemPrompt = `You are an expert SAP Fiori developer. Generate a complete, production-ready Fiori ${input.app_type} application.

Requirements:
- Framework: ${input.ui_framework}
- App Type: ${input.app_type} (${input.app_type === 'ELEMENTS' ? 'use SAP Fiori Elements templates' : 'custom Freestyle UI5 app'})
- Data Source: ${input.data_source.type} — ${input.data_source.service_name}
- Features: ${input.features.join(', ')}
- Authentication: ${input.include_authentication ? 'Include SAML2/Basic auth' : 'No auth'}
- Responsive: ${input.include_responsive ? 'Full responsive design' : 'Desktop only'}

Return JSON with:
{
  "generated_files": {
    "manifest": { "filename": "manifest.json", "content": "..." },
    "controller": { "filename": "AppName.controller.js", "content": "..." },
    "view": { "filename": "AppName.view.xml", "content": "..." },
    "model": { "filename": "models/models.js", "content": "..." },
    "styles": { "filename": "css/style.css", "content": "..." }
  },
  "odata_integration": {
    "service_url": "...",
    "authentication": "...",
    "entities": [...]
  },
  "deployment_instructions": {
    "step_1": "...",
    "step_2": "...",
    "step_3": "..."
  }
}`;

  const rawResponse = await callLlm({
    systemPrompt,
    userMessage: `Generate a Fiori app named "${input.app_name}" connecting to ${input.data_source.service_name}`,
    maxTokens: 8192,
  });

  let parsed: Record<string, unknown> = {};
  try {
    const jsonMatch = rawResponse.match(/\{[\s\S]*\}/s);
    parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : { raw: rawResponse };
  } catch {
    parsed = { raw: rawResponse };
  }

  const executionTime = Date.now() - startTime;

  return {
    status: 'SUCCESS',
    operation_id: crypto.randomUUID(),
    app_name: input.app_name,
    app_type: input.app_type,
    execution_time_ms: executionTime,
    ...parsed,
  };
}
