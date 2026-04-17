# dAIDesenv - Modelo de Dados Detalhado

**Versão:** 1.0  
**Data:** Abril de 2026  
**Autor:** Manus AI  
**Status:** Aprovado para Desenvolvimento

---

## 1. Visão Geral do Modelo de Dados

O modelo de dados da dAIDesenv é projetado para suportar gerenciamento de múltiplas conexões SAP, histórico completo de operações, auditoria de conformidade, base de conhecimento e configurações de usuário. A arquitetura utiliza PostgreSQL como banco de dados principal, com Redis para cache distribuído e Elasticsearch para busca semântica.

O modelo segue princípios de normalização (3NF) para dados transacionais e desnormalização controlada para dados analíticos, garantindo performance e integridade.

---

## 2. Diagrama Entidade-Relacionamento (ER)

```
┌─────────────────────────────────────────────────────────────────┐
│                         USUÁRIOS                                 │
│  ┌────────────────────────────────────────────────────────────┐ │
│  │ PK: id (UUID)                                              │ │
│  │ • email (UNIQUE)                                           │ │
│  │ • nome                                                     │ │
│  │ • role (admin, user, viewer)                               │ │
│  │ • status (active, inactive, suspended)                     │ │
│  │ • data_criacao                                             │ │
│  │ • ultimo_acesso                                            │ │
│  └────────────────────────────────────────────────────────────┘ │
└──────────────────────────┬──────────────────────────────────────┘
                           │
                ┌──────────┴──────────┐
                │                     │
    ┌───────────▼──────────┐  ┌──────▼────────────────┐
    │  CONEXÕES SAP        │  │  PERMISSÕES          │
    ├──────────────────────┤  ├───────────────────────┤
    │ PK: id (UUID)        │  │ PK: id (UUID)         │
    │ FK: criado_por       │  │ FK: usuario_id        │
    │ • nome               │  │ FK: conexao_id        │
    │ • host               │  │ • modulos_sap         │
    │ • port               │  │ • operacoes           │
    │ • system_id          │  │ • data_expiracao      │
    │ • tipo (ECC, S4)     │  │ • ativo               │
    │ • status             │  └───────────────────────┘
    │ • ultimo_teste       │
    │ • ultimo_erro        │
    │ • credenciais_enc    │
    └──────────┬───────────┘
               │
    ┌──────────▼──────────────────────┐
    │  HISTÓRICO DE OPERAÇÕES         │
    ├─────────────────────────────────┤
    │ PK: id (UUID)                   │
    │ FK: conexao_sap_id              │
    │ FK: usuario_id                  │
    │ • agente_id                     │
    │ • tipo_operacao                 │
    │ • ferramenta_nome               │
    │ • entrada_json                  │
    │ • saida_json                    │
    │ • status                        │
    │ • tempo_execucao_ms             │
    │ • mensagem_erro                 │
    │ • stack_trace                   │
    │ • criado_em                     │
    │ • concluido_em                  │
    └──────────┬──────────────────────┘
               │
    ┌──────────▼──────────────────────┐
    │  LOGS DE AUDITORIA              │
    ├─────────────────────────────────┤
    │ PK: id (UUID)                   │
    │ FK: operacao_id                 │
    │ FK: usuario_id                  │
    │ • acao                          │
    │ • tipo_recurso                  │
    │ • id_recurso                    │
    │ • mudancas_json                 │
    │ • endereco_ip                   │
    │ • user_agent                    │
    │ • criado_em                     │
    └─────────────────────────────────┘

    ┌──────────────────────────────────┐
    │  BASE DE CONHECIMENTO            │
    ├──────────────────────────────────┤
    │ PK: id (UUID)                    │
    │ • titulo                         │
    │ • conteudo                       │
    │ • categoria                      │
    │ • tags                           │
    │ • embedding (VECTOR)             │
    │ • versao                         │
    │ • url_fonte                      │
    │ • autor                          │
    │ • criado_em                      │
    │ • atualizado_em                  │
    └──────────────────────────────────┘

    ┌──────────────────────────────────┐
    │  CONFIGURAÇÕES DE USUÁRIO        │
    ├──────────────────────────────────┤
    │ PK: id (UUID)                    │
    │ FK: usuario_id                   │
    │ • chave                          │
    │ • valor                          │
    │ • tipo (string, bool, json)      │
    │ • criado_em                      │
    │ • atualizado_em                  │
    └──────────────────────────────────┘
```

