# dAIDesenv - Especificação de API MCP Server

**Versão:** 1.0  
**Data:** Abril de 2026  
**Autor:** Manus AI  
**Status:** Aprovado para Desenvolvimento

---

## 1. Introdução

O MCP (Model Context Protocol) Server da dAIDesenv fornece uma interface padronizada que permite agentes de IA (Claude, ChatGPT, Cursor IDE, etc) invocar operações no ecossistema SAP. Este documento especifica todos os endpoints, schemas de ferramentas, protocolos de comunicação e padrões de resposta.

O servidor implementa a especificação MCP 1.0 [1], permitindo comunicação bidirecional entre agentes e o backend da dAIDesenv.

---

## 2. Visão Geral do Protocolo MCP

### 2.1 Características Principais

O protocolo MCP fornece três mecanismos principais de interação:

**Ferramentas (Tools):** Funções que agentes podem invocar para executar operações no SAP. Cada ferramenta possui um schema JSON que descreve parâmetros de entrada e saída.

**Recursos (Resources):** Dados que agentes podem acessar, como documentação, exemplos de código ou dados de contexto do SAP.

**Prompts:** Templates de prompts pré-configurados que guiam agentes na execução de tarefas complexas.

### 2.2 Fluxo de Comunicação

```
┌─────────────────┐                    ┌──────────────────────┐
│  Agente IA      │                    │  MCP Server          │
│  (Claude, etc)  │                    │  (LKPONE.ai)         │
└────────┬────────┘                    └──────────┬───────────┘
         │                                        │
         │  1. Initialize                         │
         ├───────────────────────────────────────>│
         │                                        │
         │  2. List Tools                         │
         ├───────────────────────────────────────>│
         │                                        │
         │  3. Tool Definitions (JSON Schema)     │
         │<───────────────────────────────────────┤
         │                                        │
         │  4. Call Tool (refactor_abap)          │
         ├───────────────────────────────────────>│
         │                                        │
         │  5. Tool Result (JSON)                 │
         │<───────────────────────────────────────┤
         │                                        │
         │  6. Process Result & Continue          │
         │  (pode chamar outras ferramentas)      │
         │                                        │
```

---

## 3. Ferramentas (Tools) Disponíveis

### 3.1 Ferramenta: refactor_abap

Refatora programas ABAP legado para padrão S/4HANA (ABAP OO, CDS, RAP).

#### Definição de Schema

```json
{
  "name": "refactor_abap",
  "description": "Refatora programa ABAP legado para padrão S/4HANA com ABAP OO, CDS e RAP",
  "inputSchema": {
    "type": "object",
    "properties": {
      "sap_connection_id": {
        "type": "string",
        "description": "UUID da conexão SAP (obtida via list_sap_connections)"
      },
      "program_name": {
        "type": "string",
        "description": "Nome do programa ABAP a refatorar (ex: ZSDR0045)",
        "pattern": "^[A-Z][A-Z0-9_]*$"
      },
      "target_version": {
        "type": "string",
        "enum": ["S4HANA_2021", "S4HANA_2022", "S4HANA_2023"],
        "description": "Versão alvo do S/4HANA"
      },
      "refactoring_scope": {
        "type": "string",
        "enum": ["FULL", "PARTIAL", "ANALYSIS_ONLY"],
        "description": "Escopo da refatoração (FULL: completa, PARTIAL: apenas estrutura, ANALYSIS_ONLY: apenas análise)"
      },
      "include_tests": {
        "type": "boolean",
        "description": "Gerar testes unitários para código refatorado",
        "default": true
      },
      "preserve_comments": {
        "type": "boolean",
        "description": "Preservar comentários do código original",
        "default": true
      }
    },
    "required": ["sap_connection_id", "program_name", "target_version"]
  }
}
```

#### Resposta de Sucesso

