# dAIDesenv - Plano Técnico Detalhado

**Versão:** 1.0  
**Data:** Abril de 2026  
**Autor:** Manus AI  
**Status:** Aprovado para Desenvolvimento

---

## 1. Visão Geral da Arquitetura

A dAIDesenv é construída como uma arquitetura de microsserviços distribuída que conecta agentes de IA a sistemas SAP através de um servidor MCP (Model Context Protocol). A plataforma segue princípios de design cloud-native, permitindo escalabilidade horizontal, resiliência e observabilidade em tempo real.

A arquitetura é composta por quatro camadas principais: **Camada de Apresentação** (interfaces de usuário e agentes IA), **Camada de API** (MCP Server e APIs REST), **Camada de Negócio** (processamento de operações e orquestração), e **Camada de Dados** (persistência, cache e integração SAP).

---

## 2. Arquitetura de Sistema

### 2.1 Diagrama de Arquitetura

```
┌─────────────────────────────────────────────────────────────────┐
│                    CAMADA DE APRESENTAÇÃO                        │
├─────────────────────────────────────────────────────────────────┤
│  Claude AI  │  ChatGPT  │  Cursor IDE  │  Web Dashboard  │  CLI  │
└──────┬──────────────────────────────────────────────────┬────────┘
       │                                                   │
       └───────────────────┬───────────────────────────────┘
                           │
┌─────────────────────────────────────────────────────────────────┐
│                    CAMADA DE API (MCP)                           │
├─────────────────────────────────────────────────────────────────┤
│  MCP Server (Node.js/TypeScript)                                │
│  ├─ Tool Definitions & Schemas                                  │
│  ├─ Resource Management                                         │
│  ├─ Prompt Templates                                            │
│  └─ Protocol Handler                                            │
└──────┬──────────────────────────────────────────────────┬────────┘
       │                                                   │
       └───────────────────┬───────────────────────────────┘
                           │
┌─────────────────────────────────────────────────────────────────┐
│                  CAMADA DE NEGÓCIO (Backend)                     │
├─────────────────────────────────────────────────────────────────┤
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ Orquestrador de Operações (Express.js)                 │   │
│  │ ├─ Gerenciador de Conexões SAP                         │   │
│  │ ├─ Executor de Ferramentas                             │   │
│  │ ├─ Validador de Permissões                             │   │
│  │ └─ Gerenciador de Sessões                              │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                  │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ Serviços Especializados (Microserviços)                │   │
│  │ ├─ Serviço de Refatoração ABAP                         │   │
│  │ ├─ Serviço de Geração Fiori                            │   │
│  │ ├─ Serviço de Análise de Fluxos                        │   │
│  │ ├─ Serviço de Depuração                                │   │
│  │ └─ Serviço de Geração de Documentação                  │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                  │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ Gerenciador de Base de Conhecimento                    │   │
│  │ ├─ Indexação Semântica                                 │   │
│  │ ├─ Busca por Similaridade                              │   │
│  │ └─ Atualização Contínua                                │   │
│  └─────────────────────────────────────────────────────────┘   │
└──────┬──────────────────────────────────────────────────┬────────┘
       │                                                   │
       └───────────────────┬───────────────────────────────┘
                           │
┌─────────────────────────────────────────────────────────────────┐
│                    CAMADA DE DADOS                               │
├─────────────────────────────────────────────────────────────────┤
│  ┌──────────────────────────────────────────────────────┐      │
│  │ Persistência (PostgreSQL/MySQL)                      │      │
│  │ ├─ Conexões SAP                                      │      │
│  │ ├─ Histórico de Operações                            │      │
│  │ ├─ Logs de Auditoria                                 │      │
│  │ ├─ Base de Conhecimento                              │      │
│  │ └─ Configurações de Usuário                          │      │
│  └──────────────────────────────────────────────────────┘      │
│                                                                  │
│  ┌──────────────────────────────────────────────────────┐      │
│  │ Cache Distribuído (Redis)                            │      │
│  │ ├─ Cache de Sessões                                  │      │
│  │ ├─ Cache de Permissões                               │      │
│  │ ├─ Cache de Base de Conhecimento                     │      │
│  │ └─ Cache de Resultados                               │      │
│  └──────────────────────────────────────────────────────┘      │
│                                                                  │
│  ┌──────────────────────────────────────────────────────┐      │
│  │ Integração SAP (APIs)                                │      │
│  │ ├─ RFC Connector                                     │      │
│  │ ├─ REST API Gateway                                  │      │
│  │ ├─ OData Services                                    │      │
│  │ └─ SOAP Web Services                                 │      │
│  └──────────────────────────────────────────────────────┘      │
│                                                                  │
│  ┌──────────────────────────────────────────────────────┐      │
│  │ Armazenamento de Objetos (S3)                        │      │
│  │ ├─ Documentos Gerados                                │      │
│  │ ├─ Código Refatorado                                 │      │
│  │ ├─ Relatórios                                        │      │
│  │ └─ Backups                                           │      │
│  └──────────────────────────────────────────────────────┘      │
└─────────────────────────────────────────────────────────────────┘
```

