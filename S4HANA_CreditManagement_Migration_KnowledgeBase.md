# Base de Conhecimento: Migração ECC Credit Management para S/4HANA

## 1. Visão Geral da Migração

A migração de **FI-AR-CR (Credit Management Clássico)** para **SAP Credit Management (FIN-FSCM-CR)** no S/4HANA não é apenas uma substituição de campos. Trata-se de uma **reconstrução completa da aplicação**, pois:

- O modelo de dados é totalmente diferente
- Os dados mestres agora residem no **Business Partner (BP)**
- A arquitetura mudou de tabelas KNKK/KNKA para UKMBP_CMS e UKMBP_CMS_SGM
- several campos e lógicas são obsoletas e devem ser reimplementadas

---

## 2. Tabelas ECC Obsoletas e Substitutas

### 2.1 Tabelas Principais

| **Tabela ECC** | **Descrição** | **Substituta S/4HANA** | **Observação** |
|----------------|---------------|------------------------|-----------------|
| KNKK | Credit Management: Dados por Área de Controle | UKMBP_CMS, UKMBP_CMS_SGM | Dados migrados para BP |
| KNKA | Credit Management: Dados Centrais | UKMBP_CMS | Central data now in BP |
| T042B | Grupos de Representantes de Crédito | UKMBP_CMS (CREDIT_GROUP) | Obsoleto |
| T042P | Representantes de Crédito | UKMBP_CMS (Credit Analyst) | Obsoleto |
| T691B | Grupos de Credit Management | UKMBP_CMS (CREDIT_GROUP) | Obsoleto |

### 2.2 Tabelas de Dados Mestres - S/4HANA

| **Tabela** | **Descrição** |
|------------|---------------|
| UKMBP_CMS | Credit Master Data for Partner |
| UKMBP_CMS_SGM | Master Data for Credit Account |
| UKMBP_VECTOR_IT | Credit Segment (Payment Behavior) |

### 2.3 Tabelas de Transações/Compromissos - S/4HANA

| **Tabela** | **Descrição** |
|------------|---------------|
| UKM_ITEM | Credit Management: Line Items |
| UKM_COMMITMENTS | Commitment Categories |
| UKMBP_CMS | Credit Master Data |
| UKMBP_CMS_SGM | Credit Account Master Data |

### 2.4 Tabelas de Customização - S/4HANA

| **Tabela** | **Descrição** |
|------------|---------------|
| UKMBP_CMS | Credit Master Data for Partner |
| UKMBP_CMS_SGM | Master Data for Credit Account |
| UKMBP_VECTOR_IT | Credit Segment Data |
| UKMCOMM_TYPES | Liability Categories |
| UKMCRED_SGM0C | Segment Data |

---

## 3. Mapeamento de Campos (Field Mapping)

### 3.1 Tabela KNKK → UKMBP_CMS_SGM

| **Campo ECC** | **Campo S/4HANA** | **Descrição** |
|---------------|-------------------|---------------|
| KNKK-KNKLI | UKMBP_CMS-PARTNER | Credit Account → Business Partner |
| KNKK-KLIMK | UKMBP_CMS_SGM-CREDIT_LIMIT | Credit Limit |
| KNKK-CRBLB | UKMBP_CMS_SGM-XBLOCKED | Blocked by Credit Management |
| KNKK-CTLPC | UKMBP_CMS-RISK_CLASS | Risk Category → Risk Class |
| KNKK-GRUPP | UKMBP_CMS-CREDIT_GROUP | Customer Credit Group |
| KNKK-KKBER | UKMBP_CMS_CROSS-SGM (via UKMBP_KKBER2SGM) | Credit Control Area |
| KNKK-SAUFT | UKMBP_CMS_SGM-CREDIT_LIMIT + UKM_ITEM (type 100) | Total Sales for Credit Check |

### 3.2 Cálculo de Exposição

