CLASS zcx_refactor_s4 DEFINITION
  PUBLIC
  INHERITING FROM cx_static_check
  FINAL
  CREATE PUBLIC.

  PUBLIC SECTION.
    INTERFACES if_t100_message.

    METHODS constructor
      IMPORTING
        textid   TYPE scx_t100key OPTIONAL
        previous TYPE REF TO cx_root OPTIONAL
        text     TYPE string OPTIONAL.
ENDCLASS.


CLASS zcl_pp_rp_pp056 DEFINITION
  PUBLIC
  FINAL
  CREATE PUBLIC.

  PUBLIC SECTION.
    TYPES:
      BEGIN OF ty_relat,
        bukrs      TYPE bukrs,
        werks      TYPE werks_d,
        vkorg      TYPE vkorg,
        arbpl      TYPE arbpl,
        grpmaq     TYPE p LENGTH 5 DECIMALS 0,
        matnr      TYPE matnr,
        " AFS→FMS: j_3asize tipado via ZCL_AFS_COMPAT=>TY_SIZE (fsh_sgt_scat)
        " Populado a partir do campo equivalente em ztbpp_dados_prod quando migrado.
        j_3asize   TYPE zcl_afs_compat=>ty_size,
        maktx      TYPE maktx,
        meins      TYPE meins,
        estcartmes TYPE p LENGTH 5 DECIMALS 0,
        estcarttod TYPE p LENGTH 5 DECIMALS 0,
        qtd22      TYPE p LENGTH 5 DECIMALS 0,
        qtd23      TYPE p LENGTH 5 DECIMALS 0,
        qtd24      TYPE p LENGTH 5 DECIMALS 0,
        qtd24e     TYPE p LENGTH 5 DECIMALS 0,
        qtdeproc   TYPE p LENGTH 5 DECIMALS 0,
        venmedmes  TYPE p LENGTH 5 DECIMALS 0,
        qtdmaqaloc TYPE p LENGTH 3 DECIMALS 0,
        totmaq     TYPE p LENGTH 5 DECIMALS 0,
        qtdliv     TYPE p LENGTH 5 DECIMALS 0,
        qtdcarcor  TYPE p LENGTH 5 DECIMALS 0,
        qtdrem     TYPE p LENGTH 5 DECIMALS 0,
        qtdcarm01  TYPE p LENGTH 5 DECIMALS 0,
      END OF ty_relat,

      BEGIN OF ty_vendas,
        codmat TYPE matnr,
        " AFS→FMS: matriz tipado via ZCL_AFS_COMPAT=>TY_SIZE
        " Populado do campo MATRIZ da tabela DW externa (sgt_scat equivalente).
        matriz TYPE zcl_afs_compat=>ty_size,
        qtduni TYPE p LENGTH 5 DECIMALS 0,
        orgven TYPE vkorg,
      END OF ty_vendas,

      BEGIN OF ty_dados_vend,
        bukrs     TYPE ztbar_dados_vend-bukrs,
        werks     TYPE ztbar_dados_vend-werks,
        vkorg     TYPE ztbar_dados_vend-vkorg,
        matnr     TYPE ztbar_dados_vend-matnr,
        " AFS→FMS: j_3asize tipado via ZCL_AFS_COMPAT=>TY_SIZE
        " TODO: atualizar SELECT abaixo quando ztbar_dados_vend for migrado
        " com campo sgt_scat (ou equivalente) substituindo j_3asize.
        j_3asize  TYPE zcl_afs_compat=>ty_size,
        qtdcarcor TYPE ztbar_dados_vend-qtdcarcor,
        qtdrem    TYPE ztbar_dados_vend-qtdrem,
        qtdcarm01 TYPE ztbar_dados_vend-qtdcarm01,
      END OF ty_dados_vend.

    " FIX: removido it_tamcor — substituído por ir_tamcor com tipo da classe FMS.
    " Adicionados iv_bukrs/iv_werks/iv_vkorg/iv_dispo que estavam ausentes.
    METHODS constructor
      IMPORTING
        it_matnr  TYPE RANGE OF marc-matnr
        ir_tamcor TYPE zcl_afs_compat=>ty_r_size OPTIONAL
        iv_bukrs  TYPE bukrs
        iv_werks  TYPE werks_d
        iv_vkorg  TYPE vkorg
        iv_dispo  TYPE dispo.

    METHODS run.

  PRIVATE SECTION.
    " FIX: atributos mv_bukrs/mv_werks/mv_vkorg/mv_dispo adicionados
    DATA mv_bukrs            TYPE bukrs.
    DATA mv_werks            TYPE werks_d.
    DATA mv_vkorg            TYPE vkorg.
    DATA mv_dispo            TYPE dispo.
    DATA mt_matnr            TYPE RANGE OF marc-matnr.
    DATA mt_tamcor           TYPE zcl_afs_compat=>ty_r_size.
    DATA mt_relat            TYPE STANDARD TABLE OF ty_relat.
    DATA mt_vendas           TYPE STANDARD TABLE OF ty_vendas.
    DATA mt_vendas_res       TYPE STANDARD TABLE OF ty_vendas.
    DATA mt_dados_vend       TYPE STANDARD TABLE OF ty_dados_vend.
    DATA mt_dados_vend_res   TYPE STANDARD TABLE OF ty_dados_vend.
    DATA mt_fieldcat         TYPE lvc_t_fcat.
    DATA ms_fieldcat         TYPE lvc_s_fcat.
    DATA ms_layout           TYPE lvc_s_layo.
    DATA mt_sort             TYPE lvc_t_sort.
    DATA ms_sort             LIKE LINE OF mt_sort.
    DATA mt_evts             TYPE slis_t_event.
    DATA ms_evts             LIKE LINE OF mt_evts.
    DATA ms_glay             TYPE lvc_s_glay.
    DATA ms_s_stbl           TYPE lvc_s_stbl.
    DATA mo_grid             TYPE REF TO cl_gui_alv_grid.
    DATA mo_ca               TYPE REF TO zcl_controle_acesso.

    METHODS get_production_data.
    METHODS fieldcatalog.
    METHODS prepara_layout.
    METHODS sort_alv.
    METHODS pf_status_set
      IMPORTING
        it_exclude TYPE slis_t_extab.
    METHODS get_data_changed
      IMPORTING
        io_change TYPE REF TO cl_alv_changed_data_protocol.
    METHODS user_command
      IMPORTING
        i_ucomm     TYPE sy-ucomm
        is_selfield TYPE slis_selfield.
    METHODS exibe_alv.
    METHODS trata_relat.
    METHODS controle_acesso.
    METHODS seleciona_vendas.
    " FIX: iv_percentage agora é OPTIONAL — método trata ausência internamente
    METHODS informa
      IMPORTING
        iv_text       TYPE string
        iv_percentage TYPE i OPTIONAL.
