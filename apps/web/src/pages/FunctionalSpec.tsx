import { useState, useRef, useEffect } from 'react';

/* ── Tool definitions ─────────────────────────────────────────── */
type SourceMode = 'sap' | 'file';

interface ToolDef {
  id: string;
  name: string;
  icon: string;
  desc: string;
  badge: string;
  badgeClass: string;
  supportsFile?: boolean;
  fields: {
    key: string;
    label: string;
    type: 'text' | 'select' | 'textarea' | 'sap_conn';
    placeholder?: string;
    options?: string[];
    onlyMode?: SourceMode;
  }[];
}

const SPEC_TOOL: ToolDef = {
  id: 'generate_functional_spec',
  name: 'generate_functional_spec',
  icon: '📝',
  desc: 'Converte código fonte ou descrições verbais em especificações funcionais estruturadas (EF/ET)',
  badge: 'P1 — Isolar',
  badgeClass: 'badge-purple',
  supportsFile: true,
  fields: [
    { key: 'sap_connection_id', label: 'Conexão SAP (Opcional)', type: 'sap_conn', onlyMode: 'sap' },
    { key: 'program_name',      label: 'Nome do Programa ABAP', type: 'text', placeholder: 'ZFIR0012', onlyMode: 'sap' },
    { key: 'input_content',     label: 'Objetivo da Especificação / Regras de Negócio', type: 'textarea', placeholder: 'Descreva detalhadamente o que o programa deve fazer, regras de cálculo, tabelas envolvidas e validações necessárias...' },
    { key: 'provider',          label: 'Provedor de IA', type: 'select', options: ['gemini', 'gemini-flash', 'anthropic', 'deepseek'] },
  ],
};

interface UploadedFile {
  name: string;
  content: string;
  size: number;
}