---

## 3. Tabelas Principais

### 3.1 Tabela: users

Armazena informações de usuários da plataforma.

```sql
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) NOT NULL UNIQUE,
  nome VARCHAR(255) NOT NULL,
  senha_hash VARCHAR(255) NOT NULL,
  role ENUM('admin', 'user', 'viewer') NOT NULL DEFAULT 'user',
  status ENUM('active', 'inactive', 'suspended') NOT NULL DEFAULT 'active',
  mfa_enabled BOOLEAN DEFAULT FALSE,
  mfa_secret VARCHAR(255),
  ultimo_acesso TIMESTAMP,
  criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  atualizado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deletado_em TIMESTAMP,
  
  CONSTRAINT email_format CHECK (email ~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}$'),
  INDEX idx_email (email),
  INDEX idx_role (role),
  INDEX idx_status (status)
);
```

**Descrição:** Tabela principal de usuários com suporte a autenticação multi-fator (MFA) e controle de acesso baseado em papel (RBAC).

### 3.2 Tabela: sap_connections

Armazena informações de conexão com sistemas SAP.

```sql
CREATE TABLE sap_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome VARCHAR(255) NOT NULL,
  descricao TEXT,
  host VARCHAR(255) NOT NULL,
  porta INT NOT NULL CHECK (porta > 0 AND porta < 65536),
  system_id VARCHAR(3) NOT NULL,
  cliente VARCHAR(3) NOT NULL,
  tipo ENUM('ECC', 'S4HANA', 'BW', 'HANA') NOT NULL,
  usuario VARCHAR(255) NOT NULL,
  senha_criptografada TEXT NOT NULL,
  caminho_certificado TEXT,
  protocolo ENUM('RFC', 'REST', 'ODATA', 'SOAP') DEFAULT 'RFC',
  status ENUM('ativa', 'inativa', 'erro', 'testando') NOT NULL DEFAULT 'inativa',
  ultimo_teste_em TIMESTAMP,
  ultimo_erro TEXT,
  versao_sap VARCHAR(50),
  modulos_disponiveis TEXT[],
  criado_por UUID NOT NULL,
  criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  atualizado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deletado_em TIMESTAMP,
  
  FOREIGN KEY (criado_por) REFERENCES users(id),
  UNIQUE(host, porta, system_id, cliente),
  INDEX idx_status (status),
  INDEX idx_tipo (tipo),
  INDEX idx_criado_por (criado_por)
);
```

**Descrição:** Armazena credenciais criptografadas e metadados de conexões SAP. Suporta múltiplos protocolos e tipos de sistema.

### 3.3 Tabela: user_permissions

Define permissões granulares de usuários por conexão SAP.

```sql
CREATE TABLE user_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id UUID NOT NULL,
  conexao_sap_id UUID NOT NULL,
  modulos_sap TEXT[] NOT NULL DEFAULT ARRAY['FI', 'CO', 'SD', 'MM'],
  operacoes_permitidas TEXT[] NOT NULL DEFAULT ARRAY[
    'refactor_abap', 'generate_fiori_app', 'analyze_document_flow', 
    'debug_abap_program', 'generate_functional_spec'
  ],
  pode_criar_conexao BOOLEAN DEFAULT FALSE,
  pode_editar_conexao BOOLEAN DEFAULT FALSE,
  pode_deletar_conexao BOOLEAN DEFAULT FALSE,
  data_expiracao TIMESTAMP,
  ativo BOOLEAN DEFAULT TRUE,
  criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  atualizado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  
  FOREIGN KEY (usuario_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (conexao_sap_id) REFERENCES sap_connections(id) ON DELETE CASCADE,
  UNIQUE(usuario_id, conexao_sap_id),
  INDEX idx_usuario_id (usuario_id),
  INDEX idx_conexao_id (conexao_sap_id),
  INDEX idx_data_expiracao (data_expiracao)
);
```