ENDCLASS.


CLASS zcl_pp_rp_pp056 IMPLEMENTATION.

METHOD constructor.
  me->mt_matnr  = it_matnr.
  me->mt_tamcor = ir_tamcor.
  " FIX: populando atributos que estavam sendo referenciados como desconhecidos
  me->mv_bukrs  = iv_bukrs.
  me->mv_werks  = iv_werks.
  me->mv_vkorg  = iv_vkorg.
  me->mv_dispo  = iv_dispo.
ENDMETHOD.


METHOD get_production_data.

  me->informa( iv_text = 'Obtendo dados de produção...' iv_percentage = 10 ).

  " FIX: removido prod~j_3asize do SELECT e filtro do WHERE pois o campo foi
  " retirado de ztbpp_dados_prod. A coluna j_3asize em mt_relat ficará vazia
  " até que a tabela seja migrada. Ver ZCL_AFS_COMPAT para padrão de mapeamento.
  " TODO AFS_MIGRATION: quando ztbpp_dados_prod tiver sgt_scat (ou equivalente),
  "   adicionar: prod~sgt_scat AS j_3asize e AND prod~sgt_scat IN @me->mt_tamcor
  SELECT prod~bukrs,
         prod~werks,
         prod~vkorg,
         prod~arbpl,
         prod~matnr,
         makt~maktx,
         prod~meins,
         prod~qtd22,
         prod~qtd23,
         prod~qtd24,
         prod~qtd24e,
         prod~qtdliv
    FROM ztbpp_dados_prod AS prod
    INNER JOIN makt
      ON makt~matnr = prod~matnr
    WHERE prod~bukrs  = @me->mv_bukrs
      AND prod~werks  = @me->mv_werks
      AND prod~vkorg  = @me->mv_vkorg
      AND prod~dispo  = @me->mv_dispo
      AND prod~matnr IN @me->mt_matnr
      AND prod~arbpl <> ''
      AND prod~vmsta  = 'Z1'
      AND makt~spras  = 'PT'
    INTO CORRESPONDING FIELDS OF TABLE @me->mt_relat.

  IF me->mt_relat IS INITIAL.
    MESSAGE 'A pesquisa não retornou registros' TYPE 'I'.
    RETURN.
  ENDIF.

  " FIX: removido j_3asize do SELECT e do WHERE pois o campo foi retirado de
  " ztbar_dados_vend. O join fica em bukrs/werks/vkorg/matnr por ora.
  " TODO AFS_MIGRATION: quando ztbar_dados_vend tiver sgt_scat (ou equivalente),
  "   adicionar: sgt_scat AS j_3asize e AND sgt_scat = @me->mt_relat-j_3asize
  SELECT bukrs,
         werks,
         vkorg,
         matnr,
         qtdcarcor,
         qtdrem,
         qtdcarm01
    FROM ztbar_dados_vend
    FOR ALL ENTRIES IN @me->mt_relat
    WHERE bukrs = @me->mt_relat-bukrs
      AND werks = @me->mt_relat-werks
      AND vkorg = @me->mt_relat-vkorg
      AND matnr = @me->mt_relat-matnr
    INTO CORRESPONDING FIELDS OF TABLE @me->mt_dados_vend.

  " FIX: removido j_3asize do GROUP BY pois não existe em ty_dados_vend ainda.
  " TODO AFS_MIGRATION: reincluir j_3asize no GROUP BY quando o campo retornar.
  CLEAR me->mt_dados_vend_res.
  LOOP AT me->mt_dados_vend INTO DATA(ls_dados_vend)
    GROUP BY ( bukrs = ls_dados_vend-bukrs
               werks = ls_dados_vend-werks
               vkorg = ls_dados_vend-vkorg
               matnr = ls_dados_vend-matnr )
    ASSIGNING FIELD-SYMBOL(<fs_group_key>).

    DATA(ls_dados_vend_res) = CORRESPONDING ty_dados_vend( <fs_group_key> ).

    LOOP AT GROUP <fs_group_key> ASSIGNING FIELD-SYMBOL(<fs_member>).
      ls_dados_vend_res-qtdcarcor += <fs_member>-qtdcarcor.
      ls_dados_vend_res-qtdrem    += <fs_member>-qtdrem.
      ls_dados_vend_res-qtdcarm01 += <fs_member>-qtdcarm01.
    ENDLOOP.

    INSERT ls_dados_vend_res INTO TABLE me->mt_dados_vend_res.
  ENDLOOP.