### 2.2 Componentes Principais

#### MCP Server
O servidor MCP é o coração da integração com agentes de IA. Implementado em Node.js/TypeScript, ele expõe ferramentas (tools) que agentes podem invocar para executar operações no SAP. O servidor implementa o protocolo MCP 1.0, permitindo comunicação bidirecional com agentes.

#### Orquestrador de Operações
Componente central que coordena a execução de operações, gerencia conexões SAP, valida permissões e mantém histórico de todas as ações. Implementado em Express.js, fornece APIs REST para gerenciamento e webhooks para notificações.

#### Serviços Especializados
Microsserviços independentes que implementam lógica de negócio específica. Cada serviço é responsável por um domínio (refatoração ABAP, geração Fiori, análise de fluxos, etc) e pode ser escalado independentemente.

#### Gerenciador de Base de Conhecimento
Mantém e indexa a base de conhecimento LLM-first. Utiliza embeddings de IA para busca semântica, permitindo que agentes encontrem referências relevantes instantaneamente.

#### Camada de Integração SAP
Abstrai a complexidade de múltiplos protocolos SAP (RFC, REST, OData, SOAP). Gerencia autenticação, autorização, pool de conexões e tratamento de erros.

---

## 3. Stack Tecnológico

### 3.1 Backend

| Camada | Tecnologia | Versão | Justificativa |
|--------|-----------|--------|---------------|
| **Runtime** | Node.js | 20+ LTS | Suporte a TypeScript, ecosistema rico, performance |
| **Linguagem** | TypeScript | 5.3+ | Type safety, melhor IDE support, menos bugs |
| **Framework Web** | Express.js | 4.18+ | Leve, maduro, grande comunidade |
| **ORM/Query** | Prisma | 5.0+ | Type-safe, migrations automáticas, suporte multi-DB |
| **Validação** | Zod | 3.22+ | Type inference, validação runtime |
| **Cache** | Redis | 7.0+ | Performance, sessões, rate limiting |
| **Message Queue** | RabbitMQ | 3.12+ | Processamento assíncrono, retry logic |
| **Search** | Elasticsearch | 8.0+ | Busca semântica, full-text search |
| **Logging** | Winston | 3.11+ | Structured logging, múltiplos transports |
| **Monitoring** | Prometheus | 2.45+ | Métricas, alertas, observabilidade |

### 3.2 Frontend

| Camada | Tecnologia | Versão | Justificativa |
|--------|-----------|--------|---------------|
| **Framework** | React | 18.2+ | Componentes reativos, grande comunidade |
| **Linguagem** | TypeScript | 5.3+ | Type safety, melhor DX |
| **Build Tool** | Vite | 5.0+ | Fast HMR, otimização automática |
| **Styling** | Tailwind CSS | 3.3+ | Utility-first, rápido prototipagem |
| **UI Components** | shadcn/ui | Latest | Componentes acessíveis, customizáveis |
| **State Management** | Zustand | 4.4+ | Leve, simples, type-safe |
| **HTTP Client** | Axios | 1.6+ | Interceptors, timeout, retry |
| **Charts** | Recharts | 2.10+ | Gráficos responsivos, React-native |

