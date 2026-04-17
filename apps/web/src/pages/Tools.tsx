import { useState, useRef, useEffect } from 'react';

/* ── SAP Connections (shared mock — em prod viria do Supabase) ── */
// Removed static SAP_CONNECTIONS mock

/* ── Tool definitions ─────────────────────────────────────────── */
type SourceMode = 'sap' | 'file';

interface ToolDef {
  id: string;
  name: string;
  icon: string;
  desc: string;
  badge: string;
  badgeClass: string;
  supportsFile?: boolean; // can receive ABAP source from file upload
  fields: {
    key: string;
    label: string;
    type: 'text' | 'select' | 'textarea' | 'sap_conn';
    placeholder?: string;
    options?: string[];
    onlyMode?: SourceMode; // restrict field to a mode
  }[];
}

const TOOLS: ToolDef[] = [
  {
    id: 'refactor_abap',
    name: 'refactor_abap',
    icon: '🔄',
    desc: 'Refatora código ABAP legado para padrão S/4HANA (ABAP OO, CDS Views, RAP)',
    badge: 'P1 — MVP',
    badgeClass: 'badge-success',
    supportsFile: true,
    fields: [
      { key: 'sap_connection_id', label: 'Conexão SAP', type: 'sap_conn', onlyMode: 'sap' },
      { key: 'program_name',      label: 'Nome do Programa', type: 'text', placeholder: 'ZSDR0045', onlyMode: 'sap' },
      { key: 'target_version',    label: 'Versão Alvo', type: 'select', options: ['S4HANA_2023', 'S4HANA_2022', 'S4HANA_2021'] },
      { key: 'refactoring_scope', label: 'Escopo', type: 'select', options: ['FULL', 'PARTIAL', 'ANALYSIS_ONLY'] },
      { key: 'provider',          label: 'Provedor de IA', type: 'select', options: ['gemini', 'gemini-flash', 'anthropic', 'deepseek'] },
    ],
  },
  {
    id: 'debug_abap_program',
    name: 'debug_abap_program',
    icon: '🐛',
    desc: 'Analisa programa ABAP para detectar bugs, performance e vulnerabilidades',
    badge: 'P2',
    badgeClass: 'badge-info',
    supportsFile: true,
    fields: [
      { key: 'sap_connection_id', label: 'Conexão SAP', type: 'sap_conn', onlyMode: 'sap' },
      { key: 'program_name',      label: 'Nome do Programa', type: 'text', placeholder: 'ZFIR0012', onlyMode: 'sap' },
      { key: 'analysis_type',     label: 'Tipo de Análise', type: 'select', options: ['FULL', 'PERFORMANCE', 'SECURITY', 'LOGIC'] },
      { key: 'provider',          label: 'Provedor de IA', type: 'select', options: ['gemini', 'gemini-flash', 'anthropic', 'deepseek'] },
    ],
  },
  {
    id: 'generate_fiori_app',
    name: 'generate_fiori_app',
    icon: '🎨',
    desc: 'Gera aplicação SAP Fiori completa (Elements ou Freestyle) com integração SAP',
    badge: 'P2',
    badgeClass: 'badge-info',
    supportsFile: true,
    fields: [
      { key: 'sap_connection_id', label: 'Conexão SAP (opcional)', type: 'sap_conn', onlyMode: 'sap' },
      { key: 'app_name',          label: 'Nome da Aplicação', type: 'text', placeholder: 'ZSD_ORDERS_LIST' },
      { key: 'app_type',          label: 'Tipo de App', type: 'select', options: ['ELEMENTS', 'FREESTYLE'] },
      { key: 'odata_service',     label: 'Serviço OData / CDS View', type: 'text', placeholder: 'ZSD_SALES_ORDERS_SRV' },
      { key: 'features',          label: 'Funcionalidades', type: 'select', options: ['READ_ONLY', 'CRUD', 'READ_EXPORT', 'READ_SEARCH_FILTER'] },
      { key: 'app_description',   label: 'Descrição / Requisitos da App', type: 'textarea', placeholder: 'Descreva o objetivo da aplicação, as telas necessárias, regras de negócio, campos obrigatórios, filtros, ações do usuário...' },
      { key: 'provider',          label: 'Provedor de IA', type: 'select', options: ['gemini', 'gemini-flash', 'anthropic', 'deepseek'] },
    ],
  },
];

/* ── File uploaded source ─────────────────────────────────────── */
interface UploadedFile {
  name: string;
  content: string;
  size: number;
}