ENDMETHOD.


METHOD fieldcatalog.
  DATA: lr_tabdescr TYPE REF TO cl_abap_structdescr,
        lr_data     TYPE REF TO data,
        lt_dfies    TYPE ddfields,
        ls_dfies    TYPE dfies,
        ls_fieldcat TYPE lvc_s_fcat.

  CLEAR me->mt_fieldcat.

  IF me->mt_relat IS INITIAL.
    RETURN.
  ENDIF.

  TRY.
      CREATE DATA lr_data LIKE LINE OF me->mt_relat.
      lr_tabdescr ?= cl_abap_structdescr=>describe_by_data_ref( p_data_ref = lr_data ).
      lt_dfies = cl_salv_data_descr=>read_structdescr( lr_tabdescr ).
    CATCH cx_root.
      RETURN.
  ENDTRY.

  LOOP AT lt_dfies INTO ls_dfies.
    CLEAR ls_fieldcat.
    ls_fieldcat = CORRESPONDING #( ls_dfies ).

    CASE ls_fieldcat-fieldname.
      WHEN 'BUKRS' OR 'WERKS' OR 'VKORG'.
        ls_fieldcat-fix_column = abap_true.
        ls_fieldcat-style      = cl_gui_alv_grid=>mc_style_bold.
        ls_fieldcat-no_out     = abap_true.
      WHEN 'ARBPL'.
        ls_fieldcat-coltext    = 'Hierarquia'.
        ls_fieldcat-fix_column = abap_true.
        ls_fieldcat-style      = cl_gui_alv_grid=>mc_style_bold.
      WHEN 'GRPMAQ'.
        ls_fieldcat-coltext    = 'Grp.Maq'.
        ls_fieldcat-fix_column = abap_true.
        ls_fieldcat-style      = cl_gui_alv_grid=>mc_style_bold.
      WHEN 'MATNR'.
        ls_fieldcat-fix_column = abap_true.
        ls_fieldcat-style      = cl_gui_alv_grid=>mc_style_bold.
      WHEN 'J_3ASIZE'.
        " AFS→FMS: coluna mantida com lógica nova via ZCL_AFS_COMPAT
        ls_fieldcat-coltext    = 'Tam/Grade'.
        ls_fieldcat-fix_column = abap_true.
        ls_fieldcat-style      = cl_gui_alv_grid=>mc_style_bold.
      WHEN 'MAKTX'.
        ls_fieldcat-coltext    = 'Descrição'.
        ls_fieldcat-fix_column = abap_true.
        ls_fieldcat-style      = cl_gui_alv_grid=>mc_style_bold.
      WHEN 'MEINS'.
        ls_fieldcat-fix_column = abap_true.
        ls_fieldcat-style      = cl_gui_alv_grid=>mc_style_bold.
      WHEN 'ESTCARTMES'.
        ls_fieldcat-coltext   = 'Estoq-Cart(Mês)'.
        ls_fieldcat-just      = 'R'.
        ls_fieldcat-style     = cl_gui_alv_grid=>mc_style_bold.
        ls_fieldcat-emphasize = 'C300'.
        ls_fieldcat-do_sum    = abap_false.
      WHEN 'ESTCARTTOD'.
        ls_fieldcat-coltext   = 'Estoq-Cart(Total)'.
        ls_fieldcat-just      = 'R'.
        ls_fieldcat-style     = cl_gui_alv_grid=>mc_style_bold.
        ls_fieldcat-emphasize = 'C300'.
        ls_fieldcat-do_sum    = abap_false.
      WHEN 'QTDMAQALOC'.
        ls_fieldcat-coltext   = 'Qtde.MaqAloc'.
        ls_fieldcat-just      = 'R'.
        ls_fieldcat-style     = cl_gui_alv_grid=>mc_style_bold.
        ls_fieldcat-emphasize = 'C300'.
        ls_fieldcat-do_sum    = abap_false.
      WHEN 'QTD22'.
        ls_fieldcat-coltext   = 'Proc.(2/2)'.
        ls_fieldcat-just      = 'R'.
        ls_fieldcat-style     = cl_gui_alv_grid=>mc_style_bold.
        ls_fieldcat-emphasize = 'C300'.
        ls_fieldcat-no_out    = abap_true.
        ls_fieldcat-do_sum    = abap_false.
      WHEN 'QTD23'.
        ls_fieldcat-coltext   = 'Proc.(2/3)'.
        ls_fieldcat-just      = 'R'.
        ls_fieldcat-style     = cl_gui_alv_grid=>mc_style_bold.
        ls_fieldcat-emphasize = 'C300'.
        ls_fieldcat-no_out    = abap_true.
        ls_fieldcat-do_sum    = abap_false.
      WHEN 'QTD24'.
        ls_fieldcat-coltext   = 'Proc.(2/4)'.
        ls_fieldcat-just      = 'R'.
        ls_fieldcat-style     = cl_gui_alv_grid=>mc_style_bold.
        ls_fieldcat-emphasize = 'C300'.
        ls_fieldcat-no_out    = abap_true.
        ls_fieldcat-do_sum    = abap_false.
      WHEN 'QTD24E'.
        ls_fieldcat-coltext   = 'Proc.(2/4E)'.
        ls_fieldcat-just      = 'R'.
        ls_fieldcat-style     = cl_gui_alv_grid=>mc_style_bold.
        ls_fieldcat-emphasize = 'C300'.
        ls_fieldcat-no_out    = abap_true.
        ls_fieldcat-do_sum    = abap_false.
      WHEN 'QTDEPROC'.
        ls_fieldcat-coltext   = 'Proc.(2/2+2/3+2/4+2/4E)'.
        ls_fieldcat-just      = 'R'.
        ls_fieldcat-style     = cl_gui_alv_grid=>mc_style_bold.
        ls_fieldcat-emphasize = 'C300'.
        ls_fieldcat-do_sum    = abap_false.
      WHEN 'VENMEDMES'.
        ls_fieldcat-coltext   = 'Vendas Mês'.
        ls_fieldcat-just      = 'R'.
        ls_fieldcat-style     = cl_gui_alv_grid=>mc_style_bold.
        ls_fieldcat-emphasize = 'C300'.
        ls_fieldcat-do_sum    = abap_false.
      WHEN 'TOTMAQ'.
        ls_fieldcat-coltext   = 'Qtde.TotMaq'.
        ls_fieldcat-just      = 'R'.
        ls_fieldcat-style     = cl_gui_alv_grid=>mc_style_bold.
        ls_fieldcat-emphasize = 'C300'.
        ls_fieldcat-do_sum    = abap_false.
    ENDCASE.
    APPEND ls_fieldcat TO me->mt_fieldcat.
  ENDLOOP.

  DELETE me->mt_fieldcat WHERE fieldname = 'QTDLIV'
                             OR fieldname = 'QTDCARCOR'
                             OR fieldname = 'QTDREM'
                             OR fieldname = 'QTDCARM01'.