```json
{
  "status": "SUCCESS",
  "operation_id": "550e8400-e29b-41d4-a716-446655440000",
  "program_name": "ZSDR0045",
  "refactoring_summary": {
    "total_lines": 2975,
    "refactored_lines": 2847,
    "refactoring_percentage": 95.7,
    "issues_found": 12,
    "issues_fixed": 11,
    "warnings": 3
  },
  "refactored_code": {
    "main_program": "CLASS zcl_sdr0045 DEFINITION...",
    "cds_views": [
      {
        "name": "ZI_SDR0045",
        "description": "CDS View para dados de Ordem de Venda",
        "code": "DEFINE VIEW ZI_SDR0045 AS SELECT FROM vbak..."
      }
    ],
    "rap_service": {
      "name": "ZC_SDR0045",
      "description": "RAP Service para Ordem de Venda",
      "code": "CLASS zcl_sdr0045_rap DEFINITION..."
    }
  },
  "unit_tests": [
    {
      "name": "ltc_sdr0045_test",
      "code": "CLASS ltc_sdr0045_test DEFINITION..."
    }
  ],
  "migration_guide": {
    "breaking_changes": [
      "Função FM_GET_ORDERS foi substituída por CDS View ZI_SDR0045"
    ],
    "deprecated_features": [
      "SELECT com ENDSELECT - usar LOOP AT itab"
    ],
    "performance_improvements": [
      "Novo índice em tabela VBAK para campo VKORG"
    ]
  },
  "execution_time_ms": 15000,
  "documentation_url": "https://lkpone.ai/docs/operations/550e8400-e29b-41d4-a716-446655440000"
}
```

#### Resposta de Erro

```json
{
  "status": "FAILED",
  "operation_id": "550e8400-e29b-41d4-a716-446655440001",
  "error_code": "PROGRAM_NOT_FOUND",
  "error_message": "Programa ZSDR0045 não encontrado no sistema SAP",
  "error_details": {
    "sap_connection": "PRD_S4HANA",
    "program_name": "ZSDR0045",
    "search_scope": "ABAP Repository"
  },
  "suggestions": [
    "Verificar se o nome do programa está correto",
    "Verificar se o programa existe na conexão SAP selecionada",
    "Listar programas disponíveis com list_abap_programs"
  ]
}
```

### 3.2 Ferramenta: generate_fiori_app

Gera aplicação SAP Fiori completa (Elements ou Freestyle) com integração a serviços SAP.

#### Definição de Schema

```json
{
  "name": "generate_fiori_app",
  "description": "Gera aplicação SAP Fiori completa com integração a serviços SAP",
  "inputSchema": {
    "type": "object",
    "properties": {
      "sap_connection_id": {
        "type": "string",
        "description": "UUID da conexão SAP"
      },
      "app_name": {
        "type": "string",
        "description": "Nome da aplicação (ex: Sales Order List)",
        "minLength": 3,
        "maxLength": 100
      },
      "app_type": {
        "type": "string",
        "enum": ["ELEMENTS", "FREESTYLE"],
        "description": "Tipo de aplicação Fiori"
      },
      "data_source": {
        "type": "object",
        "properties": {
          "type": {
            "type": "string",
            "enum": ["ODATA", "RFC", "CDS"],
            "description": "Tipo de fonte de dados"
          },
          "service_name": {
            "type": "string",
            "description": "Nome do serviço OData ou CDS (ex: C_SALESORDER_TP)"
          },
          "rfc_function": {
            "type": "string",
            "description": "Nome da função RFC (se type=RFC)"
          }
        },
        "required": ["type", "service_name"]
      },
      "features": {
        "type": "array",
        "items": {
          "type": "string",
          "enum": ["CREATE", "READ", "UPDATE", "DELETE", "EXPORT", "PRINT", "SEARCH"]
        },
        "description": "Funcionalidades a incluir na aplicação"
      },
      "ui_framework": {
        "type": "string",
        "enum": ["UI5", "REACT", "ANGULAR"],
        "description": "Framework de UI (padrão: UI5)",
        "default": "UI5"
      },
      "include_authentication": {
        "type": "boolean",
        "description": "Incluir autenticação SAP",
        "default": true
      },
      "include_responsive": {
        "type": "boolean",
        "description": "Incluir design responsivo",
        "default": true
      }
    },
    "required": ["sap_connection_id", "app_name", "app_type", "data_source"]
  }
}
```

#### Resposta de Sucesso

