"! <p class="shorttext synchronized">Interface: Material Price Analysis</p>
INTERFACE zif_mm_mat_price_analysis PUBLIC.
  TYPES:
    tt_bukrs TYPE RANGE OF bukrs,
    tt_werks TYPE RANGE OF werks_d,
    tt_matnr TYPE RANGE OF matnr,
    tt_mtart TYPE RANGE OF mtart,
    tt_bwtar TYPE RANGE OF bwtar_d,
    tt_prctr TYPE RANGE OF prctr,
    tt_poper TYPE RANGE OF poper,
    tt_gjahr TYPE RANGE OF gjahr.

  TYPES:
    BEGIN OF ty_result,
      bukrs            TYPE bukrs,
      bwkey            TYPE bwkey,
      prctr            TYPE prctr,
      kostl            TYPE kostl_d,
      matnr            TYPE matnr,
      bwtar            TYPE bwtar_d,
      maktx            TYPE maktx,
      mtart            TYPE mtart,
      mtart_txt        TYPE t134t-mtbez,
      mlast            TYPE mlast,
      meins_mara       TYPE meins,
      meins_char       TYPE mseht,
      waers            TYPE waers,
      kaln1_mbew       TYPE kaln1,
      prodh            TYPE prodh_d,
      prodh2           TYPE prodh_d,    "TODO: pendente spec — hierarquia nível 2
      desprodh         TYPE vtext,
      desprodh2        TYPE vtext,      "TODO: pendente spec — hierarquia nível 2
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
      sgt_scat         TYPE sgt_scat,
      sgt_scat_t       TYPE fsh_sct_descr,
      dispo            TYPE dispo,
      dsnam            TYPE dsnam,
      bdatj            TYPE bdatj,
      poper            TYPE poper,
      vprsv            TYPE vprsv,
      stprs            TYPE stprs,
      pvprs            TYPE ckml_pvprs,
      peinh            TYPE peinh,
      val_total_v      TYPE salk3,
      status           TYPE ckml_status,
      qtd_total_v      TYPE lbkum,
      num_categoria    TYPE char3,      "TODO: pendente spec — lógica de categoria
      des_categ_geral  TYPE string,     "TODO: pendente spec — lógica de categoria
      menge            TYPE ckmv0_menge,"TODO: pendente spec — campo nunca preenchido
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
      val_total        TYPE ckmv0_wert,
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
    END OF ty_result.
  TYPES tt_result TYPE STANDARD TABLE OF ty_result WITH EMPTY KEY.

  METHODS execute_analysis
    RETURNING
      VALUE(rt_result) TYPE tt_result
    RAISING
      zcx_mm_analysis_error.
ENDINTERFACE.


"! <p class="shorttext synchronized">Exception: MM Analysis Error</p>
CLASS zcx_mm_analysis_error DEFINITION PUBLIC INHERITING FROM cx_static_check CREATE PUBLIC.
  PUBLIC SECTION.
    INTERFACES if_t100_message.
    CONSTANTS:
      BEGIN OF zcx_no_material_data,
        msgid TYPE symsgid     VALUE 'ZMM_ANALYSIS',
        msgno TYPE symsgno     VALUE '001',
        attr1 TYPE scx_attrname VALUE '',
        attr2 TYPE scx_attrname VALUE '',
        attr3 TYPE scx_attrname VALUE '',
        attr4 TYPE scx_attrname VALUE '',
      END OF zcx_no_material_data.
    METHODS constructor
      IMPORTING
        textid   LIKE if_t100_message=>t100key OPTIONAL
        previous LIKE previous                 OPTIONAL.
ENDCLASS.

CLASS zcx_mm_analysis_error IMPLEMENTATION.
  METHOD constructor.
    super->constructor( previous = previous ).
    if_t100_message~t100key = textid.
  ENDMETHOD.
ENDCLASS.