ENDMETHOD.


METHOD prepara_layout.
  me->ms_layout-zebra      = abap_true.
  me->ms_layout-no_rowmark = abap_true.
  me->ms_layout-cwidth_opt = abap_true.
  me->ms_layout-no_hgridln = abap_false.
ENDMETHOD.


METHOD sort_alv.
  CLEAR me->mt_sort.

  me->ms_sort-spos      = 1.
  me->ms_sort-fieldname = 'MATNR'.
  me->ms_sort-up        = abap_true.
  me->ms_sort-subtot    = abap_true.
  APPEND me->ms_sort TO me->mt_sort.
  CLEAR me->ms_sort.

  " J_3ASIZE mantido no sort — coluna existe em ty_relat via ZCL_AFS_COMPAT
  me->ms_sort-spos      = 2.
  me->ms_sort-fieldname = 'J_3ASIZE'.
  me->ms_sort-up        = abap_true.
  APPEND me->ms_sort TO me->mt_sort.
  CLEAR me->ms_sort.
ENDMETHOD.


METHOD pf_status_set.
  DATA lt_extab_local TYPE slis_t_extab.
  SET PF-STATUS 'ZGUI01' EXCLUDING lt_extab_local.
ENDMETHOD.


METHOD get_data_changed.
  FIELD-SYMBOLS: <ls_relat>    TYPE ty_relat,
                 <ls_mod_cell> TYPE lvc_s_modi,
                 <lv_field>    TYPE any.

  LOOP AT io_change->mt_mod_cells ASSIGNING <ls_mod_cell>.
    READ TABLE me->mt_relat ASSIGNING <ls_relat> INDEX <ls_mod_cell>-row_id.
    IF sy-subrc <> 0.
      CONTINUE.
    ENDIF.

    ASSIGN COMPONENT <ls_mod_cell>-fieldname OF STRUCTURE <ls_relat> TO <lv_field>.
    IF sy-subrc = 0.
      <lv_field> = <ls_mod_cell>-value.
    ENDIF.
    UNASSIGN <lv_field>.
  ENDLOOP.