```json
{
  "status": "SUCCESS",
  "operation_id": "550e8400-e29b-41d4-a716-446655440002",
  "app_name": "Sales Order List",
  "app_type": "ELEMENTS",
  "generated_files": {
    "manifest": {
      "filename": "manifest.json",
      "content": "{\"_version\": \"1.0.0\", \"sap.app\": {...}}"
    },
    "controller": {
      "filename": "SalesOrderList.controller.js",
      "content": "sap.ui.define([\"sap/ui/core/mvc/Controller\"..."
    },
    "view": {
      "filename": "SalesOrderList.view.xml",
      "content": "<mvc:View xmlns:mvc=\"sap.ui.core.mvc\"..."
    },
    "model": {
      "filename": "models/models.js",
      "content": "sap.ui.define([\"sap/ui/model/json/JSONModel\"..."
    },
    "styles": {
      "filename": "css/style.css",
      "content": ".sapUiResponsiveMargin { margin: 1rem; }"
    }
  },
  "odata_integration": {
    "service_url": "/sap/opu/odata/sap/C_SALESORDER_TP",
    "authentication": "SAML2",
    "entities": [
      {
        "name": "SalesOrder",
        "properties": ["SalesOrder", "SalesOrderType", "CreationDate"]
      }
    ]
  },
  "deployment_instructions": {
    "step_1": "Fazer upload dos arquivos para SAP Fiori Launchpad",
    "step_2": "Configurar tile no Launchpad",
    "step_3": "Testar em navegador",
    "deployment_url": "https://lkpone.ai/docs/deployment/fiori-apps"
  },
  "execution_time_ms": 8000,
  "download_url": "https://lkpone.ai/api/downloads/550e8400-e29b-41d4-a716-446655440002"
}
```

### 3.3 Ferramenta: analyze_document_flow

Analisa fluxo de um documento SAP (OV, Fatura, etc) e identifica gargalos.

#### Definição de Schema

```json
{
  "name": "analyze_document_flow",
  "description": "Analisa fluxo de documento SAP e identifica gargalos, erros e oportunidades",
  "inputSchema": {
    "type": "object",
    "properties": {
      "sap_connection_id": {
        "type": "string",
        "description": "UUID da conexão SAP"
      },
      "document_type": {
        "type": "string",
        "enum": ["SALES_ORDER", "INVOICE", "PURCHASE_ORDER", "DELIVERY", "PRODUCTION_ORDER"],
        "description": "Tipo de documento a analisar"
      },
      "document_number": {
        "type": "string",
        "description": "Número do documento (ex: 0000373302)"
      },
      "include_related_docs": {
        "type": "boolean",
        "description": "Incluir documentos relacionados (ex: OV relacionadas a Fatura)",
        "default": true
      },
      "analyze_performance": {
        "type": "boolean",
        "description": "Analisar performance e gargalos",
        "default": true
      }
    },
    "required": ["sap_connection_id", "document_type", "document_number"]
  }
}
```

#### Resposta de Sucesso