/* ── Tool Executor Component ──────────────────────────────────── */
export function Tools() {
  const [connections, setConnections] = useState<any[]>([]);
  const [activeToolId, setActiveToolId] = useState<string | null>(null);
  const [formValues, setFormValues]     = useState<Record<string, string>>({});
  const [sourceMode, setSourceMode]     = useState<SourceMode>('sap');
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const [isDragging, setIsDragging]     = useState(false);
  const [generatingSpec, setGeneratingSpec] = useState(false);
  const [result, setResult]             = useState<string | null>(null);
  const [loading, setLoading]           = useState(false);
  const [isReadingFiles, setIsReadingFiles] = useState(false);
  const [progress, setProgress]          = useState<number>(0);
  const [progressStatus, setProgressStatus] = useState<string>('');
  const [pipelineSteps, setPipelineSteps] = useState<any[]>([]);
  const [jobStartedAt, setJobStartedAt]   = useState<string | null>(null);
  const [jobFinishedAt, setJobFinishedAt] = useState<string | null>(null);
  const [elapsed, setElapsed]             = useState<number>(0); // seconds
  const timerRef                          = useRef<ReturnType<typeof setInterval> | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const eventSourceRef = useRef<EventSource | null>(null);

  // Load connections: server (Supabase) first, fall back to localStorage
  useEffect(() => {
    const loadFromStorage = () => {
      try {
        const saved = localStorage.getItem('sap_connections');
        if (saved) setConnections(JSON.parse(saved));
      } catch { /* ignore */ }
    };

    fetch(`${import.meta.env.VITE_API_URL}/api/connections`)
      .then((r) => r.json())
      .then((data) => {
        if (data.status === 'SUCCESS' && data.connections?.length > 0) {
          setConnections(data.connections);
          localStorage.setItem('sap_connections', JSON.stringify(data.connections));
        } else {
          // Server returned empty — keep localStorage data
          loadFromStorage();
        }
      })
      .catch(loadFromStorage);
  }, []);

  const activeConnections = connections.filter((c) => c.status === 'ativa');
  const allConnections    = connections;

  const activeTool = TOOLS.find((t) => t.id === activeToolId);

  function handleSelect(toolId: string) {
    if (toolId === activeToolId) return; // Prevent clearing if already active
    
    const newTool = TOOLS.find(t => t.id === toolId);
    setActiveToolId(toolId);
    setFormValues({});
    setResult(null);
    setUploadedFiles([]);
    
    // Preserve sourceMode if the new tool supports it
    if (newTool) {
      if (sourceMode === 'file' && !newTool.supportsFile) {
        setSourceMode('sap');
      }
    }
  }

  function handleFilesDrop(files: FileList | null) {
    if (!files) return;
    setIsReadingFiles(true);

    // Safety timeout: destrava a UI se demorar mais de 10 segundos
    const timeout = setTimeout(() => {
      if (isReadingFiles) {
        console.warn('File reading timed out. Resetting state.');
        setIsReadingFiles(false);
      }
    }, 10000);

    const readers = Array.from(files).map(
      (file) =>
        new Promise<UploadedFile>((resolve) => {
          const reader = new FileReader();
          reader.onload = (e) => {
            const content = e.target?.result as string;
            if (file.size > 0 && (!content || content.length === 0)) {
              console.error(`O arquivo ${file.name} foi lido como vazio, embora tenha tamanho no disco. Verifique se ele está sincronizado no OneDrive.`);
            }
            resolve({ name: file.name, content: content || '', size: file.size });
          };
          reader.onerror = () => {
            console.error(`Erro ao ler o arquivo: ${file.name}`);
            resolve({ name: file.name, content: '', size: 0 });
          };
          reader.readAsText(file);
        })
    );

    Promise.all(readers).then((parsed) => {
      const validFiles = parsed.filter(f => f.size > 0 && f.content.length > 0);
      const emptyFiles = parsed.filter(f => f.size > 0 && f.content.length === 0);
      
      if (emptyFiles.length > 0) {
        alert(`Atenção: Os seguintes arquivos parecem estar vazios ou protegidos (OneDrive): ${emptyFiles.map(f => f.name).join(', ')}. Eles não serão processados.`);
      }
      
      setUploadedFiles((prev) => [...prev, ...validFiles]);
      setIsReadingFiles(false);
      clearTimeout(timeout);
    }).catch(err => {
      console.error('Falha ao processar arquivos:', err);
      setIsReadingFiles(false);
      clearTimeout(timeout);
    });
  }

  async function handleRun() {
    if (loading || isReadingFiles) {
      console.warn('Execution blocked: loading=%s, isReadingFiles=%s', loading, isReadingFiles);
      return;
    }
    setLoading(true);
    setResult(null);
    setProgress(0);
    setProgressStatus('');
    setPipelineSteps([]);
    setJobStartedAt(null);
    setJobFinishedAt(null);
    setElapsed(0);
    if (timerRef.current) clearInterval(timerRef.current);

    try {
      // FECHAR QUALQUER CONEXÃO SSE ANTIGA ANTES DE COMEÇAR (Prevenindo bloqueio de requests paralelos)
      if (eventSourceRef.current) {
        console.log('Fechando conexão SSE anterior...');
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
      
      if (!activeToolId) {
        throw new Error('Nenhuma ferramenta selecionada.');
      }

      // Initial validation: SAP mode
      if (sourceMode === 'sap' && !formValues['sap_connection_id'] && activeTool?.fields.some(f => f.type === 'sap_conn')) {
        throw new Error('Selecione uma conexão SAP antes de executar.');
      }

      // Initial validation: File mode
      const isCodeOnlyTool = ['refactor_abap', 'debug_abap_program'].includes(activeToolId);
      if (sourceMode === 'file' && uploadedFiles.length === 0 && isCodeOnlyTool) {
        throw new Error('Importe pelo menos um arquivo com código fonte ABAP.');
      }

      const isAiTool = ['refactor_abap', 'debug_abap_program', 'generate_functional_spec', 'generate_fiori_app'].includes(activeToolId);
      const isSpecTool = activeToolId === 'generate_functional_spec';
      const isFioriTool = activeToolId === 'generate_fiori_app';

      if (isSpecTool && sourceMode === 'file' && uploadedFiles.length === 0 && !formValues['input_content']?.trim()) {
        throw new Error('Importe arquivos ABAP ou descreva o processo de negócio no campo de texto.');
      }

      const shouldCallApi = isAiTool && (sourceMode === 'file' || (sourceMode === 'sap' && formValues.sap_connection_id) || isSpecTool || isFioriTool);

      if (shouldCallApi) {
        const jobId = crypto.randomUUID();
        
        try {
          const res = await fetch(`${import.meta.env.VITE_API_URL}/api/tools/${activeToolId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              files: uploadedFiles.length > 0 ? uploadedFiles : undefined,
              params: { ...formValues, jobId },
            }),
          });

          if (!res.ok) {
            const errBody = await res.json().catch(() => ({}));
            throw new Error(errBody.error_message || errBody.message || `Erro no servidor (${res.status})`);
          }

          const initialData = await res.json();
          
          if (activeToolId === 'refactor_abap' && (initialData.status === 'STARTED' || initialData.status === 'SUCCESS')) {
            setProgress(1); // Força visibilidade imediata
            setProgressStatus('Iniciando telemetria...');
            const ese = new EventSource(`${import.meta.env.VITE_API_URL}/api/progress/${jobId}`);
            eventSourceRef.current = ese;
            
            ese.onerror = () => {
              console.error('SSE Connection failed');
              setProgressStatus('Falha na telemetria (o job continua no backend)');
              ese.close();
              if (eventSourceRef.current === ese) eventSourceRef.current = null;
            };
          }
          
          if (initialData.status !== 'STARTED' && initialData.status !== 'SUCCESS') {
            setResult(JSON.stringify(initialData, null, 2));
            if (eventSourceRef.current) {
              eventSourceRef.current.close();
              eventSourceRef.current = null;
            }
            setLoading(false);
            return;
          }

          function saveOperationToHistory(data: any) {
            try {
              const opsStr = localStorage.getItem('daidesenv_ops');
              const localOps = opsStr ? JSON.parse(opsStr) : [];
              const isSapModeTool = sourceMode === 'sap' && ['refactor_abap', 'debug_abap_program', 'generate_functional_spec', 'generate_fiori_app'].includes(activeToolId || '');
              const objeto = isSapModeTool && formValues.program_name
                ? formValues.program_name
                : uploadedFiles.length > 0
                  ? uploadedFiles.map(f => f.name).join(', ')
                  : (formValues['input_content']?.substring(0, 40) + '...') || 'Texto livre';
              const abapCode = data.abap_code || data.refactored_code?.main_program || null;
              const specData = (data.spec_title || data.sections) ? data : null;
              const debugData = (data.debug_summary || data.issues || data.issues_found || data.program_info) ? data : null;
              const connectionLabel = sourceMode === 'sap' && formValues.sap_connection_id
                ? `SAP: ${allConnections.find(c => c.id === formValues.sap_connection_id)?.name || formValues.sap_connection_id}`
                : (uploadedFiles.length > 0 ? 'Arquivo Local' : 'Texto');

              localOps.unshift({
                id: crypto.randomUUID(),
                tool: activeToolId,
                objeto,
                status: data.status === 'SUCCESS' ? 'sucesso' : data.status === 'PARTIAL_SUCCESS' ? 'parcial' : 'falha',
                duracao: 'Gerado pela IA',
                agente: 'gemini-2.5-pro',
                conexao: connectionLabel,
                criado: new Date().toISOString(),
                resultado: JSON.stringify(data).substring(0, 500000),
                abap_code: abapCode ? String(abapCode).substring(0, 500000) : null,
                spec: specData ? { ...specData, word_document: data.word_document } : null,
                debug: debugData ? { ...debugData, word_document: data.word_document } : null,
                migration_guide: data.migration_guide ?? null,
                files_processed: data.files_processed ?? uploadedFiles.map(f => f.name),
              });
              localStorage.setItem('daidesenv_ops', JSON.stringify(localOps));
            } catch (e) {
              console.error('Failed to save to history:', e);
            }
          }

          if (initialData.status === 'STARTED' && eventSourceRef.current) {
            const ese = eventSourceRef.current;
            // Start wall-clock timer
            const t0 = Date.now();
            setJobStartedAt(new Date().toISOString());
            if (timerRef.current) clearInterval(timerRef.current);
            timerRef.current = setInterval(() => setElapsed(Math.floor((Date.now() - t0) / 1000)), 1000);

            ese.onmessage = (event: MessageEvent) => {
              try {
                const sseData = JSON.parse(event.data);
                if (sseData.percentage) setProgress(sseData.percentage);
                if (sseData.status) setProgressStatus(sseData.status);
                if (sseData.startedAt) setJobStartedAt(sseData.startedAt);
                if (sseData.steps) setPipelineSteps(sseData.steps);

                if (sseData.result) {
                  if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
                  setJobFinishedAt(new Date().toISOString());
                  setElapsed(Math.floor((Date.now() - t0) / 1000));
                  setResult(JSON.stringify(sseData.result, null, 2));
                  saveOperationToHistory(sseData.result);
                  setLoading(false);
                  ese.close();
                  if (eventSourceRef.current === ese) eventSourceRef.current = null;
                  setProgress(100);
                  setProgressStatus('Concluído');
                }
              } catch (e) {
                console.error('SSE Error:', e);
              }
            };
            return; // Don't reset loading yet, waiting for SSE
          } else if (initialData.status === 'SUCCESS') {
            setResult(JSON.stringify(initialData, null, 2));
            saveOperationToHistory(initialData);
            if (eventSourceRef.current) {
              eventSourceRef.current.close();
              eventSourceRef.current = null;
              setProgress(100);
              setProgressStatus('Finalizado');
              setTimeout(() => { setProgress(0); setProgressStatus(''); }, 2000);
            }
          }
        } catch (err) {
          if (eventSourceRef.current) {
            eventSourceRef.current.close();
            eventSourceRef.current = null;
          }
          setLoading(false); // Reset loading on inner error
          throw err;
        }
      } else {
        // Mock result path
        await new Promise((r) => setTimeout(r, 1800));
        const conn = allConnections.find((c) => c.id === formValues['sap_connection_id']);
        setResult(JSON.stringify({
          status: 'SUCCESS',
          operation_id: crypto.randomUUID(),
          tool: activeToolId,
          connection_used: conn?.name || 'Local',
          execution_time_ms: 1480,
          note: 'Este é um retorno simulado.'
        }, null, 2));
        setLoading(false); // Reset loading for mock
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      setResult(JSON.stringify({ status: 'ERROR', message: errMsg }, null, 2));
      setLoading(false); // Reset loading on global error
    }
  }

  /* ── Generate Functional Spec for Migration ── */
  const handleGenerateMigrationSpec = async () => {
    if (!result) return;
    setGeneratingSpec(true);
    try {
      const parsedData = JSON.parse(result);
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/tools/generate_migration_spec`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          params: {
            original_code: uploadedFiles[0]?.content || '',
            refactored_code: parsedData.abap_code || parsedData.refactored_code?.main_program || '',
            unresolved_errors: JSON.stringify(parsedData.unresolved_issues || parsedData.errors || []),
            migration_guide: JSON.stringify(parsedData.migration_guide || {}),
            provider: formValues.provider || 'gemini'
          }
        })
      });
      const data = await response.json();
      if (data.word_document) {
        try {
          const base64Data = data.word_document.replace(/\s/g, '');
          const blob = await fetch(`data:application/vnd.openxmlformats-officedocument.wordprocessingml.document;base64,${base64Data}`).then(res => res.blob());
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.style.display = 'none';
          a.href = url;
          a.download = `EF_MIGRACAO_${uploadedFiles[0]?.name?.split('.')[0] || 'PROGRAM'}.docx`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
        } catch (err) {
          console.error('Erro no download:', err);
          alert('Falha ao processar o arquivo Word de migração.');
        }
      }
    } catch (err) {
      console.error('Failed to generate migration spec:', err);
    } finally {
      setGeneratingSpec(false);
    }
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Ferramentas AI/MCP</h1>
          <p className="page-subtitle">
            {TOOLS.length} ferramentas disponíveis · {activeConnections.length} conexões ativas
          </p>
        </div>
        <div className="badge badge-info">MCP Protocol v1.0</div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '320px 1fr', gap: 20, alignItems: 'start' }}>
        {/* ── Tool list ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {TOOLS.map((tool) => {
            const isActive = activeToolId === tool.id;
            return (
              <button
                key={tool.id}
                onClick={() => handleSelect(tool.id)}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 12,
                  padding: '12px 14px',
                  background: isActive ? 'var(--bg-overlay)' : 'var(--bg-elevated)',
                  border: `1px solid ${isActive ? 'var(--border-strong)' : 'var(--border-subtle)'}`,
                  borderRadius: 'var(--radius-md)',
                  cursor: 'pointer',
                  textAlign: 'left',
                  width: '100%',
                  transition: 'all 200ms',
                }}
              >
                <span style={{ fontSize: 20, flexShrink: 0, marginTop: 1 }}>{tool.icon}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginBottom: 4 }}>
                    <div style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color: isActive ? 'var(--brand-primary)' : 'var(--text-primary)',
                      fontFamily: 'var(--font-mono)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}>
                      {tool.name}
                    </div>
                    <span className={`badge ${tool.badgeClass}`} style={{ fontSize: 10, flexShrink: 0 }}>
                      {tool.badge}
                    </span>
                  </div>
                  <div style={{
                    fontSize: 11,
                    color: 'var(--text-secondary)',
                    lineHeight: 1.4,
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical' as const,
                    overflow: 'hidden',
                  }}>
                    {tool.desc}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* ── Executor panel ── */}
        <div>
          {!activeTool ? (
            <div className="card">
              <div className="empty-state" style={{ padding: '48px 20px' }}>
                <div className="empty-state-icon">🤖</div>
                <div className="empty-state-title">Selecione uma ferramenta</div>
                <div className="empty-state-desc">
                  Clique em uma ferramenta à esquerda para configurar e executar via protocolo MCP
                </div>
              </div>
            </div>
          ) : (
            <div className="card">
              <div className="card-header">
                <div>
                  <div className="card-title" style={{ fontSize: 16 }}>
                    {activeTool.icon} <code style={{ fontFamily: 'var(--font-mono)', color: 'var(--brand-primary)' }}>{activeTool.name}</code>
                  </div>
                  <div className="card-subtitle">{activeTool.desc}</div>
                </div>
                <span className={`badge ${activeTool.badgeClass}`}>{activeTool.badge}</span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

                {/* ── Source mode toggle (only for tools that support file) ── */}
                {activeTool.supportsFile && (
                  <div>
                    <div className="form-label" style={{ marginBottom: 8 }}>Fonte do código ABAP</div>
                    <div style={{ display: 'flex', gap: 0, border: '1px solid var(--border-default)', borderRadius: 'var(--radius-md)', overflow: 'hidden', width: 'fit-content' }}>
                      {([['sap', '🔗 Conexão SAP'], ['file', '📂 Importar Arquivo']] as [SourceMode, string][]).map(([mode, label]) => (
                        <button
                          key={mode}
                          onClick={() => { setSourceMode(mode); setResult(null); }}
                          style={{
                            padding: '8px 18px',
                            fontSize: 13,
                            fontWeight: 600,
                            background: sourceMode === mode ? 'var(--brand-primary)' : 'var(--bg-overlay)',
                            color: sourceMode === mode ? '#04080f' : 'var(--text-secondary)',
                            border: 'none',
                            cursor: 'pointer',
                            transition: 'all 150ms',
                          }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* ── File import area ── */}
                {activeTool.supportsFile && sourceMode === 'file' && (
                  <div>
                    <div className="form-label" style={{ marginBottom: 8 }}>
                      Arquivos com código fonte ABAP (.txt, .abap, .prog)
                    </div>

                    {/* Drop zone */}
                    <div
                      onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                      onDragLeave={() => setIsDragging(false)}
                      onDrop={(e) => { e.preventDefault(); setIsDragging(false); handleFilesDrop(e.dataTransfer.files); }}
                      onClick={() => fileInputRef.current?.click()}
                      style={{
                        border: `2px dashed ${isDragging ? 'var(--brand-primary)' : 'var(--border-default)'}`,
                        borderRadius: 'var(--radius-lg)',
                        padding: '28px',
                        textAlign: 'center',
                        cursor: 'pointer',
                        background: isDragging ? 'rgba(0,200,255,0.06)' : 'var(--bg-base)',
                        transition: 'all 200ms',
                      }}
                    >
                      <div style={{ fontSize: 32, marginBottom: 8 }}>📂</div>
                      <div style={{ color: 'var(--text-primary)', fontWeight: 600, marginBottom: 4 }}>
                        Arraste os arquivos aqui ou clique para selecionar
                      </div>
                      <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                        Suporta múltiplos arquivos · .txt · .abap · .prog · sem limite de tamanho
                      </div>
                      <input
                        ref={fileInputRef}
                        type="file"
                        multiple
                        accept=".txt,.abap,.prog,.asx,.inc"
                        style={{ display: 'none' }}
                        onChange={(e) => handleFilesDrop(e.target.files)}
                      />
                    </div>

                    {/* File list */}
                    {uploadedFiles.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 10 }}>
                        {uploadedFiles.map((f, i) => (
                          <div key={i} style={{
                            display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px',
                            background: 'var(--bg-overlay)', borderRadius: 'var(--radius-md)',
                            border: '1px solid var(--border-subtle)',
                          }}>
                            <span style={{ fontSize: 16 }}>📄</span>
                            <div style={{ flex: 1 }}>
                              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{f.name}</div>
                              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                                {f.content.split('\n').length} linhas · {(f.size / 1024).toFixed(1)} KB
                              </div>
                            </div>
                            <button
                              className="btn btn-ghost btn-sm"
                              style={{ padding: '2px 6px', color: 'var(--brand-danger)' }}
                              onClick={() => setUploadedFiles((prev) => prev.filter((_, j) => j !== i))}
                            >✕</button>
                          </div>
                        ))}
                        <div style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'right' }}>
                          {uploadedFiles.length} arquivo(s) · {uploadedFiles.reduce((a, f) => a + f.content.split('\n').length, 0)} linhas totais
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* ── Dynamic fields ── */}
                {activeTool.fields
                  .filter((f) => !f.onlyMode || f.onlyMode === sourceMode)
                  .map((field) => (
                    <div key={field.key} className="form-group">
                      <label className="form-label">{field.label}</label>

                      {field.type === 'sap_conn' ? (
                        <select
                          className="form-input"
                          value={formValues[field.key] ?? ''}
                          onChange={(e) => setFormValues((prev) => ({ ...prev, [field.key]: e.target.value }))}
                        >
                          <option value="">— Selecione uma conexão SAP —</option>
                          {allConnections.map((conn) => (
                            <option key={conn.id} value={conn.id} disabled={conn.status !== 'ativa'}>
                              {conn.status === 'ativa' ? '✅' : '⏸'} {conn.name} ({conn.system_id} · {conn.tipo}){conn.status !== 'ativa' ? ' — inativa' : ''}
                            </option>
                          ))}
                        </select>
                      ) : field.type === 'select' ? (
                        <select
                          className="form-input"
                          value={formValues[field.key] ?? field.options![0]}
                          onChange={(e) => setFormValues((prev) => ({ ...prev, [field.key]: e.target.value }))}
                        >
                          {field.options!.map((o) => <option key={o}>{o}</option>)}
                        </select>
                      ) : field.type === 'textarea' ? (
                        <textarea
                          className="form-input"
                          rows={4}
                          placeholder={field.placeholder}
                          style={{ resize: 'vertical' }}
                          value={formValues[field.key] ?? ''}
                          onChange={(e) => setFormValues((prev) => ({ ...prev, [field.key]: e.target.value }))}
                        />
                      ) : (
                        <input
                          className="form-input"
                          placeholder={field.placeholder}
                          value={formValues[field.key] ?? ''}
                          onChange={(e) => setFormValues((prev) => ({ ...prev, [field.key]: e.target.value }))}
                        />
                      )}
                    </div>
                  ))}

                {/* ── Progress Panel ── */}
                {(loading || progress > 0) && (() => {
                  const fmtTime = (iso: string | null) => iso ? new Date(iso).toLocaleTimeString('pt-BR') : '--:--:--';
                  const fmtElapsed = (s: number) => {
                    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
                    return h > 0 ? `${h}h ${m}m ${sec}s` : m > 0 ? `${m}m ${sec}s` : `${sec}s`;
                  };
                  const statusColor = (s: string) => s === 'done' ? '#22c55e' : s === 'running' ? 'var(--brand-primary)' : s === 'error' ? '#ef4444' : 'var(--text-muted)';
                  const statusIcon  = (s: string) => s === 'done' ? '✔' : s === 'running' ? '⟳' : s === 'error' ? '✖' : '○';
                  return (
                    <div style={{ marginTop: 4, padding: '14px 16px', background: 'rgba(0,180,255,0.03)', borderRadius: 'var(--radius-md)', border: '1px solid rgba(0,180,255,0.12)', display: 'flex', flexDirection: 'column', gap: 10 }}>

                      {/* Header: status + % */}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, fontWeight: 700, color: 'var(--brand-primary)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          {progress < 100 && <span className="spinner" style={{ width: 10, height: 10, borderLeftColor: 'var(--brand-primary)' }} />}
                          {progressStatus || 'Processando...'}
                        </div>
                        <span>{progress}%</span>
                      </div>

                      {/* Progress bar */}
                      <div style={{ height: 4, background: 'var(--border-subtle)', borderRadius: 2, overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: `${progress}%`, background: progress === 100 ? '#22c55e' : 'var(--brand-primary)', boxShadow: '0 0 10px rgba(0,180,255,0.4)', transition: 'width 400ms cubic-bezier(0.4, 0, 0.2, 1)' }} />
                      </div>

                      {/* Checklist (only for refactor_abap) */}
                      {activeToolId === 'refactor_abap' && pipelineSteps.length > 0 && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, borderTop: '1px solid rgba(0,180,255,0.1)', paddingTop: 8 }}>
                          {pipelineSteps.map((step: any) => (
                            <div key={step.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11 }}>
                              <span style={{ color: statusColor(step.status), fontWeight: 700, fontSize: 13, lineHeight: 1, minWidth: 14, textAlign: 'center', animation: step.status === 'running' ? 'spin 1s linear infinite' : undefined }}>
                                {statusIcon(step.status)}
                              </span>
                              <span style={{ color: step.status === 'pending' ? 'var(--text-muted)' : 'var(--text-primary)', flex: 1 }}>
                                {step.label}
                              </span>
                              {step.detail && (
                                <span style={{ color: 'var(--text-muted)', fontSize: 10 }}>{step.detail}</span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Timestamps + elapsed */}
                      {activeToolId === 'refactor_abap' && (
                        <div style={{ display: 'flex', gap: 16, fontSize: 10, color: 'var(--text-muted)', borderTop: '1px solid rgba(0,180,255,0.08)', paddingTop: 6 }}>
                          <span>Início: <b style={{ color: 'var(--text-secondary)' }}>{fmtTime(jobStartedAt)}</b></span>
                          {jobFinishedAt
                            ? <span>Fim: <b style={{ color: 'var(--text-secondary)' }}>{fmtTime(jobFinishedAt)}</b></span>
                            : <span>Agora: <b style={{ color: 'var(--text-secondary)' }}>{fmtTime(new Date().toISOString())}</b></span>
                          }
                          <span>Duração: <b style={{ color: 'var(--brand-primary)' }}>{fmtElapsed(elapsed)}</b></span>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* ── Run button ── */}
                <button
                  className="btn btn-primary"
                  onClick={handleRun}
                  disabled={loading || isReadingFiles}
                  style={{ alignSelf: 'flex-start', marginTop: 4 }}
                >
                  {isReadingFiles
                    ? 'Lendo arquivos...'
                    : loading
                      ? <><span className="spinner" style={{ width: 14, height: 14 }} /> Executando...</>
                      : `▶ Executar ${activeTool.name}`}
                </button>

                {/* ── Result ── */}
                {result && (() => {
                  const parsed = JSON.parse(result);
                  const isError = parsed.status === 'ERROR';
                  const isPartial = parsed.status === 'PARTIAL_SUCCESS';

                  let nestedData: any = null;
                  let mainCode = '';
                  let reportText = '';
                  const baseName = uploadedFiles[0]?.name?.replace(/\.(txt|abap|prog|asx|inc)$/i, '') || 'PROGRAM';
                  let downloadFilename = `RESULTADO_${baseName}.abap`;
                  let toolType = ''; // 'refactor' | 'debug' | 'spec'

                  // Helper: normalize a code string (resolve literal \n, strip markdown fences)
                  function normalizeAbapCode(raw: string): string {
                    return raw
                      .replace(/\\n/g, '\n')
                      .replace(/\\t/g, '\t')
                      .replace(/\\r/g, '')
                      .replace(/^```[a-z]*\n?/im, '')
                      .replace(/```\s*$/im, '')
                      .trim();
                  }

                  if (!isError) {
                    // NEW: check abap_code field first (new API v2)
                    if (parsed.abap_code || parsed.refactored_code?.main_program || parsed.refactoring_summary || parsed.summary) {
                      toolType = 'refactor';
                      nestedData = parsed;

                      // Priority: abap_code (v2) → refactored_code.main_program (v1)
                      const rawCode =
                        parsed.abap_code ||
                        parsed.refactored_code?.main_program ||
                        '';

                      mainCode = normalizeAbapCode(String(rawCode));
                      downloadFilename = `REFACTORED_${baseName}.abap`;

                    } else if (parsed.analysis || parsed.debug_summary || parsed.issues_found || parsed.program_info) {
                      toolType = 'debug';
                      nestedData = parsed;
                      const { word_document: _wd2, ...debugWithoutDoc } = parsed;
                      reportText = JSON.stringify(debugWithoutDoc, null, 2);
                      downloadFilename = `DEBUG_${parsed.program_name || baseName}.docx`;

                    } else if (parsed.spec || parsed.sections) {
                      toolType = 'spec';
                      nestedData = parsed;
                      // Exclude word_document (base64) from displayed JSON
                      const { word_document: _wd, ...parsedWithoutDoc } = parsed;
                      reportText = JSON.stringify(parsedWithoutDoc, null, 2);
                      downloadFilename = `FUNCSPEC_${parsed.program_name || baseName}.docx`;
                    }
                  }

                  // Function to download the output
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
                      return;
                    }

                    const contentToDownload = mainCode || reportText || result;
                    if (!contentToDownload) return;
                    const blob = new Blob([contentToDownload], { type: 'text/plain;charset=utf-8' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.style.display = 'none';
                    a.href = url;
                    a.download = downloadFilename;
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    URL.revokeObjectURL(url);
                  };

                  return (
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <div className="form-label" style={{ marginBottom: 0 }}>Resultado da Execução</div>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <span className={`badge ${isError ? 'badge-danger' : (isPartial ? 'badge-warning' : 'badge-success')}`}>
                              {isError ? '❌ Erro' : (isPartial ? '⚠️ Parcial (Pendências)' : '✅ Sucesso')}
                            </span>
                            {isError && (
                              <div style={{ marginLeft: 12, padding: '4px 12px', background: '#fff5f5', border: '1px solid #feb2b2', borderRadius: 4, color: '#c53030', fontSize: 12, fontWeight: 600 }}>
                                ⚠️ {parsed.message || parsed.error_message || 'Erro desconhecido na execução'}
                              </div>
                            )}
                            {parsed.execution_time_ms && !isError && (
                              <span className="badge badge-info" style={{ background: 'rgba(0,180,255,0.1)', color: 'var(--brand-primary)', border: '1px solid rgba(0,180,255,0.2)' }}>
                                ✨ Auto-Healed ({parsed.target_version})
                              </span>
                            )}
                          </div>
                        </div>
                        {!isError && (mainCode || reportText || parsed.word_document) && (
                          <button className="btn btn-primary btn-sm" onClick={handleDownload} style={{ gap: 6 }}>
                            <span>⬇️</span> {toolType === 'refactor' ? 'Baixar Código ABAP' : toolType === 'debug' ? 'Baixar Relatório Word' : 'Baixar Documento Word'}
                          </button>
                        )}
                        {(isPartial || parsed.migration_guide) && (
                          <button 
                            className="btn btn-sm" 
                            onClick={handleGenerateMigrationSpec} 
                            disabled={generatingSpec}
                            style={{ 
                              gap: 6, 
                              marginLeft: 8, 
                              background: '#e67e22', 
                              color: 'white',
                              border: 'none',
                              display: 'flex',
                              alignItems: 'center'
                            }}
                          >
                            {generatingSpec ? (
                              <span className="spinner" style={{ width: 12, height: 12, borderLeftColor: 'white' }} />
                            ) : (
                              <span>📄</span>
                            )}
                            {generatingSpec ? 'Gerando EF...' : 'Gerar EF das Pendências'}
                          </button>
                        )}
                      </div>

                      {/* ── Auto-Healing & Unresolved Issues ── */}
                      {parsed.unresolved_issues?.length > 0 && (
                        <div style={{ 
                          marginBottom: 16, 
                          padding: 16, 
                          background: '#fff5f5', 
                          border: '1px solid #feb2b2', 
                          borderRadius: 'var(--radius-md)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 12
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{ fontSize: 18 }}>🛠️</span>
                            <div style={{ fontWeight: 700, fontSize: 13, color: '#9b2c2c' }}>
                              Pendências Técnicas Detectadas (Auto-Healing Fallback)
                            </div>
                          </div>
                          <div style={{ fontSize: 12, color: '#c53030', lineHeight: 1.5 }}>
                            O motor de Auto-Cura corrigiu a maioria dos problemas, mas as seguintes violações de sintaxe ou de Padrão S/4HANA requerem intervenção manual no SAP:
                          </div>
                          <div style={{ 
                            background: 'rgba(255,255,255,0.6)', 
                            padding: 12, 
                            borderRadius: 6, 
                            maxHeight: 150, 
                            overflow: 'auto',
                            fontFamily: 'var(--font-mono)',
                            fontSize: 11,
                            color: '#742a2a',
                            border: '1px solid rgba(155,44,44,0.1)'
                          }}>
                            {parsed.unresolved_issues.map((issue: string, idx: number) => (
                              <div key={idx} style={{ marginBottom: 4, display: 'flex', gap: 8 }}>
                                <span style={{ opacity: 0.5 }}>{idx + 1}.</span>
                                <span>{issue}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}


                      {/* ── Unified Migration Guide ── */}
                      {parsed.migration_guide && (() => {
                        const guide = parsed.migration_guide as any;
                        const sectionStyles: Record<string, { bg: string; border: string; headColor: string; icon: string; badgeStyle: React.CSSProperties }> = {
                          danger:  { bg: '#fff4f4', border: '#ffcdcd', headColor: '#900',    icon: '🚨', badgeStyle: { background: '#ffcdcd', color: '#900' } },
                          warning: { bg: '#fffbf0', border: '#f0c060', headColor: '#7a5500', icon: '👗', badgeStyle: { background: '#f0c060', color: '#7a5500' } },
                          info:    { bg: '#f0f6ff', border: '#b0c8f0', headColor: '#1a4080', icon: 'ℹ️', badgeStyle: { background: '#b0c8f0', color: '#1a4080' } },
                        };

                        return (
                          <div style={{ marginBottom: 16, borderRadius: 'var(--radius-md)', border: '1px solid #e0e0e0', overflow: 'hidden' }}>
                            {/* Guide header */}
                            <div style={{ background: 'var(--bg-overlay)', padding: '12px 16px', borderBottom: '1px solid #e0e0e0', display: 'flex', alignItems: 'center', gap: 8 }}>
                              <span style={{ fontSize: 16 }}>🗺️</span>
                              <div>
                                <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--text-primary)' }}>{guide.titulo}</div>
                                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{guide.resumo}</div>
                              </div>
                            </div>

                            {/* Sections */}
                            {guide.secoes?.map((sec: any, si: number) => {
                              const style = sectionStyles[sec.badge] ?? sectionStyles.info;
                              return (
                                <div key={si} style={{ background: style.bg, padding: 16, borderBottom: si < guide.secoes.length - 1 ? `1px solid ${style.border}` : 'none' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                                    <span>{style.icon}</span>
                                    <h4 style={{ margin: 0, fontSize: 13, color: style.headColor, fontWeight: 700 }}>{sec.titulo}</h4>
                                    <span style={{ fontSize: 10, padding: '2px 8px', borderRadius: 10, marginLeft: 'auto', fontWeight: 600, ...style.badgeStyle }}>
                                      {sec.badge === 'danger' ? 'Ação Crítica' : sec.badge === 'warning' ? 'Ação Manual' : 'Informativo'}
                                    </span>
                                  </div>
                                  <p style={{ fontSize: 12, color: style.headColor, margin: '0 0 10px 0', lineHeight: 1.5 }}>{sec.descricao}</p>

                                  {/* Table (for AFS and structured sections) */}
                                  {sec.tabela && (
                                    <div style={{ overflowX: 'auto', marginBottom: 10 }}>
                                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
                                        <thead>
                                          <tr style={{ background: style.border }}>
                                            {sec.tabela.colunas.map((col: string, ci: number) => (
                                              <th key={ci} style={{ padding: '5px 10px', textAlign: 'left', fontWeight: 700, color: style.headColor }}>{col}</th>
                                            ))}
                                          </tr>
                                        </thead>
                                        <tbody>
                                          {sec.tabela.linhas.map((row: string[], ri: number) => (
                                            <tr key={ri} style={{ background: ri % 2 === 0 ? style.bg : 'white', borderBottom: `1px solid ${style.border}` }}>
                                              {row.map((cell: string, ci: number) => (
                                                <td key={ci} style={{ padding: '5px 10px', fontFamily: ci < 2 ? 'var(--font-mono)' : undefined, fontSize: 11, color: ci === 1 ? '#055' : '#333', fontWeight: ci === 0 ? 600 : undefined }}>{cell}</td>
                                              ))}
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  )}

                                  {/* Item list (for errors) */}
                                  {sec.itens?.length > 0 && (
                                    <ul style={{ margin: '0 0 10px 0', paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 4 }}>
                                      {sec.itens.map((item: string, ii: number) => (
                                        <li key={ii} style={{ fontSize: 11, color: style.headColor, fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{item}</li>
                                      ))}
                                    </ul>
                                  )}

                                  {/* Next steps */}
                                  {sec.proximos_passos?.length > 0 && (
                                    <div>
                                      <div style={{ fontSize: 11, fontWeight: 700, color: style.headColor, marginBottom: 4 }}>Próximos Passos:</div>
                                      <ol style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 3 }}>
                                        {sec.proximos_passos.map((step: string, pi: number) => (
                                          <li key={pi} style={{ fontSize: 11, color: '#555' }}>{step}</li>
                                        ))}
                                      </ol>
                                    </div>
                                  )}
                                </div>
                              );
                            })}

                            <div style={{ background: 'var(--bg-overlay)', padding: '8px 16px', fontSize: 11, color: 'var(--text-muted)' }}>
                              💡 Todos os pontos acima estão documentados como comentários no código ABAP gerado e salvos neste histórico de operações.
                            </div>
                          </div>
                        );
                      })()}

                      {toolType === 'refactor' && (nestedData?.refactoring_summary || nestedData?.summary) && (() => {
                        const raw = nestedData.summary || nestedData.refactoring_summary;
                        // Support both object (new API) and legacy string
                        const s = typeof raw === 'object' ? raw : {};
                        const errs: string[] = nestedData.pipeline_errors || [];
                        const generatedLines = s.refactored_lines || mainCode.split('\n').filter((l: string) => l.trim()).length;
                        return (
                          <div style={{ marginBottom: 16, background: 'var(--bg-overlay)', padding: 16, borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                              <h4 style={{ margin: 0, fontSize: 13, color: 'var(--brand-primary)' }}>📊 Sumário da Refatoração — Desenvolvedor Sênior ABAP</h4>
                              {errs.length === 0
                                ? <span className="badge badge-success" style={{ fontSize: 11 }}>✅ Validação OK</span>
                                : <span style={{ fontSize: 11, background: '#fff3cd', color: '#856404', padding: '2px 8px', borderRadius: 12, fontWeight: 700 }}>⚠ {errs.length} aviso(s)</span>
                              }
                            </div>

                            {/* Metrics row */}
                            <div style={{ display: 'flex', gap: 12, marginBottom: errs.length > 0 || (s.key_changes || s.transformations_applied)?.length > 0 ? 14 : 0, flexWrap: 'wrap' }}>
                              <div style={{ background: 'var(--bg-base)', padding: '8px 12px', borderRadius: 6, flex: 1, minWidth: 100 }}>
                                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Linhas Entrada</div>
                                <div style={{ fontSize: 18, fontWeight: 700 }}>{s.total_lines ?? '--'}</div>
                              </div>
                              <div style={{ background: 'var(--bg-base)', padding: '8px 12px', borderRadius: 6, flex: 1, minWidth: 100 }}>
                                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Linhas Geradas</div>
                                <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--brand-accent)' }}>{generatedLines}</div>
                              </div>
                              <div style={{ background: 'var(--bg-base)', padding: '8px 12px', borderRadius: 6, flex: 1, minWidth: 100 }}>
                                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>FORMs → Métodos</div>
                                <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--brand-accent)' }}>
                                  {s.forms_found ?? '--'} → {s.methods_implemented ?? '--'}
                                </div>
                              </div>
                            </div>

                            {/* Pipeline validation errors */}
                            {errs.length > 0 && (
                              <div style={{ marginBottom: 14, background: '#fff8e1', border: '1px solid #ffe082', borderRadius: 6, padding: '10px 12px' }}>
                                <div style={{ fontSize: 12, fontWeight: 700, color: '#856404', marginBottom: 6 }}>⚠ Avisos de Validação do Pipeline:</div>
                                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 11, color: '#5d4037', display: 'flex', flexDirection: 'column', gap: 3 }}>
                                  {errs.map((e: string, i: number) => <li key={i} style={{ fontFamily: 'monospace' }}>{e}</li>)}
                                </ul>
                              </div>
                            )}

                            {/* Key changes */}
                            {(s.key_changes || s.transformations_applied)?.length > 0 && (
                              <div>
                                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8 }}>Transformações Aplicadas:</div>
                                <ul style={{ margin: 0, paddingLeft: 20, fontSize: 12, color: 'var(--text-primary)', display: 'flex', flexDirection: 'column', gap: 4 }}>
                                  {(s.key_changes || s.transformations_applied).map((c: string, i: number) => <li key={i}>{c}</li>)}
                                </ul>
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      {toolType === 'debug' && nestedData?.debug_summary && (
                        <div style={{ marginBottom: 16, background: 'var(--bg-overlay)', padding: 16, borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
                          <h4 style={{ margin: '0 0 12px 0', fontSize: 13, color: 'var(--brand-primary)' }}>🐛 Análise de Debug ({nestedData.debug_summary.analysis_type || 'FULL'})</h4>
                          <div style={{ display: 'flex', gap: 16, marginBottom: 16 }}>
                            <div style={{ background: 'var(--bg-base)', padding: '8px 12px', borderRadius: 6, flex: 1 }}>
                              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Problemas Críticos</div>
                              <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--brand-danger)' }}>{nestedData.debug_summary.critical_issues || '0'}</div>
                            </div>
                            <div style={{ background: 'var(--bg-base)', padding: '8px 12px', borderRadius: 6, flex: 1 }}>
                              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Avisos (Warnings)</div>
                              <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--brand-warning)' }}>{nestedData.debug_summary.warnings || '0'}</div>
                            </div>
                          </div>
                          {nestedData.issues?.length > 0 && (
                            <div>
                              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8 }}>Problemas Encontrados:</div>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                {nestedData.issues.map((iss: any, i: number) => (
                                  <div key={i} style={{ background: 'var(--bg-base)', padding: 10, borderRadius: 6, borderLeft: `3px solid ${iss.severity === 'CRITICAL' ? 'var(--brand-danger)' : 'var(--brand-warning)'}` }}>
                                    <div style={{ fontSize: 11, fontWeight: 'bold', marginBottom: 4 }}>[{iss.severity}] {iss.category} (linha: {iss.line_reference})</div>
                                    <div style={{ fontSize: 12 }}>{iss.description}</div>
                                    {iss.fix_suggestion && <div style={{ fontSize: 11, marginTop: 4, color: 'var(--brand-success)' }}>💡 Correção: {iss.fix_suggestion}</div>}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {toolType === 'spec' && nestedData?.sections && (
                        <div style={{ marginBottom: 16, background: 'var(--bg-overlay)', padding: 16, borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', wordBreak: 'break-word', overflowWrap: 'break-word' }}>
                          <h4 style={{ margin: '0 0 12px 0', fontSize: 13, color: 'var(--brand-primary)' }}>📝 Especificação Funcional</h4>
                          <div style={{ fontSize: 14, fontWeight: 'bold', marginBottom: 12, wordBreak: 'break-word' }}>{nestedData.spec_title} (v{nestedData.version})</div>
                          <div style={{ fontSize: 12, wordBreak: 'break-word', overflowWrap: 'break-word' }}>
                            <p><strong>Objetivo:</strong> {nestedData.sections.objective}</p>
                            <p><strong>Requisitos Funcionais:</strong></p>
                            <ul style={{ paddingLeft: 20, wordBreak: 'break-word' }}>{nestedData.sections.functional_requirements?.map((r: string, i: number) => <li key={i} style={{ wordBreak: 'break-word' }}>{r}</li>)}</ul>
                            <p><strong>Módulos Afetados:</strong> {nestedData.sections.affected_modules?.join(', ')}</p>
                          </div>
                        </div>
                      )}

                      {!toolType && !isError && (
                        <div className="code-block" style={{ maxHeight: 320, overflow: 'auto', color: 'var(--brand-accent)', whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxWidth: '100%', boxSizing: 'border-box' }}>
                          {(() => {
                            try {
                              const p = JSON.parse(result);
                              const { word_document, abap_code, ...rest } = p;
                              const hasOmitted = word_document || abap_code;
                              return JSON.stringify(rest, null, 2) + (hasOmitted ? '\n\n/* [Arquivos Binários/Código Grande Omitidos da Visualização Bruta para Performance] */' : '');
                            } catch { return result; }
                          })()}
                        </div>
                      )}

                      {isError && (
                        <div className="code-block" style={{ maxHeight: 320, overflow: 'auto', color: 'var(--brand-danger)', whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxWidth: '100%', boxSizing: 'border-box' }}>
                          {result}
                        </div>
                      )}

                      {mainCode && (
                        <div className="code-block" style={{ maxHeight: 400, overflow: 'auto', whiteSpace: 'pre-wrap', fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-primary)', border: '1px solid var(--border-default)' }}>
                          {mainCode}
                        </div>
                      )}
                      
                      {(toolType === 'debug' || toolType === 'spec') && reportText && (
                        <div className="code-block" style={{ maxHeight: 500, overflow: 'auto', whiteSpace: 'pre-wrap', fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-muted)', border: '1px solid var(--border-default)', wordBreak: 'break-word', overflowWrap: 'break-word', maxWidth: '100%', boxSizing: 'border-box' }}>
                          {reportText}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
