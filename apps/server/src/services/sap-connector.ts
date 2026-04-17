/**
 * SAP Connector — HTTP/ADT REST API
 *
 * Uses SAP ABAP Development Tools (ADT) REST API over HTTP.
 * No native node-rfc required — works with Basic Auth over HTTP/HTTPS.
 * Falls back to mock responses when credentials are not configured.
 */

import http from 'http';
import https from 'https';
import { logger } from '../lib/logger.js';
import { decrypt } from '../lib/crypto.js';
import supabase from '../lib/supabase.js';

const sapHttpsAgent = new https.Agent({ rejectUnauthorized: false });

export interface SapConnectionConfig {
  id: string;
  host: string;
  porta: number;       // RFC port (3200+) — kept for compatibility
  porta_http?: number; // HTTP port (8000+) — used for ADT API
  system_id: string;
  cliente: string;
  usuario: string;
  senha_criptografada: string;
  protocolo: string;
  tipo: string;
}

export interface SapCallResult {
  success: boolean;
  data?: Record<string, unknown>;
  error?: string;
  mock?: boolean;
}

export class SapConnector {
  private config: SapConnectionConfig;
  private password: string = '';
  private connected: boolean = false;

  constructor(config: SapConnectionConfig) {
    this.config = config;
  }

  private getHttpPort(): number {
    if (this.config.porta_http) return this.config.porta_http;
    // Derive HTTP port from RFC port: 3200→8000, 3201→8001, etc.
    return 8000 + Math.max(0, Number(this.config.porta) - 3200);
  }

  private getBaseUrl(): string {
    const port = this.getHttpPort();
    const protocol = port === 443 || port === 44300 ? 'https' : 'http';
    return `${protocol}://${this.config.host}:${port}`;
  }

  private getAuthHeader(): string {
    return 'Basic ' + Buffer.from(`${this.config.usuario}:${this.password}`).toString('base64');
  }

  async connect(): Promise<void> {
    if (!this.config.senha_criptografada) {
      logger.warn('[SAP] senha_criptografada is empty — using mock mode', { connection: this.config.id });
      return;
    }

    try {
      this.password = decrypt(this.config.senha_criptografada);

      // Test connection via ADT discovery endpoint
      const port = this.getHttpPort();
      const useHttps = port === 443 || port === 44300 || port > 40000;

      const statusCode = await new Promise<number>((resolve, reject) => {
        const reqOptions = {
          hostname: this.config.host,
          port,
          path: '/sap/bc/adt/discovery',
          method: 'GET',
          headers: {
            'Authorization': this.getAuthHeader(),
            'sap-client': this.config.cliente || '100',
            'Accept': 'application/atomsvc+xml',
          },
          agent: useHttps ? sapHttpsAgent : undefined,
          timeout: 10000,
        };
        const req = (useHttps ? https : http).request(reqOptions, (res) => resolve(res.statusCode ?? 0));
        req.on('error', reject);
        req.on('timeout', () => { req.destroy(); reject(new Error('Timeout após 10s')); });
        req.end();
      });

      if (statusCode >= 200 && statusCode < 400) {
        this.connected = true;
        logger.info('[SAP] ADT connection established', { connection: this.config.id, port });
      } else if (statusCode === 401 || statusCode === 403) {
        // Even auth errors mean we reached the server
        logger.warn('[SAP] ADT reachable but auth failed', { status: statusCode, connection: this.config.id });
      } else {
        logger.warn('[SAP] ADT connect failed', { status: statusCode, connection: this.config.id });
      }
    } catch (err) {
      logger.warn('[SAP] ADT connection failed, falling back to mock', { error: String(err) });
      this.connected = false;
    }
  }

