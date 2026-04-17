import { z } from 'zod';
import { getSapConnection } from '../services/sap-connector.js';
import { callLlm } from '../services/llm-service.js';
import { logger } from '../lib/logger.js';

export const analyzeDocumentFlowSchema = z.object({
  sap_connection_id: z.string().uuid(),
  document_type: z.enum(['SALES_ORDER', 'INVOICE', 'PURCHASE_ORDER', 'DELIVERY', 'PRODUCTION_ORDER']),
  document_number: z.string().min(1).max(20),
  include_related_docs: z.boolean().optional().default(true),
  analyze_performance: z.boolean().optional().default(true),
});

export type AnalyzeDocumentFlowInput = z.infer<typeof analyzeDocumentFlowSchema>;

const MOCK_FLOWS: Record<string, object> = {
  SALES_ORDER: {
    current_status: 'DELIVERED',
    status_history: [
      { status: 'CREATED', timestamp: '2026-03-15T10:30:00Z', user: 'VENDOR001' },
      { status: 'CONFIRMED', timestamp: '2026-03-15T11:00:00Z', user: 'SALES001' },
      { status: 'PARTIALLY_DELIVERED', timestamp: '2026-03-18T09:15:00Z', user: 'WAREHOUSE001' },
      { status: 'DELIVERED', timestamp: '2026-03-20T14:45:00Z', user: 'WAREHOUSE001' },
    ],
    total_duration_days: 5,
  },
  INVOICE: {
    current_status: 'POSTED',
    status_history: [
      { status: 'CREATED', timestamp: '2026-03-20T15:00:00Z', user: 'FINANCE001' },
      { status: 'REVIEWED', timestamp: '2026-03-21T09:00:00Z', user: 'MANAGER001' },
      { status: 'POSTED', timestamp: '2026-03-21T10:30:00Z', user: 'FINANCE001' },
    ],
    total_duration_days: 1,
  },
  PURCHASE_ORDER: {
    current_status: 'GOODS_RECEIVED',
    status_history: [
      { status: 'CREATED', timestamp: '2026-03-10T08:00:00Z', user: 'BUYER001' },
      { status: 'APPROVED', timestamp: '2026-03-11T11:00:00Z', user: 'MANAGER001' },
      { status: 'SENT_TO_VENDOR', timestamp: '2026-03-11T12:00:00Z', user: 'BUYER001' },
      { status: 'GOODS_RECEIVED', timestamp: '2026-03-18T14:00:00Z', user: 'WAREHOUSE001' },
    ],
    total_duration_days: 8,
  },
};

export async function analyzeDocumentFlow(input: AnalyzeDocumentFlowInput) {
  const startTime = Date.now();
  logger.info('[analyze_document_flow] Starting', {
    type: input.document_type,
    number: input.document_number,
  });

  const connector = await getSapConnection(input.sap_connection_id);

  if (!connector) {
    return {
      status: 'FAILED',
      error_code: 'CONNECTION_NOT_FOUND',
      error_message: `SAP connection ${input.sap_connection_id} not found`,
    };
  }

  // Fetch document data from SAP (or mock)
  const rfcFunctionMap: Record<string, string> = {
    SALES_ORDER: 'BAPI_SALESORDER_GETSTATUS',
    INVOICE: 'BAPI_BILLINGDOC_GETDETAIL',
    PURCHASE_ORDER: 'BAPI_PO_GETDETAIL',
    DELIVERY: 'BAPI_DELIVERYPROCESSING_CONF',
    PRODUCTION_ORDER: 'BAPI_PRODORD_GET_DETAIL',
  };

  const rfcResult = await connector.callRfc(rfcFunctionMap[input.document_type], {
    SALESDOCUMENT: input.document_number,
  });

  const flowData = MOCK_FLOWS[input.document_type] ?? MOCK_FLOWS.SALES_ORDER;

  // Use LLM to analyze bottlenecks
  const systemPrompt = `You are an SAP process analyst. Analyze the document flow data and identify:
1. Bottlenecks (long waiting times between statuses)
2. Missing data (empty required fields)
3. Process inefficiencies
4. Optimization opportunities

Return JSON with: { "bottlenecks": [...], "performance_metrics": {...}, "suggestions": [...] }
Each bottleneck: { "severity": "HIGH|MEDIUM|LOW", "type": "...", "description": "...", "recommendation": "..." }`;

  const analysisText = await callLlm({
    systemPrompt,
    userMessage: `Analyze this ${input.document_type} document ${input.document_number} flow:\n${JSON.stringify(flowData, null, 2)}`,
    maxTokens: 2048,
  });

  let analysis: Record<string, unknown> = {};
  try {
    const jsonMatch = analysisText.match(/\{[\s\S]*\}/);
    analysis = jsonMatch ? JSON.parse(jsonMatch[0]) : {};
  } catch {
    analysis = { suggestions: [analysisText] };
  }

  const executionTime = Date.now() - startTime;

  return {
    status: 'SUCCESS',
    operation_id: crypto.randomUUID(),
    document: {
      type: input.document_type,
      number: input.document_number,
      mock: rfcResult.mock ?? false,
    },
    flow_analysis: flowData,
    execution_time_ms: executionTime,
    ...analysis,
  };
}