**Descrição:** Tabela de permissões granulares que controla quais operações cada usuário pode executar em cada conexão SAP.

### 3.4 Tabela: operation_history

Registra histórico completo de todas as operações executadas.

```sql
CREATE TABLE operation_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conexao_sap_id UUID NOT NULL,
  usuario_id UUID,
  agente_id VARCHAR(255) NOT NULL,
  tipo_operacao VARCHAR(100) NOT NULL,
  ferramenta_nome VARCHAR(255) NOT NULL,
  entrada_json JSONB NOT NULL,
  saida_json JSONB,
  status ENUM('pendente', 'executando', 'sucesso', 'falha', 'timeout', 'cancelada') NOT NULL,
  mensagem_erro TEXT,
  stack_trace TEXT,
  tempo_execucao_ms INT,
  tentativas INT DEFAULT 1,
  proxima_tentativa_em TIMESTAMP,
  criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  iniciado_em TIMESTAMP,
  concluido_em TIMESTAMP,
  
  FOREIGN KEY (conexao_sap_id) REFERENCES sap_connections(id),
  FOREIGN KEY (usuario_id) REFERENCES users(id),
  INDEX idx_agente_id (agente_id),
  INDEX idx_usuario_id (usuario_id),
  INDEX idx_status (status),
  INDEX idx_criado_em (criado_em),
  INDEX idx_tipo_operacao (tipo_operacao),
  PARTITION BY RANGE (YEAR(criado_em)) (
    PARTITION p2024 VALUES LESS THAN (2025),
    PARTITION p2025 VALUES LESS THAN (2026),
    PARTITION p2026 VALUES LESS THAN (2027),
    PARTITION p_future VALUES LESS THAN MAXVALUE
  )
);
```

**Descrição:** Tabela particionada por ano para armazenar histórico de operações com retenção de 12+ meses. Suporta rastreamento completo de entrada/saída e erros.

### 3.5 Tabela: audit_logs

Registra todas as ações para conformidade e segurança.

```sql
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  operacao_id UUID,
  usuario_id UUID NOT NULL,
  acao VARCHAR(100) NOT NULL,
  tipo_recurso VARCHAR(100),
  id_recurso VARCHAR(255),
  mudancas_json JSONB,
  endereco_ip INET,
  user_agent TEXT,
  sessao_id VARCHAR(255),
  resultado ENUM('sucesso', 'falha') NOT NULL,
  detalhes TEXT,
  criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  
  FOREIGN KEY (operacao_id) REFERENCES operation_history(id) ON DELETE SET NULL,
  FOREIGN KEY (usuario_id) REFERENCES users(id),
  INDEX idx_usuario_id (usuario_id),
  INDEX idx_acao (acao),
  INDEX idx_criado_em (criado_em),
  INDEX idx_tipo_recurso (tipo_recurso),
  PARTITION BY RANGE (YEAR(criado_em)) (
    PARTITION p2024 VALUES LESS THAN (2025),
    PARTITION p2025 VALUES LESS THAN (2026),
    PARTITION p2026 VALUES LESS THAN (2027),
    PARTITION p_future VALUES LESS THAN MAXVALUE
  )
);
```

**Descrição:** Tabela particionada para logs de auditoria com rastreamento completo de ações de usuários para conformidade regulatória.

### 3.6 Tabela: knowledge_base

Armazena base de conhecimento LLM-first com embeddings.

```sql
CREATE TABLE knowledge_base (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo VARCHAR(500) NOT NULL,
  conteudo TEXT NOT NULL,
  categoria VARCHAR(100) NOT NULL,
  tags TEXT[] DEFAULT ARRAY[]::TEXT[],
  embedding VECTOR(1536),
  versao INT DEFAULT 1,
  url_fonte TEXT,
  autor VARCHAR(255),
  visualizacoes INT DEFAULT 0,
  utilidade_score FLOAT DEFAULT 0.0,
  criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  atualizado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deletado_em TIMESTAMP,
  
  INDEX idx_categoria (categoria),
  INDEX idx_tags (tags),
  INDEX idx_embedding (embedding),
  INDEX idx_atualizado_em (atualizado_em),
  INDEX idx_utilidade_score (utilidade_score DESC)
);
```