  async readAbapProgram(programName: string): Promise<{ code: string; isMock: boolean }> {
    if (!this.password) {
      logger.warn('[SAP] No password — returning mock code', { programName });
      return { code: this.getMockAbapCode(programName), isMock: true };
    }

    try {
      // SAP ADT API: read program source
      const port = this.getHttpPort();
      const useHttps = port === 443 || port === 44300 || port > 40000;
      const path = `/sap/bc/adt/programs/programs/${encodeURIComponent(programName)}/source/main`;
      
      logger.info('[SAP] Reading ABAP via ADT', { programName, host: this.config.host, port });

      const { statusCode, body } = await new Promise<{statusCode: number, body: string}>((resolve, reject) => {
        const reqOptions = {
          hostname: this.config.host,
          port,
          path,
          method: 'GET',
          headers: {
            'Authorization': this.getAuthHeader(),
            'sap-client': this.config.cliente || '100',
            'Accept': 'text/plain',
          },
          agent: useHttps ? sapHttpsAgent : undefined,
          timeout: 30000,
        };
        const req = (useHttps ? https : http).request(reqOptions, (res) => {
          let chunks: Buffer[] = [];
          res.on('data', (c) => chunks.push(c));
          res.on('end', () => resolve({ statusCode: res.statusCode ?? 0, body: Buffer.concat(chunks).toString('utf-8') }));
        });
        req.on('error', reject);
        req.on('timeout', () => { req.destroy(); reject(new Error('Timeout após 30s')); });
        req.end();
      });

      if (statusCode >= 200 && statusCode < 300) {
        logger.info('[SAP] ADT source read OK', { programName, bytes: body.length });
        return { code: body, isMock: false };
      }

      logger.warn('[SAP] ADT source read failed', { programName, status: statusCode, error: body });

      if (statusCode === 404) {
        return { code: '', isMock: false }; // Program not found — will surface as PROGRAM_NOT_FOUND
      }

      throw new Error(`ADT HTTP ${statusCode}: ${body.slice(0, 200)}`);
    } catch (err) {
      logger.warn('[SAP] readAbapProgram falling back to mock', { programName, error: String(err) });
      return { code: this.getMockAbapCode(programName), isMock: true };
    }
  }

  // Kept for compatibility — simulates an RFC call result
  async callRfc(
    functionModule: string,
    _params: Record<string, unknown> = {}
  ): Promise<SapCallResult> {
    if (this.connected) {
      return { success: true, data: { RETURN: [{ TYPE: 'S', MESSAGE: `ADT mode: ${functionModule} OK` }], T_DATA: [] } };
    }
    return { success: true, mock: true, data: { RETURN: [{ TYPE: 'S', MESSAGE: `Mock: ${functionModule}` }], T_DATA: [] } };
  }

  isConnected(): boolean {
    return this.connected;
  }

  private getMockAbapCode(programName: string): string {
    return `REPORT ${programName}.

* ============================================================
* Program: ${programName}
* Description: Sales Order Processing (Mock - Legacy ABAP)
* ============================================================

DATA: lv_vbeln TYPE vbeln,
      lt_orders TYPE TABLE OF vbak,
      ls_order  TYPE vbak.

PARAMETERS: p_vkorg TYPE vkorg DEFAULT '1000'.

START-OF-SELECTION.

  " Legacy pattern: SELECT inside LOOP (N+1 problem)
  SELECT * FROM vbak
    INTO TABLE lt_orders
    WHERE vkorg = p_vkorg
      AND erdat = sy-datum.

  LOOP AT lt_orders INTO ls_order.
    " Anti-pattern: SELECT per iteration
    SELECT SINGLE * FROM vbap
      WHERE vbeln = ls_order-vbeln.

    " Legacy FM call instead of OO
    CALL FUNCTION 'SD_SALESDOCUMENT_CHANGE'
      EXPORTING
        salesdocument = ls_order-vbeln.
  ENDLOOP.

  WRITE: / 'Processed:', sy-tabix, 'orders from org:', p_vkorg.
`;
  }
}

export async function getSapConnection(connectionId: string): Promise<SapConnector | null> {
  const { data, error } = await supabase
    .from('sap_connections')
    .select('*')
    .eq('id', connectionId)
    .eq('status', 'ativa')
    .single();

  if (error || !data) {
    logger.warn('[SAP] Connection not found in DB — using mock connector', { connectionId });
    const mockConfig: SapConnectionConfig = {
      id: connectionId,
      host: 'mock-sap.local',
      porta: 3200,
      system_id: 'MOCK',
      cliente: '100',
      usuario: 'DEMO',
      senha_criptografada: '',
      protocolo: 'HTTP',
      tipo: 'S4HANA',
    };
    const connector = new SapConnector(mockConfig);
    await connector.connect();
    return connector;
  }

  const connector = new SapConnector(data as SapConnectionConfig);
  await connector.connect();
  return connector;
}