### 3.3 Dados

| Camada | Tecnologia | Versão | Justificativa |
|--------|-----------|--------|---------------|
| **Database** | PostgreSQL | 15+ | ACID, JSON, performance, open-source |
| **Cache** | Redis | 7.0+ | Performance, sessões, pub/sub |
| **Search** | Elasticsearch | 8.0+ | Full-text, semântico, analytics |
| **Object Storage** | MinIO/S3 | Latest | Compatível AWS, self-hosted option |
| **Message Queue** | RabbitMQ | 3.12+ | Reliability, routing, clustering |

### 3.4 Integração SAP

| Protocolo | Biblioteca | Versão | Uso |
|-----------|-----------|--------|-----|
| **RFC** | node-rfc | 2.6+ | Chamadas síncronas a FMs SAP |
| **REST** | Axios | 1.6+ | APIs REST modernas do SAP |
| **OData** | OData Client | 2.0+ | Queries estruturadas |
| **SOAP** | soap | 0.12+ | Web services legados |

### 3.5 IA e LLM

| Componente | Tecnologia | Versão | Uso |
|-----------|-----------|--------|-----|
| **LLM Integration** | LangChain | 0.1+ | Orquestração de prompts e chains |
| **Embeddings** | OpenAI/Anthropic | Latest | Vetorização para busca semântica |
| **Vector DB** | Pinecone/Weaviate | Latest | Armazenamento de embeddings |
| **Code Generation** | Anthropic Claude | Latest | Geração de código ABAP/Fiori |

### 3.6 DevOps e Infraestrutura

| Componente | Tecnologia | Versão | Uso |
|-----------|-----------|--------|-----|
| **Containerização** | Docker | 24.0+ | Empacotamento de serviços |
| **Orquestração** | Kubernetes | 1.28+ | Deployment, scaling, self-healing |
| **CI/CD** | GitHub Actions | Latest | Automação de build e deploy |
| **IaC** | Terraform | 1.6+ | Infraestrutura como código |
| **Monitoring** | Prometheus + Grafana | Latest | Métricas e visualização |
| **Logging** | ELK Stack | 8.0+ | Centralização de logs |
| **APM** | Datadog/New Relic | Latest | Application Performance Monitoring |

---

## 4. Estrutura de Dados

### 4.1 Modelo Conceitual

```
┌──────────────────────────────────────────────────────────────┐
│                      CONEXÕES SAP                             │
│  ┌────────────────────────────────────────────────────────┐ │
│  │ • ID (UUID)                                            │ │
│  │ • Nome                                                 │ │
│  │ • Host/Port                                            │ │
│  │ • Credenciais (criptografadas)                         │ │
│  │ • Tipo (ECC, S/4HANA)                                  │ │
│  │ • Status (Ativa, Inativa)                              │ │
│  │ • Permissões (usuários autorizados)                    │ │
│  └────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────┘
                              │
                    ┌─────────┴─────────┐
                    │                   │
        ┌───────────▼──────────┐  ┌────▼────────────────┐
        │  HISTÓRICO DE OPERAÇÕES  │  PERMISSÕES        │
        ├──────────────────────┤  ├───────────────────┤
        │ • ID (UUID)          │  │ • ID (UUID)       │
        │ • Conexão SAP        │  │ • Usuário         │
        │ • Agente/Usuário     │  │ • Conexão SAP     │
        │ • Tipo de Operação   │  │ • Operações       │
        │ • Entrada (JSON)     │  │ • Módulos SAP     │
        │ • Saída (JSON)       │  │ • Data Expiração  │
        │ • Status             │  │ • Ativo           │
        │ • Timestamp          │  └───────────────────┘
        │ • Tempo Execução     │
        │ • Erro (se houver)   │
        └──────────────────────┘
                    │
        ┌───────────▼──────────┐
        │  LOGS DE AUDITORIA   │
        ├──────────────────────┤
        │ • ID (UUID)          │
        │ • Operação ID        │
        │ • Ação               │
        │ • Usuário            │
        │ • IP Address         │
        │ • User Agent         │
        │ • Timestamp          │
        │ • Detalhes           │
        └──────────────────────┘
```

