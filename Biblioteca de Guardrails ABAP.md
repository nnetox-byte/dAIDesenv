# Biblioteca de Guardrails: Geração de Código ABAP para S/4HANA

Este documento estabelece as diretrizes obrigatórias para a geração de código ABAP em ambientes S/4HANA, visando eliminar erros comuns de sintaxe, performance e compatibilidade durante a conversão do ECC.

---

## 1. Declarações e Tipagem (TOP e Local)

### 1.1. Fim das Variáveis Globais Implícitas
A IA **não deve assumir** a existência de tipos de tabela ou estruturas globais (ex: `tt_vbeln_range`).
- **Regra:** Toda estrutura de dados não standard deve ser declarada explicitamente no `TOP` ou localmente usando as novas declarações em linha (`DATA(...)`).
- **Exemplo Correto:** `SELECT vbeln FROM vbak INTO TABLE @DATA(lt_vbeln).`

### 1.2. Referência Explícita a Tabelas (Evitar "Chutes")
A IA está proibida de inventar elementos de dados ou assumir visibilidade de campos sem referência à tabela pai.
- **Regra:** Sempre referenciar o campo via `tabela-campo` em declarações `TYPE`.
- **Exemplo:** Usar `TYPE acdoca-zbd1t` em vez de apenas `TYPE dzbd1t` se o elemento não for garantidamente global.

---

## 2. ABAP SQL (New Open SQL) e Strict Mode

### 2.1. Uso Obrigatório do Escape Character `@`
No S/4HANA, todas as variáveis de host (variáveis ABAP usadas no SQL) **devem** ser prefixadas com `@`.
- **Erro Comum:** `SELECT * FROM vbak WHERE vbeln = lv_vbeln.`
- **Correção:** `SELECT * FROM vbak WHERE vbeln = @lv_vbeln.`

### 2.2. Cláusula `INTO` como Última Posição
Em conformidade com o *Strict Mode 7.50+*, a cláusula `INTO` deve ser a última do comando `SELECT` (antes de adições como `UP TO N ROWS`).
- **Estrutura:** `SELECT fields FROM table WHERE cond INTO TABLE @data.`

### 2.3. Separação por Vírgulas
Campos na lista de seleção devem ser separados por vírgulas.
- **Exemplo:** `SELECT vbeln, erdat, auart FROM vbak ...`

### 2.4. Proibição de `OR` com Tabelas Internas em `FOR ALL ENTRIES`
O compilador do S/4HANA gera erro de sintaxe ao encontrar construções `OR` vinculadas a campos de tabelas internas dentro de um `FOR ALL ENTRIES`.
- **Proibido:** `SELECT * FROM table FOR ALL ENTRIES IN @lt_data WHERE field1 = @lt_data-field1 OR field2 = @lt_data-field2.`
- **Solução:** Dividir em dois selects ou usar `UNION`.

---

## 3. Simplificações de Tabelas e Dados

### 3.1. Tabelas Substituídas (Visões de Compatibilidade)
Embora existam visões de compatibilidade, a IA deve preferir as novas tabelas ou tratar as antigas apenas como leitura.
- **Financeiro:** `BSIS`, `BSAS`, `BSID`, `BSIK` -> Usar `ACDOCA`.
- **Logística:** `MKPF`, `MSEG` -> Usar `MATDOC`.
- **Vendas:** `VAKPA`, `VAPMA`, `VLKPA` (Tabelas de índice) -> **Eliminadas**. Devem ser substituídas por queries diretas nas tabelas base (`VBAK`, `LIPS`) ou CDS Views.

### 3.2. Extensão do Campo `MATNR` (40 Caracteres)
O campo `MATNR` agora possui 40 caracteres.
- **Regra:** Nunca usar `CHAR18` para materiais. Sempre referenciar `matnr` ou `matnr_external`.
- **Cuidado:** Evitar conversões manuais de comprimento que assumam 18 posições.

---

## 4. Dependências e Namespaces

### 4.1. Proibição de Namespaces Externos Específicos
Fica proibida a utilização de objetos (ranges, tipos, classes) do namespace `/IWBEP/` ou outros frameworks de gateway a menos que explicitamente solicitado.
- **Motivo:** Gera dependências desnecessárias e erros de transporte em sistemas puramente backend.

---

## 5. Performance e Ordenação

---

## 5. Performance, Clean ABAP e Paradigma Code-to-Data

### 5.1. Code-to-Data (Pushdown)
No S/4HANA, a lógica pesada deve ser movida para o banco de dados (HANA).
- **Regra:** Substituir lógicas massivas em loops ABAP por Core Data Services (CDS Views) combinadas, quando razoável. 
- **Proibido:** `SELECT ... ENDSELECT` ou Selects aninhados dentro de estruturas de repetição (`LOOP`). Sempre usar `INNER JOIN` ou tabelas agregadas primárias.

### 5.2. Internal Tables Modernas e Clean ABAP
Acelere o processamento usando as estruturas otimizadas da linguagem moderna.
- **Substituição:** Substituir `READ TABLE ... BINARY SEARCH` por tabelas `SORTED` ou `HASHED` nas declarações, quando o volume for alto ou os acessos forem frequentes e isolados.
- **Operadores Modernos:** Obrigatoriamente utilizar construtores online como `VALUE #( )`, `COND #( )`, `REDUCE`, `FILTER` e `CORRESPONDING` em substituição aos loops tradicionais extensos apenas para mover dados.

