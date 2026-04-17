import { z } from 'zod';
import supabase from '../lib/supabase.js';

export const listSapConnectionsSchema = z.object({
  filter_status: z
    .enum(['ACTIVE', 'INACTIVE', 'ERROR', 'ALL'])
    .optional()
    .default('ACTIVE'),
  include_metadata: z.boolean().optional().default(false),
});

export type ListSapConnectionsInput = z.infer<typeof listSapConnectionsSchema>;

export async function listSapConnections(input: ListSapConnectionsInput) {
  const statusMap: Record<string, string> = {
    ACTIVE: 'ativa',
    INACTIVE: 'inativa',
    ERROR: 'erro',
  };

  let query = supabase.from('sap_connections').select(
    input.include_metadata
      ? 'id, nome, host, system_id, tipo, status, ultimo_teste_em, versao_sap, modulos_disponiveis'
      : 'id, nome, host, system_id, tipo, status, ultimo_teste_em'
  ).is('deletado_em', null);

  if (input.filter_status !== 'ALL') {
    query = query.eq('status', statusMap[input.filter_status] ?? 'ativa');
  }

  const { data, error } = await query.order('nome');

  if (error) throw new Error(`Failed to list SAP connections: ${error.message}`);

  return {
    status: 'SUCCESS',
    connections: (data ?? []).map((conn) => ({
      id: conn.id,
      name: conn.nome,
      host: conn.host,
      system_id: conn.system_id,
      type: conn.tipo,
      status: conn.status,
      last_tested_at: conn.ultimo_teste_em,
      ...(input.include_metadata && {
        metadata: {
          version: conn.versao_sap,
          modules: conn.modulos_disponiveis,
        },
      }),
    })),
    total_connections: data?.length ?? 0,
  };
}