### 4.2 Tabelas Principais

#### Tabela: sap_connections
Armazena informações de conexão com sistemas SAP.

```sql
CREATE TABLE sap_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  host VARCHAR(255) NOT NULL,
  port INT NOT NULL,
  system_id VARCHAR(3) NOT NULL,
  client VARCHAR(3) NOT NULL,
  type ENUM('ECC', 'S4HANA', 'BW') NOT NULL,
  username VARCHAR(255) NOT NULL,
  password_encrypted TEXT NOT NULL,
  certificate_path TEXT,
  status ENUM('ACTIVE', 'INACTIVE', 'ERROR') DEFAULT 'INACTIVE',
  last_tested_at TIMESTAMP,
  last_error TEXT,
  created_by UUID NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP,
  UNIQUE(host, port, system_id, client),
  FOREIGN KEY (created_by) REFERENCES users(id)
);
```

#### Tabela: operation_history
Registra todas as operações executadas através da plataforma.

```sql
CREATE TABLE operation_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sap_connection_id UUID NOT NULL,
  agent_id VARCHAR(255) NOT NULL,
  user_id UUID,
  operation_type VARCHAR(100) NOT NULL,
  tool_name VARCHAR(255) NOT NULL,
  input_data JSONB NOT NULL,
  output_data JSONB,
  status ENUM('PENDING', 'RUNNING', 'SUCCESS', 'FAILED', 'TIMEOUT') NOT NULL,
  error_message TEXT,
  error_stack TEXT,
  execution_time_ms INT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  completed_at TIMESTAMP,
  FOREIGN KEY (sap_connection_id) REFERENCES sap_connections(id),
  FOREIGN KEY (user_id) REFERENCES users(id),
  INDEX idx_agent_id (agent_id),
  INDEX idx_created_at (created_at),
  INDEX idx_status (status)
);
```

#### Tabela: audit_logs
Registra todas as ações de auditoria para conformidade.

```sql
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  operation_id UUID,
  action VARCHAR(100) NOT NULL,
  user_id UUID NOT NULL,
  resource_type VARCHAR(100),
  resource_id VARCHAR(255),
  changes JSONB,
  ip_address INET,
  user_agent TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (operation_id) REFERENCES operation_history(id),
  FOREIGN KEY (user_id) REFERENCES users(id),
  INDEX idx_user_id (user_id),
  INDEX idx_created_at (created_at),
  INDEX idx_action (action)
);
```

#### Tabela: knowledge_base
Armazena a base de conhecimento LLM-first.

```sql
CREATE TABLE knowledge_base (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(255) NOT NULL,
  content TEXT NOT NULL,
  category VARCHAR(100) NOT NULL,
  tags TEXT[],
  embedding VECTOR(1536),
  version INT DEFAULT 1,
  source_url TEXT,
  author VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_category (category),
  INDEX idx_embedding (embedding),
  INDEX idx_updated_at (updated_at)
);
```

---

## 5. Fluxos de Integração MCP-SAP

### 5.1 Fluxo de Execução de Operação