| **Tipo ECC** | **Tipo S/4HANA** | **Descrição** |
|--------------|------------------|---------------|
| S066 (Open Sales Orders) | 100 | Open Sales Orders not delivered/invoiced |
| S067 (Open Deliveries) | 400 | Open Deliveries not yet PGI |
| - | 500 | Open Invoices not passed to accounting |

---

## 4. Transações Obsoletas e Substitutas

### 4.1 Transações仍在可用 mas com Advertências

| **ECC TCODE** | **S/4HANA TCODE** | **Descrição** |
|---------------|-------------------|----------------|
| FD32 | UKM_BP | Credit Account Master Data |
| VMK1 | - | Credit Block (ainda usa UKMBP_CMS) |
| VKM1/VKM4 | UKMBP_CMS | Credit Blocked SD Documents |

### 4.2 Transações Obsoletas (Não Disponíveis)

| **TCODE Obsoleto** | **Descrição** | **Substituta** |
|--------------------|----------------|----------------|
| F.28 | SD, FI: Recreation of Credit Data | Descontinuado |
| F.31 | Credit Overview | UKMBP_CMS_DSP |
| F.32 | Customers With Missing Credit Data | UKMBP_CMS |
| F.33 | Credit Limit Overview | UKMBP_CMS |
| F.34 | Credit Limit Data Mass Change | UKMBP_MASS_UPD |
| FCV1 | Create A/R Summary | UKMBP_CMS |
| FCV2 | Delete A/R Summary Data | UKMBP_CMS |
| FCV3 | Credit Management: Early Warning List | UKMBP_CMS |
| FD24 | Credit Management Changes | UKMBP_CMS |
| VKM2 | Released SD Documents | UKMBP_CASE |
| VKM3 | Sales Documents | UKMBP_CASE |
| VKM5 | Deliveries | UKMBP_CASE |
| S_ALR_87012215 | Credit Master Changes | UKMBP_CMS |
| S_ALR_87012218 | Credit Master Sheet | UKMBP_CMS |

### 4.3 Novos Relatórios S/4HANA

| **TCODE** | **Programa** | **Descrição** |
|-----------|--------------|---------------|
| UKMBP_CMS_DSP | UKMBP_CMS_DISPLAY | Credit Profile Report |
| UKMBP_MASS_DSP1 | UKMBP_MASSDATA_DISPLAY | Credit Profile (BP) |
| UKMBP_MASS_DSP2 | UKMBP_MASSDATA_DISPLAY | Credit Profile (Segment) |
| UKMBP_MALUS_DSP | UKMBP_MALUS_DISPLAY | Credit Exposure List |
| UKMBP_VECTORS | UKMBP_VECTOR_DELETE | Payment Behavior Summary |
| UKMBP_MY_DCDS | - | Manage Documented Credit Decisions |
| UKMBP_COMMITMENTS | UKMBP_MASSDATA_DISPLAY | Credit Exposure by Categories |
| UKMBP_LOGS_DISPLAY | UKMBP_LOGS_DISPLAY | Credit Check Log Display |
| UKMBP_MASS_UPD1 | UKMBP_MASSDATA_UPDATE | Mass Update - Credit Info |
| UKMBP_MASS_UPD2 | UKMBP_MASSDATA_UPDATE | Mass Update - Score |
| UKMBP_MASS_UPD3 | UKMBP_MASSDATA_UPDATE | Mass Update - Credit Limit |
| UKMBP_MASS_UPD4 | UKMBP_MASSDATA_UPDATE | Mass Update - Check Rule |
| UKMBP_RVKRED07 | UKMBP_RVKRED07 | Correction Report |
| UKMBP_RVKRED77 | UKMBP_RVKRED77 | Simulation + Actual |
| UKMBP_RVKRED88 | UKMBP_RVKRED88 | Simulation Only |

---

## 5. Recomendações para Refatoração de Programas Z

### 5.1 Padrões de Busca para Análise de Código

Execute as seguintes buscas nos seus programas Z para identificar áreas que precisam de refatoração:

#### 5.1.1 Buscas por Tabelas Obsoletas