**Descrição:** Armazena base de conhecimento com embeddings para busca semântica. Suporta rastreamento de utilidade e relevância.

### 3.7 Tabela: operation_cache

Cache de resultados de operações para evitar reprocessamento.

```sql
CREATE TABLE operation_cache (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hash_entrada VARCHAR(64) NOT NULL UNIQUE,
  resultado_json JSONB NOT NULL,
  ferramenta_nome VARCHAR(255) NOT NULL,
  conexao_sap_id UUID NOT NULL,
  ttl_segundos INT DEFAULT 86400,
  criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expira_em TIMESTAMP NOT NULL,
  
  FOREIGN KEY (conexao_sap_id) REFERENCES sap_connections(id),
  INDEX idx_ferramenta_nome (ferramenta_nome),
  INDEX idx_expira_em (expira_em)
);
```

**Descrição:** Cache de resultados com TTL configurável para evitar reprocessamento de operações idênticas.

### 3.8 Tabela: rate_limits

Rastreia limites de taxa por usuário e IP.

```sql
CREATE TABLE rate_limits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id UUID,
  endereco_ip INET,
  chave_limite VARCHAR(255) NOT NULL,
  contador INT DEFAULT 0,
  reset_em TIMESTAMP NOT NULL,
  criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  
  FOREIGN KEY (usuario_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE(usuario_id, chave_limite),
  UNIQUE(endereco_ip, chave_limite),
  INDEX idx_reset_em (reset_em)
);
```

**Descrição:** Rastreia limites de taxa para proteção contra abuso.

---

## 4. Índices e Otimizações

### 4.1 Índices Principais

| Tabela | Coluna(s) | Tipo | Justificativa |
|--------|-----------|------|---------------|
| operation_history | (agente_id, criado_em) | Composto | Queries por agente e período |
| operation_history | (status, criado_em) | Composto | Queries por status |
| audit_logs | (usuario_id, criado_em) | Composto | Rastreamento de ações por usuário |
| knowledge_base | (categoria, atualizado_em) | Composto | Busca por categoria |
| sap_connections | (status, tipo) | Composto | Listagem de conexões ativas |

### 4.2 Particionamento

Tabelas grandes (operation_history, audit_logs) são particionadas por ano para melhorar performance de queries e facilitar retenção de dados.

```sql
-- Exemplo de query em tabela particionada
SELECT * FROM operation_history 
WHERE criado_em >= '2026-01-01' AND criado_em < '2026-02-01'
AND status = 'sucesso';
-- Automaticamente consulta apenas partição p2026
```

---

## 5. Estratégia de Retenção de Dados

| Tipo de Dado | Retenção | Política | Ação |
|-------------|----------|---------|------|
| operation_history | 12 meses | Automática | Arquivar para S3 após 12 meses |
| audit_logs | 24 meses | Automática | Arquivar para S3 após 24 meses |
| knowledge_base | Indefinida | Manual | Revisar anualmente |
| operation_cache | 24 horas | Automática | Limpar registros expirados |
| rate_limits | 1 hora | Automática | Limpar após reset_em |

---

## 6. Segurança de Dados

### 6.1 Criptografia

| Tipo de Dado | Criptografia | Método |
|-------------|-------------|--------|
| Credenciais SAP | Em repouso + em trânsito | AES-256 + TLS 1.3 |
| Senhas de usuário | Em repouso | bcrypt (salt rounds: 12) |
| Dados sensíveis em JSONB | Em repouso | AES-256 |
| Comunicação com SAP | Em trânsito | TLS 1.3 |

### 6.2 Controle de Acesso

- **Row-Level Security (RLS):** Usuários veem apenas dados que têm permissão
- **Column-Level Security:** Colunas sensíveis são mascaradas para usuários sem permissão
- **Auditoria de Acesso:** Todos os acessos a dados sensíveis são registrados