```json
{
  "status": "SUCCESS",
  "operation_id": "550e8400-e29b-41d4-a716-446655440003",
  "document": {
    "type": "SALES_ORDER",
    "number": "0000373302",
    "status": "DELIVERED",
    "created_at": "2026-03-15T10:30:00Z",
    "last_modified": "2026-03-20T14:45:00Z"
  },
  "flow_analysis": {
    "current_status": "DELIVERED",
    "status_history": [
      {
        "status": "CREATED",
        "timestamp": "2026-03-15T10:30:00Z",
        "user": "VENDOR001",
        "system": "S/4HANA"
      },
      {
        "status": "CONFIRMED",
        "timestamp": "2026-03-15T11:00:00Z",
        "user": "SALES001",
        "system": "S/4HANA"
      },
      {
        "status": "PARTIALLY_DELIVERED",
        "timestamp": "2026-03-18T09:15:00Z",
        "user": "WAREHOUSE001",
        "system": "S/4HANA"
      },
      {
        "status": "DELIVERED",
        "timestamp": "2026-03-20T14:45:00Z",
        "user": "WAREHOUSE001",
        "system": "S/4HANA"
      }
    ],
    "total_duration_days": 5,
    "average_status_duration_hours": 30
  },
  "related_documents": [
    {
      "type": "DELIVERY",
      "number": "0000389491",
      "status": "COMPLETED",
      "relationship": "Entrega referente a OV"
    },
    {
      "type": "INVOICE",
      "number": "0000385849",
      "status": "POSTED",
      "relationship": "Fatura referente a Entrega"
    }
  ],
  "bottlenecks": [
    {
      "severity": "HIGH",
      "type": "LONG_WAIT",
      "description": "Espera de 3 dias entre confirmação e entrega parcial",
      "location": "Status CONFIRMED → PARTIALLY_DELIVERED",
      "recommendation": "Investigar atraso no processo de picking/packing"
    },
    {
      "severity": "MEDIUM",
      "type": "MISSING_DATA",
      "description": "Campo DELIVERY_DATE não preenchido em alguns itens",
      "location": "Itens da OV",
      "recommendation": "Validar preenchimento de datas de entrega no ato da criação"
    }
  ],
  "performance_metrics": {
    "total_items": 5,
    "items_delivered": 5,
    "delivery_rate": 100,
    "average_item_processing_time_hours": 24,
    "exceptions": 0
  },
  "suggestions": [
    "Implementar automação no processo de picking para reduzir tempo",
    "Adicionar validação de datas de entrega na criação da OV",
    "Revisar SLA de entrega com warehouse"
  ]
}
```

### 3.4 Ferramenta: debug_abap_program

Lê programa ABAP complexo, entende fluxo e identifica bugs.

#### Definição de Schema

```json
{
  "name": "debug_abap_program",
  "description": "Analisa programa ABAP para identificar bugs, problemas de performance e oportunidades de otimização",
  "inputSchema": {
    "type": "object",
    "properties": {
      "sap_connection_id": {
        "type": "string",
        "description": "UUID da conexão SAP"
      },
      "program_name": {
        "type": "string",
        "description": "Nome do programa ABAP"
      },
      "analysis_type": {
        "type": "string",
        "enum": ["FULL", "PERFORMANCE", "SECURITY", "LOGIC"],
        "description": "Tipo de análise a realizar"
      },
      "include_recommendations": {
        "type": "boolean",
        "description": "Incluir recomendações de correção",
        "default": true
      }
    },
    "required": ["sap_connection_id", "program_name"]
  }
}
```

#### Resposta de Sucesso

```json
{
  "status": "SUCCESS",
  "operation_id": "550e8400-e29b-41d4-a716-446655440004",
  "program_name": "ZSDR0045",
  "analysis_type": "FULL",
  "program_info": {
    "type": "REPORT",
    "lines": 2975,
    "last_modified": "2024-06-15",
    "author": "DEVELOPER001"
  },
  "issues_found": [
    {
      "id": "BUG_001",
      "severity": "CRITICAL",
      "type": "LOGIC_ERROR",
      "description": "Cálculo de comissão incorreto quando valor > 10.000",
      "location": {
        "line": 1245,
        "code": "lv_commission = lv_amount * 0.05."
      },
      "problem": "Fórmula não considera desconto aplicado antes",
      "fix": "lv_commission = (lv_amount - lv_discount) * 0.05.",
      "test_case": "Testar com OV de valor 15.000 com desconto de 10%"
    },
    {
      "id": "PERF_001",
      "severity": "HIGH",
      "type": "PERFORMANCE",
      "description": "SELECT dentro de LOOP causando N+1 queries",
      "location": {
        "line": 890,
        "code": "LOOP AT it_orders INTO ls_order. SELECT * FROM vbap WHERE vbeln = ls_order-vbeln."
      },
      "problem": "Executando SELECT para cada linha de it_orders (até 10.000 queries)",
      "fix": "Usar JOIN ou SELECT com IN clause antes do LOOP",
      "estimated_improvement": "Redução de 95% no tempo de execução"
    },
    {
      "id": "SEC_001",
      "severity": "MEDIUM",
      "type": "SECURITY",
      "description": "Falta de validação de entrada (SQL Injection)",
      "location": {
        "line": 456,
        "code": "CONCATENATE 'SELECT * FROM vbak WHERE vbeln = ' lv_input INTO lv_query."
      },
      "problem": "Entrada do usuário concatenada diretamente em query",
      "fix": "Usar prepared statements ou ABAP Open SQL com parâmetros"
    }
  ],
  "flow_diagram": {
    "description": "Diagrama de fluxo do programa",
    "mermaid": "graph TD\\n    A[START] --> B[Read Input]\\n    B --> C{Validate}\\n    C -->|Valid| D[Process]\\n    C -->|Invalid| E[Error]\\n    D --> F[Output]\\n    E --> G[END]\\n    F --> G"
  },
  "recommendations": [
    {
      "priority": "HIGH",
      "title": "Refatorar SELECT em LOOP",
      "effort_hours": 4,
      "expected_benefit": "Redução de 95% no tempo de execução"
    },
    {
      "priority": "HIGH",
      "title": "Adicionar validação de entrada",
      "effort_hours": 2,
      "expected_benefit": "Eliminar vulnerabilidade de SQL Injection"
    },
    {
      "priority": "MEDIUM",
      "title": "Adicionar testes unitários",
      "effort_hours": 6,
      "expected_benefit": "Melhor manutenibilidade e confiabilidade"
    }
  ],
  "execution_time_ms": 12000
}
```