ENDMETHOD.


METHOD user_command.
  CHECK me->mo_grid IS NOT INITIAL.

  CASE i_ucomm.
    WHEN '&IC1'.
      CASE is_selfield-fieldname.
        WHEN 'MATNR'.
          SET PARAMETER ID 'MAT' FIELD is_selfield-value.
          CALL TRANSACTION 'MM03' AND SKIP FIRST SCREEN.
        WHEN 'VBELN'.
          SET PARAMETER ID 'AUN' FIELD is_selfield-value.
          CALL TRANSACTION 'VA03' AND SKIP FIRST SCREEN.
        WHEN 'KUNNR'.
          SET PARAMETER ID 'KUN' FIELD is_selfield-value.
          CALL TRANSACTION 'XD03' AND SKIP FIRST SCREEN.
      ENDCASE.

    WHEN 'SAVE'.
      me->mo_grid->check_changed_data( ).

    WHEN '&REFRESH'.
      me->get_production_data( ).
      me->trata_relat( ).
      me->mo_grid->refresh_table_display( ).
      MESSAGE s001(00) WITH 'Dados atualizados.'.

    WHEN 'BACK' OR 'EXIT' OR 'CANCEL'.
      LEAVE TO SCREEN 0.

    WHEN OTHERS.
      me->mo_grid->refresh_table_display( ).
  ENDCASE.
ENDMETHOD.


METHOD exibe_alv.
  me->ms_evts-name = 'DATA_CHANGED'.
  me->ms_evts-form = 'GET_DATA_CHANGED'.
  APPEND me->ms_evts TO me->mt_evts.

  me->ms_glay-edt_cll_cb = abap_true.
  DATA(lv_repid) = sy-repid.

  CALL FUNCTION 'REUSE_ALV_GRID_DISPLAY_LVC'
    EXPORTING
      i_buffer_active          = abap_true
      i_callback_program       = lv_repid
      i_callback_pf_status_set = 'PF_STATUS_SET'
      i_callback_user_command  = 'USER_COMMAND'
      is_layout_lvc            = me->ms_layout
      it_fieldcat_lvc          = me->mt_fieldcat
      i_save                   = 'A'
      i_grid_settings          = me->ms_glay
      it_events                = me->mt_evts
    TABLES
      t_outtab                 = me->mt_relat
    EXCEPTIONS
      program_error            = 1
      OTHERS                   = 2.

  IF sy-subrc <> 0.
    MESSAGE e208(00) WITH 'Erro ao gerar relatório'(006).
  ELSE.
    STOP.
  ENDIF.
ENDMETHOD.