"! <p class="shorttext synchronized">Class: Material Price Analysis</p>
CLASS zcl_mm_material_price_analysis DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    INTERFACES zif_mm_mat_price_analysis.

    METHODS constructor
      IMPORTING
        it_bukrs TYPE zif_mm_mat_price_analysis=>tt_bukrs
        it_werks TYPE zif_mm_mat_price_analysis=>tt_werks
        it_matnr TYPE zif_mm_mat_price_analysis=>tt_matnr
        it_mtart TYPE zif_mm_mat_price_analysis=>tt_mtart
        it_bwtar TYPE zif_mm_mat_price_analysis=>tt_bwtar
        it_prctr TYPE zif_mm_mat_price_analysis=>tt_prctr
        it_poper TYPE zif_mm_mat_price_analysis=>tt_poper
        it_gjahr TYPE zif_mm_mat_price_analysis=>tt_gjahr.

  PRIVATE SECTION.
    TYPES:
      BEGIN OF ty_cost_comp,
        kalnr TYPE kalnr,
        poper TYPE poper,
        gjahr TYPE gjahr,
        elemt TYPE ckmlkeph-elemt,
        wert  TYPE ckmv0_wert,
      END OF ty_cost_comp.
    TYPES tt_cost_comp TYPE STANDARD TABLE OF ty_cost_comp WITH EMPTY KEY.

    DATA:
      mt_bukrs TYPE zif_mm_mat_price_analysis=>tt_bukrs,
      mt_werks TYPE zif_mm_mat_price_analysis=>tt_werks,
      mt_matnr TYPE zif_mm_mat_price_analysis=>tt_matnr,
      mt_mtart TYPE zif_mm_mat_price_analysis=>tt_mtart,
      mt_bwtar TYPE zif_mm_mat_price_analysis=>tt_bwtar,
      mt_prctr TYPE zif_mm_mat_price_analysis=>tt_prctr,
      mt_poper TYPE zif_mm_mat_price_analysis=>tt_poper,
      mt_gjahr TYPE zif_mm_mat_price_analysis=>tt_gjahr.

    "! Camada 1: Dados mestre — SELECT principal com JOINs
    METHODS get_master_data
      RETURNING
        VALUE(rt_result) TYPE zif_mm_mat_price_analysis=>tt_result
      RAISING
        zcx_mm_analysis_error.

    "! Camada 2: Dados transacionais — componentes de custo (CKML)
    METHODS get_transactional_data
      IMPORTING
        it_result        TYPE zif_mm_mat_price_analysis=>tt_result
      RETURNING
        VALUE(rt_comps)  TYPE tt_cost_comp.

    "! Camada 3: Combinação — pivot de componentes na estrutura de resultado
    METHODS combine_data
      IMPORTING
        it_comps         TYPE tt_cost_comp
      CHANGING
        ct_result        TYPE zif_mm_mat_price_analysis=>tt_result.
ENDCLASS.