### 3.5 Ferramenta: generate_functional_spec

Converte descrições verbais em especificações funcionais estruturadas.

#### Definição de Schema

```json
{
  "name": "generate_functional_spec",
  "description": "Gera especificação funcional estruturada a partir de descrição verbal, áudio ou documento",
  "inputSchema": {
    "type": "object",
    "properties": {
      "input_type": {
        "type": "string",
        "enum": ["TEXT", "AUDIO_URL", "DOCUMENT_URL"],
        "description": "Tipo de entrada"
      },
      "input_content": {
        "type": "string",
        "description": "Conteúdo da entrada (texto, URL de áudio ou documento)"
      },
      "project_context": {
        "type": "string",
        "description": "Contexto do projeto (ex: Migração ECC→S/4HANA)",
        "maxLength": 500
      },
      "include_sections": {
        "type": "array",
        "items": {
          "type": "string",
          "enum": ["OVERVIEW", "BUSINESS_PROCESS", "REQUIREMENTS", "USE_CASES", "ACCEPTANCE_CRITERIA", "RISKS"]
        },
        "description": "Seções a incluir na especificação"
      }
    },
    "required": ["input_type", "input_content"]
  }
}
```

#### Resposta de Sucesso

```json
{
  "status": "SUCCESS",
  "operation_id": "550e8400-e29b-41d4-a716-446655440005",
  "specification": {
    "title": "Implementação de Processo de Aprovação de Pedidos",
    "version": "1.0",
    "created_at": "2026-04-01T10:00:00Z",
    "overview": {
      "description": "Sistema de aprovação automática de pedidos de venda com validação de crédito e limite de compra",
      "business_value": "Reduzir tempo de processamento de pedidos de 2 horas para 15 minutos"
    },
    "business_process": {
      "description": "Fluxo de aprovação de pedidos",
      "steps": [
        {
          "step": 1,
          "description": "Vendedor cria pedido no SAP",
          "actor": "Sales Representative",
          "system": "SAP Sales Order"
        },
        {
          "step": 2,
          "description": "Sistema valida crédito do cliente",
          "actor": "System",
          "system": "SAP Credit Management"
        },
        {
          "step": 3,
          "description": "Se crédito OK, pedido é confirmado automaticamente",
          "actor": "System",
          "system": "SAP Workflow"
        }
      ]
    },
    "requirements": [
      {
        "id": "REQ-001",
        "type": "FUNCTIONAL",
        "description": "Sistema deve validar crédito do cliente antes de confirmar pedido",
        "priority": "HIGH"
      },
      {
        "id": "REQ-002",
        "type": "FUNCTIONAL",
        "description": "Sistema deve enviar notificação por email quando pedido é confirmado",
        "priority": "MEDIUM"
      },
      {
        "id": "REQ-003",
        "type": "NON_FUNCTIONAL",
        "description": "Validação de crédito deve ser concluída em menos de 5 segundos",
        "priority": "HIGH"
      }
    ],
    "use_cases": [
      {
        "id": "UC-001",
        "name": "Criar Pedido com Crédito Disponível",
        "actor": "Sales Representative",
        "precondition": "Cliente tem crédito disponível",
        "main_flow": [
          "Vendedor cria pedido",
          "Sistema valida crédito",
          "Pedido é confirmado automaticamente"
        ],
        "postcondition": "Pedido confirmado no SAP"
      }
    ],
    "acceptance_criteria": [
      "Pedidos com crédito disponível são confirmados automaticamente",
      "Notificação por email é enviada em até 1 minuto",
      "Validação de crédito não falha mais de 0.1% das vezes"
    ]
  },
  "document_url": "https://lkpone.ai/api/specs/550e8400-e29b-41d4-a716-446655440005",
  "execution_time_ms": 25000
}
```