### 5.3. Modularização Orientada a Objetos
O S/4HANA é Cloud-Ready e estritamente voltado a instâncias Orientadas a Objetos.
- **Proibido:** A criação de rotinas legadas tipo `FORM` / `ENDFORM`, ou Módulos de Função Z isolados sem contexto.
- **Regra:** Usar Classes (`CLASS ... DEFINITION / IMPLEMENTATION`), aderindo ao princípio de Responsabilidade Única (SRP). Toda falha de execução deve disparar uma Exception (`CX_`) ao invés de mensagens (`MESSAGE`) arbitrárias e `SY-SUBRC` avulso.

### 5.4. `ORDER BY` Explícito
No HANA, o resultado de um `SELECT` sem `ORDER BY` é **imprevisível** (não segue a chave primária por padrão como no ECC).
- **Regra:** Se a lógica subsequente depender da ordem (ex: `READ TABLE ... BINARY SEARCH`), o `SELECT` **deve** conter um `ORDER BY`.

### 5.2. Evitar `SELECT *`
Sempre listar os campos necessários para aproveitar a performance do banco de dados colunar (HANA).

---

## 6. Módulos Obsoletos e Simplificações de Indústria

### 6.1. Eliminação de Campos e Lógicas de Módulos Obsoletos (Ex: SAP AFS - J_3A*)
No S/4HANA, módulos inteiros ou funcionalidades específicas de indústria foram descontinuados ou substituídos, resultando na remoção de tabelas e campos do DDIC. A IA não deve gerar código que referencie esses objetos obsoletos.

- **Regra:** Se a lógica original contiver referências a campos ou estruturas do antigo módulo SAP AFS (identificados pelo prefixo `J_3A*`, como `J_3ASIZE`, `J_3AGEND`, `J_3ADEFSI`), a IA deve:
  - Remover completamente a lógica e as declarações associadas a esses campos, se não houver um equivalente direto ou se a funcionalidade não for mais necessária.
  - Propor conversão para os padrões S/4HANA (ex: Segmentação `SGT_SCAT` ou campos com prefixo `FSH_`) se a funcionalidade for relevante e tiver um substituto direto.
- **Motivo:** Evitar erros de DDIC em tempo de compilação/execução (como os famosos "*No component exists...*") e garantir a compatibilidade com o modelo de dados simplificado do S/4HANA.

### 6.2. Tratamento Genérico de Objetos Obsoletos da Simplification List
Para outros módulos ou funcionalidades descontinuadas não explicitamente listadas, a IA deve seguir o princípio de não referenciar objetos que foram removidos ou substituídos.

- **Regra:** Em caso de dúvida sobre a existência de um objeto (tabela, campo, função) no S/4HANA, a IA deve assumir que o objeto foi descontinuado e expurgá-lo ou buscar alternativas modernas (CDS Views, APIs públicas).

---

## 7. Padrão de Refatoração Enterprise (Mandatório)

Toda refatoração complexa deve seguir o padrão de arquitetura robusta adotado para o projeto, garantindo extensibilidade, performance e segurança.

### 7.1. Estrutura de Objeto Único (Self-Contained)
- **Regra:** O arquivo final deve conter a **Classe de Exceção Local** (`cx_...`) e a **Classe Principal** (`zcl_...`).
- **Motivo:** Facilita o transporte e garante que o tratamento de erros seja específico para o domínio do programa.

### 7.2. Divisão por Camadas de Métodos
A lógica não deve ser "esparramada". Deve seguir rigorosamente esta divisão:
1.  **`execute`**: O orquestrador (chama os métodos abaixo na ordem correta).
2.  **`get_master_data`**: SELECTs principais com Joins (Database Pushdown).
3.  **`get_transactional_data`**: SELECTs secundários (dados de custo, movimento, etc).
4.  **`combine_data`**: Processamento lógico puro (Merge de tabelas).
5.  **`enrich_data`**: Busca de descrições e textos usando **HASHED TABLES** para O(1) de performance.

### 7.3. Blindagem contra DUMPs
- **Regra:** Nunca usar `MESSAGE` ou `SY-SUBRC` avulso para controle de fluxo Crítico.
- **Regra:** Sempre usar `RAISE EXCEPTION` para que o erro seja capturado pela camada superior (UI ou Batch).

---

## Tabela de Referência Rápida

| Erro no ECC | Correção no S/4HANA | Motivo |
| :--- | :--- | :--- |
| `SELECT * FROM vbak INTO TABLE lt_vbak.` | `SELECT * FROM vbak INTO TABLE @DATA(lt_vbak).` | Host variables e Inline declaration |
| `TYPE dzbd1t` | `TYPE acdoca-zbd1t` | Referência explícita a tabelas simplificadas |
| Uso de `VAKPA` | Query em `VBAK` ou `CDS` | Tabela de índice eliminada |
| `FOR ALL ENTRIES ... OR ...` | `UNION` ou Selects separados | Strict DB Check (Syntax Error) |
| `MATNR` tipo `C` length 18 | `TYPE matnr` (40 chars) | Field Length Extension |
| `FORM` / `ENDFORM` | `METHODS` em Classes | Clean ABAP e Modularização Moderna |
| `READ TABLE lt ... BINARY SEARCH` | Uso de `HASHED` ou `SORTED TABLE` | Otimização HANA e Clean ABAP |
| Loop para copiar subcampos | Construtor `CORRESPONDING #( )` | Sintaxe Moderna 7.40+ |
| Código de 1000 linhas procedural | Classe Modularizada de 500 linhas | Padrão Refatoração Enterprise |

---
