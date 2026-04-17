import React, { useState, useEffect } from 'react';

/* ── Types ─────────────────────────────────────────────────────── */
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

/* ── Constants ─────────────────────────────────────────────────── */
const STATUS_BADGE: Record<string, string> = {
  sucesso: 'badge-success',
  falha: 'badge-danger',
  executando: 'badge-info',
  pendente: 'badge-warning',
};

const TOOL_ICONS: Record<string, string> = {
  refactor_abap: '🔄',
  analyze_document_flow: '📊',
  debug_abap_program: '🐛',
  generate_fiori_app: '🎨',
  generate_functional_spec: '📝',
  list_sap_connections: '🔗',
};

/* ── Result Modal ──────────────────────────────────────────────── */
function ResultModal({ op, onClose }: { op: Operation; onClose: () => void }) {
  const [activeTab, setActiveTab] = useState<'summary' | 'code' | 'raw'>('summary');
  const hasAbap = !!op.abap_code;
  const hasSpec = !!op.spec;
  const hasDebug = !!op.debug;

  function normalizeAbap(raw: string): string {
    return raw.replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\r/g, '').trim();
  }

  function downloadCode() {
    if (!op.abap_code) return;
    const code = normalizeAbap(op.abap_code);
    const baseName = (op.files_processed?.[0] ?? op.objeto)
      .replace(/\.(txt|abap|prog|asx|inc)$/i, '');
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `REFACTORED_${baseName}.abap`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }


  async function downloadDebug() {
    const src = op.debug || (() => { try { return op.resultado ? JSON.parse(op.resultado) : null; } catch { return null; } })();
    if (!src || !src.word_document) {
      alert('Documento Word não disponível para este resultado.');
      return;
    }
    
    try {
      const base64Data = src.word_document.replace(/\s/g, '');
      const blob = await fetch(`data:application/vnd.openxmlformats-officedocument.wordprocessingml.document;base64,${base64Data}`).then(res => res.blob());
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `DEBUG_${op.objeto || 'PROGRAMA'}.docx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Erro ao processar download:', err);
      alert('Não foi possível processar o arquivo Word.');
    }
  }

  async function downloadSpec() {
    const res = op.spec || (() => { try { return op.resultado ? JSON.parse(op.resultado) : null; } catch { return null; } })();
    if (!res || !res.word_document) {
      alert('Documento Word não disponível para esta especificação.');
      return;
    }

    try {
      const base64Data = res.word_document.replace(/\s/g, '');
      const blob = await fetch(`data:application/vnd.openxmlformats-officedocument.wordprocessingml.document;base64,${base64Data}`).then(res => res.blob());
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ESPECIFICACAO_${op.objeto || 'FUNCIONAL'}.docx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Erro ao processar download:', err);
      alert('Não foi possível processar o arquivo Word.');
    }
  }

  const parsedResult = (() => {
    try { return op.resultado ? JSON.parse(op.resultado) : null; } catch { return null; }
  })();

  const summary = parsedResult?.summary || parsedResult?.refactoring_summary;
  const spec = op.spec || parsedResult;
  const debug = op.debug || parsedResult;

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 1000,
        background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(4px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24,
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div style={{
        background: 'var(--bg-elevated)',
        borderRadius: 'var(--radius-lg)',
        border: '1px solid var(--border-subtle)',
        boxShadow: '0 24px 64px rgba(0,0,0,0.4)',
        width: '100%', maxWidth: 900,
        maxHeight: '90vh', display: 'flex', flexDirection: 'column',
        overflow: 'hidden',
      }}>
        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '18px 24px', borderBottom: '1px solid var(--border-subtle)',
          flexShrink: 0,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ fontSize: 22 }}>{TOOL_ICONS[op.tool] ?? '⚙️'}</span>
            <div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>{op.objeto}</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                {op.tool} · {new Date(op.criado).toLocaleString('pt-BR')}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span className={`badge ${STATUS_BADGE[op.status] ?? 'badge-muted'}`}>{op.status}</span>
            {hasAbap && (
              <button className="btn btn-secondary btn-sm" onClick={downloadCode}>
                ⬇️ Baixar ABAP
              </button>
            )}
            {hasSpec && (
              <button className="btn btn-secondary btn-sm" onClick={downloadSpec}>
                ⬇️ Baixar EF
              </button>
            )}
            {hasDebug && (
              <button className="btn btn-secondary btn-sm" onClick={downloadDebug}>
                ⬇️ Baixar Relatório Word
              </button>
            )}
            <button className="btn btn-ghost btn-sm" onClick={onClose} style={{ fontSize: 18, padding: '2px 10px' }}>
              ✕
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div style={{
          display: 'flex', gap: 2, padding: '12px 24px 0',
          borderBottom: '1px solid var(--border-subtle)', flexShrink: 0,
        }}>
          {([
            { key: 'summary', label: '📊 Resumo', show: true },
            { key: 'code', label: '💻 Código ABAP', show: hasAbap },
            { key: 'raw', label: '🗂 JSON', show: !!op.resultado },
          ] as { key: typeof activeTab; label: string; show: boolean }[]).filter(t => t.show).map(tab => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              style={{
                background: 'none', border: 'none', cursor: 'pointer',
                padding: '8px 14px', fontSize: 13, fontWeight: 600,
                color: activeTab === tab.key ? 'var(--brand-primary)' : 'var(--text-muted)',
                borderBottom: activeTab === tab.key ? '2px solid var(--brand-primary)' : '2px solid transparent',
                marginBottom: -1,
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div style={{ flex: 1, overflow: 'auto', padding: 24 }}>

          {/* ── Summary Tab ── */}
          {activeTab === 'summary' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Metadata */}
              <div style={{
                display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10,
              }}>
                {[
                  { label: 'Agente', value: op.agente },
                  { label: 'Conexão', value: op.conexao },
                  { label: 'Duração', value: op.duracao },
                  { label: 'Arquivos', value: op.files_processed?.join(', ') || op.objeto },
                  { label: 'Status', value: op.status },
                ].map(item => (
                  <div key={item.label} style={{
                    background: 'var(--bg-overlay)', borderRadius: 8,
                    padding: '10px 14px', border: '1px solid var(--border-subtle)',
                  }}>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>{item.label}</div>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{item.value}</div>
                  </div>
                ))}
              </div>

              {/* Refactor summary */}
              {summary && (
                <div style={{ background: 'var(--bg-overlay)', borderRadius: 10, padding: 16, border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 12, color: 'var(--brand-primary)' }}>
                    📊 Sumário da Refatoração
                    {summary.s4hana_ready && <span className="badge badge-success" style={{ marginLeft: 8, fontSize: 10 }}>✅ S/4HANA Ready</span>}
                  </div>
                  <div style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
                    {[
                      { label: 'Linhas Entrada', value: summary.total_lines_input || summary.total_lines },
                      { label: 'Linhas Geradas', value: summary.total_lines_output },
                      { label: 'Performance', value: `${summary.performance_score_before ?? '?'} ➡️ ${summary.performance_score_after ?? '?'}` },
                    ].map(m => (
                      <div key={m.label} style={{ background: 'var(--bg-base)', borderRadius: 6, padding: '8px 12px', flex: 1 }}>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{m.label}</div>
                        <div style={{ fontWeight: 700, fontSize: 15 }}>{m.value ?? '--'}</div>
                      </div>
                    ))}
                  </div>
                  {(summary.key_changes || summary.transformations_applied)?.length > 0 && (
                    <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, display: 'flex', flexDirection: 'column', gap: 3 }}>
                      {(summary.key_changes || summary.transformations_applied).map((c: string, i: number) => <li key={i}>{c}</li>)}
                    </ul>
                  )}
                </div>
              )}

              {/* Spec summary */}
              {hasSpec && spec?.spec_title && (
                <div style={{ background: 'var(--bg-overlay)', borderRadius: 10, padding: 16, border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 12, color: 'var(--brand-primary)' }}>📝 Especificação Funcional</div>
                  <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 8 }}>{spec.spec_title}</div>
                  {spec.business_context && <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '0 0 12px' }}>{spec.business_context}</p>}
                  {spec.sections?.objective && (
                    <div style={{ fontSize: 13, marginBottom: 8 }}>
                      <strong>Objetivo: </strong>{spec.sections.objective}
                    </div>
                  )}
                  {spec.effort_estimate && (
                    <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
                      {[
                        { label: 'Complexidade', value: spec.effort_estimate.complexity },
                        { label: 'Desenvolvimento', value: `${spec.effort_estimate.development_days}d` },
                        { label: 'Total', value: `${spec.effort_estimate.total_days}d` },
                      ].map(m => (
                        <div key={m.label} style={{ background: 'var(--bg-base)', borderRadius: 6, padding: '8px 12px', flex: 1 }}>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{m.label}</div>
                          <div style={{ fontWeight: 700 }}>{m.value}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Debug summary */}
              {hasDebug && debug?.debug_summary && (
                <div style={{ background: 'var(--bg-overlay)', borderRadius: 10, padding: 16, border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 12, color: 'var(--brand-primary)' }}>🐛 Relatório de Debug</div>
                  <div style={{ display: 'flex', gap: 10 }}>
                    <div style={{ background: 'var(--bg-base)', borderRadius: 6, padding: '8px 12px', flex: 1 }}>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Críticos</div>
                      <div style={{ fontWeight: 700, color: 'var(--brand-danger)' }}>{debug.debug_summary.critical_issues ?? 0}</div>
                    </div>
                    <div style={{ background: 'var(--bg-base)', borderRadius: 6, padding: '8px 12px', flex: 1 }}>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Avisos</div>
                      <div style={{ fontWeight: 700 }}>{debug.debug_summary.warnings ?? 0}</div>
                    </div>
                  </div>
                </div>
              )}

              {/* No result */}
              {!summary && !hasSpec && !hasDebug && (
                <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>
                  <div style={{ fontSize: 36, marginBottom: 12 }}>📭</div>
                  <div style={{ fontWeight: 600 }}>Resultado não disponível</div>
                  <div style={{ fontSize: 13, marginTop: 4 }}>Esta operação não possui dados salvos para visualização.</div>
                </div>
              )}
            </div>
          )}

          {/* ── Code Tab ── */}
          {activeTab === 'code' && hasAbap && (
            <pre style={{
              background: 'var(--bg-base)', border: '1px solid var(--border-subtle)',
              borderRadius: 8, padding: 20, margin: 0,
              fontFamily: 'var(--font-mono)', fontSize: 12, lineHeight: 1.6,
              whiteSpace: 'pre', overflowX: 'auto', color: 'var(--text-primary)',
            }}>
              {normalizeAbap(op.abap_code!)}
            </pre>
          )}

          {/* ── JSON Tab ── */}
          {activeTab === 'raw' && op.resultado && (
            <pre style={{
              background: 'var(--bg-base)', border: '1px solid var(--border-subtle)',
              borderRadius: 8, padding: 20, margin: 0,
              fontFamily: 'var(--font-mono)', fontSize: 11, lineHeight: 1.5,
              whiteSpace: 'pre-wrap', overflowWrap: 'break-word', color: 'var(--text-secondary)',
            }}>
              {(() => { try { return JSON.stringify(JSON.parse(op.resultado), null, 2); } catch { return op.resultado; } })()}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
}

/* ── Main Component ────────────────────────────────────────────── */
const STATUS_BADGE_TABLE: Record<string, string> = {
  sucesso: 'badge-success',
  falha: 'badge-danger',
  executando: 'badge-info',
  pendente: 'badge-warning',
};

export function Operations() {
  const [filter, setFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [localOps, setLocalOps] = useState<Operation[]>([]);
  const [selectedOp, setSelectedOp] = useState<Operation | null>(null);

  useEffect(() => {
    try {
      const stored = localStorage.getItem('daidesenv_ops');
      if (stored) setLocalOps(JSON.parse(stored));
    } catch {}
  }, []);

  const filtered = localOps.filter((op) => {
    const matchStatus = filter === 'ALL' || op.status === filter.toLowerCase();
    const matchSearch =
      !search ||
      op.objeto.toLowerCase().includes(search.toLowerCase()) ||
      op.tool.toLowerCase().includes(search.toLowerCase());
    return matchStatus && matchSearch;
  });

  function exportCSV() {
    const headers = ['Ferramenta', 'Objeto', 'Status', 'Duração', 'Agente', 'Conexão', 'Criado'];
    const rows = localOps.map(op => [
      op.tool, op.objeto, op.status, op.duracao, op.agente, op.conexao,
      new Date(op.criado).toLocaleString('pt-BR'),
    ]);
    const csv = [headers, ...rows].map(r => r.join(';')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `daidesenv_ops_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  return (
    <>
      {selectedOp && <ResultModal op={selectedOp} onClose={() => setSelectedOp(null)} />}

      <div className="page-header">
        <div>
          <h1 className="page-title">Histórico de Operações</h1>
          <p className="page-subtitle">Todas as operações executadas pelos agentes IA</p>
        </div>
        <button className="btn btn-secondary btn-sm" onClick={exportCSV}>📥 Exportar CSV</button>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 20, flexWrap: 'wrap' }}>
        <input
          className="form-input"
          style={{ maxWidth: 280 }}
          placeholder="🔍 Buscar operação, objeto..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {['ALL', 'SUCESSO', 'FALHA', 'EXECUTANDO'].map((s) => (
          <button
            key={s}
            className={`btn ${filter === s ? 'btn-primary' : 'btn-secondary'} btn-sm`}
            onClick={() => setFilter(s)}
          >
            {s}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="card" style={{ padding: 0 }}>
        <div className="table-wrapper" style={{ borderRadius: 'var(--radius-lg)' }}>
          <table>
            <thead>
              <tr>
                <th>Ferramenta</th>
                <th>Objeto</th>
                <th>Status</th>
                <th>Duração</th>
                <th>Agente</th>
                <th>Conexão SAP</th>
                <th>Timestamp</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((op) => (
                <tr key={op.id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                      <span>{TOOL_ICONS[op.tool] ?? '⚙️'}</span>
                      <code style={{ fontSize: 12, color: 'var(--brand-primary)' }}>
                        {op.tool}
                      </code>
                    </div>
                  </td>
                  <td style={{ color: 'var(--text-primary)', fontWeight: 500 }}>
                    {op.objeto}
                  </td>
                  <td>
                    <span className={`badge ${STATUS_BADGE_TABLE[op.status] ?? 'badge-muted'}`}>
                      {op.status}
                    </span>
                  </td>
                  <td style={{ fontFamily: 'var(--font-mono)', fontSize: 13 }}>
                    {op.duracao}
                  </td>
                  <td>
                    <span className="badge badge-muted" style={{ fontSize: 11 }}>
                      {op.agente}
                    </span>
                  </td>
                  <td style={{ fontSize: 12, fontFamily: 'var(--font-mono)' }}>
                    {op.conexao}
                  </td>
                  <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {new Date(op.criado).toLocaleString('pt-BR')}
                  </td>
                  <td>
                    <button
                      className="btn btn-ghost btn-sm"
                      style={{ padding: '4px 8px' }}
                      title={op.resultado ? 'Ver resultado completo' : 'Sem resultado salvo'}
                      onClick={() => setSelectedOp(op)}
                    >
                      {op.resultado ? '👁️' : '🔍'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {filtered.length === 0 && (
          <div className="empty-state">
            <div className="empty-state-icon">🔍</div>
            <div className="empty-state-title">Nenhuma operação encontrada</div>
            <div className="empty-state-desc">
              {localOps.length === 0
                ? 'Execute uma ferramenta AI para ver o histórico aqui.'
                : 'Ajuste os filtros para ver os resultados'}
            </div>
          </div>
        )}
      </div>

      <div style={{ marginTop: 12, fontSize: 13, color: 'var(--text-muted)', textAlign: 'right' }}>
        Exibindo {filtered.length} de {localOps.length} operações
      </div>
    </>
  );
}
