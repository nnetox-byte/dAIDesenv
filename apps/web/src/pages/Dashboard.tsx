import { useState, useEffect } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

interface Operation {
  id: string;
  tool: string;
  objeto: string;
  status: string;
  duracao: string;
  agente: string;
  conexao: string;
  criado: string;
  resultado?: string;
  abap_code?: string | null;
  spec?: any;
  debug?: any;
  files_processed?: string[];
}

interface SapConnection {
  id: string;
  name: string;
  host: string;
  tipo: string;
  status: string;
}

const MOCK_STATS = [
  { label: 'Operações Hoje', value: '247', change: '+12% vs ontem', icon: '⚡', color: '#00c8ff' },
  { label: 'Conexões SAP', value: '6', change: '5 ativas', icon: '🔗', color: '#00ff88' },
  { label: 'Tempo Médio', value: '18s', change: '↓ 34% vs semana passada', icon: '⏱️', color: '#ffaa00' },
  { label: 'Taxa de Sucesso', value: '98.7%', change: 'SLA cumprido', icon: '✅', color: '#00ff88' },
];

const CHART_DATA = [
  { time: '00:00', operations: 12, success: 12 },
  { time: '03:00', operations: 5, success: 5 },
  { time: '06:00', operations: 18, success: 17 },
  { time: '09:00', operations: 52, success: 51 },
  { time: '12:00', operations: 74, success: 73 },
  { time: '15:00', operations: 63, success: 62 },
  { time: '18:00', operations: 48, success: 47 },
  { time: '21:00', operations: 31, success: 30 },
];

const RECENT_OPERATIONS = [
  { tool: 'refactor_abap', program: 'ZSDR0045', status: 'sucesso', duration: '14s', time: '2min atrás' },
  { tool: 'analyze_document_flow', program: 'OV 373302', status: 'sucesso', duration: '8s', time: '7min atrás' },
  { tool: 'debug_abap_program', program: 'ZFIR0012', status: 'sucesso', duration: '22s', time: '15min atrás' },
  { tool: 'generate_fiori_app', program: 'SalesOrderList', status: 'sucesso', duration: '45s', time: '28min atrás' },
  { tool: 'generate_functional_spec', program: 'Aprovação PO', status: 'falha', duration: '3s', time: '42min atrás' },
];

const ACTIVE_CONNECTIONS = [
  { name: 'PRD_S4HANA', host: 'sap-prod.company.com', type: 'S4HANA', status: 'ativa' },
  { name: 'DEV_ECC', host: 'sap-dev.company.com', type: 'ECC', status: 'ativa' },
  { name: 'QA_S4HANA', host: 'sap-qa.company.com', type: 'S4HANA', status: 'inativa' },
];

const STATUS_BADGE: Record<string, string> = {
  sucesso: 'badge-success',
  falha: 'badge-danger',
  executando: 'badge-info',
  pendente: 'badge-warning',
};

const CONNECTION_STATUS: Record<string, string> = {
  ativa: 'badge-success',
  inativa: 'badge-muted',
  erro: 'badge-danger',
};

const CUSTOM_TOOLTIP = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="card" style={{ padding: '10px 14px', fontSize: '13px', minWidth: 140 }}>
      <div style={{ color: 'var(--text-muted)', marginBottom: 4 }}>{label}</div>
      <div style={{ color: 'var(--brand-primary)' }}>
        {payload[0]?.value} operações
      </div>
    </div>
  );
};

function formatTimeAgo(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffH = Math.floor(diffMin / 60);
  
  if (diffMin < 1) return 'agora';
  if (diffMin < 60) return `${diffMin}min atrás`;
  if (diffH < 24) return `${diffH}h atrás`;
  return `${Math.floor(diffH / 24)}d atrás`;
}