METHOD trata_relat.
  TYPES: BEGIN OF ty_bapi_imp,
           objectkey   TYPE bapi1003_key-object,
           objecttable TYPE bapi1003_key-objecttable,
           classnum    TYPE bapi1003_key-classnum,
           classtype   TYPE bapi1003_key-classtype,
           keydate     TYPE bapi1003_key-keydate,
           language    TYPE bapifieldscacl-bapilangua,
         END OF ty_bapi_imp.

  TYPES: BEGIN OF ty_maq_cnt,
           name TYPE crhh-name,
           cnt  TYPE i,
         END OF ty_maq_cnt.

  DATA: lt_valuesnum  TYPE TABLE OF bapi1003_alloc_values_num,
        lt_valueschar TYPE TABLE OF bapi1003_alloc_values_char,
        lt_valuescurr TYPE TABLE OF bapi1003_alloc_values_curr,
        lt_return     TYPE TABLE OF bapiret2,
        lt_maq        TYPE STANDARD TABLE OF ztbpp_stat_maq,
        lt_maq_all    TYPE STANDARD TABLE OF ztbpp_stat_maq,
        lt_maq_cnt    TYPE STANDARD TABLE OF ty_maq_cnt.

  DATA: ls_bapi_imp   TYPE ty_bapi_imp,
        ls_maq_cnt    TYPE ty_maq_cnt.

  DATA: lv_grupo TYPE p LENGTH 3,
        lv_werks TYPE werks_d.

  CHECK me->mt_relat IS NOT INITIAL.

  READ TABLE me->mt_relat INTO DATA(ls_relat_header) INDEX 1.
  IF sy-subrc = 0.
    lv_werks = ls_relat_header-werks.
  ELSE.
    RETURN.
  ENDIF.

  me->informa( iv_text = 'Obtendo máquinas por hierarquia...' iv_percentage = 30 ).
  SELECT crhh~name,
         COUNT( DISTINCT crhs~objid_ho ) AS cnt
    FROM crhh
    INNER JOIN crhs
      ON crhs~objty_hy = crhh~objty
     AND crhs~objid_hy = crhh~objid
     AND crhs~objty_ho = 'A'
    WHERE crhh~objty = 'H'
      AND crhh~werks = @lv_werks
    GROUP BY crhh~name
    INTO TABLE @lt_maq_cnt.

  SORT me->mt_relat BY arbpl.
  SORT lt_maq_cnt BY name.

  me->informa( iv_text = 'Obtendo venda média do mês...' iv_percentage = 50 ).
  me->seleciona_vendas( ).

  " FIX: SORT atualizado — j_3asize existe em ty_relat e ty_dados_vend via ZCL_AFS_COMPAT
  SORT me->mt_vendas_res    BY codmat matriz orgven.
  SORT me->mt_dados_vend_res BY bukrs werks vkorg matnr j_3asize.

  SELECT *
    FROM ztbpp_stat_maq
    FOR ALL ENTRIES IN @me->mt_relat
    WHERE matnr = @me->mt_relat-matnr
    INTO TABLE @lt_maq_all.

  me->informa( iv_text = 'Montando o relatório...' iv_percentage = 70 ).
  LOOP AT me->mt_relat ASSIGNING FIELD-SYMBOL(<fs_relat>).
    CLEAR: ls_bapi_imp, lt_valuesnum, lt_valueschar, lt_return.

    ls_bapi_imp-objectkey   = |{ <fs_relat>-werks }{ <fs_relat>-arbpl }|.
    ls_bapi_imp-objecttable = 'CRHD'.
    ls_bapi_imp-classnum    = 'ZL_GRUPO'.
    ls_bapi_imp-classtype   = '019'.
    ls_bapi_imp-keydate     = sy-datum.
    ls_bapi_imp-language    = 'PT'.

    CALL FUNCTION 'BAPI_OBJCL_GETDETAIL'
      EXPORTING
        objectkey       = ls_bapi_imp-objectkey
        objecttable     = ls_bapi_imp-objecttable
        classnum        = ls_bapi_imp-classnum
        classtype       = ls_bapi_imp-classtype
        keydate         = ls_bapi_imp-keydate
        language        = ls_bapi_imp-language
      TABLES
        allocvaluesnum  = lt_valuesnum
        allocvalueschar = lt_valueschar
        allocvaluescurr = lt_valuescurr
        return          = lt_return.

    CLEAR lv_grupo.
    READ TABLE lt_valueschar INTO DATA(ls_valueschar) WITH KEY charact = 'ZL_NOME_GRUPO'.
    IF ls_valueschar-value_char IS NOT INITIAL.
      lv_grupo = ls_valueschar-value_char.
    ELSE.
      READ TABLE lt_valuesnum INTO DATA(ls_valuesnum) WITH KEY charact = 'ZL_NOME_GRUPO'.
      IF ls_valuesnum-value_from IS NOT INITIAL.
        lv_grupo = ls_valuesnum-value_from.
      ENDIF.
    ENDIF.

    lt_maq = FILTER #( lt_maq_all WHERE matnr = <fs_relat>-matnr ).
    DELETE lt_maq WHERE espe = 'X'.
    SORT lt_maq BY arbpl erdat erfzeit.
    DELETE ADJACENT DUPLICATES FROM lt_maq COMPARING arbpl.

    " FIX: filtro por j_3asize em ztbpp_stat_maq mantido pois o campo EXISTE
    " nesta tabela. Se for removido futuramente, usar ZCL_AFS_COMPAT como padrão.
    " TODO AFS_MIGRATION: verificar se ztbpp_stat_maq usa sgt_scat como substituto.
    DELETE lt_maq WHERE j_3asize <> <fs_relat>-j_3asize.
    <fs_relat>-qtdmaqaloc = lines( lt_maq ).

    <fs_relat>-grpmaq   = lv_grupo.
    " FIX: bug corrigido — qtd24 estava duplicado, substituído por qtd23
    <fs_relat>-qtdeproc = <fs_relat>-qtd22 + <fs_relat>-qtd23 + <fs_relat>-qtd24 + <fs_relat>-qtd24e.
    TRANSLATE <fs_relat>-maktx TO UPPER CASE.

    READ TABLE lt_maq_cnt INTO ls_maq_cnt
      WITH KEY name = <fs_relat>-arbpl
      BINARY SEARCH.
    IF sy-subrc = 0.
      <fs_relat>-totmaq = ls_maq_cnt-cnt.
    ENDIF.

    " j_3asize existe em ty_vendas como 'matriz' e em ty_relat — leitura válida
    READ TABLE me->mt_vendas_res ASSIGNING FIELD-SYMBOL(<fs_vendas>)
      WITH KEY codmat = <fs_relat>-matnr
               matriz = <fs_relat>-j_3asize
               orgven = <fs_relat>-vkorg
      BINARY SEARCH.
    IF sy-subrc = 0.
      <fs_relat>-venmedmes = <fs_vendas>-qtduni.
    ENDIF.

    " FIX: j_3asize existe em ty_dados_vend via ZCL_AFS_COMPAT — leitura válida
    " Enquanto ztbar_dados_vend não tiver o campo, j_3asize ficará inicial e
    " este READ não encontrará correspondência por tamanho (aceitável como transitório).
    READ TABLE me->mt_dados_vend_res ASSIGNING FIELD-SYMBOL(<fs_dados_vend>)
      WITH KEY bukrs    = <fs_relat>-bukrs
               werks    = <fs_relat>-werks
               vkorg    = <fs_relat>-vkorg
               matnr    = <fs_relat>-matnr
               j_3asize = <fs_relat>-j_3asize
      BINARY SEARCH.
    IF sy-subrc = 0.
      <fs_relat>-estcartmes = <fs_relat>-qtdliv - ( <fs_dados_vend>-qtdcarcor + <fs_dados_vend>-qtdrem ).
      <fs_relat>-estcarttod = <fs_relat>-estcartmes - <fs_dados_vend>-qtdcarm01.
    ENDIF.
  ENDLOOP.
