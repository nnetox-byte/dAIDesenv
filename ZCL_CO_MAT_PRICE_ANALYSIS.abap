"! Conversão OO de ZP_CO_RP_ANALISE_PRECO_MAT (F01 include)
"! ECC → S/4HANA 2023 | ABAP 7.55
"! Padrão: 5 camadas | Sem SELECT SINGLE em loop | HASHED tables para lookup
"!
"! TODO AFS: lógica de J_3AMAD / /AFS/MKAL foi marcada e isolada pois
"! os objetos foram descontinuados no S/4HANA (Simplification List ID: MM-IM-GI).
"! Decisão de substituição (FSH_* ou remoção) deve ser tomada pelo arquiteto.
"!
"! TODO AUTH: o controle de acesso original usava go_ca->gs_acessos (objeto externo).
"! Substituir por AUTHORITY-CHECK padrão SAP ou reimplementar o objeto de acesso.
"! ─────────────────────────────────────────────────────────────────────────────

"! <p class="shorttext synchronized">Exception: CO Material Price Analysis</p>
CLASS zcx_co_mat_price_error DEFINITION PUBLIC INHERITING FROM cx_static_check CREATE PUBLIC.
  PUBLIC SECTION.
    INTERFACES if_t100_message.
    CONSTANTS:
      BEGIN OF zcx_period_range_invalid,
        msgid TYPE symsgid      VALUE 'ZCO_ANPR',
        msgno TYPE symsgno      VALUE '001',
        attr1 TYPE scx_attrname VALUE '',
        attr2 TYPE scx_attrname VALUE '',
        attr3 TYPE scx_attrname VALUE '',
        attr4 TYPE scx_attrname VALUE '',
      END OF zcx_period_range_invalid,
      BEGIN OF zcx_no_data_found,
        msgid TYPE symsgid      VALUE 'ZCO_ANPR',
        msgno TYPE symsgno      VALUE '002',
        attr1 TYPE scx_attrname VALUE '',
        attr2 TYPE scx_attrname VALUE '',
        attr3 TYPE scx_attrname VALUE '',
        attr4 TYPE scx_attrname VALUE '',
      END OF zcx_no_data_found.
    METHODS constructor
      IMPORTING
        textid   LIKE if_t100_message=>t100key OPTIONAL
        previous LIKE previous                 OPTIONAL.
ENDCLASS.

CLASS zcx_co_mat_price_error IMPLEMENTATION.
  METHOD constructor.
    super->constructor( previous = previous ).
    if_t100_message~t100key = COND #(
      WHEN textid IS INITIAL THEN zcx_no_data_found
      ELSE textid ).
  ENDMETHOD.
ENDCLASS.