export function Dashboard() {
  const [operations, setOperations] = useState<Operation[]>([]);
  const [connections, setConnections] = useState<SapConnection[]>([]);
  const [stats, setStats] = useState(MOCK_STATS);
  const [chartData, setChartData] = useState(CHART_DATA);

  useEffect(() => {
    // Load connections first
    try {
      const connStr = localStorage.getItem('sap_connections');
      if (connStr) {
        const conns = JSON.parse(connStr);
        setConnections(conns);
      }
    } catch (e) {
      console.error('Failed to load connections:', e);
    }

    // Load operations from localStorage
    try {
      const opsStr = localStorage.getItem('daidesenv_ops');
      if (opsStr) {
        const ops = JSON.parse(opsStr);
        setOperations(ops.slice(0, 5)); // Last 5 operations
        
        // Calculate stats from real data
        const today = new Date().toDateString();
        const todayOps = ops.filter((o: Operation) => new Date(o.criado).toDateString() === today);
        const successOps = todayOps.filter((o: Operation) => o.status === 'sucesso');
        const totalOps = ops.length;
        const successRate = totalOps > 0 ? ((successOps.length / totalOps) * 100).toFixed(1) : '0';
        
        // Group by hour for chart
        const hourCounts: Record<string, number> = {};
        todayOps.forEach((o: Operation) => {
          const hour = new Date(o.criado).getHours();
          const key = `${hour.toString().padStart(2, '0')}:00`;
          hourCounts[key] = (hourCounts[key] || 0) + 1;
        });
        
        if (Object.keys(hourCounts).length > 0) {
          const realChartData = Object.entries(hourCounts).map(([time, count]) => ({
            time,
            operations: count,
            success: count,
          })).sort((a, b) => a.time.localeCompare(b.time));
          setChartData(realChartData.length > 0 ? realChartData : CHART_DATA);
        }

        // Calculate connection stats after connections are loaded
        const activeConns = connections.filter((c: SapConnection) => c.status === 'ativa').length;
        
        setStats([
          { label: 'Operações Hoje', value: String(todayOps.length), change: `Total: ${totalOps}`, icon: '⚡', color: '#00c8ff' },
          { label: 'Conexões SAP', value: String(connections.length || 3), change: `${activeConns} ativas`, icon: '🔗', color: '#00ff88' },
          { label: 'Total Operações', value: String(totalOps), change: ' histórico', icon: '📊', color: '#ffaa00' },
          { label: 'Taxa de Sucesso', value: `${successRate}%`, change: totalOps > 0 ? 'SLA cumprido' : 'Sem dados', icon: '✅', color: '#00ff88' },
        ]);
      } else {
        // No operations, still show connection stats
        const activeConns = connections.filter((c: SapConnection) => c.status === 'ativa').length;
        setStats([
          { label: 'Operações Hoje', value: '0', change: 'Hoje', icon: '⚡', color: '#00c8ff' },
          { label: 'Conexões SAP', value: String(connections.length || 3), change: `${activeConns} ativas`, icon: '🔗', color: '#00ff88' },
          { label: 'Total Operações', value: '0', change: ' histórico', icon: '📊', color: '#ffaa00' },
          { label: 'Taxa de Sucesso', value: '0%', change: 'Sem dados', icon: '✅', color: '#00ff88' },
        ]);
      }
    } catch (e) {
      console.error('Failed to load operations:', e);
    }
  }, [connections.length]); // Re-run when connections change

  const displayConnections = connections.length > 0 ? connections : ACTIVE_CONNECTIONS;
  const displayOps = operations.length > 0 ? operations : RECENT_OPERATIONS as unknown as Operation[];
  const displayStats = stats.length > 0 ? stats : MOCK_STATS;
  const displayChart = chartData.length > 0 ? chartData : CHART_DATA;

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-subtitle">Visão geral da plataforma dAIDesenv</p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn btn-secondary btn-sm">📊 Exportar</button>
          <button className="btn btn-primary btn-sm">+ Nova Conexão</button>
        </div>
      </div>

      {/* Stats */}
      <div className="stats-grid">
        {displayStats.map((stat) => (
          <div key={stat.label} className="stat-card">
            <div
              className="stat-icon"
              style={{ background: stat.color + '18', fontSize: '20px' }}
            >
              {stat.icon}
            </div>
            <div className="stat-value">{stat.value}</div>
            <div className="stat-label">{stat.label}</div>
            <div className="stat-change">{stat.change}</div>
          </div>
        ))}
      </div>

      <div className="grid-2">
        {/* Chart */}
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Operações por Hora</div>
              <div className="card-subtitle">Últimas 24h</div>
            </div>
            <span className="badge badge-info">Hoje</span>
          </div>
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={displayChart}>
              <defs>
                <linearGradient id="colorOps" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#00c8ff" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#00c8ff" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,200,255,0.06)" />
              <XAxis
                dataKey="time"
                tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<CUSTOM_TOOLTIP />} />
              <Area
                type="monotone"
                dataKey="operations"
                stroke="#00c8ff"
                strokeWidth={2}
                fill="url(#colorOps)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Active Connections */}
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Conexões SAP</div>
              <div className="card-subtitle">Status em tempo real</div>
            </div>
            <button className="btn btn-ghost btn-sm">Ver todas →</button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {displayConnections.map((conn) => (
              <div key={conn.name} className="connection-card">
                <div className="connection-icon">🖥️</div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <span className="connection-name">{conn.name}</span>
                    <span className={`badge ${CONNECTION_STATUS[conn.status]}`}>
                      <span className="badge-dot" />
                      {conn.status}
                    </span>
                  </div>
                  <div className="connection-info">{conn.host}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Operations */}
      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-header">
          <div>
            <div className="card-title">Últimas Operações</div>
            <div className="card-subtitle">Histórico em tempo real</div>
          </div>
          <button className="btn btn-ghost btn-sm">Ver histórico →</button>
        </div>
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Ferramenta</th>
                <th>Objeto</th>
                <th>Status</th>
                <th>Duração</th>
                <th>Quando</th>
              </tr>
            </thead>
            <tbody>
              {displayOps.map((op, i) => (
                <tr key={i}>
                  <td>
                    <code
                      style={{
                        fontSize: 12,
                        background: 'var(--bg-overlay)',
                        padding: '2px 8px',
                        borderRadius: 4,
                        color: 'var(--brand-primary)',
                      }}
                    >
                      {op.tool}
                    </code>
                  </td>
                  <td style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{op.objeto}</td>
                  <td>
                    <span className={`badge ${STATUS_BADGE[op.status] ?? 'badge-muted'}`}>
                      {op.status}
                    </span>
                  </td>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>{op.duracao}</td>
                  <td>{formatTimeAgo(op.criado)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Tools Quick Access */}
      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-header">
          <div className="card-title">Ferramentas MCP Disponíveis</div>
        </div>
        <div className="grid-3">
          {[
            { name: 'refactor_abap', desc: 'Refatora código ABAP legado para S/4HANA', icon: '🔄' },
            { name: 'analyze_document_flow', desc: 'Analisa fluxo de documentos SAP', icon: '📊' },
            { name: 'debug_abap_program', desc: 'Detecta bugs e otimizações', icon: '🐛' },
            { name: 'generate_fiori_app', desc: 'Gera aplicações Fiori completas', icon: '🎨' },
            { name: 'generate_functional_spec', desc: 'Cria especificações funcionais', icon: '📝' },
            { name: 'list_sap_connections', desc: 'Lista conexões disponíveis', icon: '🔗' },
          ].map((tool) => (
            <div key={tool.name} className="tool-card">
              <div className="tool-header">
                <div className="tool-icon">{tool.icon}</div>
                <div>
                  <div className="tool-name" style={{ fontSize: 12 }}>
                    {tool.name}
                  </div>
                </div>
              </div>
              <div className="tool-body">
                <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0 }}>
                  {tool.desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