```abap
" Buscar referências às tabelas obsoletas
SELECT * FROM KNKK WHERE ...
SELECT * FROM KNKA WHERE ...
SELECT * FROM T042B WHERE ...
SELECT * FROM T042P WHERE ...
SELECT * FROM T691B WHERE ...
```

#### 5.1.2 Buscas por Campos Específicos

```abap
" Campos específicos a procurar
KNKK-KKBER   " Credit Control Area
KNKK-KNKLI   " Credit Account
KNKK-KLIMK   " Credit Limit
KNKK-CRBLB   " Blocked
KNKK-CTLPC   " Risk Category
KNKK-GRUPP   " Credit Group
KNKK-SAUFT   " Total Sales Value
```

#### 5.1.3 Buscas por Transações Obsoletas

```abap
" Calls de transação obsoletas
CALL TRANSACTION 'F.28'
CALL TRANSACTION 'F.31'
CALL TRANSACTION 'F.32'
CALL TRANSACTION 'F.33'
CALL TRANSACTION 'F.34'
CALL TRANSACTION 'FCV1'
CALL TRANSACTION 'FCV2'
CALL TRANSACTION 'FCV3'
CALL TRANSACTION 'FD24'
CALL TRANSACTION 'VKM2'
CALL TRANSACTION 'VKM3'
CALL TRANSACTION 'VKM5'
```

#### 5.1.4 Buscas por módulos de função

```abap
" Módulos de função obsoletos
'CREDITLIMIT_CHANGE'
'CREDIT_EXPOSURE_GET'
'CREDIT_RISK_ANALYSIS'
```

### 5.2 Estratégia de Refatoração

#### Fase 1: Análise e Inventário

1. Execute **SAP Fiori App "Custom Code Migration"** ou use transações **SCI/SCMON**
2. Identifique todos os programas Z que referenciam KNKK, KNKA, T042B, T042P, T691B
3. Documente a complexidade de cada programa (simples vs. complexo)

#### Fase 2: Mapeamento

| **Componente ECC** | **Estratégia S/4HANA** |
|--------------------|------------------------|
| LEITURA de KNKK | Ler UKMBP_CMS e UKMBP_CMS_SGM via BP API |
| LEITURA de KNKA | Ler UKMBP_CMS (dados centrais) |
| GRAVAÇÃO de KNKK | Usar FM CREDITLIMIT_CHANGE (mantido para compatibilidade) |
| risk category | Migrar para RISK_CLASS via BP |
| Credit limit | Usar CREDIT_LIMIT em UKMBP_CMS_SGM |
| Credit group | Usar CREDIT_GROUP em UKMBP_CMS |

#### Fase 3: Reimplementação

1. **Atualizar para Business Partner API**: Usar `BUP_BUPA_API` ou classes `CL_UKM_BP`
2. **Usar novos módulos de função**: 
   - `UKM_BP_MAINTAIN` - Manutenção de dados mestres
   - `UKM_CREDITLIMIT_GET` - Obter limite de crédito
   - `UKM_EXPOSURE_GET` - Obter exposição
3. **Implementar Documented Credit Decisions (DCD)**: Novo workflow
4. **Utilizar Case Management**: UKMBP_CASE para liberações

### 5.3 Código de Exemplo - Migração de LEITURA

```abap
" ANTES (ECC)
SELECT SINGLE * FROM knkk 
  WHERE knkli = lv_kunnr
    AND kkber = lv_kkber.

" DEPOIS (S/4HANA) - Usando BP API
DATA: ls_bp_data TYPE ukmbp_s_bp_cms,
      lv_partner TYPE bu_partner.

lv_partner = lv_kunnr.  " Credit Account -> Business Partner

CALL METHOD cl_ukm_bp=>get
  EXPORTING
    i_partner = lv_partner
  IMPORTING
    e_bp_data = ls_bp_data.

" Credit Limit
DATA(lv_credit_limit) = ls_bp_data-credit_limit.

" Risk Class
DATA(lv_risk_class) = ls_bp_data-risk_class.
```