```
┌─────────────────────────────────────────────────────────────┐
│ 1. Agente IA envia requisição ao MCP Server                 │
│    (ex: "Refatore o programa ZSDR0045")                     │
└────────────────────┬────────────────────────────────────────┘
                     │
┌────────────────────▼────────────────────────────────────────┐
│ 2. MCP Server valida requisição contra schemas              │
│    • Valida parâmetros de entrada                           │
│    • Verifica se tool existe                                │
└────────────────────┬────────────────────────────────────────┘
                     │
┌────────────────────▼────────────────────────────────────────┐
│ 3. Orquestrador valida permissões                           │
│    • Verifica se usuário tem acesso à conexão SAP           │
│    • Verifica se usuário tem permissão para operação        │
│    • Valida rate limiting                                   │
└────────────────────┬────────────────────────────────────────┘
                     │
┌────────────────────▼────────────────────────────────────────┐
│ 4. Cria registro de operação em histórico (status: PENDING) │
└────────────────────┬────────────────────────────────────────┘
                     │
┌────────────────────▼────────────────────────────────────────┐
│ 5. Enfileira operação em message queue (RabbitMQ)           │
└────────────────────┬────────────────────────────────────────┘
                     │
┌────────────────────▼────────────────────────────────────────┐
│ 6. Worker processa operação (status: RUNNING)               │
│    • Obtém conexão SAP do pool                              │
│    • Executa lógica específica (refatoração, análise, etc)  │
│    • Interage com SAP via RFC/REST/OData                    │
└────────────────────┬────────────────────────────────────────┘
                     │
        ┌────────────┴────────────┐
        │                         │
    ┌───▼──────────┐      ┌──────▼────────┐
    │ SUCESSO      │      │ ERRO          │
    └───┬──────────┘      └──────┬────────┘
        │                        │
┌───────▼────────────┐  ┌────────▼─────────────┐
│ 7a. Atualiza       │  │ 7b. Atualiza        │
│ operação com       │  │ operação com        │
│ resultado          │  │ erro e stack trace  │
│ (status: SUCCESS)  │  │ (status: FAILED)    │
└───────┬────────────┘  └────────┬─────────────┘
        │                        │
        └────────────┬───────────┘
                     │
┌────────────────────▼────────────────────────────────────────┐
│ 8. Registra operação em audit log                           │
└────────────────────┬────────────────────────────────────────┘
                     │
┌────────────────────▼────────────────────────────────────────┐
│ 9. MCP Server retorna resultado ao agente IA                │
│    • Resultado estruturado em JSON                          │
│    • Tempo de execução                                      │
│    • Status e mensagens de erro (se houver)                 │
└────────────────────┬────────────────────────────────────────┘
                     │
┌────────────────────▼────────────────────────────────────────┐
│ 10. Agente IA processa resultado e continua                 │
│     • Pode invocar outras ferramentas                       │
│     • Pode gerar relatório ou código                        │
│     • Retorna resultado final ao usuário                    │
└─────────────────────────────────────────────────────────────┘
```

### 5.2 Fluxo de Autenticação e Autorização

```
┌──────────────────────────────────────────────────────────────┐
│ 1. Agente IA envia credenciais ou token de sessão            │
└────────────────────┬─────────────────────────────────────────┘
                     │
┌────────────────────▼─────────────────────────────────────────┐
│ 2. MCP Server valida token (JWT)                             │
│    • Verifica assinatura                                     │
│    • Verifica expiração                                      │
│    • Extrai user_id e agent_id                               │
└────────────────────┬─────────────────────────────────────────┘
                     │
┌────────────────────▼─────────────────────────────────────────┐
│ 3. Busca permissões em cache (Redis)                         │
│    • Se encontrado, retorna imediatamente                    │
│    • Se não encontrado, busca no banco de dados              │
└────────────────────┬─────────────────────────────────────────┘
                     │
┌────────────────────▼─────────────────────────────────────────┐
│ 4. Valida permissões para conexão SAP específica             │
│    • Verifica se usuário tem acesso à conexão                │
│    • Verifica se usuário tem acesso ao módulo SAP            │
│    • Verifica se operação é permitida                        │
└────────────────────┬─────────────────────────────────────────┘
                     │
        ┌────────────┴────────────┐
        │                         │
    ┌───▼──────────┐      ┌──────▼────────┐
    │ AUTORIZADO   │      │ NÃO AUTORIZADO│
    └───┬──────────┘      └──────┬────────┘
        │                        │
        │              ┌─────────▼──────────┐
        │              │ 5b. Retorna erro   │
        │              │ 403 Forbidden      │
        │              │ Registra em audit  │
        │              └────────────────────┘
        │
┌───────▼────────────────────────────────────┐
│ 5a. Cria contexto de execução              │
│     • user_id                              │
│     • agent_id                             │
│     • sap_connection_id                    │
│     • permissões                           │
│     • timestamp                            │
└────────────────────────────────────────────┘
```