---

## 7. Backup e Disaster Recovery

### 7.1 Estratégia de Backup

| Tipo | Frequência | Retenção | Local |
|------|-----------|----------|--------|
| Full Backup | Diário (23:00 UTC) | 30 dias | S3 + On-premise |
| Incremental | A cada 6 horas | 7 dias | S3 |
| Transaction Log | A cada 15 minutos | 24 horas | S3 |

### 7.2 RTO e RPO

- **RTO (Recovery Time Objective):** < 1 hora
- **RPO (Recovery Point Objective):** < 15 minutos

---

## 8. Queries Críticas

### 8.1 Query: Listar Operações de Usuário

```sql
SELECT 
  oh.id,
  oh.ferramenta_nome,
  oh.status,
  oh.tempo_execucao_ms,
  oh.criado_em,
  sc.nome as conexao_sap
FROM operation_history oh
JOIN sap_connections sc ON oh.conexao_sap_id = sc.id
WHERE oh.usuario_id = $1
  AND oh.criado_em >= NOW() - INTERVAL '30 days'
ORDER BY oh.criado_em DESC
LIMIT 100;
```

### 8.2 Query: Auditoria de Mudanças

```sql
SELECT 
  al.id,
  al.acao,
  al.tipo_recurso,
  al.id_recurso,
  al.mudancas_json,
  u.email,
  al.criado_em
FROM audit_logs al
JOIN users u ON al.usuario_id = u.id
WHERE al.tipo_recurso = 'sap_connection'
  AND al.criado_em >= $1
  AND al.criado_em <= $2
ORDER BY al.criado_em DESC;
```

### 8.3 Query: Busca Semântica na Base de Conhecimento

```sql
SELECT 
  id,
  titulo,
  categoria,
  conteudo,
  1 - (embedding <=> $1::vector) as similaridade
FROM knowledge_base
WHERE deletado_em IS NULL
  AND categoria = $2
ORDER BY similaridade DESC
LIMIT 10;
```

---

## 9. Monitoramento e Alertas

### 9.1 Métricas de Banco de Dados

| Métrica | Alerta | Ação |
|---------|--------|------|
| Tamanho do banco | > 500 GB | Revisar retenção de dados |
| Conexões ativas | > 80% do máximo | Aumentar pool de conexões |
| Latência de query | > 1 segundo | Analisar plano de execução |
| Taxa de erro | > 1% | Investigar causa |
| Espaço em disco | > 90% | Aumentar storage |

### 9.2 Alertas de Segurança

- Múltiplas tentativas de login falhadas
- Acesso a dados sensíveis fora do horário comercial
- Mudanças em permissões de usuário
- Exclusão de registros de auditoria

---

## 10. Migração de Dados

### 10.1 Plano de Migração

1. **Fase 1:** Criar schema no novo banco de dados
2. **Fase 2:** Copiar dados históricos (operation_history, audit_logs)
3. **Fase 3:** Sincronizar dados em tempo real
4. **Fase 4:** Validar integridade dos dados
5. **Fase 5:** Cutover para novo banco de dados
6. **Fase 6:** Manter banco antigo como backup por 30 dias

### 10.2 Validação de Integridade

```sql
-- Verificar contagem de registros
SELECT COUNT(*) FROM operation_history WHERE criado_em >= '2026-01-01';

-- Verificar registros órfãos
SELECT * FROM operation_history 
WHERE conexao_sap_id NOT IN (SELECT id FROM sap_connections);

-- Verificar dados corrompidos
SELECT * FROM operation_history 
WHERE entrada_json IS NULL AND status = 'sucesso';
```

---

## Referências

[1] PostgreSQL Documentation: https://www.postgresql.org/docs/current/

[2] PostgreSQL Partitioning: https://www.postgresql.org/docs/current/ddl-partitioning.html

[3] PostgreSQL Full-Text Search: https://www.postgresql.org/docs/current/textsearch.html

[4] PostgreSQL Vector Extension (pgvector): https://github.com/pgvector/pgvector

[5] Database Design Best Practices: https://en.wikipedia.org/wiki/Database_normalization

