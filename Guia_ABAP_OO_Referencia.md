# Guia de Referência: ABAP Orientado a Objetos para S/4HANA

> **Objetivo:** Documento único de referência para geração e revisão de código ABAP OO em S/4HANA.
> Leia este guia junto com a `Biblioteca de Guardrails ABAP.md` (restrições) — este documento
> define **como fazer**; o Guardrails define **o que evitar**.
>
> **Versão alvo:** ABAP 7.55 (S/4HANA 2023+)

---

## Índice

1. [Anatomia de uma Classe ABAP](#1-anatomia-de-uma-classe-abap)
2. [Interfaces](#2-interfaces)
3. [Classes de Exceção](#3-classes-de-exceção)
4. [Métodos — Assinaturas e Parâmetros](#4-métodos--assinaturas-e-parâmetros)
5. [Tratamento de Exceções](#5-tratamento-de-exceções)
6. [Herança e Polimorfismo](#6-herança-e-polimorfismo)
7. [Declarações Modernas e Inline](#7-declarações-modernas-e-inline)
8. [ABAP SQL em Contexto OO](#8-abap-sql-em-contexto-oo)
9. [Estrutura de 5 Camadas (Padrão Mandatório)](#9-estrutura-de-5-camadas-padrão-mandatório)
10. [Design Patterns em ABAP](#10-design-patterns-em-abap)
11. [Template Completo de Arquivo](#11-template-completo-de-arquivo)
12. [Checklist de Revisão](#12-checklist-de-revisão)

---

## 1. Anatomia de uma Classe ABAP

### 1.1 Estrutura mínima obrigatória

```abap
CLASS zcl_nome_descritivo DEFINITION
  PUBLIC       " Visível ao pacote inteiro
  FINAL        " Proibir herança (padrão para classes de serviço)
  CREATE PUBLIC." Instanciável externamente

  PUBLIC SECTION.
    METHODS fazer_algo
      IMPORTING iv_input TYPE string
      RETURNING VALUE(rv_result) TYPE string.

  PRIVATE SECTION.
    DATA mv_estado TYPE string.

    METHODS auxiliar_interno
      RETURNING VALUE(rv_value) TYPE i.

ENDCLASS.

CLASS zcl_nome_descritivo IMPLEMENTATION.

  METHOD fazer_algo.
    mv_estado = iv_input.
    rv_result = auxiliar_interno( ) && ` processado`.
  ENDMETHOD.

  METHOD auxiliar_interno.
    rv_value = strlen( mv_estado ).
  ENDMETHOD.

ENDCLASS.
```

### 1.2 Visibilidade das seções

| Seção | Acessível por | Quando usar |
|---|---|---|
| `PUBLIC SECTION` | Qualquer código externo | Interface pública da classe |
| `PROTECTED SECTION` | Classe + subclasses | Só quando há herança planejada |
| `PRIVATE SECTION` | Apenas a própria classe | Todo estado interno e auxiliares |

**Regra:** Sempre preferir `PRIVATE`. Promover para `PROTECTED` só se houver herança real. Nunca expor atributos como `PUBLIC DATA` — use métodos GET.

### 1.3 Modificadores de criação

```abap
CREATE PUBLIC    " Qualquer um pode instanciar com NEW
CREATE PROTECTED " Só a classe e subclasses instanciam
CREATE PRIVATE   " Só a própria classe instancia (padrão para Singleton/Factory)
```

### 1.4 Atributos de classe vs. instância

```abap
PRIVATE SECTION.
  " Atributo de instância — cada objeto tem o seu
  DATA mv_contador TYPE i.

  " Atributo de classe — compartilhado entre todas as instâncias
  CLASS-DATA sv_instancia TYPE REF TO zcl_nome_descritivo.

  " Constante
  CONSTANTS c_max TYPE i VALUE 100.
```

---

## 2. Interfaces

Interfaces definem **contratos** sem implementação. Preferir interfaces a herança para desacoplamento.

### 2.1 Definição

```abap
INTERFACE zif_processador PUBLIC.

  " Tipos podem ser declarados na interface e reutilizados por todos os implementadores
  TYPES:
    tt_ids TYPE RANGE OF vbeln.

  TYPES:
    BEGIN OF ty_resultado,
      vbeln  TYPE vbeln,
      status TYPE char1,
      msg    TYPE string,
    END OF ty_resultado.
  TYPES tt_resultado TYPE STANDARD TABLE OF ty_resultado WITH EMPTY KEY.

  " Métodos da interface — sem implementação aqui
  METHODS processar
    IMPORTING it_ids           TYPE tt_ids
    RETURNING VALUE(rt_result) TYPE tt_resultado
    RAISING   zcx_processamento_error.

ENDINTERFACE.
```

### 2.2 Implementação

```abap
CLASS zcl_processador_vendas DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    INTERFACES zif_processador.   " Declara que implementa o contrato
ENDCLASS.

CLASS zcl_processador_vendas IMPLEMENTATION.
  METHOD zif_processador~processar.  " Prefixo da interface é obrigatório
    " implementação...
  ENDMETHOD.
ENDCLASS.
```

### 2.3 Uso de tipos da interface de fora

```abap
DATA lt_ids TYPE zif_processador=>tt_ids.
DATA lt_result TYPE zif_processador=>tt_resultado.
```

---

## 3. Classes de Exceção

### 3.1 Hierarquia de exceções ABAP

| Classe base | Comportamento | Quando usar |
|---|---|---|
| `CX_STATIC_CHECK` | Deve ser declarada no `RAISING` | Erros recuperáveis esperados (ex: dados não encontrados) |
| `CX_DYNAMIC_CHECK` | Declaração opcional no `RAISING` | Erros de pré-condição (ex: divisão por zero) |
| `CX_NO_CHECK` | Nunca declarada | Erros de sistema/runtime — não usar em código Z |

**Regra:** Sempre usar `CX_STATIC_CHECK` em classes Z. Garante que o chamador seja obrigado a tratar o erro.

### 3.2 Definição de exceção com mensagens T100

```abap
CLASS zcx_processamento_error DEFINITION
  PUBLIC
  INHERITING FROM cx_static_check
  CREATE PUBLIC.

  PUBLIC SECTION.
    INTERFACES if_t100_message.

    " Cada constante = uma mensagem T100 (tabela T100 via SE91)
    CONSTANTS:
      BEGIN OF zcx_dados_nao_encontrados,
        msgid TYPE symsgid      VALUE 'ZMM_ERROS',
        msgno TYPE symsgno      VALUE '001',
        attr1 TYPE scx_attrname VALUE 'MV_CHAVE',
        attr2 TYPE scx_attrname VALUE '',
        attr3 TYPE scx_attrname VALUE '',
        attr4 TYPE scx_attrname VALUE '',
      END OF zcx_dados_nao_encontrados,

      BEGIN OF zcx_parametro_invalido,
        msgid TYPE symsgid      VALUE 'ZMM_ERROS',
        msgno TYPE symsgno      VALUE '002',
        attr1 TYPE scx_attrname VALUE '',
        attr2 TYPE scx_attrname VALUE '',
        attr3 TYPE scx_attrname VALUE '',
        attr4 TYPE scx_attrname VALUE '',
      END OF zcx_parametro_invalido.

    " Atributos mapeados nos attr1..4 acima
    DATA mv_chave TYPE string.

    METHODS constructor
      IMPORTING
        textid   LIKE if_t100_message=>t100key OPTIONAL
        previous LIKE previous                 OPTIONAL
        iv_chave TYPE string                   OPTIONAL.

ENDCLASS.

CLASS zcx_processamento_error IMPLEMENTATION.
  METHOD constructor.
    super->constructor( previous = previous ).
    if_t100_message~t100key = COND #( WHEN textid IS INITIAL
                                      THEN zcx_dados_nao_encontrados
                                      ELSE textid ).
    mv_chave = iv_chave.
  ENDMETHOD.
ENDCLASS.
```

---

## 4. Métodos — Assinaturas e Parâmetros

### 4.1 Tipos de parâmetros

```abap
METHODS meu_metodo
  IMPORTING
    iv_valor    TYPE i                    " Passagem por valor (escalar — prefixo iv_)
    it_tabela   TYPE tt_minha_tabela      " Tabela interna de entrada (prefixo it_)
    io_objeto   TYPE REF TO zcl_algo      " Referência de objeto (prefixo io_)
    iv_flag     TYPE abap_bool DEFAULT abap_false  " Com valor padrão
  EXPORTING
    ev_mensagem TYPE string               " Saída simples (prefixo ev_)
  CHANGING
    ct_resultado TYPE tt_resultado        " Modificado in-place (prefixo ct_)
  RETURNING
    VALUE(rv_ok) TYPE abap_bool           " Retorno funcional — sempre VALUE()
  RAISING
    zcx_processamento_error.              " Exceção possível
```

**Regras de parâmetros:**
- `RETURNING` só pode haver **um** e deve ser `VALUE(...)` — permite chamada funcional `resultado = metodo( )`.
- Preferir `RETURNING` a `EXPORTING` para um único valor de saída.
- Usar `CHANGING` só quando modificar uma estrutura grande que não deve ser copiada.
- Nunca misturar `RETURNING` com `EXPORTING` no mesmo método.

### 4.2 Prefixos de nomenclatura

| Prefixo | Contexto | Exemplo |
|---|---|---|
| `iv_` | Parâmetro IMPORTING escalar | `iv_bukrs` |
| `it_` | Parâmetro IMPORTING tabela | `it_matnr` |
| `io_` | Parâmetro IMPORTING objeto | `io_logger` |
| `ev_` | Parâmetro EXPORTING escalar | `ev_count` |
| `et_` | Parâmetro EXPORTING tabela | `et_errors` |
| `rv_` | Parâmetro RETURNING escalar | `rv_result` |
| `rt_` | Parâmetro RETURNING tabela | `rt_items` |
| `ct_` | Parâmetro CHANGING tabela | `ct_data` |
| `mv_` | Atributo de instância escalar | `mv_estado` |
| `mt_` | Atributo de instância tabela | `mt_filtros` |
| `sv_` | Atributo de classe escalar | `sv_instance` |
| `lv_` | Variável local escalar | `lv_index` |
| `lt_` | Variável local tabela | `lt_buffer` |
| `ls_` | Estrutura local | `ls_linha` |
| `lo_` | Objeto local | `lo_handler` |

### 4.3 Métodos funcionais (chamada encadeada)

```abap
" Chamada funcional simples
DATA(lv_len) = strlen( lv_texto ).

" Chamada com parâmetros nomeados
DATA(lv_resultado) = zcl_conversor=>converter(
  iv_valor  = lv_montante
  iv_moeda  = 'BRL' ).

" Encadeamento de objetos
DATA(lv_ok) = lo_validador->validar( iv_input = lv_dado )->formatar( ).
```

---

## 5. Tratamento de Exceções

### 5.1 Levantar uma exceção

```abap
" Forma moderna (ABAP 7.50+) — SEMPRE usar esta
RAISE EXCEPTION NEW zcx_processamento_error(
  textid   = zcx_processamento_error=>zcx_dados_nao_encontrados
  iv_chave = lv_matnr ).

" Forma com previous (encadeamento de causas)
RAISE EXCEPTION NEW zcx_processamento_error(
  textid   = zcx_processamento_error=>zcx_parametro_invalido
  previous = lx_causa_raiz ).
```

**Proibido:**
```abap
THROW NEW ...              " NÃO EXISTE em ABAP — sintaxe de Java/C#
RAISE EXCEPTION TYPE ...   " Forma antiga — não inicializa atributos corretamente
MESSAGE ... TYPE 'E'.      " Não use para controle de fluxo crítico
```

### 5.2 Capturar exceções

```abap
TRY.
    DATA(lt_result) = lo_analisador->executar( ).

  CATCH zcx_processamento_error INTO DATA(lx_proc).
    " Erro de negócio esperado — tratar e continuar
    MESSAGE lx_proc->get_text( ) TYPE 'W'.

  CATCH cx_static_check INTO DATA(lx_gen).
    " Erro genérico inesperado — logar e propagar
    RAISE EXCEPTION NEW zcx_processamento_error(
      textid   = zcx_processamento_error=>zcx_parametro_invalido
      previous = lx_gen ).

  CLEANUP.
    " Executado sempre antes de propagar — usar para liberar recursos
    CLEAR lt_result.
ENDTRY.
```

### 5.3 Regras de exceção

1. **Nunca** deixar `CATCH` vazio — sempre logar ou re-levantar.
2. **Nunca** capturar `cx_sy_*` para esconder erros de runtime — corrija a causa.
3. Usar `CLEANUP` para liberar conexões, locks ou buffers quando necessário.
4. Propagar exceções para a camada superior (UI/Batch) — não engolir erros de negócio.

---

## 6. Herança e Polimorfismo

### 6.1 Quando usar herança

Use herança **somente** quando houver relação "é-um" genuína. Para comportamento intercambiável, prefira **interfaces**.

```abap
" Classe abstrata — não pode ser instanciada diretamente
CLASS zcl_exportador_base DEFINITION PUBLIC ABSTRACT CREATE PUBLIC.
  PUBLIC SECTION.
    " Método template — orquestrador (final = não pode ser sobrescrito)
    METHODS exportar
      IMPORTING it_data TYPE zif_exportador=>tt_data
      FINAL.

  PROTECTED SECTION.
    " Métodos que as subclasses devem implementar
    METHODS formatar_dados
      IMPORTING it_data          TYPE zif_exportador=>tt_data
      RETURNING VALUE(rv_output) TYPE string
      ABSTRACT.                  " Sem implementação aqui

    METHODS enviar
      IMPORTING iv_conteudo TYPE string
      ABSTRACT.
ENDCLASS.

CLASS zcl_exportador_base IMPLEMENTATION.
  METHOD exportar.
    DATA(lv_conteudo) = formatar_dados( it_data ).
    enviar( lv_conteudo ).
  ENDMETHOD.
ENDCLASS.
```

### 6.2 Subclasse concreta

```abap
CLASS zcl_exportador_csv DEFINITION PUBLIC FINAL
  INHERITING FROM zcl_exportador_base CREATE PUBLIC.

  PROTECTED SECTION.
    METHODS formatar_dados REDEFINITION.
    METHODS enviar         REDEFINITION.
ENDCLASS.

CLASS zcl_exportador_csv IMPLEMENTATION.
  METHOD formatar_dados.
    " Implementação específica CSV
    LOOP AT it_data ASSIGNING FIELD-SYMBOL(<fs>).
      rv_output &&= |{ <fs>-campo1 };{ <fs>-campo2 }\n|.
    ENDLOOP.
  ENDMETHOD.

  METHOD enviar.
    " Gravar arquivo...
  ENDMETHOD.
ENDCLASS.
```

### 6.3 Polimorfismo com referência de tipo base

```abap
DATA lo_exp TYPE REF TO zcl_exportador_base.

IF lv_formato = 'CSV'.
  lo_exp = NEW zcl_exportador_csv( ).
ELSEIF lv_formato = 'XML'.
  lo_exp = NEW zcl_exportador_xml( ).
ENDIF.

lo_exp->exportar( lt_dados ).  " Chama a implementação correta automaticamente
```

---

## 7. Declarações Modernas e Inline

### 7.1 Declaração inline

```abap
" Declarar e atribuir na mesma linha
DATA(lv_len)   = strlen( lv_texto ).
DATA(lt_vbeln) = VALUE tt_vbeln( ).

" Em loops
LOOP AT lt_orders ASSIGNING FIELD-SYMBOL(<fs_order>).
  DATA(lv_valor) = <fs_order>-netwr * 1.1.   " Declarado a cada iteração
ENDLOOP.

" Em SELECT
SELECT matnr, maktx FROM makt
  WHERE spras = @sy-langu
  INTO TABLE @DATA(lt_descr).
```

### 7.2 Construtor VALUE

```abap
" Tabela com linhas literais
DATA(lt_filtro) = VALUE zif_mm=>tt_bukrs(
  ( sign = 'I' option = 'EQ' low = '1000' )
  ( sign = 'I' option = 'EQ' low = '2000' ) ).

" Estrutura
DATA(ls_cabecalho) = VALUE zif_mm=>ty_cabecalho(
  bukrs = '1000'
  gjahr = sy-datum(4)
  moeda = 'BRL' ).

" Adicionar linha a tabela existente
APPEND VALUE #( matnr = lv_matnr maktx = lv_texto ) TO lt_materiais.
```

### 7.3 Construtor CORRESPONDING

```abap
" Mapear campos de mesmo nome entre estruturas diferentes
DATA(ls_destino) = CORRESPONDING ty_destino( ls_origem ).

" Com exceções (excluir campos)
DATA(ls_dest2) = CORRESPONDING ty_destino( ls_origem EXCEPT campo_ignorado ).

" Tabelas
DATA(lt_destino) = CORRESPONDING tt_destino( lt_origem ).

" Com mapeamento de nomes diferentes
DATA(lt_mapeado) = CORRESPONDING tt_destino( lt_origem
  MAPPING campo_destino = campo_origem ).
```

### 7.4 COND e SWITCH

```abap
" Equivalente a IF/ELSE inline
DATA(lv_label) = COND string(
  WHEN lv_status = 'A' THEN 'Ativo'
  WHEN lv_status = 'I' THEN 'Inativo'
  ELSE 'Desconhecido' ).

" Equivalente a CASE inline
DATA(lv_descr) = SWITCH string( lv_vprsv
  WHEN 'S' THEN 'Preço Padrão'
  WHEN 'V' THEN 'Preço Médio Móvel'
  ELSE '?' ).
```

### 7.5 FILTER

```abap
" Filtrar tabela sem LOOP
DATA(lt_ativos) = FILTER #( lt_materiais WHERE status = 'A' ).

" Em tabela SORTED ou HASHED — filtragem O(log n) ou O(1)
DATA(lt_por_bukrs) = FILTER #( lt_dados USING KEY bukrs_key WHERE bukrs = '1000' ).
```

### 7.6 REDUCE

```abap
" Somar coluna de tabela sem LOOP
DATA(lv_total) = REDUCE decfloat34(
  INIT soma = CONV decfloat34( 0 )
  FOR  ls IN lt_itens
  NEXT soma = soma + ls~valor ).

" Concatenar strings
DATA(lv_lista) = REDUCE string(
  INIT txt = ``
  FOR  ls IN lt_materiais
  NEXT txt = txt && ls~matnr && `, ` ).
```

### 7.7 Tabelas SORTED e HASHED

```abap
" SORTED — pesquisa binária automática, mantém ordenação
DATA lt_sorted TYPE SORTED TABLE OF ty_material
  WITH UNIQUE KEY matnr bwtar.

" HASHED — acesso O(1) por chave completa — usar para lookup de descrições
DATA lt_hashed TYPE HASHED TABLE OF ty_descr
  WITH UNIQUE KEY matnr spras.

" Leitura direta (sem BINARY SEARCH manual)
READ TABLE lt_hashed ASSIGNING FIELD-SYMBOL(<fs_descr>)
  WITH TABLE KEY matnr = lv_matnr spras = sy-langu.
```

---

## 8. ABAP SQL em Contexto OO

### 8.1 Boas práticas de SELECT em métodos

```abap
METHOD get_master_data.
  " 1. Sempre @ nas variáveis de host
  " 2. Sempre listar campos explícitos (nunca SELECT *)
  " 3. Sempre ORDER BY quando a ordem importa
  " 4. INTO TABLE @DATA(...) para inline declaration

  SELECT
    vbak~vbeln,
    vbak~erdat,
    vbak~netwr,
    vbap~posnr,
    vbap~matnr,
    vbap~kwmeng
    FROM vbak
    INNER JOIN vbap ON vbap~vbeln = vbak~vbeln
    WHERE vbak~vkorg = @mv_vkorg
      AND vbak~erdat IN @mt_datas
      AND vbak~auart IN @mt_tipos
    ORDER BY vbak~vbeln, vbap~posnr
    INTO TABLE @DATA(lt_pedidos).

  IF sy-subrc <> 0 OR lt_pedidos IS INITIAL.
    RAISE EXCEPTION NEW zcx_vendas_error(
      textid = zcx_vendas_error=>zcx_sem_pedidos ).
  ENDIF.

  rt_result = CORRESPONDING #( lt_pedidos ).
ENDMETHOD.
```

### 8.2 FOR ALL ENTRIES — regras obrigatórias

```abap
METHOD get_transactional_data.
  " REGRA 1: Verificar tabela driver nunca vazia antes do FAE
  CHECK it_pedidos IS NOT INITIAL.

  " REGRA 2: Campos do FAE devem existir na tabela driver
  " REGRA 3: Nunca usar OR no WHERE de FAE
  " REGRA 4: Sempre ORDER BY no SELECT FAE

  SELECT
    vbfa~vbelv,
    vbfa~vbeln,
    vbfa~vbtyp_n
    FROM vbfa
    FOR ALL ENTRIES IN @it_pedidos
    WHERE vbfa~vbelv = @it_pedidos-vbeln
      AND vbfa~vbtyp_n = 'J'           " Delivery
    ORDER BY vbfa~vbelv
    INTO TABLE @DATA(lt_follow_up).

  rt_result = lt_follow_up.
ENDMETHOD.
```

### 8.3 Subqueries e expressões no SELECT

```abap
" Expressão aritmética no SELECT (HANA)
SELECT
  matnr,
  ( stprs / peinh ) AS preco_unitario,
  ( salk3 / NULLIF( lbkum, 0 ) ) AS custo_medio
  FROM mbew
  WHERE bukrs = @mv_bukrs
  INTO TABLE @DATA(lt_preco).

" Subquery EXISTS
SELECT vbeln FROM vbak
  WHERE EXISTS (
    SELECT 1 FROM vbap
    WHERE vbap~vbeln = vbak~vbeln
      AND vbap~matnr IN @mt_matnr )
  INTO TABLE @DATA(lt_vbeln).
```

---

## 9. Estrutura de 5 Camadas (Padrão Mandatório)

Todo programa de complexidade média ou alta **deve** seguir esta divisão de métodos privados:

```
execute / execute_analysis        ← Orquestrador (chama os demais em ordem)
    │
    ├─ get_master_data            ← Camada 1: SELECTs com JOINs de dados mestre
    │
    ├─ get_transactional_data     ← Camada 2: SELECTs secundários (FOR ALL ENTRIES)
    │
    ├─ combine_data               ← Camada 3: Merge e processamento lógico puro
    │
    └─ enrich_data                ← Camada 4: Busca de descrições/textos (HASHED tables)
```

### 9.1 Regras de tamanho

| Camada | Máximo de linhas | Conteúdo permitido |
|---|---|---|
| `execute` | 20 | Apenas chamadas de método e CHECK/IF |
| `get_master_data` | 80 | SELECT + INTO + validação de resultado |
| `get_transactional_data` | 60 | CHECK vazio + SELECT FAE |
| `combine_data` | 80 | LOOP + CORRESPONDING + aritmética |
| `enrich_data` | 60 | READ TABLE em HASHED table + atribuição |

Se um método ultrapassar o limite → dividir em submétodos privados com nome descritivo.

### 9.2 Exemplo de orquestrador

```abap
METHOD zif_mm_analisador~execute_analysis.
  " Camada 1
  rt_result = get_master_data( ).

  " Camada 2
  DATA(lt_custos) = get_transactional_data( it_result = rt_result ).

  " Camada 3
  combine_data(
    EXPORTING it_custos  = lt_custos
    CHANGING  ct_result  = rt_result ).

  " Camada 4
  enrich_data( CHANGING ct_result = rt_result ).
ENDMETHOD.
```

---

## 10. Design Patterns em ABAP

### 10.1 Factory Method

Encapsula a criação do objeto correto baseado em parâmetros de entrada.

```abap
CLASS zcl_exportador_factory DEFINITION PUBLIC FINAL CREATE PRIVATE.
  PUBLIC SECTION.
    CLASS-METHODS criar
      IMPORTING iv_formato       TYPE char3
      RETURNING VALUE(ro_result) TYPE REF TO zif_exportador
      RAISING   zcx_config_error.
ENDCLASS.

CLASS zcl_exportador_factory IMPLEMENTATION.
  METHOD criar.
    ro_result = SWITCH #( iv_formato
      WHEN 'CSV' THEN NEW zcl_exportador_csv( )
      WHEN 'XML' THEN NEW zcl_exportador_xml( )
      WHEN 'PDF' THEN NEW zcl_exportador_pdf( )
      ELSE RAISE EXCEPTION NEW zcx_config_error(
             textid = zcx_config_error=>zcx_formato_invalido ) ).
  ENDMETHOD.
ENDCLASS.

" Uso:
DATA(lo_exp) = zcl_exportador_factory=>criar( lv_formato ).
lo_exp->exportar( lt_dados ).
```

### 10.2 Singleton

Garante uma única instância durante a execução (ex: logger, configuração).

```abap
CLASS zcl_logger DEFINITION PUBLIC FINAL CREATE PRIVATE.
  PUBLIC SECTION.
    CLASS-METHODS get_instance
      RETURNING VALUE(ro_instance) TYPE REF TO zcl_logger.

    METHODS log
      IMPORTING iv_msg TYPE string.

  PRIVATE SECTION.
    CLASS-DATA so_instance TYPE REF TO zcl_logger.
    DATA mt_log TYPE string_table.
ENDCLASS.

CLASS zcl_logger IMPLEMENTATION.
  METHOD get_instance.
    IF so_instance IS NOT BOUND.
      so_instance = NEW #( ).
    ENDIF.
    ro_instance = so_instance.
  ENDMETHOD.

  METHOD log.
    APPEND iv_msg TO mt_log.
  ENDMETHOD.
ENDCLASS.

" Uso em qualquer lugar:
zcl_logger=>get_instance( )->log( `Processamento iniciado` ).
```

### 10.3 Strategy

Permite trocar algoritmos em runtime sem alterar o código cliente.

```abap
INTERFACE zif_calculadora_preco PUBLIC.
  METHODS calcular
    IMPORTING iv_base          TYPE p DECIMALS 2
    RETURNING VALUE(rv_preco)  TYPE p DECIMALS 2.
ENDINTERFACE.

CLASS zcl_preco_standard DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    INTERFACES zif_calculadora_preco.
ENDCLASS.

CLASS zcl_preco_standard IMPLEMENTATION.
  METHOD zif_calculadora_preco~calcular.
    rv_preco = iv_base.  " Sem ajuste
  ENDMETHOD.
ENDCLASS.

CLASS zcl_preco_com_markup DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    INTERFACES zif_calculadora_preco.
    METHODS constructor IMPORTING iv_markup TYPE p DECIMALS 2.
  PRIVATE SECTION.
    DATA mv_markup TYPE p DECIMALS 2.
ENDCLASS.

CLASS zcl_preco_com_markup IMPLEMENTATION.
  METHOD constructor.
    mv_markup = iv_markup.
  ENDMETHOD.
  METHOD zif_calculadora_preco~calcular.
    rv_preco = iv_base * ( 1 + mv_markup / 100 ).
  ENDMETHOD.
ENDCLASS.
```

### 10.4 Template Method

Define o esqueleto do algoritmo na classe base; subclasses preenchem os passos.
Ver exemplo completo na seção 6 (Herança — `zcl_exportador_base`).

---

## 11. Template Completo de Arquivo

Este template é o ponto de partida obrigatório para qualquer nova classe de serviço.

```abap
"! <p class="shorttext synchronized">Interface: [Descrição curta]</p>
INTERFACE zif_DOMINIO_funcionalidade PUBLIC.

  " --- Tipos de filtro de entrada ---
  TYPES:
    tt_bukrs TYPE RANGE OF bukrs,
    tt_gjahr TYPE RANGE OF gjahr.

  " --- Tipo do resultado ---
  TYPES:
    BEGIN OF ty_result,
      bukrs TYPE bukrs,
      gjahr TYPE gjahr,
      valor TYPE p DECIMALS 2,
    END OF ty_result.
  TYPES tt_result TYPE STANDARD TABLE OF ty_result WITH EMPTY KEY.

  " --- Método público ---
  METHODS executar
    RETURNING VALUE(rt_result) TYPE tt_result
    RAISING   zcx_DOMINIO_error.

ENDINTERFACE.


"! <p class="shorttext synchronized">Exception: [Descrição do domínio]</p>
CLASS zcx_DOMINIO_error DEFINITION
  PUBLIC
  INHERITING FROM cx_static_check
  CREATE PUBLIC.

  PUBLIC SECTION.
    INTERFACES if_t100_message.
    CONSTANTS:
      BEGIN OF zcx_sem_dados,
        msgid TYPE symsgid      VALUE 'Z_DOMINIO',
        msgno TYPE symsgno      VALUE '001',
        attr1 TYPE scx_attrname VALUE '',
        attr2 TYPE scx_attrname VALUE '',
        attr3 TYPE scx_attrname VALUE '',
        attr4 TYPE scx_attrname VALUE '',
      END OF zcx_sem_dados.
    METHODS constructor
      IMPORTING
        textid   LIKE if_t100_message=>t100key OPTIONAL
        previous LIKE previous                 OPTIONAL.
ENDCLASS.

CLASS zcx_DOMINIO_error IMPLEMENTATION.
  METHOD constructor.
    super->constructor( previous = previous ).
    if_t100_message~t100key = COND #(
      WHEN textid IS INITIAL THEN zcx_sem_dados
      ELSE textid ).
  ENDMETHOD.
ENDCLASS.


"! <p class="shorttext synchronized">Class: [Descrição da implementação]</p>
CLASS zcl_DOMINIO_funcionalidade DEFINITION
  PUBLIC
  FINAL
  CREATE PUBLIC.

  PUBLIC SECTION.
    INTERFACES zif_DOMINIO_funcionalidade.

    METHODS constructor
      IMPORTING
        it_bukrs TYPE zif_DOMINIO_funcionalidade=>tt_bukrs
        it_gjahr TYPE zif_DOMINIO_funcionalidade=>tt_gjahr.

  PRIVATE SECTION.
    DATA:
      mt_bukrs TYPE zif_DOMINIO_funcionalidade=>tt_bukrs,
      mt_gjahr TYPE zif_DOMINIO_funcionalidade=>tt_gjahr.

    METHODS get_master_data
      RETURNING VALUE(rt_result) TYPE zif_DOMINIO_funcionalidade=>tt_result
      RAISING   zcx_DOMINIO_error.

    METHODS get_transactional_data
      IMPORTING it_result       TYPE zif_DOMINIO_funcionalidade=>tt_result
      RETURNING VALUE(rt_extra) TYPE zif_DOMINIO_funcionalidade=>tt_result.

    METHODS combine_data
      IMPORTING it_extra  TYPE zif_DOMINIO_funcionalidade=>tt_result
      CHANGING  ct_result TYPE zif_DOMINIO_funcionalidade=>tt_result.

    METHODS enrich_data
      CHANGING ct_result TYPE zif_DOMINIO_funcionalidade=>tt_result.

ENDCLASS.


CLASS zcl_DOMINIO_funcionalidade IMPLEMENTATION.

  METHOD constructor.
    mt_bukrs = it_bukrs.
    mt_gjahr = it_gjahr.
  ENDMETHOD.


  METHOD zif_DOMINIO_funcionalidade~executar.
    rt_result = get_master_data( ).
    DATA(lt_extra) = get_transactional_data( it_result = rt_result ).
    combine_data( EXPORTING it_extra = lt_extra CHANGING ct_result = rt_result ).
    enrich_data( CHANGING ct_result = rt_result ).
  ENDMETHOD.


  METHOD get_master_data.
    SELECT campo1, campo2
      FROM tabela
      WHERE bukrs IN @mt_bukrs
        AND gjahr IN @mt_gjahr
      ORDER BY campo1
      INTO TABLE @rt_result.

    IF sy-subrc <> 0 OR rt_result IS INITIAL.
      RAISE EXCEPTION NEW zcx_DOMINIO_error(
        textid = zcx_DOMINIO_error=>zcx_sem_dados ).
    ENDIF.
  ENDMETHOD.


  METHOD get_transactional_data.
    CHECK it_result IS NOT INITIAL.

    SELECT campo_fk, campo_extra
      FROM tabela_detalhe
      FOR ALL ENTRIES IN @it_result
      WHERE chave = @it_result-bukrs
      ORDER BY campo_fk
      INTO TABLE @rt_extra.
  ENDMETHOD.


  METHOD combine_data.
    LOOP AT ct_result ASSIGNING FIELD-SYMBOL(<fs>).
      READ TABLE it_extra ASSIGNING FIELD-SYMBOL(<fs_extra>)
        WITH KEY bukrs = <fs>-bukrs.
      IF sy-subrc = 0.
        <fs>-valor += <fs_extra>-valor.
      ENDIF.
    ENDLOOP.
  ENDMETHOD.


  METHOD enrich_data.
    " Carregar textos em HASHED table para lookup O(1)
    SELECT bukrs, txt FROM t001t
      WHERE spras = @sy-langu
        AND bukrs IN @mt_bukrs
      INTO TABLE @DATA(lt_txt).

    DATA(lt_hash) = VALUE HASHED TABLE OF LINE OF tt_txt(
      FOR ls IN lt_txt ( ls ) ).  "TODO: ajustar tt_txt ao tipo real

    LOOP AT ct_result ASSIGNING FIELD-SYMBOL(<fs>).
      READ TABLE lt_hash ASSIGNING FIELD-SYMBOL(<fs_txt>)
        WITH TABLE KEY bukrs = <fs>-bukrs.
      " Usar <fs_txt>-txt se encontrado
    ENDLOOP.
  ENDMETHOD.

ENDCLASS.
```

---

## 12. Checklist de Revisão

Antes de entregar qualquer código ABAP OO, verificar:

### Estrutura
- [ ] Arquivo contém: Interface + Classe de Exceção + Classe Principal
- [ ] Classe principal implementa a interface declarada
- [ ] `DEFINITION` e `IMPLEMENTATION` existem para cada classe
- [ ] Todos os `ENDCLASS`, `ENDINTERFACE`, `ENDMETHOD` estão presentes

### Métodos e Parâmetros
- [ ] `RETURNING` usa sempre `VALUE(...)`
- [ ] Nenhum método ultrapassa 100 linhas
- [ ] Prefixos de nomenclatura aplicados (`iv_`, `it_`, `rv_`, `mt_`, etc.)
- [ ] Nenhum atributo público — apenas métodos como interface

### Exceções
- [ ] `RAISE EXCEPTION NEW` (nunca `THROW NEW`, nunca `RAISE EXCEPTION TYPE`)
- [ ] Todo método que pode falhar tem `RAISING` na assinatura
- [ ] Nenhum `CATCH` vazio

### ABAP SQL
- [ ] Toda variável de host prefixada com `@`
- [ ] Nenhum `SELECT *`
- [ ] `ORDER BY` presente em todo SELECT cujo resultado é usado com pressuposto de ordem
- [ ] `CHECK tabela IS NOT INITIAL` antes de todo `FOR ALL ENTRIES`
- [ ] `INTO TABLE @DATA(...)` usado para inline declaration
- [ ] Cláusula `INTO` ao final do SELECT (antes de `UP TO`)

### Performance
- [ ] Nenhum SELECT dentro de LOOP
- [ ] Tabelas `HASHED` usadas em `enrich_data` para lookups de descrição
- [ ] `CORRESPONDING`, `FILTER`, `REDUCE`, `VALUE` usados no lugar de loops manuais de cópia

### Guardrails (ver `Biblioteca de Guardrails ABAP.md`)
- [ ] Nenhuma tabela obsoleta referenciada (BSIS, MSEG, VAKPA, etc.)
- [ ] Nenhum `FORM`/`ENDFORM`
- [ ] Nenhum campo `J_3A*` de AFS
- [ ] `MATNR` sempre tipado como `TYPE matnr` (nunca `CHAR18`)

---

*Documento vivo — atualizar sempre que um novo padrão for validado em produção.*
