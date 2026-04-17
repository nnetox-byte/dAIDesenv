import dotenv from 'dotenv';
dotenv.config();

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { logger } from './lib/logger.js';

import { listSapConnectionsSchema, listSapConnections } from './tools/list-sap-connections.js';
import { refactorAbapSchema, refactorAbap } from './tools/refactor-abap.js';
import { analyzeDocumentFlowSchema, analyzeDocumentFlow } from './tools/analyze-document-flow.js';
import { debugAbapSchema, debugAbapProgram } from './tools/debug-abap.js';
import { generateFunctionalSpecSchema, generateFunctionalSpec } from './tools/generate-functional-spec.js';
import { generateFioriAppSchema, generateFioriApp } from './tools/generate-fiori-app.js';

const server = new McpServer({
  name: 'daidesenv-lkpone',
  version: '1.0.0',
});

// ============================================================
// TOOL: list_sap_connections
// ============================================================
server.registerTool(
  'list_sap_connections',
  {
    title: 'List SAP Connections',
    description: 'Lists all SAP connections available to the authenticated user',
    inputSchema: listSapConnectionsSchema,
  },
  async (args) => {
    try {
      const input = listSapConnectionsSchema.parse(args);
      const result = await listSapConnections(input);
      return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
    } catch (err) {
      logger.error('[MCP] list_sap_connections failed', { error: String(err) });
      return {
        content: [{ type: 'text', text: JSON.stringify({ status: 'FAILED', error: String(err) }) }],
        isError: true,
      };
    }
  }
);

// ============================================================
// TOOL: refactor_abap
// ============================================================
server.registerTool(
  'refactor_abap',
  {
    title: 'Refactor ABAP',
    description: 'Refactors legacy ABAP program to S/4HANA standard (ABAP OO, CDS, RAP)',
    inputSchema: refactorAbapSchema,
  },
  async (args) => {
    try {
      const input = refactorAbapSchema.parse(args);
      const result = await refactorAbap(input);
      return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
    } catch (err) {
      logger.error('[MCP] refactor_abap failed', { error: String(err) });
      return {
        content: [{ type: 'text', text: JSON.stringify({ status: 'FAILED', error: String(err) }) }],
        isError: true,
      };
    }
  }
);

// ============================================================
// TOOL: analyze_document_flow
// ============================================================
server.registerTool(
  'analyze_document_flow',
  {
    title: 'Analyze Document Flow',
    description: 'Analyzes SAP document flow (Sales Order, Invoice, etc.) and identifies bottlenecks',
    inputSchema: analyzeDocumentFlowSchema,
  },
  async (args) => {
    try {
      const input = analyzeDocumentFlowSchema.parse(args);
      const result = await analyzeDocumentFlow(input);
      return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
    } catch (err) {
      logger.error('[MCP] analyze_document_flow failed', { error: String(err) });
      return {
        content: [{ type: 'text', text: JSON.stringify({ status: 'FAILED', error: String(err) }) }],
        isError: true,
      };
    }
  }
);

// ============================================================
// TOOL: debug_abap_program
// ============================================================
server.registerTool(
  'debug_abap_program',
  {
    title: 'Debug ABAP Program',
    description: 'Analyzes ABAP program to identify bugs, performance issues, and security vulnerabilities',
    inputSchema: debugAbapSchema,
  },
  async (args) => {
    try {
      const input = debugAbapSchema.parse(args);
      const result = await debugAbapProgram(input);
      return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
    } catch (err) {
      logger.error('[MCP] debug_abap_program failed', { error: String(err) });
      return {
        content: [{ type: 'text', text: JSON.stringify({ status: 'FAILED', error: String(err) }) }],
        isError: true,
      };
    }
  }
);

// ============================================================
// TOOL: generate_functional_spec
// ============================================================
server.registerTool(
  'generate_functional_spec',
  {
    title: 'Generate Functional Spec',
    description: 'Generates structured functional specification from verbal description or document',
    inputSchema: generateFunctionalSpecSchema,
  },
  async (args) => {
    try {
      const input = generateFunctionalSpecSchema.parse(args);
      const result = await generateFunctionalSpec(input);
      return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
    } catch (err) {
      logger.error('[MCP] generate_functional_spec failed', { error: String(err) });
      return {
        content: [{ type: 'text', text: JSON.stringify({ status: 'FAILED', error: String(err) }) }],
        isError: true,
      };
    }
  }
);

// ============================================================
// TOOL: generate_fiori_app
// ============================================================
server.registerTool(
  'generate_fiori_app',
  {
    title: 'Generate Fiori App',
    description: 'Generates complete SAP Fiori application (Elements or Freestyle) with SAP integration',
    inputSchema: generateFioriAppSchema,
  },
  async (args) => {
    try {
      const input = generateFioriAppSchema.parse(args);
      const result = await generateFioriApp(input);
      return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
    } catch (err) {
      logger.error('[MCP] generate_fiori_app failed', { error: String(err) });
      return {
        content: [{ type: 'text', text: JSON.stringify({ status: 'FAILED', error: String(err) }) }],
        isError: true,
      };
    }
  }
);

// ============================================================
// START SERVER
// ============================================================
async function main() {
  logger.info('🚀 dAIDesenv MCP Server v1.0.0 starting...');
  logger.info(`📡 SAP RFC Mode: ${process.env.SAP_RFC_ENABLED === 'true' ? 'REAL' : 'MOCK'}`);

  const transport = new StdioServerTransport();
  await server.connect(transport);

  logger.info('✅ MCP Server connected and ready');
}

main().catch((err) => {
  logger.error('Fatal error', { error: String(err) });
  process.exit(1);
});