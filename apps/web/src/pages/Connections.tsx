import { useState, useEffect } from 'react';

/* ── Types ─────────────────────────────────────────── */
interface SapConnectionForm {
  nome: string;
  tipo: string;
  host: string;
  instancia: string;
  porta: string;
  porta_http?: string;
  system_id: string;
  cliente: string;
  sap_router: string;
  protocolo: string;
  usuario?: string;
  senha?: string;
  status?: string;
  versao_sap?: string;
  modulos?: string[];
  ultimo_teste?: string;
  id?: string;
}

/* ── Pre-filled SAP connection defaults ──────────── */
const SAP_DEV_DEFAULTS: SapConnectionForm = {
  nome: 'DEV_ECC',
  tipo: 'ECC',
  host: '10.0.1.40',
  instancia: '00',
  porta: '3200',
  system_id: 'DEV',
  cliente: '',
  sap_router: '/H/177.154.92.1/W/OPUL',
  protocolo: 'RFC',
  usuario: '',
  senha: '',
};

const SAP_DS4_DEFAULTS: SapConnectionForm = {
  nome: 'DS4_S4HANA',
  tipo: 'S4HANA',
  host: '192.168.102.212',
  instancia: '00',
  porta: '3200',
  system_id: 'DS4',
  cliente: '',
  sap_router: '/H/177.154.92.1/W/OPUL',
  protocolo: 'RFC',
  usuario: '',
  senha: '',
};

const EMPTY_FORM: SapConnectionForm = {
  nome: '', tipo: 'S4HANA', host: '', instancia: '00', porta: '3200', porta_http: '8000',
  system_id: '', cliente: '', sap_router: '', protocolo: 'HTTP',
  usuario: '', senha: '',
};

/* ── No hardcoded mock connections — loaded from Supabase via server ── */

const STATUS_BADGE: Record<string, string> = {
  ativa: 'badge-success', inativa: 'badge-muted',
  erro: 'badge-danger', testando: 'badge-warning',
};

const TIPO_COLOR: Record<string, string> = {
  S4HANA: '#00c8ff', ECC: '#ffaa00', BW: '#00ff88', HANA: '#ff6b9d',
};

/* ── Hooks ────────────────────────────────────────── */
function useConnections() {
  const [connections, setConnections] = useState<SapConnectionForm[]>([]);

  useEffect(() => {
    const loadFromStorage = () => {
      try {
        const saved = localStorage.getItem('sap_connections');
        if (saved) setConnections(JSON.parse(saved));
      } catch { /* ignore */ }
    };

    fetch('http://localhost:3001/api/connections')
      .then((r) => r.json())
      .then((data) => {
        if (data.status === 'SUCCESS' && data.connections?.length > 0) {
          setConnections(data.connections);
          localStorage.setItem('sap_connections', JSON.stringify(data.connections));
        } else {
          loadFromStorage();
        }
      })
      .catch(loadFromStorage);
  }, []);

  const saveConnection = (form: SapConnectionForm) => {
    // Persist to Supabase via server (with encrypted password)
    fetch('http://localhost:3001/api/connections', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data.status === 'SUCCESS' && data.connection) {
          // Refresh list from server after save
          return fetch('http://localhost:3001/api/connections').then((r) => r.json());
        }
      })
      .then((data: any) => {
        if (data?.status === 'SUCCESS' && data.connections?.length > 0) {
          setConnections(data.connections);
          localStorage.setItem('sap_connections', JSON.stringify(data.connections));
        }
      })
      .catch(() => {
        // Fallback: save only to localStorage
        const newConns = [...connections];
        const existingIdx = newConns.findIndex((c) => c.nome === form.nome || c.id === form.id);
        const conn = { ...form, id: form.id || Math.random().toString(36).substring(7), status: 'ativa', ultimo_teste: new Date().toISOString() };
        if (existingIdx >= 0) newConns[existingIdx] = conn; else newConns.push(conn);
        setConnections(newConns);
        localStorage.setItem('sap_connections', JSON.stringify(newConns));
      });
  };

  const deleteConnection = (id: string) => {
    fetch(`http://localhost:3001/api/connections/${id}`, { method: 'DELETE' }).catch(() => {});
    const newConns = connections.filter((c) => c.id !== id);
    setConnections(newConns);
    localStorage.setItem('sap_connections', JSON.stringify(newConns));
  };

  return { connections, saveConnection, deleteConnection };
}