---

## 6. Padrões de Design

### 6.1 Padrão de Retry com Backoff Exponencial

Todas as operações que interagem com SAP implementam retry automático com backoff exponencial para lidar com falhas transitórias.

```typescript
async function executeWithRetry(
  operation: () => Promise<T>,
  maxRetries: number = 3,
  baseDelay: number = 1000
): Promise<T> {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      if (attempt === maxRetries - 1) throw error;
      
      const delay = baseDelay * Math.pow(2, attempt);
      const jitter = Math.random() * delay * 0.1;
      await sleep(delay + jitter);
    }
  }
}
```

### 6.2 Padrão de Circuit Breaker

Implementa circuit breaker para proteger contra falhas em cascata quando SAP está indisponível.

```typescript
class CircuitBreaker {
  private failureCount = 0;
  private lastFailureTime = 0;
  private state: 'CLOSED' | 'OPEN' | 'HALF_OPEN' = 'CLOSED';
  
  async execute<T>(operation: () => Promise<T>): Promise<T> {
    if (this.state === 'OPEN') {
      if (Date.now() - this.lastFailureTime > this.timeout) {
        this.state = 'HALF_OPEN';
      } else {
        throw new Error('Circuit breaker is OPEN');
      }
    }
    
    try {
      const result = await operation();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }
}
```

### 6.3 Padrão de Cache com Invalidação

Implementa cache distribuído com estratégia de invalidação baseada em TTL e eventos.

```typescript
async function getCachedData<T>(
  key: string,
  fetcher: () => Promise<T>,
  ttl: number = 3600
): Promise<T> {
  // Tenta buscar do cache
  const cached = await redis.get(key);
  if (cached) return JSON.parse(cached);
  
  // Se não estiver em cache, busca dados
  const data = await fetcher();
  
  // Armazena em cache com TTL
  await redis.setex(key, ttl, JSON.stringify(data));
  
  return data;
}
```

---

## 7. Considerações de Performance

### 7.1 Otimizações de Banco de Dados

- Índices em colunas frequentemente consultadas (agent_id, created_at, status)
- Particionamento de tabelas grandes por data (operation_history)
- Conexão pooling com limite de 100 conexões simultâneas
- Prepared statements para evitar SQL injection e melhorar performance

### 7.2 Otimizações de Cache

- Cache de permissões com TTL de 1 hora
- Cache de base de conhecimento com invalidação por evento
- Cache de resultados de operações com TTL de 24 horas
- Implementação de cache warming para dados críticos

### 7.3 Otimizações de Rede

- Compressão gzip para respostas > 1KB
- HTTP/2 para reduzir latência
- CDN para distribuição de assets estáticos
- Connection pooling para SAP RFC

---

## 8. Escalabilidade

### 8.1 Escalabilidade Horizontal

A arquitetura suporta escalabilidade horizontal através de:

- Containerização com Docker
- Orquestração com Kubernetes
- Load balancing com NGINX/HAProxy
- Sessões armazenadas em Redis (stateless)
- Message queue para processamento assíncrono

### 8.2 Escalabilidade Vertical

Suporta escalabilidade vertical através de:

- Aumento de recursos de CPU/RAM
- Otimização de queries de banco de dados
- Implementação de cache distribuído
- Compressão de dados

---

## Referências

[1] Model Context Protocol Documentation: https://modelcontextprotocol.io/

[2] Node.js Best Practices: https://github.com/goldbergyoni/nodebestpractices

[3] SAP Cloud SDK for JavaScript: https://sap.github.io/cloud-sdk/

[4] PostgreSQL Performance Tuning: https://www.postgresql.org/docs/current/performance-tips.html

[5] Kubernetes Best Practices: https://kubernetes.io/docs/concepts/configuration/overview/

