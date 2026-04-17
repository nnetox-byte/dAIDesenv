import { useState, useEffect } from 'react';

type Section = 'mcp' | 'api' | 'security' | 'about';

const SECTIONS: { id: Section; label: string; icon: string }[] = [
  { id: 'mcp', label: 'Servidor MCP', icon: '🤖' },
  { id: 'api', label: 'APIs & Tokens', icon: '🔑' },
  { id: 'security', label: 'Segurança', icon: '🛡️' },
  { id: 'about', label: 'Sobre', icon: 'ℹ️' },
];

interface SettingsData {
  mcpUrl: string;
  supabaseUrl: string;
  sapRfcEnabled: string;
  anthropicKey: string;
  openaiKey: string;
  defaultModel: string;
  rateLimit: string;
}

const DEFAULT_SETTINGS: SettingsData = {
  mcpUrl: 'http://localhost:3001',
  supabaseUrl: 'https://yyvbvuttrflbokheoqbd.supabase.co',
  sapRfcEnabled: 'false',
  anthropicKey: '',
  openaiKey: '',
  defaultModel: 'claude-3-5-sonnet-20241022',
  rateLimit: '100',
};

export function Settings() {
  const [section, setSection] = useState<Section>('mcp');
  const [saved, setSaved] = useState(false);
  const [settings, setSettings] = useState<SettingsData>(DEFAULT_SETTINGS);

  // Load settings from localStorage on mount
  useEffect(() => {
    try {
      const savedSettings = localStorage.getItem('daidesenv_settings');
      if (savedSettings) {
        setSettings({ ...DEFAULT_SETTINGS, ...JSON.parse(savedSettings) });
      }
    } catch (e) {
      console.error('Failed to load settings:', e);
    }
  }, []);

  function handleSave() {
    try {
      localStorage.setItem('daidesenv_settings', JSON.stringify(settings));
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      console.error('Failed to save settings:', e);
    }
  }

  const handleChange = (field: keyof SettingsData, value: string) => {
    setSettings(prev => ({ ...prev, [field]: value }));
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Configurações</h1>
          <p className="page-subtitle">Configurações globais da plataforma dAIDesenv</p>
        </div>
        {saved && <div className="badge badge-success">✅ Salvo com sucesso</div>}
      </div>

      <div className="grid-2" style={{ alignItems: 'start', gap: 24 }}>
        {/* Left nav */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, gridColumn: '1 / 2', maxWidth: 200 }}>
          {SECTIONS.map((s) => (
            <button
              key={s.id}
              onClick={() => setSection(s.id)}
              className={`sidebar-link ${section === s.id ? 'active' : ''}`}
              style={{ width: '100%', cursor: 'pointer', background: 'transparent', border: 'none' }}
            >
              <span style={{ fontSize: 16 }}>{s.icon}</span>
              {s.label}
            </button>
          ))}
        </div>

        {/* Right panel */}
        <div style={{ gridColumn: '2 / -1' }}>
          {section === 'mcp' && (
            <div className="card">
              <div className="card-header">
                <div className="card-title">🤖 Servidor MCP</div>
                <div className="card-subtitle">Configuração do Model Context Protocol Server</div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="form-group">
                  <label className="form-label">URL do MCP Server</label>
                  <input 
                    className="form-input" 
                    value={settings.mcpUrl} 
                    onChange={(e) => handleChange('mcpUrl', e.target.value)} 
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Supabase URL</label>
                  <input 
                    className="form-input" 
                    value={settings.supabaseUrl} 
                    onChange={(e) => handleChange('supabaseUrl', e.target.value)}
                    style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }} 
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">SAP RFC Habilitado</label>
                  <select 
                    className="form-input"
                    value={settings.sapRfcEnabled}
                    onChange={(e) => handleChange('sapRfcEnabled', e.target.value)}
                  >
                    <option value="false">Desabilitado (modo mock)</option>
                    <option value="true">Habilitado (requer SAP NWRFC SDK)</option>
                  </select>
                </div>

                <div style={{ padding: '12px 16px', background: 'var(--bg-base)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)' }}>
                  <div className="form-label" style={{ marginBottom: 8 }}>Configuração para Claude Desktop / Cursor IDE</div>
                  <div className="code-block" style={{ fontSize: 12 }}>
{`{
  "mcpServers": {
    "daidesenv": {
      "command": "node",
      "args": ["./apps/server/dist/index.js"],
      "env": {
        "SUPABASE_URL": "https://yyvbvuttrflbokheoqbd.supabase.co",
        "SAP_RFC_ENABLED": "false"
      }
    }
  }
}`}
                  </div>
                </div>

                <button className="btn btn-primary" style={{ alignSelf: 'flex-start' }} onClick={handleSave}>
                  💾 Salvar Configurações
                </button>
              </div>
            </div>
          )}

          {section === 'api' && (
            <div className="card">
              <div className="card-header">
                <div className="card-title">🔑 APIs & Tokens</div>
                <div className="card-subtitle">Chaves de API dos serviços de IA</div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="form-group">
                  <label className="form-label">Google Gemini API Key</label>
                  <input 
                    className="form-input" 
                    type="password" 
                    placeholder="AIza..."
                    value={settings.anthropicKey}
                    onChange={(e) => handleChange('anthropicKey', e.target.value)}
                    style={{ fontFamily: 'var(--font-mono)' }} 
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Anthropic API Key (Claude - fallback)</label>
                  <input 
                    className="form-input" 
                    type="password" 
                    placeholder="sk-ant-..."
                    value={settings.openaiKey}
                    onChange={(e) => handleChange('openaiKey', e.target.value)}
                    style={{ fontFamily: 'var(--font-mono)' }} 
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Modelo Padrão (Gemini)</label>
                  <select 
                    className="form-input"
                    value={settings.defaultModel}
                    onChange={(e) => handleChange('defaultModel', e.target.value)}
                  >
                    <option value="gemini-2.5-pro">gemini-2.5-pro</option>
                    <option value="gemini-2.0-flash">gemini-2.0-flash</option>
                    <option value="gemini-1.5-pro">gemini-1.5-pro</option>
                  </select>
                </div>
                <button className="btn btn-primary" style={{ alignSelf: 'flex-start' }} onClick={handleSave}>
                  💾 Salvar Chaves
                </button>
              </div>
            </div>
          )}

          {section === 'security' && (
            <div className="card">
              <div className="card-header">
                <div className="card-title">🛡️ Segurança</div>
                <div className="card-subtitle">Criptografia e controle de acesso</div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {[
                    { label: 'Criptografia em repouso', value: 'AES-256-GCM', icon: '✅' },
                    { label: 'Transport Layer Security', value: 'TLS 1.3', icon: '✅' },
                    { label: 'Row Level Security (RLS)', value: 'Habilitado — Supabase', icon: '✅' },
                    { label: 'LGPD Compliance', value: 'Dados mascarados em logs', icon: '✅' },
                  ].map((item) => (
                    <div key={item.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: 'var(--bg-overlay)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
                      <span style={{ fontSize: 14, color: 'var(--text-secondary)' }}>{item.label}</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <code style={{ fontSize: 12, color: 'var(--brand-accent)' }}>{item.value}</code>
                        <span>{item.icon}</span>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="form-group">
                  <label className="form-label">Rate Limit (req/min por usuário)</label>
                  <input 
                    className="form-input" 
                    type="number" 
                    value={settings.rateLimit}
                    onChange={(e) => handleChange('rateLimit', e.target.value)}
                  />
                </div>
                <button className="btn btn-primary" style={{ alignSelf: 'flex-start' }} onClick={handleSave}>
                  💾 Salvar
                </button>
              </div>
            </div>
          )}

          {section === 'about' && (
            <div className="card">
              <div className="card-header">
                <div className="card-title">ℹ️ Sobre o dAIDesenv</div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {[
                  ['Versão', '0.1.0 — MVP'],
                  ['MCP SDK', '@modelcontextprotocol/sdk 1.x'],
                  ['Backend', 'Hono + Node.js 20 LTS'],
                  ['Banco de dados', 'Supabase PostgreSQL (sa-east-1)'],
                  ['Frontend', 'React 18 + Vite'],
                  ['IA', 'Claude 3.5 Sonnet / Opus (Anthropic)'],
                  ['Criptografia', 'AES-256-GCM (node:crypto)'],
                  ['Project ID', 'yyvbvuttrflbokheoqbd'],
                ].map(([k, v]) => (
                  <div key={k} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border-subtle)' }}>
                    <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>{k}</span>
                    <span style={{ color: 'var(--text-primary)', fontSize: 13, fontFamily: 'var(--font-mono)' }}>{v}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