/* ── Computed RFC string ──────────────────────────── */
function buildRfcString(form: SapConnectionForm): string {
  const router = form.sap_router?.trim();
  const port = `S/${form.porta || String(3200 + Number(form.instancia || 0))}`;
  if (router) return `${router}/H/${form.host}/${port}`;
  return `/H/${form.host}/${port}`;
}

/* ── Connection Modal ─────────────────────────────── */
function ConnectionModal({
  open, onClose, initial, onSave
}: {
  open: boolean;
  onClose: () => void;
  initial: SapConnectionForm;
  onSave?: (form: SapConnectionForm) => void;
}) {
  const [form, setForm] = useState<SapConnectionForm>(initial);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<'success' | 'fail' | null>(null);
  const [testError, setTestError] = useState<string>('');

  useEffect(() => { setForm(initial); setTestResult(null); }, [initial]);

  // Auto-calc port from instance number
  useEffect(() => {
    const inst = parseInt(form.instancia, 10);
    if (!isNaN(inst)) setForm((f) => ({ ...f, porta: String(3200 + inst) }));
  }, [form.instancia]);

  function set(key: keyof SapConnectionForm, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
    setTestResult(null);
  }

  async function handleTest() {
    if (!form.usuario || !form.senha) {
      alert('⚠️ Informe usuário e senha para testar a conexão.');
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const r = await fetch('http://localhost:3001/api/connections/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ host: form.host, porta: form.porta, porta_http: form.porta_http, system_id: form.system_id, cliente: form.cliente, usuario: form.usuario, senha: form.senha, id: form.id }),
      });
      const data = await r.json();
      if (data.status === 'SUCCESS') {
        setTestResult('success');
        setTestError('');
      } else {
        setTestResult('fail');
        setTestError(data.message ?? 'Falha na conexão RFC');
      }
    } catch (e) {
      setTestResult('fail');
      setTestError(String(e));
    }
    setTesting(false);
  }

  if (!open) return null;

  const rfcString = buildRfcString(form);
  const canTest = !!form.usuario && !!form.senha;

  const handleSave = () => {
    if (onSave) {
      onSave(form);
    }
    onClose();
  };

  return (
    <div
      style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        zIndex: 1000, padding: '20px', overflowY: 'auto',
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="card" style={{ width: '100%', maxWidth: 560, padding: 28, margin: 'auto' }}>
        {/* Header */}
        <div className="card-header" style={{ marginBottom: 20 }}>
          <div>
            <div className="card-title" style={{ fontSize: 16 }}>
              ⚙️ Configurar Conexão SAP
            </div>
            <div className="card-subtitle">Dados pré-preenchidos — informe usuário e senha para conectar</div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onClose} style={{ padding: '4px 8px' }}>✕</button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

          {/* Row 1: Nome + Tipo */}
          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">Nome da Conexão</label>
              <input className="form-input" value={form.nome} onChange={(e) => set('nome', e.target.value)} placeholder="DEV_ECC" />
            </div>
            <div className="form-group">
              <label className="form-label">Tipo de Sistema</label>
              <select className="form-input" value={form.tipo} onChange={(e) => set('tipo', e.target.value)}>
                <option value="ECC">ECC</option>
                <option value="S4HANA">S/4HANA</option>
                <option value="BW">BW</option>
                <option value="HANA">HANA</option>
              </select>
            </div>
          </div>

          {/* Row 2: Host + Instância */}
          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">Servidor de Aplicação (Host)</label>
              <input className="form-input" value={form.host} onChange={(e) => set('host', e.target.value)} placeholder="10.0.1.40" style={{ fontFamily: 'var(--font-mono)' }} />
            </div>
            <div className="form-group">
              <label className="form-label">Nº da Instância</label>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  className="form-input"
                  value={form.instancia}
                  onChange={(e) => set('instancia', e.target.value.replace(/\D/g, '').slice(0, 2))}
                  placeholder="00"
                  maxLength={2}
                  style={{ fontFamily: 'var(--font-mono)', width: 70, flexShrink: 0 }}
                />
                <span className="form-input" style={{
                  flex: 1, display: 'flex', alignItems: 'center', gap: 6,
                  background: 'var(--bg-base)', cursor: 'default', color: 'var(--text-secondary)',
                  fontSize: 13, fontFamily: 'var(--font-mono)',
                }}>
                  <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>porta</span>
                  <span style={{ color: 'var(--brand-primary)' }}>{form.porta}</span>
                </span>
              </div>
            </div>
          </div>

          {/* Row 2b: HTTP Port */}
          <div className="form-group">
            <label className="form-label">Porta HTTP (ADT API) <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>— para leitura de código fonte</span></label>
            <input
              className="form-input"
              value={form.porta_http ?? '8000'}
              onChange={(e) => set('porta_http', e.target.value.replace(/\D/g, ''))}
              placeholder="8000"
              style={{ fontFamily: 'var(--font-mono)', maxWidth: 120 }}
            />
          </div>

          {/* Row 3: System ID + Cliente */}
          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">ID do Sistema (SID)</label>
              <input
                className="form-input"
                value={form.system_id}
                onChange={(e) => set('system_id', e.target.value.toUpperCase().slice(0, 3))}
                placeholder="DEV"
                maxLength={3}
                style={{ fontFamily: 'var(--font-mono)', textTransform: 'uppercase' }}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Mandante / Cliente</label>
              <input
                className="form-input"
                value={form.cliente}
                onChange={(e) => set('cliente', e.target.value.replace(/\D/g, '').slice(0, 3))}
                placeholder="100"
                maxLength={3}
                style={{ fontFamily: 'var(--font-mono)' }}
              />
            </div>
          </div>

          {/* Row 4: SAP Router */}
          <div className="form-group">
            <label className="form-label">
              SAP Router String
              <span style={{ fontSize: 11, fontWeight: 400, color: 'var(--text-muted)', marginLeft: 8 }}>
                (opcional — para acesso via rede externa)
              </span>
            </label>
            <input
              className="form-input"
              value={form.sap_router}
              onChange={(e) => set('sap_router', e.target.value)}
              placeholder="/H/177.154.92.1/W/SENHA_ROUTER"
              style={{ fontFamily: 'var(--font-mono)', fontSize: 13 }}
            />
          </div>

          {/* RFC String (computed — read-only) */}
          <div className="form-group">
            <label className="form-label">
              String de Conexão RFC
              <span style={{
                fontSize: 11, fontWeight: 400, color: 'var(--brand-accent)', marginLeft: 8,
              }}>calculada automaticamente</span>
            </label>
            <div
              style={{
                padding: '10px 14px',
                background: 'var(--bg-base)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                fontFamily: 'var(--font-mono)',
                fontSize: 12,
                color: 'var(--brand-primary)',
                wordBreak: 'break-all',
                lineHeight: 1.6,
                userSelect: 'all',
              }}
            >
              {rfcString || '—'}
            </div>
          </div>

          {/* Separator */}
          <div style={{ borderTop: '1px solid var(--border-subtle)', padding: '4px 0 0', display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.5px', textTransform: 'uppercase' }}>
              🔐 Credenciais SAP
            </span>
            <div style={{ flex: 1, borderTop: '1px solid var(--border-subtle)' }} />
          </div>

          {/* Row 5: Usuario + Senha */}
          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">
                Usuário SAP
                <span style={{ color: 'var(--brand-danger)', marginLeft: 3 }}>*</span>
              </label>
              <input
                id="sap-usuario"
                className="form-input"
                value={form.usuario}
                onChange={(e) => set('usuario', e.target.value)}
                placeholder="BPINST / BCUSER..."
                autoComplete="username"
                style={{ background: form.usuario ? 'var(--bg-overlay)' : 'rgba(255,200,0,0.05)', borderColor: form.usuario ? undefined : 'rgba(255,200,0,0.2)' }}
              />
            </div>
            <div className="form-group">
              <label className="form-label">
                Senha SAP
                <span style={{ color: 'var(--brand-danger)', marginLeft: 3 }}>*</span>
              </label>
              <input
                id="sap-senha"
                className="form-input"
                type="password"
                value={form.senha}
                onChange={(e) => set('senha', e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
                style={{ background: form.senha ? 'var(--bg-overlay)' : 'rgba(255,200,0,0.05)', borderColor: form.senha ? undefined : 'rgba(255,200,0,0.2)' }}
              />
            </div>
          </div>

          {/* Credentials hint */}
          {!form.usuario && (
            <div style={{
              padding: '10px 14px',
              background: 'rgba(255,170,0,0.06)',
              border: '1px solid rgba(255,170,0,0.2)',
              borderRadius: 'var(--radius-md)',
              fontSize: 12,
              color: 'var(--brand-warning)',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}>
              ⚠️ Informe o usuário SAP para salvar a conexão
            </div>
          )}
          {form.usuario && !form.senha && initial.id && (
            <div style={{
              padding: '10px 14px',
              background: 'rgba(0,200,255,0.06)',
              border: '1px solid rgba(0,200,255,0.15)',
              borderRadius: 'var(--radius-md)',
              fontSize: 12,
              color: 'var(--text-secondary)',
            }}>
              🔒 Senha atual mantida. Preencha apenas para alterar.
            </div>
          )}

          {/* Test result */}
          {testResult && (
            <div style={{
              padding: '10px 14px',
              background: testResult === 'success' ? 'rgba(0,255,136,0.08)' : 'rgba(255,71,87,0.08)',
              border: `1px solid ${testResult === 'success' ? 'rgba(0,255,136,0.2)' : 'rgba(255,71,87,0.2)'}`,
              borderRadius: 'var(--radius-md)',
              fontSize: 13,
              color: testResult === 'success' ? 'var(--brand-accent)' : 'var(--brand-danger)',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}>
              {testResult === 'success'
                ? `✅ Conexão RFC bem-sucedida com ${form.system_id} (${form.host}:${form.porta})`
                : `❌ ${testError || 'Falha na conexão — verifique credenciais e disponibilidade do sistema'}`}
            </div>
          )}

          {/* Protocolo (hidden by default, advanced) */}
          <details style={{ fontSize: 13 }}>
            <summary style={{ cursor: 'pointer', color: 'var(--text-muted)', userSelect: 'none' }}>
              ⚙️ Configurações avançadas
            </summary>
            <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="form-group">
                <label className="form-label">Protocolo</label>
                <select className="form-input" value={form.protocolo} onChange={(e) => set('protocolo', e.target.value)}>
                  <option value="RFC">RFC (padrão)</option>
                  <option value="REST">REST / ODATA</option>
                  <option value="SOAP">SOAP</option>
                </select>
              </div>
            </div>
          </details>

          {/* Actions */}
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 4 }}>
            <button className="btn btn-secondary" onClick={onClose}>Cancelar</button>
            <button
              className="btn btn-secondary"
              onClick={handleTest}
              disabled={testing || !canTest}
              title={!canTest ? 'Informe usuário e senha primeiro' : ''}
              style={{ opacity: !canTest ? 0.5 : 1 }}
            >
              {testing ? (
                <><span className="spinner" style={{ width: 13, height: 13 }} /> Testando RFC...</>
              ) : '🔍 Testar Conexão'}
            </button>
            <button
              className="btn btn-primary"
              disabled={!canTest}
              onClick={handleSave}
              title={!canTest ? 'Informe usuário e senha primeiro' : ''}
              style={{ opacity: !canTest ? 0.5 : 1 }}
            >
              💾 Salvar Conexão
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── Main Page ────────────────────────────────────── */
export function Connections() {
  const [modalOpen, setModalOpen] = useState(false);
  const [modalInitial, setModalInitial] = useState<SapConnectionForm>(SAP_DEV_DEFAULTS);
  const [testing, setTesting] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, 'success' | 'fail'>>({});
  const [testMessages, setTestMessages] = useState<Record<string, string>>({});
  const { connections, saveConnection, deleteConnection } = useConnections();

  function openNew(defaults: SapConnectionForm = SAP_DEV_DEFAULTS) {
    setModalInitial({ ...defaults, id: undefined } as any);
    setModalOpen(true);
  }

  function openEdit(conn: any) {
    setModalInitial({
      nome: conn.nome || conn.name || '',
      tipo: conn.tipo,
      host: conn.host,
      instancia: conn.instancia || '00',
      porta: String(conn.porta),
      porta_http: String(conn.porta_http ?? '8000'),
      system_id: conn.system_id,
      cliente: conn.cliente || '',
      sap_router: conn.sap_router || '',
      protocolo: conn.protocolo || 'HTTP',
      usuario: conn.usuario || '',
      senha: '',
      id: conn.id,
    } as any);
    setModalOpen(true);
  }

  async function handleTest(id: string) {
    setTesting(id);
    setTestResults((prev) => { const n = {...prev}; delete n[id]; return n; });
    setTestMessages((prev) => { const n = {...prev}; delete n[id]; return n; });
    try {
      const r = await fetch(`http://localhost:3001/api/connections/${id}/test`, { method: 'POST' });
      const data = await r.json();
      setTestResults((prev) => ({ ...prev, [id]: data.status === 'SUCCESS' ? 'success' : 'fail' }));
      setTestMessages((prev) => ({ ...prev, [id]: data.message ?? '' }));
    } catch {
      setTestResults((prev) => ({ ...prev, [id]: 'fail' }));
      setTestMessages((prev) => ({ ...prev, [id]: 'Servidor não respondeu' }));
    }
    setTesting(null);
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Conexões SAP</h1>
          <p className="page-subtitle">Gerencie conexões com sistemas SAP (ECC, S/4HANA, BW)</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-secondary btn-sm" onClick={() => openNew(SAP_DEV_DEFAULTS)}
            title="Pré-configurado: ECC DEV 10.0.1.40">
            + ECC DEV
          </button>
          <button className="btn btn-secondary btn-sm" onClick={() => openNew(SAP_DS4_DEFAULTS)}
            title="Pré-configurado: S/4HANA DS4 192.168.102.212">
            + S/4 DS4
          </button>
          <button className="btn btn-primary btn-sm" onClick={() => openNew({ ...EMPTY_FORM })}>
            + Nova Conexão
          </button>
        </div>
      </div>

      {/* Summary */}
      <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)', marginBottom: 24 }}>
        {[
          { label: 'Total', value: String(connections.length), icon: '🔗', color: '#00c8ff' },
          { label: 'Ativas', value: String(connections.filter((c) => c.status === 'ativa').length), icon: '✅', color: '#00ff88' },
          { label: 'Inativas', value: String(connections.filter((c) => c.status !== 'ativa').length), icon: '⏸️', color: '#7f9bbc' },
        ].map((s) => (
          <div key={s.label} className="stat-card">
            <div className="stat-icon" style={{ background: s.color + '18' }}>{s.icon}</div>
            <div className="stat-value" style={{ fontSize: 22 }}>{s.value}</div>
            <div className="stat-label">{s.label}</div>
          </div>
        ))}
      </div>

      {/* Connections list */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {connections.map((conn) => (
          <div key={conn.id || conn.nome} className="card" style={{ padding: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '16px 20px' }}>
              {/* Type badge */}
              <div style={{
                width: 48, height: 48, borderRadius: 'var(--radius-md)',
                background: (TIPO_COLOR[conn.tipo] ?? '#7f9bbc') + '18',
                border: `1px solid ${(TIPO_COLOR[conn.tipo] ?? '#7f9bbc')}33`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                flexShrink: 0, fontSize: '11px', fontWeight: 800,
                color: TIPO_COLOR[conn.tipo] ?? '#7f9bbc', letterSpacing: '-0.3px',
              }}>
                {conn.tipo}
              </div>

              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <span style={{ fontWeight: 700, fontSize: 15 }}>{conn.nome}</span>
                  <span className={`badge ${STATUS_BADGE[conn.status || 'inativa']}`}>
                    <span className="badge-dot" />
                    {conn.status || 'inativa'}
                  </span>
                  {conn.versao_sap && (
                    <span className="badge badge-muted">{conn.versao_sap}</span>
                  )}
                </div>
                <div className="connection-info" style={{ marginTop: 4, display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                  <span>🖥 {conn.host}:{conn.porta}</span>
                  <span>🏢 SID: {conn.system_id}{conn.cliente ? ` | Client: ${conn.cliente}` : ''}</span>
                  {conn.sap_router && (
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--brand-primary)' }}>
                      🔀 {conn.sap_router}
                    </span>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleTest(conn.id!)}
                  style={{ minWidth: 95 }}
                >
                  {testing === conn.id ? (
                    <><span className="spinner" style={{ width: 12, height: 12 }} /> Testando</>
                  ) : '🔍 Testar'}
                </button>
                <button className="btn btn-ghost btn-sm" onClick={() => openEdit(conn)}>✏️ Editar</button>
                <button className="btn btn-ghost btn-sm" style={{ color: 'var(--brand-danger)' }} onClick={() => deleteConnection(conn.id!)}>🗑️</button>
              </div>
            </div>

            {/* RFC string footer */}
            <div style={{
              padding: '8px 20px', background: 'var(--bg-overlay)',
              borderTop: '1px solid var(--border-subtle)',
              fontSize: 12, color: 'var(--text-muted)',
              display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap',
            }}>
              <span>
                {conn.sap_router
                  ? <><span style={{ color: 'var(--text-muted)', marginRight: 6 }}>RFC String:</span>
                    <code style={{ color: 'var(--brand-primary)', fontSize: 11 }}>
                      {`${conn.sap_router}/H/${conn.host}/S/${conn.porta}`}
                    </code></>
                  : <span>RFC: <code style={{ color: 'var(--brand-primary)', fontSize: 11 }}>/H/{conn.host}/S/{conn.porta}</code></span>
                }
              </span>
              {conn.ultimo_teste && (
                <span style={{ marginLeft: 'auto' }}>
                  Último teste: {new Date(conn.ultimo_teste).toLocaleString('pt-BR')}
                </span>
              )}
              {!conn.ultimo_teste && !testResults[conn.id!] && (
                <span style={{ marginLeft: 'auto', color: 'var(--brand-warning)' }}>
                  ⚠️ Nunca testado — configure usuário e senha
                </span>
              )}
            </div>

            {/* Test result banner */}
            {testResults[conn.id!] && (
              <div style={{
                padding: '10px 20px',
                background: testResults[conn.id!] === 'success' ? 'rgba(0,255,136,0.07)' : 'rgba(255,71,87,0.07)',
                borderTop: `1px solid ${testResults[conn.id!] === 'success' ? 'rgba(0,255,136,0.18)' : 'rgba(255,71,87,0.18)'}`,
                fontSize: 13,
                color: testResults[conn.id!] === 'success' ? 'var(--brand-accent)' : 'var(--brand-danger)',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                borderRadius: '0 0 var(--radius-lg) var(--radius-lg)',
              }}>
                {testResults[conn.id!] === 'success'
                  ? `✅ ${testMessages[conn.id!] || `Conexão bem-sucedida com ${conn.nome}`}`
                  : `❌ ${testMessages[conn.id!] || 'Falha na conexão — verifique credenciais'}`
                }
              </div>
            )}
          </div>
        ))}
      </div>

      {/* MCP snippet */}
      <div className="card" style={{ marginTop: 24 }}>
        <div className="card-header">
          <div className="card-title">⚙️ Configuração MCP (Claude Desktop / Cursor)</div>
        </div>
        <div className="code-block">
          {`{
  "mcpServers": {
    "daidesenv": {
      "command": "node",
      "args": ["./apps/server/dist/index.js"],
      "env": {
        "SUPABASE_URL": "https://yyvbvuttrflbokheoqbd.supabase.co",
        "SAP_RFC_ENABLED": "true"
      }
    }
  }
}`}
        </div>
      </div>

      {/* Modal */}
      <ConnectionModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        initial={modalInitial}
        onSave={saveConnection}
      />
    </>
  );
}