### 3.6 Ferramenta: list_sap_connections

Lista todas as conexões SAP disponíveis para o usuário.

#### Definição de Schema

```json
{
  "name": "list_sap_connections",
  "description": "Lista todas as conexões SAP disponíveis para o usuário autenticado",
  "inputSchema": {
    "type": "object",
    "properties": {
      "filter_status": {
        "type": "string",
        "enum": ["ACTIVE", "INACTIVE", "ERROR", "ALL"],
        "description": "Filtrar por status de conexão",
        "default": "ACTIVE"
      },
      "include_metadata": {
        "type": "boolean",
        "description": "Incluir metadados da conexão (versão SAP, módulos, etc)",
        "default": false
      }
    }
  }
}
```

#### Resposta de Sucesso

```json
{
  "status": "SUCCESS",
  "connections": [
    {
      "id": "conn-001",
      "name": "PRD_S4HANA",
      "host": "sap-prod.company.com",
      "system_id": "PR1",
      "type": "S4HANA",
      "status": "ACTIVE",
      "last_tested_at": "2026-04-01T09:30:00Z",
      "metadata": {
        "version": "S/4HANA 2023",
        "modules": ["FI", "CO", "SD", "MM"],
        "users_with_access": 15
      }
    },
    {
      "id": "conn-002",
      "name": "DEV_ECC",
      "host": "sap-dev.company.com",
      "system_id": "DE1",
      "type": "ECC",
      "status": "ACTIVE",
      "last_tested_at": "2026-04-01T08:15:00Z"
    }
  ],
  "total_connections": 2,
  "user_permissions": {
    "can_create": true,
    "can_edit": false,
    "can_delete": false
  }
}
```

---

## 4. Recursos (Resources)

### 4.1 Recurso: knowledge_base

Fornece acesso à base de conhecimento LLM-first da LKPONE.ai.

#### Definição

```json
{
  "name": "knowledge_base",
  "description": "Base de conhecimento LLM-first com guias de referência para ABAP, CDS, RAP, Fiori, etc",
  "mimeType": "application/json",
  "uri": "lkpone://knowledge-base"
}
```

#### Exemplo de Acesso

```
GET /api/mcp/resources/knowledge-base?category=ABAP&search=CDS
```

#### Resposta

```json
{
  "results": [
    {
      "id": "kb-001",
      "title": "ABAP CDS - Core Data Services",
      "category": "ABAP",
      "content": "CDS (Core Data Services) é uma linguagem de definição de dados...",
      "examples": [
        {
          "title": "Criar CDS View Simples",
          "code": "DEFINE VIEW ZI_ORDERS AS SELECT FROM vbak..."
        }
      ],
      "related_topics": ["RAP", "OData", "Fiori"]
    }
  ],
  "total_results": 15
}
```

### 4.2 Recurso: code_examples

Fornece exemplos de código para padrões comuns.

#### Definição

```json
{
  "name": "code_examples",
  "description": "Exemplos de código para padrões comuns em SAP",
  "mimeType": "application/json",
  "uri": "lkpone://code-examples"
}
```

---

## 5. Prompts Pré-configurados

### 5.1 Prompt: refactor_legacy_abap

Template de prompt para guiar agentes na refatoração de código ABAP legado.