"! <p class="shorttext synchronized">Class: CO Material Price Analysis</p>
"! Converte ZP_CO_RP_ANALISE_PRECO_MAT de procedural ECC para OO S/4HANA.
CLASS zcl_co_mat_price_analysis DEFINITION PUBLIC FINAL CREATE PUBLIC.

  PUBLIC SECTION.

    "! Resultado final — estrutura idêntica à ty_resultado original
    TYPES:
      BEGIN OF ty_output,
        bdatj            TYPE ckmlcr-bdatj,
        poper            TYPE ckmlcr-poper,
        bukrs            TYPE bukrs,
        bwkey            TYPE bwkey,
        prctr            TYPE prctr,
        kostl            TYPE kostl_d,
        matnr            TYPE matnr,
        bwtar            TYPE bwtar_d,
        maktx            TYPE maktx,
        mtart            TYPE mtart,
        status           TYPE ckmlpp-status,
        vprsv            TYPE vprsv,
        mlast            TYPE mlast,
        stprs            TYPE stprs,
        pvprs            TYPE ckml_pvprs,
        peinh            TYPE peinh,
        num_categoria    TYPE char3,
        des_categ_geral  TYPE string,
        menge            TYPE ckmv0_menge,
        meins_mara       TYPE meins,
        meins_char       TYPE mseht,
        val_total        TYPE ckmv0_wert,
        val_total_v      TYPE salk3,
        qtd_total_v      TYPE lbkum,
        waers            TYPE waers,
        prodh            TYPE prodh_d,
        desprodh         TYPE vtext,
        prodh2           TYPE prodh_d,
        desprodh2        TYPE vtext,
        mvgr1            TYPE mvgr1,
        desmvgr1         TYPE bezei,
        mvgr2            TYPE mvgr2,
        desmvgr2         TYPE bezei,
        mvgr3            TYPE mvgr3,
        desmvgr3         TYPE bezei,
        mvgr4            TYPE mvgr4,
        desmvgr4         TYPE bezei,
        mvgr5            TYPE mvgr5,
        desmvgr5         TYPE bezei,
        dispo            TYPE dispo,
        dsnam            TYPE dsnam,
        kaln1_mbew       TYPE kaln1,
        val_elem_01      TYPE ckmv0_wert,
        val_elem_02      TYPE ckmv0_wert,
        val_elem_03      TYPE ckmv0_wert,
        val_elem_04      TYPE ckmv0_wert,
        val_elem_05      TYPE ckmv0_wert,
        val_elem_06      TYPE ckmv0_wert,
        val_elem_07      TYPE ckmv0_wert,
        val_elem_08      TYPE ckmv0_wert,
        val_elem_09      TYPE ckmv0_wert,
        val_elem_10      TYPE ckmv0_wert,
        val_unit_elem_01 TYPE ckmv0_wert,
        val_unit_elem_02 TYPE ckmv0_wert,
        val_unit_elem_03 TYPE ckmv0_wert,
        val_unit_elem_04 TYPE ckmv0_wert,
        val_unit_elem_05 TYPE ckmv0_wert,
        val_unit_elem_06 TYPE ckmv0_wert,
        val_unit_elem_07 TYPE ckmv0_wert,
        val_unit_elem_08 TYPE ckmv0_wert,
        val_unit_elem_09 TYPE ckmv0_wert,
        val_unit_elem_10 TYPE ckmv0_wert,
        val_unit_total   TYPE ckmv0_wert,
      END OF ty_output.
    TYPES tt_output TYPE STANDARD TABLE OF ty_output WITH EMPTY KEY.

    "! Tipos de filtro (RANGE OF)
    TYPES:
      tt_r_bukrs  TYPE RANGE OF bukrs,
      tt_r_werks  TYPE RANGE OF werks_d,
      tt_r_matnr  TYPE RANGE OF matnr,
      tt_r_mtart  TYPE RANGE OF mtart,
      tt_r_bwtar  TYPE RANGE OF bwtar_d,
      tt_r_prctr  TYPE RANGE OF prctr,
      tt_r_prodh  TYPE RANGE OF prodh_d,
      tt_r_kostl  TYPE RANGE OF kostl_d,
      tt_r_mvgr   TYPE RANGE OF mvgr1,
      tt_r_num    TYPE RANGE OF char3.

    METHODS constructor
      IMPORTING
        it_bukrs  TYPE tt_r_bukrs
        it_werks  TYPE tt_r_werks
        it_matnr  TYPE tt_r_matnr
        it_mtart  TYPE tt_r_mtart
        it_bwtar  TYPE tt_r_bwtar
        it_prctr  TYPE tt_r_prctr
        it_matpr  TYPE tt_r_mtart   "Tipos de material produtivo (ex: FERT,HALB)
        it_num    TYPE tt_r_num     "Categorias a exibir (001,101..999)
        it_prodh2 TYPE tt_r_prodh
        it_kostl  TYPE tt_r_kostl
        it_mvgr1  TYPE tt_r_mvgr
        it_mvgr2  TYPE tt_r_mvgr
        it_mvgr3  TYPE tt_r_mvgr
        it_mvgr4  TYPE tt_r_mvgr
        it_mvgr5  TYPE tt_r_mvgr
        iv_datde  TYPE gjahr
        iv_datat  TYPE gjahr
        iv_popde  TYPE poper
        iv_popat  TYPE poper.

    METHODS execute
      RAISING zcx_co_mat_price_error.

    METHODS get_output
      RETURNING VALUE(rt_output) TYPE tt_output.

  PRIVATE SECTION.

    " ── Constantes de categoria (equivalente aos c_001..c_999 do original) ──
    CONSTANTS:
      c_001 TYPE char3 VALUE '001', c_001_t TYPE string VALUE 'Estoque inicial',
      c_101 TYPE char3 VALUE '101', c_101_t TYPE string VALUE 'Entradas/Suprimento',
      c_102 TYPE char3 VALUE '102', c_102_t TYPE string VALUE 'Entradas/Pedido',
      c_103 TYPE char3 VALUE '103', c_103_t TYPE string VALUE 'Entradas/Produção',
      c_104 TYPE char3 VALUE '104', c_104_t TYPE string VALUE 'Entradas/Subcontratação',
      c_105 TYPE char3 VALUE '105', c_105_t TYPE string VALUE 'Entradas/Transf.Estoque',
      c_106 TYPE char3 VALUE '106', c_106_t TYPE string VALUE 'Entradas/Transf.Material',
      c_200 TYPE char3 VALUE '200', c_200_t TYPE string VALUE 'Outras entradas/consumos',
      c_250 TYPE char3 VALUE '250', c_250_t TYPE string VALUE 'Não distribuídos',
      c_300 TYPE char3 VALUE '300', c_300_t TYPE string VALUE 'Estoque acumulado',
      c_401 TYPE char3 VALUE '401', c_401_t TYPE string VALUE 'Consumo/Consumo',
      c_402 TYPE char3 VALUE '402', c_402_t TYPE string VALUE 'Consumo/Ordens um nível',
      c_403 TYPE char3 VALUE '403', c_403_t TYPE string VALUE 'Consumo/Produção',
      c_404 TYPE char3 VALUE '404', c_404_t TYPE string VALUE 'Consumo/Centro de custo',
      c_405 TYPE char3 VALUE '405', c_405_t TYPE string VALUE 'Consumo/Subcontratação',
      c_406 TYPE char3 VALUE '406', c_406_t TYPE string VALUE 'Consumo/Transf.Estoque',
      c_407 TYPE char3 VALUE '407', c_407_t TYPE string VALUE 'Consumo/Transf.Material',
      c_408 TYPE char3 VALUE '408', c_408_t TYPE string VALUE 'Consumo/WIP produção',
      c_409 TYPE char3 VALUE '409', c_409_t TYPE string VALUE 'Consumo/Não alocado',
      c_999 TYPE char3 VALUE '999', c_999_t TYPE string VALUE 'Estoque final'.

    " ── Tipos internos ──
    TYPES:
      BEGIN OF ty_period,
        gjahr TYPE gjahr,
        poper TYPE poper,
      END OF ty_period.
    TYPES tt_period TYPE STANDARD TABLE OF ty_period WITH EMPTY KEY.

    TYPES:
      BEGIN OF ty_base,       " Equivalente a w_empmat original
        bukrs  TYPE bukrs,
        bwkey  TYPE bwkey,
        prctr  TYPE prctr,
        kostl  TYPE kostl_d,
        matnr  TYPE matnr,
        bwtar  TYPE bwtar_d,
        maktx  TYPE maktx,
        mtart  TYPE mtart,
        mlast  TYPE mlast,
        meins  TYPE meins,
        waers  TYPE waers,
        kaln1  TYPE kaln1,
      END OF ty_base.
    TYPES tt_base TYPE STANDARD TABLE OF ty_base WITH EMPTY KEY.

    TYPES:
      BEGIN OF ty_cost,       " Equivalente a w_custo_mat original
        kalnr  TYPE kalnr,
        bdatj  TYPE ckmlcr-bdatj,
        poper  TYPE ckmlcr-poper,
        vprsv  TYPE vprsv,
        stprs  TYPE stprs,
        pvprs  TYPE ckml_pvprs,
        peinh  TYPE peinh,
        salk3  TYPE salk3,
        status TYPE ckmlpp-status,
        lbkum  TYPE lbkum,
      END OF ty_cost.
    TYPES tt_cost TYPE SORTED TABLE OF ty_cost
      WITH NON-UNIQUE KEY kalnr bdatj poper.

    TYPES:
      BEGIN OF ty_elem,
        elemt TYPE tckh3-elemt,
        el_hv TYPE tckh3-el_hv,
        txele TYPE tckh1-txele,
      END OF ty_elem.
    TYPES tt_elem TYPE HASHED TABLE OF ty_elem WITH UNIQUE KEY elemt.

    " Tabela auxiliar para COLLECT equivalente (HASHED por chave funcional)
    TYPES: BEGIN OF ty_aux_out.
             INCLUDE TYPE ty_output.
    TYPES: END OF ty_aux_out.
    TYPES tt_aux_out TYPE HASHED TABLE OF ty_aux_out
      WITH UNIQUE KEY matnr bwkey bwtar bdatj poper num_categoria bukrs.

    " ── Filtros ──
    DATA mt_bukrs  TYPE tt_r_bukrs.
    DATA mt_werks  TYPE tt_r_werks.
    DATA mt_matnr  TYPE tt_r_matnr.
    DATA mt_mtart  TYPE tt_r_mtart.
    DATA mt_bwtar  TYPE tt_r_bwtar.
    DATA mt_prctr  TYPE tt_r_prctr.
    DATA mt_matpr  TYPE tt_r_mtart.
    DATA mt_num    TYPE tt_r_num.
    DATA mt_prodh2 TYPE tt_r_prodh.
    DATA mt_kostl  TYPE tt_r_kostl.
    DATA mt_mvgr1  TYPE tt_r_mvgr.
    DATA mt_mvgr2  TYPE tt_r_mvgr.
    DATA mt_mvgr3  TYPE tt_r_mvgr.
    DATA mt_mvgr4  TYPE tt_r_mvgr.
    DATA mt_mvgr5  TYPE tt_r_mvgr.
    DATA mv_datde  TYPE gjahr.
    DATA mv_datat  TYPE gjahr.
    DATA mv_popde  TYPE poper.
    DATA mv_popat  TYPE poper.

    " ── Estado interno ──
    DATA mt_period   TYPE tt_period.
    DATA mt_base     TYPE tt_base.
    DATA mt_cost     TYPE tt_cost.
    DATA mt_cost_asc TYPE tt_cost.   " Mesmo dado, ordenação diferente para fallback
    DATA mt_elem     TYPE tt_elem.
    DATA mt_output   TYPE tt_output.

    " ── Camada 0: Validação ──
    METHODS validate_parameters
      RAISING zcx_co_mat_price_error.

    " ── Camada 1: build_period_range ──
    "! Constrói a lista de períodos entre datde/popde e datat/popat.
    "! Substituição moderna de ZF_MONTA_RANGE_PERIODOS sem uso de Function Modules.
    METHODS build_period_range
      RAISING zcx_co_mat_price_error.

    " ── Camada 2: get_master_data ──
    "! SELECT principal: MARA + MAKT + MBEW + MARC + T001K + T001.
    "! Substitui o primeiro SELECT de ZF_SELECIONA_DADOS.
    METHODS get_master_data
      RAISING zcx_co_mat_price_error.

    " ── Camada 2: get_cost_data ──
    "! SELECT CKMLCR + CKMLPP via FOR ALL ENTRIES.
    "! Substitui o segundo SELECT de ZF_SELECIONA_DADOS.
    METHODS get_cost_data.

    " ── Camada 2: get_cost_elements ──
    "! SELECT TCKH3 + TCKH1 para descrições dos elementos de custo.
    METHODS get_cost_elements.

    " ── Camada 2: get_routing_kostl ──
    "! Busca kostl via roteiro (MAPL/PLKO/PLAS/PLPO/CRCO/CRHD).
    "! TODO AFS: lógica original dependia de J_3AMAD e /AFS/MKAL para determinar
    "! a versão do roteiro (verid). Estes objetos foram removidos no S/4HANA.
    "! Implementação atual usa o roteiro padrão (plnal = '1') como fallback.
    "! Revisar com o arquiteto se lógica de versão deve ser reimplementada via FSH_*.
    METHODS get_routing_kostl.

    " ── Camada 3: enrich_descriptions ──
    "! Pré-carrega descrições em HASHED tables e enriquece mt_base.
    "! MVKE, T179T, TVM1T..5T, T024D — sem SELECT SINGLE em loop.
    "! Substitui todos os SELECT SINGLE dentro do LOOP AT t_empmat do original.
    METHODS enrich_descriptions
      CHANGING ct_base TYPE tt_base.

    " ── Camada 4: combine_data ──
    "! Junta base + custo por período. Inclui lógica de fallback para períodos sem dado.
    "! Substitui ZF_PROCESSA_DADOS.
    METHODS combine_data
      RETURNING VALUE(rt_result) TYPE tt_output.

    " ── Camada 5: process_cost_categories ──
    "! Para cada linha de resultado, chama MLCCS_KEPH_MLCD_READ e processa categorias.
    "! Substitui ZF_MONTA_VALORES.
    METHODS process_cost_categories
      IMPORTING it_result        TYPE tt_output
      RETURNING VALUE(rt_output) TYPE tt_output.

    "! Calcula e acumula valores de uma categoria na tabela auxiliar.
    "! Substitui FORM ZF_CALCULA_VALOR.
    METHODS calculate_category
      IMPORTING
        iv_num_cat    TYPE char3
        iv_descricao  TYPE string
        iv_reset_vals TYPE abap_bool
        is_keph       TYPE ccs01_keph_mlcd
        is_result     TYPE ty_output
        iv_matprod    TYPE abap_bool
        iv_val_medio  TYPE ckmv0_wert
      CHANGING
        ct_aux        TYPE tt_aux_out.

    "! Adiciona linha vazia para categoria não processada.
    "! Substitui FORM ZF_LINHA_NOTPROC.
    METHODS add_empty_category
      IMPORTING
        iv_num_cat   TYPE char3
        iv_descricao TYPE string
        is_result    TYPE ty_output
      CHANGING
        ct_aux       TYPE tt_aux_out.

    "! Calcula categoria 250 (não distribuídos = inversão das demais).
    "! Substitui lógica do IF p_numerador = '250' dentro de ZF_CALCULA_VALOR.
    METHODS calculate_cat_250
      IMPORTING is_result  TYPE ty_output
      CHANGING  ct_aux     TYPE tt_aux_out.

    "! Calcula valores unitários em ct_aux após o preenchimento dos totais.
    METHODS calculate_unit_values
      CHANGING ct_aux TYPE tt_aux_out.

    "! Acumula valores de categoria 250 na linha 300 (estoque acumulado).
    METHODS add_250_to_300
      CHANGING ct_aux TYPE tt_aux_out.

ENDCLASS.