CLASS zcl_mm_material_price_analysis IMPLEMENTATION.

  METHOD constructor.
    mt_bukrs = it_bukrs.
    mt_werks = it_werks.
    mt_matnr = it_matnr.
    mt_mtart = it_mtart.
    mt_bwtar = it_bwtar.
    mt_prctr = it_prctr.
    mt_poper = it_poper.
    mt_gjahr = it_gjahr.
  ENDMETHOD.


  METHOD zif_mm_mat_price_analysis~execute_analysis.
    rt_result = get_master_data( ).
    DATA(lt_comps) = get_transactional_data( it_result = rt_result ).
    combine_data( EXPORTING it_comps = lt_comps CHANGING ct_result = rt_result ).
  ENDMETHOD.


  METHOD get_master_data.
    "-----------------------------------------------------------------------
    " Camada 1 — SELECT com todos os JOINs de dados mestre e avaliação.
    " ATENÇÃO: JOIN com MVKE sem vkorg/vtweg pode retornar a primeira área
    " de vendas disponível. TODO: receber vkorg/vtweg como parâmetro do construtor.
    "-----------------------------------------------------------------------
    SELECT
      mbew~bukrs,
      mbew~bwkey,
      marc~prctr,
      marc~kostl,
      mbew~matnr,
      mbew~bwtar,
      makt~maktx,
      mara~mtart,
      t134t~mtbez         AS mtart_txt,
      mara~mlast,
      mara~meins          AS meins_mara,
      t006a~mseht         AS meins_char,
      t001~waers,
      mbew~kaln1          AS kaln1_mbew,
      mara~prodh,
      @space              AS prodh2,
      @space              AS desprodh,
      @space              AS desprodh2,
      mvke~mvgr1,
      tvm1t~bezei         AS desmvgr1,
      mvke~mvgr2,
      tvm2t~bezei         AS desmvgr2,
      mvke~mvgr3,
      tvm3t~bezei         AS desmvgr3,
      mvke~mvgr4,
      tvm4t~bezei         AS desmvgr4,
      mvke~mvgr5,
      tvm5t~bezei         AS desmvgr5,
      mara~sgt_scat,
      fsh_sct_t~description AS sgt_scat_t,
      marc~dispo,
      t024d~dsnam,
      ckmlcr~bdatj,
      ckmlcr~poper,
      mbew~vprsv,
      mbew~stprs,
      ckmlcr~pvprs,
      mbew~peinh,
      ckmlcr~salk3        AS val_total_v,
      ckmlcr~status,
      ckmlcr~lbkum        AS qtd_total_v,
      @space              AS num_categoria,
      @space              AS des_categ_geral,
      @( CONV ckmv0_menge( 0 ) ) AS menge
      FROM mbew
      INNER JOIN mara   ON mara~matnr  = mbew~matnr
      INNER JOIN makt   ON makt~matnr  = mara~matnr  AND makt~spras   = @sy-langu
      INNER JOIN marc   ON marc~matnr  = mbew~matnr  AND marc~werks   = mbew~bwkey
      INNER JOIN t001   ON t001~bukrs  = mbew~bukrs
      LEFT JOIN  t134t  ON t134t~mtart = mara~mtart  AND t134t~spras  = @sy-langu
      LEFT JOIN  t006a  ON t006a~msehi = mara~meins  AND t006a~spras  = @sy-langu
      LEFT JOIN  mvke   ON mvke~matnr  = mara~matnr  "TODO: adicionar AND mvke~vkorg / vtweg
      LEFT JOIN  tvm1t  ON tvm1t~mvgr1 = mvke~mvgr1  AND tvm1t~spras  = @sy-langu
      LEFT JOIN  tvm2t  ON tvm2t~mvgr2 = mvke~mvgr2  AND tvm2t~spras  = @sy-langu
      LEFT JOIN  tvm3t  ON tvm3t~mvgr3 = mvke~mvgr3  AND tvm3t~spras  = @sy-langu
      LEFT JOIN  tvm4t  ON tvm4t~mvgr4 = mvke~mvgr4  AND tvm4t~spras  = @sy-langu
      LEFT JOIN  tvm5t  ON tvm5t~mvgr5 = mvke~mvgr5  AND tvm5t~spras  = @sy-langu
      LEFT JOIN  fsh_sct_t ON fsh_sct_t~season_collection = mara~sgt_scat
                          AND fsh_sct_t~langu = @sy-langu
      LEFT JOIN  t024d  ON t024d~dispo  = marc~dispo  AND t024d~werks  = marc~werks
      LEFT JOIN  ckmlcr ON ckmlcr~kalnr = mbew~kaln1
                       AND ckmlcr~bdatj IN @mt_gjahr
                       AND ckmlcr~poper IN @mt_poper
      WHERE mbew~bukrs IN @mt_bukrs
        AND mbew~bwkey IN @mt_werks
        AND mbew~matnr IN @mt_matnr
        AND mbew~bwtar IN @mt_bwtar
        AND marc~prctr IN @mt_prctr
        AND mara~mtart IN @mt_mtart
      ORDER BY mbew~bukrs, mbew~matnr, mbew~bwkey, ckmlcr~bdatj, ckmlcr~poper
      INTO TABLE @rt_result.

    IF sy-subrc <> 0 OR rt_result IS INITIAL.
      RAISE EXCEPTION NEW zcx_mm_analysis_error(
        textid = zcx_mm_analysis_error=>zcx_no_material_data ).
    ENDIF.
  ENDMETHOD.


  METHOD get_transactional_data.
    "-----------------------------------------------------------------------
    " Camada 2 — Componentes de custo via CKMLPP + CKMLKEPH.
    " FOR ALL ENTRIES em it_result já filtrado — sem risco de tabela vazia.
    "-----------------------------------------------------------------------
    CHECK it_result IS NOT INITIAL.

    SELECT
      pp~kalnr,
      pp~poper,
      pp~gjahr,
      pp~elemt,
      pp~wertv AS wert
      FROM ckmlpp AS pp
      INNER JOIN ckmlkeph AS keph ON keph~kalnr = pp~kalnr
                                 AND keph~poper  = pp~poper
                                 AND keph~gjahr  = pp~gjahr
                                 AND keph~kaltp  = '01'   "Preço padrão
      FOR ALL ENTRIES IN @it_result
      WHERE pp~kalnr  = @it_result-kaln1_mbew
        AND pp~poper  = @it_result-poper
        AND pp~gjahr  = @it_result-bdatj
        AND pp~curtp  = '10'              "Moeda da empresa
      ORDER BY pp~kalnr, pp~poper, pp~gjahr, pp~elemt
      INTO TABLE @rt_comps.
  ENDMETHOD.


  METHOD combine_data.
    "-----------------------------------------------------------------------
    " Camada 3 — Pivot: mapeia até 10 componentes de custo nos campos
    " VAL_ELEM_01..10 e VAL_UNIT_ELEM_01..10 de cada linha de resultado.
    "-----------------------------------------------------------------------
    SORT it_comps BY kalnr poper gjahr elemt.

    LOOP AT ct_result ASSIGNING FIELD-SYMBOL(<fs_result>).
      DATA(lv_idx) = 1.

      LOOP AT it_comps ASSIGNING FIELD-SYMBOL(<fs_comp>)
            WHERE kalnr = <fs_result>-kaln1_mbew
              AND poper = <fs_result>-poper
              AND gjahr = <fs_result>-bdatj.

        IF lv_idx > 10.
          EXIT. "Mais de 10 componentes — relatório exibe apenas os primeiros 10
        ENDIF.

        DATA(lv_val_field)      = |VAL_ELEM_{ lv_idx WIDTH = 2 PAD = '0' }|.
        DATA(lv_val_unit_field) = |VAL_UNIT_ELEM_{ lv_idx WIDTH = 2 PAD = '0' }|.

        ASSIGN COMPONENT lv_val_field OF STRUCTURE <fs_result> TO FIELD-SYMBOL(<fs_val>).
        IF sy-subrc = 0.
          <fs_val> = <fs_comp>-wert.
          <fs_result>-val_total += <fs_comp>-wert.

          IF <fs_result>-qtd_total_v IS NOT INITIAL AND <fs_result>-qtd_total_v <> 0.
            ASSIGN COMPONENT lv_val_unit_field OF STRUCTURE <fs_result>
              TO FIELD-SYMBOL(<fs_val_unit>).
            IF sy-subrc = 0.
              <fs_val_unit> = ( <fs_comp>-wert / <fs_result>-qtd_total_v )
                              * <fs_result>-peinh.
            ENDIF.
          ENDIF.
        ENDIF.

        lv_idx += 1.
      ENDLOOP.

      IF <fs_result>-qtd_total_v IS NOT INITIAL AND <fs_result>-qtd_total_v <> 0.
        <fs_result>-val_unit_total = ( <fs_result>-val_total / <fs_result>-qtd_total_v )
                                     * <fs_result>-peinh.
      ENDIF.
    ENDLOOP.
  ENDMETHOD.

ENDCLASS.