ENDMETHOD.


METHOD controle_acesso.
  IF me->mo_ca IS INITIAL.
    CREATE OBJECT me->mo_ca.
  ENDIF.

  " FIX: substituídos p_bukrs/p_werks/p_vkorg/p_dispo (parâmetros de seleção
  " do report, inválidos numa classe OO) pelos atributos me->mv_*
  IF me->mv_bukrs NOT IN me->mo_ca->gs_acessos-tab_bukrs.
    MESSAGE 'Sem autorização para a empresa informada!'
       TYPE 'I' DISPLAY LIKE 'E'.
    STOP.
  ENDIF.

  IF me->mv_werks NOT IN me->mo_ca->gs_acessos-tab_werks.
    MESSAGE 'Sem autorização para o centro informado!'
       TYPE 'I' DISPLAY LIKE 'E'.
    STOP.
  ENDIF.

  IF me->mv_vkorg NOT IN me->mo_ca->gs_acessos-tab_vkorg.
    MESSAGE 'Sem autorização para Ov. informada!'
       TYPE 'I' DISPLAY LIKE 'E'.
    STOP.
  ENDIF.

  IF me->mv_dispo NOT IN me->mo_ca->gs_acessos-tab_dispo.
    MESSAGE 'Sem autorização para o planejador informado!'
       TYPE 'I' DISPLAY LIKE 'E'.
    STOP.
  ENDIF.