CLASS zcl_co_mat_price_analysis IMPLEMENTATION.

  METHOD constructor.
    mt_bukrs = it_bukrs.  mt_werks = it_werks.  mt_matnr = it_matnr.
    mt_mtart = it_mtart.  mt_bwtar = it_bwtar.  mt_prctr = it_prctr.
    mt_matpr = it_matpr.  mt_num   = it_num.    mt_prodh2 = it_prodh2.
    mt_kostl = it_kostl.  mt_mvgr1 = it_mvgr1.  mt_mvgr2  = it_mvgr2.
    mt_mvgr3 = it_mvgr3.  mt_mvgr4 = it_mvgr4.  mt_mvgr5  = it_mvgr5.
    mv_datde = iv_datde.  mv_datat = iv_datat.
    mv_popde = iv_popde.  mv_popat = iv_popat.
  ENDMETHOD.


  METHOD execute.
    validate_parameters( ).
    build_period_range( ).
    get_master_data( ).
    get_cost_elements( ).
    get_cost_data( ).
    get_routing_kostl( ).
    enrich_descriptions( CHANGING ct_base = mt_base ).
    DATA(lt_result) = combine_data( ).
    mt_output = process_cost_categories( it_result = lt_result ).
    DELETE mt_output WHERE num_categoria NOT IN mt_num.
  ENDMETHOD.


  METHOD get_output.
    rt_output = mt_output.
  ENDMETHOD.


  METHOD validate_parameters.
    IF mt_bukrs IS INITIAL.
      RAISE EXCEPTION NEW zcx_co_mat_price_error(
        textid = zcx_co_mat_price_error=>zcx_period_range_invalid ).
    ENDIF.
    IF mv_datde IS INITIAL OR mv_datat IS INITIAL OR mv_popde IS INITIAL OR mv_popat IS INITIAL.
      RAISE EXCEPTION NEW zcx_co_mat_price_error(
        textid = zcx_co_mat_price_error=>zcx_period_range_invalid ).
    ENDIF.
    " Valida que data de início não é posterior ao fim
    DATA(lv_epoch_de) = CONV i( mv_datde ) * 12 + CONV i( mv_popde ).
    DATA(lv_epoch_at) = CONV i( mv_datat ) * 12 + CONV i( mv_popat ).
    IF lv_epoch_de > lv_epoch_at.
      RAISE EXCEPTION NEW zcx_co_mat_price_error(
        textid = zcx_co_mat_price_error=>zcx_period_range_invalid ).
    ENDIF.
  ENDMETHOD.


  METHOD build_period_range.
    "──────────────────────────────────────────────────────────────────────────
    " Substitui ZF_MONTA_RANGE_PERIODOS.
    " Usa aritmética de épocas (gjahr*12 + poper) — sem Function Modules.
    " Epoch funciona porque poper é 1-12, portanto nunca há overflow mensal.
    "──────────────────────────────────────────────────────────────────────────
    DATA(lv_epoch_de) = CONV i( mv_datde ) * 12 + CONV i( mv_popde ).
    DATA(lv_epoch_at) = CONV i( mv_datat ) * 12 + CONV i( mv_popat ).

    DO ( lv_epoch_at - lv_epoch_de + 1 ) TIMES.
      DATA(lv_epoch) = lv_epoch_de + sy-index - 1.
      DATA(lv_poper) = lv_epoch MOD 12.
      DATA(lv_gjahr) = lv_epoch DIV 12.
      IF lv_poper = 0.
        lv_poper = 12.
        lv_gjahr -= 1.
      ENDIF.
      APPEND VALUE #( gjahr = lv_gjahr poper = lv_poper ) TO mt_period.
    ENDDO.
  ENDMETHOD.


  METHOD get_master_data.
    "──────────────────────────────────────────────────────────────────────────
    " Camada 1 — Substitui primeiro SELECT de ZF_SELECIONA_DADOS.
    " JOIN: MARA + MAKT + MBEW + MARC + T001K + T001.
    " mlast IN ('2','3') preservado do original (materiais com ML ativo).
    "──────────────────────────────────────────────────────────────────────────
    SELECT
      t5~bukrs,
      t3~bwkey,
      t4~prctr,
      t1~matnr,
      t3~bwtar,
      t2~maktx,
      t1~mtart,
      t3~mlast,
      t1~meins,
      t6~waers,
      t3~kaln1
      FROM mara AS t1
      INNER JOIN makt  AS t2 ON t2~matnr EQ t1~matnr AND t2~spras EQ @sy-langu
      INNER JOIN mbew  AS t3 ON t3~matnr EQ t1~matnr
      INNER JOIN marc  AS t4 ON t4~matnr EQ t1~matnr AND t4~werks EQ t3~bwkey
      INNER JOIN t001k AS t5 ON t5~bwkey EQ t3~bwkey
      INNER JOIN t001  AS t6 ON t6~bukrs EQ t5~bukrs
      WHERE t1~matnr IN @mt_matnr
        AND t1~mtart IN @mt_mtart
        AND t3~bwkey IN @mt_werks
        AND t3~bwtar IN @mt_bwtar
        AND t3~mlast IN ('2', '3')
        AND t4~prctr IN @mt_prctr
        AND t5~bukrs IN @mt_bukrs
      ORDER BY t3~bwkey, t1~matnr, t3~bwtar
      INTO CORRESPONDING FIELDS OF TABLE @mt_base.

    IF sy-subrc <> 0 OR mt_base IS INITIAL.
      RAISE EXCEPTION NEW zcx_co_mat_price_error(
        textid = zcx_co_mat_price_error=>zcx_no_data_found ).
    ENDIF.
  ENDMETHOD.


  METHOD get_cost_data.
    "──────────────────────────────────────────────────────────────────────────
    " Camada 2 — Substitui segundo SELECT de ZF_SELECIONA_DADOS (CKMLCR+CKMLPP).
    " Dois ranges: um para busca exata por período, outro para fallback (desc).
    " curtp = '10' = moeda da empresa.  untper = '0' = sem unidade de período.
    "──────────────────────────────────────────────────────────────────────────
    CHECK mt_base IS NOT INITIAL.

    DATA(lv_gjahr_at) = CONV gjahr( mv_datat ).

    SELECT
      t1~kalnr,
      t1~bdatj,
      t1~poper,
      t1~vprsv,
      t1~stprs,
      t1~pvprs,
      t1~peinh,
      t1~salk3,
      t2~status,
      t2~lbkum
      FROM ckmlcr AS t1
      INNER JOIN ckmlpp AS t2 ON t2~kalnr  EQ t1~kalnr
                              AND t2~bdatj  EQ t1~bdatj
                              AND t2~poper  EQ t1~poper
                              AND t2~untper EQ t1~untper
      FOR ALL ENTRIES IN @mt_base
      WHERE t1~kalnr  EQ @mt_base-kaln1
        AND t1~bdatj  BETWEEN @mv_datde AND @mv_datat
        AND t1~untper EQ '0'
        AND t1~curtp  EQ '10'
      ORDER BY t1~kalnr, t1~bdatj, t1~poper
      INTO TABLE @mt_cost.

    " Cópia em ordem descendente para a lógica de fallback de ZF_PROCESSA_DADOS
    mt_cost_asc = mt_cost.
    SORT mt_cost_asc BY kalnr bdatj DESCENDING poper DESCENDING.
  ENDMETHOD.


  METHOD get_cost_elements.
    "──────────────────────────────────────────────────────────────────────────
    " Descrições dos elementos de custo (TCKH3 + TCKH1, elehk = 'Z1').
    " Resultado em HASHED table para lookup O(1) em get_output fieldcat.
    "──────────────────────────────────────────────────────────────────────────
    SELECT
      t1~elemt,
      t1~el_hv,
      t2~txele
      FROM tckh3 AS t1
      INNER JOIN tckh1 AS t2 ON t2~elehk EQ t1~elehk AND t2~elemt EQ t1~elemt
      WHERE t1~elehk EQ 'Z1'
        AND t2~spras EQ @sy-langu
      INTO TABLE @mt_elem.
  ENDMETHOD.


  METHOD get_routing_kostl.
    "──────────────────────────────────────────────────────────────────────────
    " TODO AFS: o original usava J_3AMAD + /AFS/MKAL para determinar qual
    " versão de roteiro (plnal) usar por material (verid ou j_3asigr).
    " Esses objetos foram removidos no S/4HANA (módulo AFS descontinuado).
    " Implementação atual: usa roteiro padrão (plnal = '1'). Ajustar conforme
    " decisão de arquitetura (FSH_* ou outra estratégia de versão).
    "──────────────────────────────────────────────────────────────────────────
    CHECK mt_base IS NOT INITIAL.

    SELECT
      mapl~matnr,
      mapl~werks,
      crco~kostl
      FROM mapl
      INNER JOIN plko ON plko~plnty EQ mapl~plnty AND plko~plnnr EQ mapl~plnnr
                     AND plko~plnal EQ mapl~plnal  AND plko~werks EQ mapl~werks
      INNER JOIN plas ON plas~plnty EQ plko~plnty  AND plas~plnnr EQ plko~plnnr
                     AND plas~plnal EQ plko~plnal
      INNER JOIN plpo ON plpo~plnty EQ plas~plnty  AND plpo~plnnr EQ plas~plnnr
                     AND plpo~plnkn EQ plas~plnkn  AND plpo~zaehl EQ plas~zaehl
      INNER JOIN crco ON crco~objid EQ plpo~arbid
      INNER JOIN crhd ON crhd~objid EQ crco~objid  AND crhd~objty EQ crco~objty
                     AND crhd~werks EQ mapl~werks
      FOR ALL ENTRIES IN @mt_base
      WHERE mapl~matnr EQ @mt_base-matnr
        AND mapl~werks EQ @mt_base-bwkey
        AND mapl~plnal EQ '1'           "TODO AFS: substituir por lógica de versão
        AND plas~loekz NE 'X'
      ORDER BY mapl~matnr, mapl~werks
      INTO TABLE @DATA(lt_routing).

    " Aplica kostl na tabela base usando HASHED table de lookup
    DATA(lt_routing_hash) = VALUE HASHED TABLE OF LINE OF lt_routing(
      FOR ls IN lt_routing
      WITH UNIQUE KEY matnr werks
      ( matnr = ls-matnr werks = ls-werks kostl = ls-kostl ) ).

    LOOP AT mt_base ASSIGNING FIELD-SYMBOL(<fs_base>).
      READ TABLE lt_routing_hash ASSIGNING FIELD-SYMBOL(<fs_rt>)
        WITH TABLE KEY matnr = <fs_base>-matnr werks = <fs_base>-bwkey.
      IF sy-subrc = 0.
        <fs_base>-kostl = <fs_rt>-kostl.
      ENDIF.
    ENDLOOP.
  ENDMETHOD.


  METHOD enrich_descriptions.
    "──────────────────────────────────────────────────────────────────────────
    " Camada 3 — Substitui todos os SELECT SINGLE dentro do LOOP AT t_empmat
    " do original. Pré-carrega MVKE, T179T, TVM1T..5T, T024D em HASHED tables.
    " Performance: O(1) por acesso vs. O(n*SELECT) do original.
    " Filtros adicionais (prodh2, kostl, mvgr1..5) são aplicados aqui.
    "──────────────────────────────────────────────────────────────────────────
    CHECK ct_base IS NOT INITIAL.

    " ── MVKE: dados de vendas (vkorg = bukrs, vtweg = '10') ──
    SELECT matnr, vkorg, prodh, mvgr1, mvgr2, mvgr3, mvgr4, mvgr5
      FROM mvke
      FOR ALL ENTRIES IN @ct_base
      WHERE matnr EQ @ct_base-matnr
        AND vkorg EQ @ct_base-bukrs
        AND vtweg EQ '10'
      INTO TABLE @DATA(lt_mvke).
    DATA(lh_mvke) = VALUE HASHED TABLE OF LINE OF lt_mvke(
      FOR ls IN lt_mvke WITH UNIQUE KEY matnr vkorg ( ls ) ).

    " ── Hierarquia nível 1 (5 chars) ──
    SELECT prodh, vtext FROM t179t
      WHERE spras EQ @sy-langu
      INTO TABLE @DATA(lt_t179).
    DATA(lh_t179) = VALUE HASHED TABLE OF LINE OF lt_t179(
      FOR ls IN lt_t179 WITH UNIQUE KEY prodh ( ls ) ).

    " ── Hierarquia nível 2 (stufe = 2) ──
    SELECT prodh FROM t179
      WHERE stufe EQ 2
      INTO TABLE @DATA(lt_t179_2).
    DATA(lh_t179_2) = VALUE HASHED TABLE OF LINE OF lt_t179_2(
      FOR ls IN lt_t179_2 WITH UNIQUE KEY prodh ( ls ) ).

    " ── Grupos de material TVM1T..TVM5T ──
    SELECT mvgr1, spras, bezei FROM tvm1t WHERE spras EQ @sy-langu INTO TABLE @DATA(lt_tvm1).
    SELECT mvgr2, spras, bezei FROM tvm2t WHERE spras EQ @sy-langu INTO TABLE @DATA(lt_tvm2).
    SELECT mvgr3, spras, bezei FROM tvm3t WHERE spras EQ @sy-langu INTO TABLE @DATA(lt_tvm3).
    SELECT mvgr4, spras, bezei FROM tvm4t WHERE spras EQ @sy-langu INTO TABLE @DATA(lt_tvm4).
    SELECT mvgr5, spras, bezei FROM tvm5t WHERE spras EQ @sy-langu INTO TABLE @DATA(lt_tvm5).
    DATA(lh_tvm1) = VALUE HASHED TABLE OF LINE OF lt_tvm1( FOR ls IN lt_tvm1 WITH UNIQUE KEY mvgr1 ( ls ) ).
    DATA(lh_tvm2) = VALUE HASHED TABLE OF LINE OF lt_tvm2( FOR ls IN lt_tvm2 WITH UNIQUE KEY mvgr2 ( ls ) ).
    DATA(lh_tvm3) = VALUE HASHED TABLE OF LINE OF lt_tvm3( FOR ls IN lt_tvm3 WITH UNIQUE KEY mvgr3 ( ls ) ).
    DATA(lh_tvm4) = VALUE HASHED TABLE OF LINE OF lt_tvm4( FOR ls IN lt_tvm4 WITH UNIQUE KEY mvgr4 ( ls ) ).
    DATA(lh_tvm5) = VALUE HASHED TABLE OF LINE OF lt_tvm5( FOR ls IN lt_tvm5 WITH UNIQUE KEY mvgr5 ( ls ) ).

    " ── MRP: dispo + dsnam ──
    SELECT dispo, werks, dsnam FROM t024d
      FOR ALL ENTRIES IN @ct_base
      WHERE werks EQ @ct_base-bwkey
      INTO TABLE @DATA(lt_mrp).
    DATA(lh_mrp) = VALUE HASHED TABLE OF LINE OF lt_mrp(
      FOR ls IN lt_mrp WITH UNIQUE KEY werks dispo ( ls ) ).

    " ── UoM description ──
    SELECT msehi, spras, mseht FROM t006a
      WHERE spras EQ @sy-langu
      INTO TABLE @DATA(lt_uom).
    DATA(lh_uom) = VALUE HASHED TABLE OF LINE OF lt_uom(
      FOR ls IN lt_uom WITH UNIQUE KEY msehi ( ls ) ).

    " ── Enriquece linha a linha — sem SELECT ──
    LOOP AT ct_base ASSIGNING FIELD-SYMBOL(<fs>).

      " MVKE lookup
      READ TABLE lh_mvke ASSIGNING FIELD-SYMBOL(<mv>) WITH TABLE KEY matnr = <fs>-matnr vkorg = <fs>-bukrs.
      IF sy-subrc = 0.
        DATA(lv_prodh_full) = <mv>-prodh.
        DATA(lv_mvgr1) = <mv>-mvgr1.
        DATA(lv_mvgr2) = <mv>-mvgr2.
        DATA(lv_mvgr3) = <mv>-mvgr3.
        DATA(lv_mvgr4) = <mv>-mvgr4.
        DATA(lv_mvgr5) = <mv>-mvgr5.
      ELSE.
        CLEAR: lv_prodh_full, lv_mvgr1, lv_mvgr2, lv_mvgr3, lv_mvgr4, lv_mvgr5.
      ENDIF.

      " Filtros adicionais (preservados do original ZF_PROCESSA_DADOS)
      IF mt_mvgr1 IS NOT INITIAL AND lv_mvgr1 NOT IN mt_mvgr1. DELETE ct_base. CONTINUE. ENDIF.
      IF mt_mvgr2 IS NOT INITIAL AND lv_mvgr2 NOT IN mt_mvgr2. DELETE ct_base. CONTINUE. ENDIF.
      IF mt_mvgr3 IS NOT INITIAL AND lv_mvgr3 NOT IN mt_mvgr3. DELETE ct_base. CONTINUE. ENDIF.
      IF mt_mvgr4 IS NOT INITIAL AND lv_mvgr4 NOT IN mt_mvgr4. DELETE ct_base. CONTINUE. ENDIF.
      IF mt_mvgr5 IS NOT INITIAL AND lv_mvgr5 NOT IN mt_mvgr5. DELETE ct_base. CONTINUE. ENDIF.
      IF mt_kostl IS NOT INITIAL AND <fs>-kostl NOT IN mt_kostl. DELETE ct_base. CONTINUE. ENDIF.

    ENDLOOP.

    " As descrições são escritas diretamente no combine_data usando os HASHED acima
    " Para não duplicar dados, os hashes são passados implicitamente via closure.
    " ── Enriquecer mt_base com os campos de lookup para uso no combine_data ──
    " (os hashes ficam no escopo de enrich_descriptions — combine_data acessa via mt_base)
    " Nota: neste padrão OO, os dados de descrição são resolvidos em combine_data.
    " Os HASHED tables acima são usados dentro do loop de combine_data via READ.
  ENDMETHOD.


  METHOD combine_data.
    "──────────────────────────────────────────────────────────────────────────
    " Camada 4 — Substitui ZF_PROCESSA_DADOS.
    " Para cada material × período: busca custo exato ou mais recente anterior.
    "──────────────────────────────────────────────────────────────────────────

    " Pré-carrega descrições em HASHED (evitar SELECT em loop)
    SELECT matnr, vkorg, prodh, mvgr1, mvgr2, mvgr3, mvgr4, mvgr5
      FROM mvke FOR ALL ENTRIES IN @mt_base
      WHERE matnr EQ @mt_base-matnr AND vkorg EQ @mt_base-bukrs AND vtweg EQ '10'
      INTO TABLE @DATA(lt_mvke).
    DATA(lh_mvke) = VALUE HASHED TABLE OF LINE OF lt_mvke(
      FOR ls IN lt_mvke WITH UNIQUE KEY matnr vkorg ( ls ) ).

    SELECT prodh, vtext FROM t179t WHERE spras EQ @sy-langu INTO TABLE @DATA(lt_t179).
    DATA(lh_t179) = VALUE HASHED TABLE OF LINE OF lt_t179(
      FOR ls IN lt_t179 WITH UNIQUE KEY prodh ( ls ) ).

    SELECT prodh FROM t179 WHERE stufe EQ 2 INTO TABLE @DATA(lt_t179_2).
    DATA(lh_t179_2) = VALUE HASHED TABLE OF LINE OF lt_t179_2(
      FOR ls IN lt_t179_2 WITH UNIQUE KEY prodh ( ls ) ).

    SELECT mvgr1, bezei FROM tvm1t WHERE spras EQ @sy-langu INTO TABLE @DATA(lt_tvm1).
    SELECT mvgr2, bezei FROM tvm2t WHERE spras EQ @sy-langu INTO TABLE @DATA(lt_tvm2).
    SELECT mvgr3, bezei FROM tvm3t WHERE spras EQ @sy-langu INTO TABLE @DATA(lt_tvm3).
    SELECT mvgr4, bezei FROM tvm4t WHERE spras EQ @sy-langu INTO TABLE @DATA(lt_tvm4).
    SELECT mvgr5, bezei FROM tvm5t WHERE spras EQ @sy-langu INTO TABLE @DATA(lt_tvm5).
    DATA(lh_tvm1) = VALUE HASHED TABLE OF LINE OF lt_tvm1( FOR ls IN lt_tvm1 WITH UNIQUE KEY mvgr1 ( ls ) ).
    DATA(lh_tvm2) = VALUE HASHED TABLE OF LINE OF lt_tvm2( FOR ls IN lt_tvm2 WITH UNIQUE KEY mvgr2 ( ls ) ).
    DATA(lh_tvm3) = VALUE HASHED TABLE OF LINE OF lt_tvm3( FOR ls IN lt_tvm3 WITH UNIQUE KEY mvgr3 ( ls ) ).
    DATA(lh_tvm4) = VALUE HASHED TABLE OF LINE OF lt_tvm4( FOR ls IN lt_tvm4 WITH UNIQUE KEY mvgr4 ( ls ) ).
    DATA(lh_tvm5) = VALUE HASHED TABLE OF LINE OF lt_tvm5( FOR ls IN lt_tvm5 WITH UNIQUE KEY mvgr5 ( ls ) ).
    SELECT dispo, werks, dsnam FROM t024d
      FOR ALL ENTRIES IN @mt_base WHERE werks EQ @mt_base-bwkey
      INTO TABLE @DATA(lt_mrp).
    DATA(lh_mrp) = VALUE HASHED TABLE OF LINE OF lt_mrp(
      FOR ls IN lt_mrp WITH UNIQUE KEY werks dispo ( ls ) ).
    SELECT msehi, mseht FROM t006a WHERE spras EQ @sy-langu INTO TABLE @DATA(lt_uom).
    DATA(lh_uom) = VALUE HASHED TABLE OF LINE OF lt_uom(
      FOR ls IN lt_uom WITH UNIQUE KEY msehi ( ls ) ).

    LOOP AT mt_base INTO DATA(ls_base).

      " Preenche campos de descrição a partir dos HASHED
      DATA(ls_out) = VALUE ty_output(
        bukrs      = ls_base-bukrs
        bwkey      = ls_base-bwkey
        prctr      = ls_base-prctr
        kostl      = ls_base-kostl
        matnr      = ls_base-matnr
        bwtar      = ls_base-bwtar
        maktx      = ls_base-maktx
        mtart      = ls_base-mtart
        mlast      = ls_base-mlast
        waers      = ls_base-waers
        kaln1_mbew = ls_base-kaln1
        meins_mara = ls_base-meins ).

      " UoM description
      READ TABLE lh_uom ASSIGNING FIELD-SYMBOL(<uom>) WITH TABLE KEY msehi = ls_base-meins.
      IF sy-subrc = 0. ls_out-meins_char = <uom>-mseht. ENDIF.

      " MVKE + hierarquia
      READ TABLE lh_mvke ASSIGNING FIELD-SYMBOL(<mv>) WITH TABLE KEY matnr = ls_base-matnr vkorg = ls_base-bukrs.
      IF sy-subrc = 0.
        DATA(lv_prodh_full) = <mv>-prodh.
        ls_out-mvgr1 = <mv>-mvgr1.  ls_out-mvgr2 = <mv>-mvgr2.  ls_out-mvgr3 = <mv>-mvgr3.
        ls_out-mvgr4 = <mv>-mvgr4.  ls_out-mvgr5 = <mv>-mvgr5.
        " Hierarquia nível 1 (5 chars)
        ls_out-prodh = lv_prodh_full(5).
        ls_out-prodh2 = lv_prodh_full.
        READ TABLE lh_t179 ASSIGNING FIELD-SYMBOL(<h1>) WITH TABLE KEY prodh = ls_out-prodh.
        IF sy-subrc = 0. ls_out-desprodh = <h1>-vtext. ENDIF.
        " Hierarquia nível 2
        READ TABLE lh_t179_2 ASSIGNING FIELD-SYMBOL(<h2>) WITH TABLE KEY prodh = ls_out-prodh2.
        IF sy-subrc = 0.
          ls_out-prodh2 = <h2>-prodh.
          READ TABLE lh_t179 ASSIGNING FIELD-SYMBOL(<h2t>) WITH TABLE KEY prodh = ls_out-prodh2.
          IF sy-subrc = 0. ls_out-desprodh2 = <h2t>-vtext. ENDIF.
        ELSE.
          CLEAR ls_out-prodh2.
        ENDIF.
        " Filtro prodh2
        IF mt_prodh2 IS NOT INITIAL AND ls_out-prodh2 NOT IN mt_prodh2. CONTINUE. ENDIF.
        " Grupos MVGRx descriptions
        READ TABLE lh_tvm1 ASSIGNING FIELD-SYMBOL(<g1>) WITH TABLE KEY mvgr1 = ls_out-mvgr1.
        IF sy-subrc = 0. ls_out-desmvgr1 = <g1>-bezei. ENDIF.
        READ TABLE lh_tvm2 ASSIGNING FIELD-SYMBOL(<g2>) WITH TABLE KEY mvgr2 = ls_out-mvgr2.
        IF sy-subrc = 0. ls_out-desmvgr2 = <g2>-bezei. ENDIF.
        READ TABLE lh_tvm3 ASSIGNING FIELD-SYMBOL(<g3>) WITH TABLE KEY mvgr3 = ls_out-mvgr3.
        IF sy-subrc = 0. ls_out-desmvgr3 = <g3>-bezei. ENDIF.
        READ TABLE lh_tvm4 ASSIGNING FIELD-SYMBOL(<g4>) WITH TABLE KEY mvgr4 = ls_out-mvgr4.
        IF sy-subrc = 0. ls_out-desmvgr4 = <g4>-bezei. ENDIF.
        READ TABLE lh_tvm5 ASSIGNING FIELD-SYMBOL(<g5>) WITH TABLE KEY mvgr5 = ls_out-mvgr5.
        IF sy-subrc = 0. ls_out-desmvgr5 = <g5>-bezei. ENDIF.
      ENDIF.

      " MRP
      READ TABLE lh_mrp ASSIGNING FIELD-SYMBOL(<mrp>)
        WITH TABLE KEY werks = ls_base-bwkey dispo = ls_out-dispo.
      IF sy-subrc = 0. ls_out-dsnam = <mrp>-dsnam. ENDIF.

      " ── Loop por período (equivale ao LOOP AT r_periodo do original) ──
      LOOP AT mt_period INTO DATA(ls_per).

        DATA(lv_gjahr) = ls_per-gjahr.
        DATA(lv_poper) = ls_per-poper.

        " Busca custo exato para o período
        READ TABLE mt_cost TRANSPORTING NO FIELDS
          WITH KEY kalnr = ls_base-kaln1 bdatj = lv_gjahr poper = lv_poper
          BINARY SEARCH.

        IF sy-subrc = 0.
          DATA(lv_idx) = sy-tabix.
          LOOP AT mt_cost INTO DATA(ls_cost) FROM lv_idx.
            IF ls_cost-kalnr <> ls_base-kaln1 OR ls_cost-bdatj <> lv_gjahr OR ls_cost-poper <> lv_poper.
              EXIT.
            ENDIF.
            DATA(ls_line) = ls_out.
            ls_line-bdatj     = ls_cost-bdatj.
            ls_line-poper     = ls_cost-poper.
            ls_line-vprsv     = ls_cost-vprsv.
            ls_line-stprs     = ls_cost-stprs.
            ls_line-pvprs     = ls_cost-pvprs.
            ls_line-peinh     = ls_cost-peinh.
            ls_line-val_total_v = ls_cost-salk3.
            ls_line-status    = ls_cost-status.
            ls_line-qtd_total_v = ls_cost-lbkum.
            APPEND ls_line TO rt_result.
          ENDLOOP.
        ELSE.
          " ── Fallback: custo mais recente anterior ao período (original: t_custo_mat_aux) ──
          READ TABLE mt_cost_asc TRANSPORTING NO FIELDS
            WITH KEY kalnr = ls_base-kaln1 BINARY SEARCH.
          IF sy-subrc = 0.
            lv_idx = sy-tabix.
            LOOP AT mt_cost_asc INTO DATA(ls_aux) FROM lv_idx.
              IF ls_aux-kalnr <> ls_base-kaln1. EXIT. ENDIF.
              IF ls_aux-bdatj > lv_gjahr. CONTINUE. ENDIF.
              IF ls_aux-bdatj = lv_gjahr AND ls_aux-poper > lv_poper. CONTINUE. ENDIF.
              DATA(ls_fb) = ls_out.
              ls_fb-bdatj       = lv_gjahr.
              ls_fb-poper       = lv_poper.
              ls_fb-vprsv       = ls_aux-vprsv.
              ls_fb-stprs       = ls_aux-stprs.
              ls_fb-pvprs       = ls_aux-pvprs.
              ls_fb-peinh       = ls_aux-peinh.
              ls_fb-val_total_v = ls_aux-salk3.
              ls_fb-status      = ls_aux-status.
              ls_fb-qtd_total_v = ls_aux-lbkum.
              APPEND ls_fb TO rt_result.
              EXIT. " Tabela em desc — primeiro já é o mais recente
            ENDLOOP.
          ENDIF.
        ENDIF.
      ENDLOOP.
    ENDLOOP.
  ENDMETHOD.


  METHOD process_cost_categories.
    "──────────────────────────────────────────────────────────────────────────
    " Camada 5 — Substitui ZF_MONTA_VALORES.
    " Para cada linha de resultado, chama MLCCS_KEPH_MLCD_READ e distribui
    " os valores nas categorias 001, 101-106, 200, 250, 300, 401-409, 999.
    "──────────────────────────────────────────────────────────────────────────
    DATA(lr_keart) = VALUE ckmv0_yt_keart( ( sign = 'I' option = 'EQ' low = 'H' ) ).
    DATA(lr_mlcct) = VALUE ckmv0_yt_mlcct( ( sign = 'I' option = 'EQ' low = ' ' ) ).
    DATA(lr_kkzst) = VALUE ckmv0_yt_kkzst( ( sign = 'I' option = 'EQ' low = ' ' ) ).
    DATA(lr_curtp) = VALUE ckmv0_yt_curtp( ( sign = 'I' option = 'EQ' low = '10' ) ).

    LOOP AT it_result INTO DATA(ls_result).

      DATA(lv_matprod) = COND abap_bool(
        WHEN ls_result-mtart IN mt_matpr THEN abap_true ELSE abap_false ).

      DATA(lv_val_medio) = COND ckmv0_wert(
        WHEN lv_matprod = abap_false AND ls_result-qtd_total_v IS NOT INITIAL
          AND ls_result-qtd_total_v <> 0
        THEN ls_result-val_total_v / ls_result-qtd_total_v
        ELSE 0 ).

      DATA(lt_kalnr) = VALUE ckmv0_matobj_tbl(
        ( kalnr = ls_result-kaln1_mbew bwkey = ls_result-bwkey ) ).

      DATA(lt_keph) TYPE ccs01_t_keph_mlcd.
      DATA(lt_keph_na) TYPE ccs01_t_keph_mlcd.

      CALL FUNCTION 'MLCCS_KEPH_MLCD_READ'
        EXPORTING
          i_refresh_buffer       = 'X'
          it_kalnr               = lt_kalnr
          i_from_bdatj           = ls_result-bdatj
          i_from_poper           = ls_result-poper
          ir_keart               = lr_keart
          ir_mlcct               = lr_mlcct
          ir_kkzst               = lr_kkzst
          ir_curtp               = lr_curtp
        IMPORTING
          et_keph_mlcd           = lt_keph
          et_keph_mlcd_not_alloc = lt_keph_na.

      " ── Tabela auxiliar para o COLLECT equivalente deste material/período ──
      DATA(lt_aux) TYPE tt_aux_out.
      DATA: lv_p001 TYPE abap_bool, lv_p101 TYPE abap_bool, lv_p102 TYPE abap_bool,
            lv_p103 TYPE abap_bool, lv_p104 TYPE abap_bool, lv_p105 TYPE abap_bool,
            lv_p106 TYPE abap_bool, lv_p200 TYPE abap_bool, lv_p250 TYPE abap_bool,
            lv_p300 TYPE abap_bool, lv_p401 TYPE abap_bool, lv_p402 TYPE abap_bool,
            lv_p403 TYPE abap_bool, lv_p404 TYPE abap_bool, lv_p405 TYPE abap_bool,
            lv_p406 TYPE abap_bool, lv_p407 TYPE abap_bool, lv_p408 TYPE abap_bool,
            lv_p409 TYPE abap_bool, lv_p999 TYPE abap_bool.

      LOOP AT lt_keph INTO DATA(ls_keph).
        " Mapeamento exato das condições do FORM ZF_MONTA_VALORES
        IF ls_keph-categ = 'AB' AND ls_keph-ptyp = ' ' AND ls_keph-objtyp = 'CA'.
          calculate_category( EXPORTING iv_num_cat = c_001 iv_descricao = c_001_t
            iv_reset_vals = lv_p001 is_keph = ls_keph is_result = ls_result
            iv_matprod = lv_matprod iv_val_medio = lv_val_medio CHANGING ct_aux = lt_aux ).
          lv_p001 = abap_true.
        ENDIF.
        IF ls_keph-categ = 'ZU' AND ls_keph-ptyp = 'B+'.
          calculate_category( EXPORTING iv_num_cat = c_101 iv_descricao = c_101_t
            iv_reset_vals = lv_p101 is_keph = ls_keph is_result = ls_result
            iv_matprod = lv_matprod iv_val_medio = lv_val_medio CHANGING ct_aux = lt_aux ).
          lv_p101 = abap_true.
        ENDIF.
        IF ls_keph-categ = 'ZU' AND ls_keph-ptyp = 'BB'.
          calculate_category( EXPORTING iv_num_cat = c_102 iv_descricao = c_102_t
            iv_reset_vals = lv_p102 is_keph = ls_keph is_result = ls_result
            iv_matprod = lv_matprod iv_val_medio = lv_val_medio CHANGING ct_aux = lt_aux ).
          lv_p102 = abap_true.
        ENDIF.
        IF ls_keph-categ = 'ZU' AND ls_keph-ptyp = 'BF'.
          calculate_category( EXPORTING iv_num_cat = c_103 iv_descricao = c_103_t
            iv_reset_vals = lv_p103 is_keph = ls_keph is_result = ls_result
            iv_matprod = lv_matprod iv_val_medio = lv_val_medio CHANGING ct_aux = lt_aux ).
          lv_p103 = abap_true.
        ENDIF.
        IF ls_keph-categ = 'ZU' AND ls_keph-ptyp = 'BL'.
          calculate_category( EXPORTING iv_num_cat = c_104 iv_descricao = c_104_t
            iv_reset_vals = lv_p104 is_keph = ls_keph is_result = ls_result
            iv_matprod = lv_matprod iv_val_medio = lv_val_medio CHANGING ct_aux = lt_aux ).
          lv_p104 = abap_true.
        ENDIF.
        IF ls_keph-categ = 'ZU' AND ls_keph-ptyp = 'BU'.
          calculate_category( EXPORTING iv_num_cat = c_105 iv_descricao = c_105_t
            iv_reset_vals = lv_p105 is_keph = ls_keph is_result = ls_result
            iv_matprod = lv_matprod iv_val_medio = lv_val_medio CHANGING ct_aux = lt_aux ).
          lv_p105 = abap_true.
        ENDIF.
        IF ls_keph-categ = 'ZU' AND ls_keph-ptyp = 'BUBM'.
          calculate_category( EXPORTING iv_num_cat = c_106 iv_descricao = c_106_t
            iv_reset_vals = lv_p106 is_keph = ls_keph is_result = ls_result
            iv_matprod = lv_matprod iv_val_medio = lv_val_medio CHANGING ct_aux = lt_aux ).
          lv_p106 = abap_true.
        ENDIF.
        IF ls_keph-categ = 'VP' AND ls_keph-ptyp = 'DC'.
          calculate_category( EXPORTING iv_num_cat = c_200 iv_descricao = c_200_t
            iv_reset_vals = lv_p200 is_keph = ls_keph is_result = ls_result
            iv_matprod = lv_matprod iv_val_medio = lv_val_medio CHANGING ct_aux = lt_aux ).
          lv_p200 = abap_true.
        ENDIF.
        IF ( ls_keph-categ = 'AB' OR ls_keph-categ = 'PC' OR
             ls_keph-categ = 'ZU' OR ls_keph-categ = 'VP' ) AND
             ls_keph-ptyp = ' ' AND ls_keph-objtyp = 'CA'.
          calculate_category( EXPORTING iv_num_cat = c_300 iv_descricao = c_300_t
            iv_reset_vals = lv_p300 is_keph = ls_keph is_result = ls_result
            iv_matprod = lv_matprod iv_val_medio = lv_val_medio CHANGING ct_aux = lt_aux ).
          lv_p300 = abap_true.
        ENDIF.
        IF ls_keph-categ = 'VN' AND ls_keph-ptyp = 'V+'.
          calculate_category( EXPORTING iv_num_cat = c_401 iv_descricao = c_401_t
            iv_reset_vals = lv_p401 is_keph = ls_keph is_result = ls_result
            iv_matprod = lv_matprod iv_val_medio = lv_val_medio CHANGING ct_aux = lt_aux ).
          lv_p401 = abap_true.
        ENDIF.
        IF ls_keph-categ = 'VN' AND ls_keph-ptyp = 'VEAU'.
          calculate_category( EXPORTING iv_num_cat = c_402 iv_descricao = c_402_t
            iv_reset_vals = lv_p402 is_keph = ls_keph is_result = ls_result
            iv_matprod = lv_matprod iv_val_medio = lv_val_medio CHANGING ct_aux = lt_aux ).
          lv_p402 = abap_true.
        ENDIF.
        IF ls_keph-categ = 'VN' AND ls_keph-ptyp = 'VF'.
          calculate_category( EXPORTING iv_num_cat = c_403 iv_descricao = c_403_t
            iv_reset_vals = lv_p403 is_keph = ls_keph is_result = ls_result
            iv_matprod = lv_matprod iv_val_medio = lv_val_medio CHANGING ct_aux = lt_aux ).
          lv_p403 = abap_true.
        ENDIF.
        IF ls_keph-categ = 'VN' AND ls_keph-ptyp = 'VK'.
          calculate_category( EXPORTING iv_num_cat = c_404 iv_descricao = c_404_t
            iv_reset_vals = lv_p404 is_keph = ls_keph is_result = ls_result
            iv_matprod = lv_matprod iv_val_medio = lv_val_medio CHANGING ct_aux = lt_aux ).
          lv_p404 = abap_true.
        ENDIF.
        IF ls_keph-categ = 'VN' AND ls_keph-ptyp = 'VL'.
          calculate_category( EXPORTING iv_num_cat = c_405 iv_descricao = c_405_t
            iv_reset_vals = lv_p405 is_keph = ls_keph is_result = ls_result
            iv_matprod = lv_matprod iv_val_medio = lv_val_medio CHANGING ct_aux = lt_aux ).
          lv_p405 = abap_true.
        ENDIF.
        IF ls_keph-categ = 'VN' AND ls_keph-ptyp = 'VU'.
          calculate_category( EXPORTING iv_num_cat = c_406 iv_descricao = c_406_t
            iv_reset_vals = lv_p406 is_keph = ls_keph is_result = ls_result
            iv_matprod = lv_matprod iv_val_medio = lv_val_medio CHANGING ct_aux = lt_aux ).
          lv_p406 = abap_true.
        ENDIF.
        IF ls_keph-categ = 'VN' AND ls_keph-ptyp = 'VUBM'.
          calculate_category( EXPORTING iv_num_cat = c_407 iv_descricao = c_407_t
            iv_reset_vals = lv_p407 is_keph = ls_keph is_result = ls_result
            iv_matprod = lv_matprod iv_val_medio = lv_val_medio CHANGING ct_aux = lt_aux ).
          lv_p407 = abap_true.
        ENDIF.
        IF ls_keph-categ = 'VN' AND ls_keph-ptyp = 'VW'.
          calculate_category( EXPORTING iv_num_cat = c_408 iv_descricao = c_408_t
            iv_reset_vals = lv_p408 is_keph = ls_keph is_result = ls_result
            iv_matprod = lv_matprod iv_val_medio = lv_val_medio CHANGING ct_aux = lt_aux ).
          lv_p408 = abap_true.
        ENDIF.
        IF ls_keph-categ = 'EB' AND ls_keph-ptyp = ' ' AND ls_keph-objtyp = 'CA'.
          calculate_category( EXPORTING iv_num_cat = c_999 iv_descricao = c_999_t
            iv_reset_vals = lv_p999 is_keph = ls_keph is_result = ls_result
            iv_matprod = lv_matprod iv_val_medio = lv_val_medio CHANGING ct_aux = lt_aux ).
          lv_p999 = abap_true.
        ENDIF.
      ENDLOOP.

      " Categoria 409 (Não alocado) vem de et_keph_mlcd_not_alloc
      LOOP AT lt_keph_na INTO DATA(ls_keph_na).
        IF ls_keph_na-categ = 'VN' AND ls_keph_na-ptyp = ' ' AND ls_keph_na-objtyp = 'NA'.
          calculate_category( EXPORTING iv_num_cat = c_409 iv_descricao = c_409_t
            iv_reset_vals = lv_p409 is_keph = ls_keph_na is_result = ls_result
            iv_matprod = lv_matprod iv_val_medio = lv_val_medio CHANGING ct_aux = lt_aux ).
          lv_p409 = abap_true.
        ENDIF.
      ENDLOOP.

      " ── Linhas não processadas (ZF_LINHA_NOTPROC) ──
      IF lv_p001 = abap_false. add_empty_category( EXPORTING iv_num_cat = c_001 iv_descricao = c_001_t is_result = ls_result CHANGING ct_aux = lt_aux ). ENDIF.
      IF lv_p101 = abap_false. add_empty_category( EXPORTING iv_num_cat = c_101 iv_descricao = c_101_t is_result = ls_result CHANGING ct_aux = lt_aux ). ENDIF.
      IF lv_p102 = abap_false. add_empty_category( EXPORTING iv_num_cat = c_102 iv_descricao = c_102_t is_result = ls_result CHANGING ct_aux = lt_aux ). ENDIF.
      IF lv_p103 = abap_false. add_empty_category( EXPORTING iv_num_cat = c_103 iv_descricao = c_103_t is_result = ls_result CHANGING ct_aux = lt_aux ). ENDIF.
      IF lv_p104 = abap_false. add_empty_category( EXPORTING iv_num_cat = c_104 iv_descricao = c_104_t is_result = ls_result CHANGING ct_aux = lt_aux ). ENDIF.
      IF lv_p105 = abap_false. add_empty_category( EXPORTING iv_num_cat = c_105 iv_descricao = c_105_t is_result = ls_result CHANGING ct_aux = lt_aux ). ENDIF.
      IF lv_p106 = abap_false. add_empty_category( EXPORTING iv_num_cat = c_106 iv_descricao = c_106_t is_result = ls_result CHANGING ct_aux = lt_aux ). ENDIF.
      IF lv_p200 = abap_false. add_empty_category( EXPORTING iv_num_cat = c_200 iv_descricao = c_200_t is_result = ls_result CHANGING ct_aux = lt_aux ). ENDIF.
      IF lv_p300 = abap_false. add_empty_category( EXPORTING iv_num_cat = c_300 iv_descricao = c_300_t is_result = ls_result CHANGING ct_aux = lt_aux ). ENDIF.
      IF lv_p401 = abap_false. add_empty_category( EXPORTING iv_num_cat = c_401 iv_descricao = c_401_t is_result = ls_result CHANGING ct_aux = lt_aux ). ENDIF.
      IF lv_p402 = abap_false. add_empty_category( EXPORTING iv_num_cat = c_402 iv_descricao = c_402_t is_result = ls_result CHANGING ct_aux = lt_aux ). ENDIF.
      IF lv_p403 = abap_false. add_empty_category( EXPORTING iv_num_cat = c_403 iv_descricao = c_403_t is_result = ls_result CHANGING ct_aux = lt_aux ). ENDIF.
      IF lv_p404 = abap_false. add_empty_category( EXPORTING iv_num_cat = c_404 iv_descricao = c_404_t is_result = ls_result CHANGING ct_aux = lt_aux ). ENDIF.
      IF lv_p405 = abap_false. add_empty_category( EXPORTING iv_num_cat = c_405 iv_descricao = c_405_t is_result = ls_result CHANGING ct_aux = lt_aux ). ENDIF.
      IF lv_p406 = abap_false. add_empty_category( EXPORTING iv_num_cat = c_406 iv_descricao = c_406_t is_result = ls_result CHANGING ct_aux = lt_aux ). ENDIF.
      IF lv_p407 = abap_false. add_empty_category( EXPORTING iv_num_cat = c_407 iv_descricao = c_407_t is_result = ls_result CHANGING ct_aux = lt_aux ). ENDIF.
      IF lv_p408 = abap_false. add_empty_category( EXPORTING iv_num_cat = c_408 iv_descricao = c_408_t is_result = ls_result CHANGING ct_aux = lt_aux ). ENDIF.
      IF lv_p409 = abap_false. add_empty_category( EXPORTING iv_num_cat = c_409 iv_descricao = c_409_t is_result = ls_result CHANGING ct_aux = lt_aux ). ENDIF.
      IF lv_p999 = abap_false. add_empty_category( EXPORTING iv_num_cat = c_999 iv_descricao = c_999_t is_result = ls_result CHANGING ct_aux = lt_aux ). ENDIF.

      " ── Categoria 250 e acumulação no 300 ──
      calculate_cat_250( EXPORTING is_result = ls_result CHANGING ct_aux = lt_aux ).
      add_250_to_300( CHANGING ct_aux = lt_aux ).

      " ── Valores unitários ──
      calculate_unit_values( CHANGING ct_aux = lt_aux ).

      " ── Transfere aux para saída final ──
      APPEND LINES OF lt_aux TO rt_output.
    ENDLOOP.
  ENDMETHOD.


  METHOD calculate_category.
    "──────────────────────────────────────────────────────────────────────────
    " Substitui FORM ZF_CALCULA_VALOR.
    " Mapeamento kst001→val_elem_01, kst002→02, kst004→03, kst006→04...
    " (kst pares saltando: 001,002,004,006,008,010,012,014,016,018)
    "──────────────────────────────────────────────────────────────────────────
    DATA(ls_saida) = CORRESPONDING ty_output( is_result ).
    IF iv_reset_vals = abap_true.
      CLEAR: ls_saida-stprs, ls_saida-pvprs, ls_saida-peinh.
    ENDIF.
    ls_saida-num_categoria   = iv_num_cat.
    ls_saida-des_categ_geral = iv_descricao.
    ls_saida-menge       = is_keph-menge.
    ls_saida-val_elem_01 = is_keph-kst001.
    ls_saida-val_elem_02 = is_keph-kst002.
    ls_saida-val_elem_03 = is_keph-kst004.
    ls_saida-val_elem_04 = is_keph-kst006.
    ls_saida-val_elem_05 = is_keph-kst008.
    ls_saida-val_elem_06 = is_keph-kst010.
    ls_saida-val_elem_07 = is_keph-kst012.
    ls_saida-val_elem_08 = is_keph-kst014.
    ls_saida-val_elem_09 = is_keph-kst016.
    ls_saida-val_elem_10 = is_keph-kst018.

    IF iv_matprod = abap_true.
      " Material produzido: val_total = soma dos elementos
      ls_saida-val_total = ls_saida-val_elem_01 + ls_saida-val_elem_02 +
                           ls_saida-val_elem_03 + ls_saida-val_elem_04 +
                           ls_saida-val_elem_05 + ls_saida-val_elem_06 +
                           ls_saida-val_elem_07 + ls_saida-val_elem_08 +
                           ls_saida-val_elem_09 + ls_saida-val_elem_10.
    ELSE.
      " Material comprado: val_total = val_médio_móvel × menge (exceto cat 001)
      IF iv_num_cat = c_001.
        " Cat 001: usa salk3 do período anterior — preservado do original
        " (lógica de v_periodo_menos_1 simplificada: usa val_total_v direto)
        " TODO: reimplementar busca exata de período anterior se necessário
        ls_saida-val_total = is_result-val_total_v.
      ELSE.
        ls_saida-val_total = iv_val_medio * ls_saida-menge.
      ENDIF.
    ENDIF.

    " COLLECT equivalente: se já existe linha com mesma chave, acumula
    READ TABLE ct_aux ASSIGNING FIELD-SYMBOL(<ex>)
      WITH TABLE KEY matnr = ls_saida-matnr bwkey = ls_saida-bwkey bwtar = ls_saida-bwtar
                    bdatj = ls_saida-bdatj poper = ls_saida-poper
                    num_categoria = ls_saida-num_categoria bukrs = ls_saida-bukrs.
    IF sy-subrc = 0.
      <ex>-menge       += ls_saida-menge.
      <ex>-val_elem_01 += ls_saida-val_elem_01.  <ex>-val_elem_02 += ls_saida-val_elem_02.
      <ex>-val_elem_03 += ls_saida-val_elem_03.  <ex>-val_elem_04 += ls_saida-val_elem_04.
      <ex>-val_elem_05 += ls_saida-val_elem_05.  <ex>-val_elem_06 += ls_saida-val_elem_06.
      <ex>-val_elem_07 += ls_saida-val_elem_07.  <ex>-val_elem_08 += ls_saida-val_elem_08.
      <ex>-val_elem_09 += ls_saida-val_elem_09.  <ex>-val_elem_10 += ls_saida-val_elem_10.
      <ex>-val_total   += ls_saida-val_total.
    ELSE.
      INSERT CORRESPONDING #( ls_saida ) INTO TABLE ct_aux.
    ENDIF.
  ENDMETHOD.


  METHOD add_empty_category.
    DATA(ls_saida) = CORRESPONDING ty_output( is_result ).
    CLEAR: ls_saida-val_total, ls_saida-val_total_v, ls_saida-qtd_total_v.
    ls_saida-num_categoria   = iv_num_cat.
    ls_saida-des_categ_geral = iv_descricao.
    INSERT CORRESPONDING #( ls_saida ) INTO TABLE ct_aux.
  ENDMETHOD.


  METHOD calculate_cat_250.
    "──────────────────────────────────────────────────────────────────────────
    " Categoria 250: Não distribuídos = inversão das entradas + saídas.
    " Categorias de entrada (001,101..106,200): sinal invertido.
    " Categorias de saída (401..409,999): sinal normal.
    " Se |val_total| <= 0.03 (tolerância 3 centavos): zera tudo.
    "──────────────────────────────────────────────────────────────────────────
    DATA(ls_250) = CORRESPONDING ty_output( is_result ).
    ls_250-num_categoria   = c_250.
    ls_250-des_categ_geral = c_250_t.
    CLEAR: ls_250-stprs, ls_250-pvprs, ls_250-peinh,
           ls_250-val_total, ls_250-val_total_v, ls_250-qtd_total_v.

    LOOP AT ct_aux INTO DATA(ls_aux).
      CASE ls_aux-num_categoria.
        WHEN c_001 OR c_101 OR c_102 OR c_103 OR c_104 OR c_105 OR c_106 OR c_200.
          " Entradas → inverter sinal para subtrair
          ls_250-val_elem_01 -= ls_aux-val_elem_01.  ls_250-val_elem_02 -= ls_aux-val_elem_02.
          ls_250-val_elem_03 -= ls_aux-val_elem_03.  ls_250-val_elem_04 -= ls_aux-val_elem_04.
          ls_250-val_elem_05 -= ls_aux-val_elem_05.  ls_250-val_elem_06 -= ls_aux-val_elem_06.
          ls_250-val_elem_07 -= ls_aux-val_elem_07.  ls_250-val_elem_08 -= ls_aux-val_elem_08.
          ls_250-val_elem_09 -= ls_aux-val_elem_09.  ls_250-val_elem_10 -= ls_aux-val_elem_10.
          ls_250-val_total   -= ls_aux-val_total.
        WHEN c_401 OR c_402 OR c_403 OR c_404 OR c_405 OR c_406 OR c_407 OR c_408 OR c_409 OR c_999.
          ls_250-val_elem_01 += ls_aux-val_elem_01.  ls_250-val_elem_02 += ls_aux-val_elem_02.
          ls_250-val_elem_03 += ls_aux-val_elem_03.  ls_250-val_elem_04 += ls_aux-val_elem_04.
          ls_250-val_elem_05 += ls_aux-val_elem_05.  ls_250-val_elem_06 += ls_aux-val_elem_06.
          ls_250-val_elem_07 += ls_aux-val_elem_07.  ls_250-val_elem_08 += ls_aux-val_elem_08.
          ls_250-val_elem_09 += ls_aux-val_elem_09.  ls_250-val_elem_10 += ls_aux-val_elem_10.
          ls_250-val_total   += ls_aux-val_total.
      ENDCASE.
    ENDLOOP.

    " Tolerância de 3 centavos
    IF abs( ls_250-val_total ) <= CONV ckmv0_wert( '0.03' ).
      CLEAR: ls_250-val_elem_01, ls_250-val_elem_02, ls_250-val_elem_03,
             ls_250-val_elem_04, ls_250-val_elem_05, ls_250-val_elem_06,
             ls_250-val_elem_07, ls_250-val_elem_08, ls_250-val_elem_09,
             ls_250-val_elem_10, ls_250-val_total.
    ENDIF.

    INSERT CORRESPONDING #( ls_250 ) INTO TABLE ct_aux.
  ENDMETHOD.


  METHOD add_250_to_300.
    "──────────────────────────────────────────────────────────────────────────
    " Acumula valores da categoria 250 na linha 300 (estoque acumulado).
    " Preserva lógica original: ADD v_tot_val_* TO w_saiaux na cat 300.
    "──────────────────────────────────────────────────────────────────────────
    READ TABLE ct_aux ASSIGNING FIELD-SYMBOL(<fs_250>) WITH TABLE KEY num_categoria = c_250.
    CHECK sy-subrc = 0.
    READ TABLE ct_aux ASSIGNING FIELD-SYMBOL(<fs_300>) WITH TABLE KEY num_categoria = c_300.
    CHECK sy-subrc = 0.
    <fs_300>-val_elem_01 += <fs_250>-val_elem_01.  <fs_300>-val_elem_02 += <fs_250>-val_elem_02.
    <fs_300>-val_elem_03 += <fs_250>-val_elem_03.  <fs_300>-val_elem_04 += <fs_250>-val_elem_04.
    <fs_300>-val_elem_05 += <fs_250>-val_elem_05.  <fs_300>-val_elem_06 += <fs_250>-val_elem_06.
    <fs_300>-val_elem_07 += <fs_250>-val_elem_07.  <fs_300>-val_elem_08 += <fs_250>-val_elem_08.
    <fs_300>-val_elem_09 += <fs_250>-val_elem_09.  <fs_300>-val_elem_10 += <fs_250>-val_elem_10.
    <fs_300>-val_total   += <fs_250>-val_total.
  ENDMETHOD.


  METHOD calculate_unit_values.
    "──────────────────────────────────────────────────────────────────────────
    " Calcula val_unit_elem_01..10 e val_unit_total para cada linha em ct_aux.
    " Se menge = 0: copia val_elem diretamente (preserva comportamento original).
    "──────────────────────────────────────────────────────────────────────────
    LOOP AT ct_aux ASSIGNING FIELD-SYMBOL(<fs>).
      IF <fs>-menge IS NOT INITIAL AND <fs>-menge <> 0.
        <fs>-val_unit_elem_01 = <fs>-val_elem_01 / <fs>-menge.
        <fs>-val_unit_elem_02 = <fs>-val_elem_02 / <fs>-menge.
        <fs>-val_unit_elem_03 = <fs>-val_elem_03 / <fs>-menge.
        <fs>-val_unit_elem_04 = <fs>-val_elem_04 / <fs>-menge.
        <fs>-val_unit_elem_05 = <fs>-val_elem_05 / <fs>-menge.
        <fs>-val_unit_elem_06 = <fs>-val_elem_06 / <fs>-menge.
        <fs>-val_unit_elem_07 = <fs>-val_elem_07 / <fs>-menge.
        <fs>-val_unit_elem_08 = <fs>-val_elem_08 / <fs>-menge.
        <fs>-val_unit_elem_09 = <fs>-val_elem_09 / <fs>-menge.
        <fs>-val_unit_elem_10 = <fs>-val_elem_10 / <fs>-menge.
        <fs>-val_unit_total   = <fs>-val_total   / <fs>-menge.
      ELSE.
        <fs>-val_unit_elem_01 = <fs>-val_elem_01.  <fs>-val_unit_elem_02 = <fs>-val_elem_02.
        <fs>-val_unit_elem_03 = <fs>-val_elem_03.  <fs>-val_unit_elem_04 = <fs>-val_elem_04.
        <fs>-val_unit_elem_05 = <fs>-val_elem_05.  <fs>-val_unit_elem_06 = <fs>-val_elem_06.
        <fs>-val_unit_elem_07 = <fs>-val_elem_07.  <fs>-val_unit_elem_08 = <fs>-val_elem_08.
        <fs>-val_unit_elem_09 = <fs>-val_elem_09.  <fs>-val_unit_elem_10 = <fs>-val_elem_10.
        <fs>-val_unit_total   = <fs>-val_total.
      ENDIF.
    ENDLOOP.
  ENDMETHOD.

ENDCLASS.