export function FunctionalSpec() {
  const [sourceMode, setSourceMode] = useState<SourceMode>('file');
  const [formData, setFormData] = useState<Record<string, any>>({ 
    provider: 'gemini',
    input_type: 'TEXT'
  });
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  
  // Telemetry
  const [jobCreatedAt, setJobCreatedAt] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let timer: any;
    if (loading && jobCreatedAt) {
      timer = setInterval(() => {
        const diff = Date.now() - new Date(jobCreatedAt).getTime();
        setElapsed(diff);
      }, 100);
    }
    return () => clearInterval(timer);
  }, [loading, jobCreatedAt]);

  const handleFilesDrop = (files: FileList) => {
    Array.from(files).forEach(file => {
      const reader = new FileReader();
      reader.onload = (e) => {
        setUploadedFiles(prev => [...prev, {
          name: file.name,
          content: e.target?.result as string,
          size: file.size
        }]);
      };
      reader.readAsText(file);
    });
  };

  const handleRun = async () => {
    setLoading(true);
    setResult(null);
    setError(null);
    setJobCreatedAt(new Date().toISOString());
    setElapsed(0);

    try {
      const payload = {
        ...formData,
        files: sourceMode === 'file' ? uploadedFiles : [],
        input_type: sourceMode === 'file' ? 'TEXT' : 'TEXT' 
      };

      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/tools/generate_functional_spec`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ params: payload, files: payload.files })
      });

      if (!response.ok) throw new Error(`Erro na API: ${response.statusText}`);
      
      const data = await response.json();
      setResult(JSON.stringify(data));
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fmtElapsed = (ms: number) => (ms / 1000).toFixed(1) + 's';

  return (
    <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
      
      {/* ── Page Header ── */}
      <header className="page-header">
        <div>
          <h1 className="page-title">
            <span style={{ fontSize: '32px', marginRight: '12px' }}>{SPEC_TOOL.icon}</span> 
            Especificação Funcional AI
          </h1>
          <p className="page-subtitle">{SPEC_TOOL.desc}</p>
        </div>
        <div style={{ textAlign: 'right' }}>
          <span className={`badge ${SPEC_TOOL.badgeClass}`}>{SPEC_TOOL.badge}</span>
          <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '8px', fontFamily: 'var(--font-mono)' }}>
            S/4HANA COMPLIANT V2.6
          </div>
        </div>
      </header>

      <div style={{ display: 'grid', gap: '24px' }}>
        
        {/* ── Configuration Card ── */}
        <div className="card">
          <div style={{ display: 'grid', gap: '24px' }}>
            
            {/* Mode Switcher */}
            <div className="form-group">
              <label className="form-label">Origem do Contexto</label>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button 
                  onClick={() => setSourceMode('sap')}
                  className={`btn ${sourceMode === 'sap' ? 'btn-primary' : 'btn-secondary'}`}
                >
                  🔗 Conexão SAP
                </button>
                <button 
                  onClick={() => setSourceMode('file')}
                  className={`btn ${sourceMode === 'file' ? 'btn-primary' : 'btn-secondary'}`}
                >
                  📂 Arquivos Locais
                </button>
              </div>
            </div>

            {/* Fields Grid */}
            <div className="grid-2">
              {SPEC_TOOL.fields.map(field => {
                if (field.onlyMode && field.onlyMode !== sourceMode) return null;
                const isFullWidth = field.type === 'textarea';
                return (
                  <div key={field.key} className="form-group" style={{ gridColumn: isFullWidth ? '1 / -1' : 'auto' }}>
                    <label className="form-label">{field.label}</label>
                    {field.type === 'textarea' ? (
                      <textarea
                        className="form-input"
                        style={{ minHeight: '120px', resize: 'vertical' }}
                        placeholder={field.placeholder}
                        value={formData[field.key] || ''}
                        onChange={e => setFormData({ ...formData, [field.key]: e.target.value })}
                      />
                    ) : field.type === 'select' ? (
                      <select
                        className="form-input"
                        value={formData[field.key] || ''}
                        onChange={e => setFormData({ ...formData, [field.key]: e.target.value })}
                      >
                        {field.options?.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                      </select>
                    ) : (
                      <input
                        type="text"
                        className="form-input"
                        placeholder={field.placeholder}
                        value={formData[field.key] || ''}
                        onChange={e => setFormData({ ...formData, [field.key]: e.target.value })}
                      />
                    )}
                  </div>
                );
              })}
            </div>

            {/* Drop Zone */}
            {sourceMode === 'file' && (
              <div 
                onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={e => { e.preventDefault(); setIsDragging(false); handleFilesDrop(e.dataTransfer.files); }}
                onClick={() => fileInputRef.current?.click()}
                style={{
                  border: `2px dashed ${isDragging ? 'var(--brand-primary)' : 'var(--border-default)'}`,
                  borderRadius: 'var(--radius-lg)',
                  padding: '40px',
                  textAlign: 'center',
                  background: isDragging ? 'var(--bg-hover)' : 'var(--bg-overlay)',
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
              >
                <input type="file" ref={fileInputRef} className="hidden" multiple onChange={e => e.target.files && handleFilesDrop(e.target.files)} />
                <div style={{ fontSize: '32px', marginBottom: '12px' }}>📤</div>
                <div className="form-label" style={{ marginBottom: '4px' }}>Arraste seus arquivos ABAP aqui</div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>SDR_SALES_REPORT.txt, ZFII001.abap etc.</div>
                
                {uploadedFiles.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '16px', justifyContent: 'center' }}>
                    {uploadedFiles.map((f, i) => (
                      <span key={i} className="badge badge-info" style={{ fontFamily: 'var(--font-mono)' }}>
                        📄 {f.name}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Action Bar */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
              <button
                onClick={handleRun}
                disabled={loading}
                className="btn btn-primary btn-lg"
                style={{ minWidth: '200px', justifyContent: 'center' }}
              >
                {loading ? (
                  <><div className="spinner" style={{ width: '16px', height: '16px' }} /> Processando...</>
                ) : (
                  <>⚡ Gerar Especificação</>
                )}
              </button>

              {loading && (
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: 'var(--text-muted)', marginBottom: '8px', fontFamily: 'var(--font-mono)' }}>
                    <span>IA ANALISANDO REQUISITOS</span>
                    <span>{fmtElapsed(elapsed)}</span>
                  </div>
                  <div style={{ height: '4px', background: 'var(--border-subtle)', borderRadius: '2px', overflow: 'hidden' }}>
                    <div style={{ width: '100%', height: '100%', background: 'var(--brand-primary)', animation: 'pulse 2s infinite' }} />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ── Error Message ── */}
        {error && (
          <div className="card" style={{ borderColor: 'var(--brand-dot)', background: 'rgba(239, 70, 60, 0.05)' }}>
            <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
              <span style={{ fontSize: '20px' }}>⚠️</span>
              <div>
                <div style={{ fontWeight: '700', color: 'var(--brand-dot)', fontSize: '14px' }}>Falha na Execução</div>
                <div style={{ fontSize: '12px', color: 'var(--text-primary)', opacity: 0.8 }}>{error}</div>
              </div>
            </div>
          </div>
        )}

        {/* ── Results Display ── */}
        {result && (() => {
          const parsed = JSON.parse(result);
          const specData = parsed.specification || parsed.spec || {};
          const downloadFilename = `FUNCSPEC_${specData.title?.replace(/\s+/g, '_') || 'DOCUMENT'}.docx`;

          const handleDownload = async () => {
            if (parsed.word_document) {
              try {
                const base64Data = parsed.word_document.replace(/\s/g, '');
                const blob = await fetch(`data:application/vnd.openxmlformats-officedocument.wordprocessingml.document;base64,${base64Data}`).then(res => res.blob());
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.style.display = 'none';
                a.href = url;
                a.download = downloadFilename;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
              } catch (err) {
                console.error('Erro no download:', err);
                alert('Falha ao processar o arquivo Word.');
              }
            }
          };

          return (
            <div style={{ display: 'grid', gap: '32px', animation: 'fadeIn 0.5s ease-out' }}>
              
              {/* Premium Preview Card */}
              <div className="card" style={{ background: '#ffffff', color: '#1a1a1a', padding: '40px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid #eee', paddingBottom: '24px', marginBottom: '32px' }}>
                  <div>
                    <span className="badge badge-purple" style={{ marginBottom: '12px' }}>RESULTADO AI</span>
                    <h2 style={{ fontSize: '28px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '-0.5px' }}>
                      {specData.title || 'Especificação Técnica'}
                    </h2>
                    <div style={{ display: 'flex', gap: '16px', fontSize: '11px', color: '#888', fontWeight: '700', marginTop: '8px', textTransform: 'uppercase' }}>
                      <span>VERSÃO {specData.version || '1.0'}</span>
                      <span>•</span>
                      <span>{new Date().toLocaleDateString('pt-BR')}</span>
                    </div>
                  </div>
                  
                  {parsed.word_document && (
                    <button onClick={handleDownload} className="btn btn-primary" style={{ padding: '12px 24px' }}>
                      📥 Baixar Documento Word
                    </button>
                  )}
                </div>

                <div style={{ display: 'grid', gap: '40px' }}>
                  {/* Overview */}
                  {specData.overview && (
                    <section>
                      <h3 style={{ fontSize: '11px', fontWeight: '800', color: 'var(--brand-primary)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '16px', borderBottom: '2px solid var(--bg-base)', paddingBottom: '4px', display: 'inline-block' }}>
                        01. Visão Geral
                      </h3>
                      <p style={{ fontSize: '16px', lineHeight: '1.7', color: '#444' }}>{specData.overview.description}</p>
                      {specData.overview.business_value && (
                        <div style={{ marginTop: '16px', padding: '16px', background: 'var(--bg-base)', borderLeft: '4px solid var(--brand-primary)', borderRadius: '0 8px 8px 0' }}>
                          <span style={{ fontSize: '10px', fontWeight: '800', color: 'var(--brand-primary)', display: 'block', marginBottom: '4px' }}>VALOR DE NEGÓCIO</span>
                          <p style={{ fontSize: '13px', fontStyle: 'italic', color: '#666' }}>{specData.overview.business_value}</p>
                        </div>
                      )}
                    </section>
                  )}

                  {/* Requirements */}
                  {specData.requirements?.length > 0 && (
                    <section>
                      <h3 style={{ fontSize: '11px', fontWeight: '800', color: 'var(--brand-primary)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '16px', borderBottom: '2px solid var(--bg-base)', paddingBottom: '4px', display: 'inline-block' }}>
                        02. Requisitos Analisados
                      </h3>
                      <div className="grid-2">
                        {specData.requirements.map((req: any, i: number) => (
                          <div key={i} style={{ padding: '16px', border: '1px solid #eee', borderRadius: '12px', background: '#fcfcfc' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                              <span style={{ fontSize: '10px', fontFamily: 'var(--font-mono)', padding: '2px 6px', background: '#eee', borderRadius: '4px' }}>{req.id || `REQ-${i+1}`}</span>
                              <span className={`badge ${req.priority === 'HIGH' ? 'badge-danger' : 'badge-muted'}`} style={{ fontSize: '9px' }}>{req.priority || 'MEDIUM'}</span>
                            </div>
                            <p style={{ fontWeight: '600', fontSize: '14px', color: '#222' }}>{req.description}</p>
                            <div style={{ fontSize: '10px', color: '#aaa', marginTop: '8px', fontWeight: '700' }}>TIPO: {req.type}</div>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* AFS Mapping */}
                  {specData.afs_mapping?.length > 0 && (
                    <section style={{ background: 'rgba(196, 40, 40, 0.03)', padding: '24px', borderRadius: '16px', border: '1px solid rgba(196, 40, 40, 0.1)' }}>
                      <h3 style={{ fontSize: '11px', fontWeight: '800', color: 'var(--brand-primary)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span>🚨</span> Mapeamento AFS para S/4HANA
                      </h3>
                      <div className="table-wrapper" style={{ background: '#fff' }}>
                        <table>
                          <thead>
                            <tr>
                              <th>Campo Legado (AFS)</th>
                              <th>Equivalente S/4HANA</th>
                              <th>Nota de Transição</th>
                            </tr>
                          </thead>
                          <tbody>
                            {specData.afs_mapping.map((map: any, i: number) => (
                              <tr key={i}>
                                <td style={{ fontFamily: 'var(--font-mono)', fontSize: '12px' }}>{map.legacy_field}</td>
                                <td style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--brand-teal)', fontWeight: '700' }}>{map.s4_equivalent}</td>
                                <td style={{ fontSize: '12px', fontStyle: 'italic' }}>{map.note}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  )}
                </div>
              </div>

              {/* Sanitized Binary Content */}
              <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '24px' }}>
                <div className="form-label" style={{ marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span>💾</span> Log de Saída Estruturado (Omitindo Binários)
                </div>
                <div 
                  className="code-block"
                  style={{ maxHeight: '300px', whiteSpace: 'pre-wrap', wordBreak: 'break-word', opacity: 0.8 }}
                >
                  {(() => {
                    const { word_document, abap_code, ...rest } = parsed;
                    return JSON.stringify(rest, null, 2);
                  })()}
                  {"\n\n/* [Campo word_document (Base64) omitido da visualização para performance] */"}
                </div>
              </div>

            </div>
          );
        })()}

      </div>

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .hidden { display: none; }
      `}</style>
    </div>
  );
}