```json
{
  "name": "refactor_legacy_abap",
  "description": "Guia para refatoração de código ABAP legado para S/4HANA",
  "arguments": [
    {
      "name": "program_name",
      "description": "Nome do programa a refatorar"
    },
    {
      "name": "target_version",
      "description": "Versão alvo do S/4HANA"
    }
  ],
  "template": "Você é um especialista em refatoração de código ABAP. Sua tarefa é refatorar o programa {program_name} para o padrão S/4HANA {target_version}. Siga estas etapas:\n\n1. Analise o código atual\n2. Identifique padrões legados\n3. Proponha refatoração usando ABAP OO, CDS e RAP\n4. Gere testes unitários\n5. Forneça guia de migração\n\nUse a ferramenta refactor_abap para executar a refatoração."
}
```

---

## 6. Tratamento de Erros

### 6.1 Códigos de Erro

| Código | HTTP Status | Descrição | Ação Recomendada |
|--------|------------|-----------|------------------|
| INVALID_PARAMS | 400 | Parâmetros de entrada inválidos | Verificar schema de entrada |
| UNAUTHORIZED | 401 | Usuário não autenticado | Fazer login |
| FORBIDDEN | 403 | Usuário não tem permissão | Solicitar acesso |
| NOT_FOUND | 404 | Recurso não encontrado | Verificar ID do recurso |
| RATE_LIMITED | 429 | Taxa de requisições excedida | Aguardar antes de tentar novamente |
| SAP_CONNECTION_ERROR | 502 | Erro ao conectar com SAP | Verificar status da conexão SAP |
| TIMEOUT | 504 | Operação expirou | Tentar novamente com timeout maior |
| INTERNAL_ERROR | 500 | Erro interno do servidor | Contatar suporte |

### 6.2 Formato de Erro Padrão

```json
{
  "status": "FAILED",
  "error_code": "INVALID_PARAMS",
  "error_message": "Parâmetro 'program_name' é obrigatório",
  "error_details": {
    "missing_parameters": ["program_name"],
    "provided_parameters": ["sap_connection_id"]
  },
  "request_id": "550e8400-e29b-41d4-a716-446655440000",
  "timestamp": "2026-04-01T10:00:00Z",
  "suggestions": [
    "Verificar se todos os parâmetros obrigatórios foram fornecidos",
    "Consultar documentação da ferramenta"
  ]
}
```

---

## 7. Autenticação e Autorização

### 7.1 Tipos de Autenticação

A plataforma suporta dois tipos de autenticação:

**Token JWT:** Para agentes IA e aplicações integradas.

```
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

**API Key:** Para integrações de longa duração.

```
X-API-Key: sk_live_abc123def456...
```

### 7.2 Escopos de Permissão

| Escopo | Descrição | Ferramentas Permitidas |
|--------|-----------|----------------------|
| `sap:read` | Leitura de dados SAP | list_sap_connections, analyze_document_flow |
| `sap:write` | Escrita de dados SAP | refactor_abap, generate_fiori_app |
| `sap:admin` | Administração de conexões | Todas as ferramentas |
| `knowledge:read` | Acesso a base de conhecimento | Todas as ferramentas |

---

## 8. Rate Limiting

A plataforma implementa rate limiting para proteger contra abuso:

- **Limite por usuário:** 1.000 requisições/hora
- **Limite por ferramenta:** 100 requisições/hora para operações pesadas (refactor_abap, generate_fiori_app)
- **Limite por IP:** 10.000 requisições/hora

Quando limite é excedido, servidor retorna:

```json
{
  "status": "RATE_LIMITED",
  "error_code": "RATE_LIMIT_EXCEEDED",
  "retry_after_seconds": 3600,
  "limit_info": {
    "limit": 1000,
    "remaining": 0,
    "reset_at": "2026-04-01T11:00:00Z"
  }
}
```

---

## Referências

[1] Model Context Protocol Specification: https://modelcontextprotocol.io/

[2] JSON Schema Specification: https://json-schema.org/

[3] SAP Cloud SDK for JavaScript: https://sap.github.io/cloud-sdk/

[4] ABAP RESTful Application Programming Model: https://help.sap.com/docs/sap_s4hana_cloud/sap-s-4hana-cloud-abap-restful-application-programming-model/