### 5.4 Código de Exemplo - Obter Exposição

```abap
" DEPOIS (S/4HANA) - Obter exposição de crédito
DATA: lt_commitments TYPE TABLE OF ukm_s_commitment,
      lv_partner     TYPE bu_partner.

lv_partner = iv_kunnr.

CALL FUNCTION 'UKM_COMMITMENTS_GET'
  EXPORTING
    i_partner = lv_partner
  IMPORTING
    et_commitments = lt_commitments.

" Calcular exposição total
LOOP AT lt_commitments INTO DATA(ls_commitment).
  CASE ls_commitment-comm_typ.
    WHEN '100'. " Open Orders
      " processar
    WHEN '400'. " Open Deliveries
      " processar
    WHEN '500'. " Open Invoices
      " processar
  ENDCASE.
ENDLOOP.
```

---

## 6. Pontos de Atenção Críticos

### 6.1 BADIs e User Exits

| **BAdI/Exit** | **Uso** | **Status S/4HANA** |
|---------------|---------|-------------------|
| UKMBP_R3_ACTIVATE | Ativação de Credit Management | Disponível |
| UKMBP_FILL | Preenchimento de dados | Disponível |
| UKMBP_CHECK_RULE | Check Rules customizadas | Disponível |
| EXIT_SAPLKUKB_001 | Credit Check User Exit | Precisa reimplementação |
| EXIT_SAPLKUKB_002 | Credit Limit Calculation | Precisa reimplementação |

### 6.2 Notas SAP Importantes

| **SAP Note** | **Descrição** |
|-------------|---------------|
| 2706489 | Substituição de KNKK, KNKA, T024B, T024P, T691B |
| 2659692 | Substituição para S066, S067 no S/4HANA |
| 2742707 | Inconsistência de valores de compromisso |
| 2315269 | Erros técnicos de web service em CM |
| 2576329 | UKMBP_TRANSFER_VECTOR para Payment Behavior |
| 2573167 | Total Receivables não visível em VKM1/VKM4 |
| 2788718 | Configuration checklist para FSCM-CM |

### 6.3 Pontos de Configuração Obrigatórios

1. **Ativar Role BP**: Business Partner Role "SAP Credit Management"
2. **Configurar Documented Credit Decisions**: Ativar BC Set UKMBP_DCD_CUST
3. **Workflow**: Configurar usuário SAP_WFRT
4. **Credit Segment**: Definir Credit Control Area para Credit Segment mapping
5. **Risk Class**: Reclassificar Risk Categories para Risk Classes

---

## 7. Fluxo de Migração Recomendado

```
┌─────────────────────────────────────────────────────────────────┐
│                    FLUXO DE MIGRAÇÃO                            │
├─────────────────────────────────────────────────────────────────┤
│  1. ANÁLISE      → Identificar programas Z que usam KNKK/KNKA  │
│  2. MAPEAMENTO   → Definir estratégia de refatoração          │
│  3. CONFIGURAÇÃO → Ativar BP Role e CM no S/4HANA             │
│  4. MIGRAÇÃO     → Executar migration objects para dados       │
│  5. REFATORAÇÃO  → Reescrever programas Z para usar BP API     │
│  6. TESTES       → Validação completa de cenários             │
│  7. GO-LIVE      → Ativar Credit Management em produção        │
└─────────────────────────────────────────────────────────────────┘
```

---

## 8. Referências

- **SAP Help**: [Conversion of Credit Management to SAP S/4HANA](https://help.sap.com)
- **SAP Community**: [Simplification Item: SD / FIN Credit Management](https://community.sap.com)
- **SAP Notes**: 2706489, 2659692, 2742707, 2315269, 2576329, 2573167, 2788718
- **Simplification List**: SAP S/4HANA 2023, 2021, 1809 (documentos PDF oficiais)

---

*Documento gerado para suporte à migração de Credit Management ECC → S/4HANA*
*Versão: 1.0 | Data: Abril 2026*