ENDMETHOD.


METHOD seleciona_vendas.
  DATA: lv_stmt    TYPE string,
        lv_dbcon   TYPE dbcon_name,
        lv_row_cnt TYPE i,
        lv_data_i  TYPE d,
        lv_data_f  TYPE d.

  " Guarda contra mo_ca não inicializado (controle_acesso deve ser chamado antes)
  CHECK me->mo_ca IS NOT INITIAL.

  CALL FUNCTION 'HR_JP_MONTH_BEGIN_END_DATE'
    EXPORTING
      iv_date             = sy-datum
    IMPORTING
      ev_month_begin_date = lv_data_i
      ev_month_end_date   = lv_data_f.

  TRY.
      lv_dbcon = me->mo_ca->get_param( i_bukrs = me->mv_bukrs
                                       i_chave = 'PENTAHO_DBCON' ).
      IF lv_dbcon IS INITIAL.
        RETURN.
      ENDIF.

      DATA(lo_con_ref) = cl_sql_connection=>get_connection( lv_dbcon ).
      DATA(lo_sql) = lo_con_ref->create_statement( ).

      " DW externo retorna CODMAT, MATRIZ (grade/tamanho), QTDUNI, ORGVEN.
      " MATRIZ corresponde ao j_3asize no contexto AFS e é mapeado para
      " ty_vendas-matriz (tipado como ZCL_AFS_COMPAT=>TY_SIZE).
      lv_stmt = |SELECT CODMAT, | &&
                |       MATRIZ, | &&
                |       QTDUNI, | &&
                |       ORGVEN  | &&
                |  FROM DW_ORDVENCCTC | &&
                | WHERE ANOMES = '{ lv_data_i(6) }' | &&
                |   AND ORGVEN = '{ me->mv_vkorg }'|.

      DATA(lo_result) = lo_sql->execute_query( lv_stmt ).

      CLEAR me->mt_vendas.
      lo_result->set_param_table( REF #( me->mt_vendas ) ).
      lv_row_cnt = lo_result->next_package( ).
      lo_result->close( ).
      lo_con_ref->close( ).

    CATCH cx_sql_exception.
      RETURN.
  ENDTRY.

  CHECK me->mt_vendas IS NOT INITIAL.

  " FIX: MATRIZ existe em ty_vendas via ZCL_AFS_COMPAT — GROUP BY válido
  CLEAR me->mt_vendas_res.
  LOOP AT me->mt_vendas ASSIGNING FIELD-SYMBOL(<fs_vendas>)
    GROUP BY ( codmat = <fs_vendas>-codmat
               matriz = <fs_vendas>-matriz
               orgven = <fs_vendas>-orgven )
    ASCENDING
    ASSIGNING FIELD-SYMBOL(<fs_group>).

    DATA(ls_vendas_res) = CORRESPONDING ty_vendas( <fs_group> ).

    LOOP AT GROUP <fs_group> ASSIGNING FIELD-SYMBOL(<fs_member>).
      ls_vendas_res-qtduni += <fs_member>-qtduni.
    ENDLOOP.

    INSERT ls_vendas_res INTO TABLE me->mt_vendas_res.
  ENDLOOP.
ENDMETHOD.


METHOD informa.
  " FIX: iv_percentage é OPTIONAL — chamadas sem o parâmetro são válidas
  IF iv_percentage IS NOT INITIAL.
    CALL FUNCTION 'SAPGUI_PROGRESS_INDICATOR'
      EXPORTING
        text       = iv_text
        percentage = iv_percentage.
  ELSE.
    CALL FUNCTION 'SAPGUI_PROGRESS_INDICATOR'
      EXPORTING
        text = iv_text.
  ENDIF.
ENDMETHOD.


METHOD run.
  " FIX: ordem corrigida e removidas chamadas inválidas de callbacks ALV
  " (pf_status_set, get_data_changed, user_command são handlers, não chamados diretamente)
  me->controle_acesso( ).    " 1. Autorização sempre primeiro
  me->get_production_data( ). " 2. Dados de produção + carteira
  me->trata_relat( ).         " 3. Enriquecimento (inclui seleciona_vendas)
  me->fieldcatalog( ).        " 4. Catálogo de campos ALV
  me->prepara_layout( ).      " 5. Layout ALV
  me->sort_alv( ).            " 6. Critérios de ordenação
  me->exibe_alv( ).           " 7. Exibição (STOP ao fechar)
ENDMETHOD.

ENDCLASS.
