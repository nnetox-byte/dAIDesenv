REPORT zfi_concessao_franquias_s4.

*&---------------------------------------------------------------------*
*& Modernized for S/4HANA 2023                                         *
*&---------------------------------------------------------------------*

*---------------------------------------------------------------------*
* TYPES                                                               *
*---------------------------------------------------------------------*
TYPES:
  BEGIN OF ty_vbrk,
    fkart TYPE vbrk-fkart,
    vbtyp TYPE vbrk-vbtyp,
    fkdat TYPE vbrk-fkdat,
    kunrg TYPE vbrk-kunrg,
    vbeln TYPE vbrk-vbeln,
    bukrs TYPE vbrk-bukrs,
    gjahr TYPE gjahr,
  END OF ty_vbrk,

  BEGIN OF ty_kna1,
    kunnr TYPE kna1-kunnr,
    name1 TYPE kna1-name1,
    stcd1 TYPE kna1-stcd1,
  END OF ty_kna1,

  BEGIN OF ty_nflin_agg,
    refkey      TYPE j_1bnflin-refkey,
    valor_bruto TYPE vbrk-netwr,
    valor_liq   TYPE vbrk-netwr,
  END OF ty_nflin_agg,

  BEGIN OF ty_acdoca,
    kunnr TYPE acdoca-kunnr,
    belnr TYPE acdoca-belnr,
    buzei TYPE acdoca-buzei,
    dmbtr TYPE acdoca-hsl, " Assuming HSL is company code currency amount
    zfbdt TYPE acdoca-zfbdt,
    zterm TYPE acdoca-zterm,
    zbd1t TYPE acdoca-zbd1t,
    bukrs TYPE acdoca-rbukrs,
    gjahr TYPE acdoca-gjahr,
    xblnr TYPE acdoca-xblnr,
    vbeln TYPE acdoca-vbeln,
  END OF ty_acdoca,

  BEGIN OF ty_tax,
    refkey TYPE j_1bnflin-refkey,
    regio  TYPE j_1bnfdoc-regio,
    taxval TYPE j_1bnfstx-taxval,
  END OF ty_tax,

  BEGIN OF ty_final_output,
    bukrs       TYPE vbrk-bukrs,
    gjahr       TYPE vbrk-gjahr,
    kunrg       TYPE vbrk-kunrg,
    name1       TYPE kna1-name1,
    stcd1       TYPE kna1-stcd1,
    tipo        TYPE string,
    xblnr       TYPE acdoca-xblnr,
    belnr       TYPE acdoca-belnr,
    buzei       TYPE acdoca-buzei,
    dmbtr       TYPE acdoca-hsl,
    zfbdt       TYPE acdoca-zfbdt, " Fatura Date
    zterm       TYPE acdoca-zterm,
    zbd1t       TYPE acdoca-zbd1t,
    data_venc   TYPE dats,
    valor_bruto TYPE vbrk-netwr,
    valor_liq   TYPE vbrk-netwr,
    percentual  TYPE zfi_perc,
    perc_result TYPE vbrk-netwr,
    taxval      TYPE j_1bnfstx-taxval,
    regio       TYPE j_1bnfdoc-regio,
  END OF ty_final_output,

  BEGIN OF ty_vbrk_key,
    kunrg TYPE vbrk-kunrg,
    vbeln TYPE vbrk-vbeln,
    bukrs TYPE vbrk-bukrs,
    gjahr TYPE vbrk-gjahr,
  END OF ty_vbrk_key,

  BEGIN OF ty_kunnr,
    kunnr TYPE kna1-kunnr,
  END OF ty_kunnr,

  tt_vbrk_key TYPE STANDARD TABLE OF ty_vbrk_key WITH DEFAULT KEY,
  tt_kunnr TYPE STANDARD TABLE OF ty_kunnr WITH DEFAULT KEY,
  tt_kunrg_range TYPE RANGE OF vbrk-kunrg,
  tt_fkdat_range TYPE RANGE OF vbrk-fkdat,
  tt_vbtyp_range TYPE RANGE OF vbrk-vbtyp,
  tt_pltyp_range TYPE RANGE OF vbrk-pltyp.

*---------------------------------------------------------------------*
* SELECTION SCREEN                                                    *
*---------------------------------------------------------------------*
SELECTION-SCREEN BEGIN OF BLOCK b1 WITH FRAME TITLE TEXT-001.
  SELECTION-SCREEN SKIP.
  PARAMETERS:     p_bukrs TYPE vbrk-bukrs OBLIGATORY.
  SELECT-OPTIONS: s_kunrg FOR vbrk-kunrg.
  SELECT-OPTIONS: s_fkdat FOR vbrk-fkdat.
  PARAMETERS:     p_kdgrp TYPE vbrk-kdgrp OBLIGATORY DEFAULT '06'.
  PARAMETERS:     p_perc  TYPE zfi_perc DEFAULT 25.
  PARAMETERS:     p_dw    TYPE abap_bool AS CHECKBOX USER-COMMAND dwnl.
  SELECTION-SCREEN SKIP.
SELECTION-SCREEN END OF BLOCK b1.

*---------------------------------------------------------------------*
* CLASS: LCL_EXCEPTION                                                *
*---------------------------------------------------------------------*
CLASS lcl_exception DEFINITION INHERITING FROM cx_static_check.
ENDCLASS.

*---------------------------------------------------------------------*
* CLASS: LCL_REPORT_LOGIC                                             *
*---------------------------------------------------------------------*
CLASS lcl_report_logic DEFINITION FINAL.
  PUBLIC SECTION.
    METHODS constructor
      IMPORTING
        iv_bukrs       TYPE vbrk-bukrs
        it_kunrg_range TYPE tt_kunrg_range
        it_fkdat_range TYPE tt_fkdat_range
        iv_kdgrp       TYPE vbrk-kdgrp
        iv_perc        TYPE zfi_perc.

    METHODS run
      IMPORTING
        iv_is_dw_mode        TYPE abap_bool
      EXPORTING
        et_output_data       TYPE STANDARD TABLE
        ev_total_val_for_dw  TYPE vbrk-netwr
      RAISING
        lcl_exception.

  PRIVATE SECTION.
    CONSTANTS:
      BEGIN OF gc_config,
        vbtyp_m          TYPE vbrk-vbtyp VALUE 'M',
        vbtyp_n          TYPE vbrk-vbtyp VALUE 'N',
        vbtyp_o          TYPE vbrk-vbtyp VALUE 'O',
        vbtyp_p          TYPE vbrk-vbtyp VALUE 'P',
        pltyp_20         TYPE vbrk-pltyp VALUE '20',
        pltyp_47         TYPE vbrk-pltyp VALUE '47',
        pltyp_23         TYPE vbrk-pltyp VALUE '23',
        pltyp_24         TYPE vbrk-pltyp VALUE '24',
        pltyp_27         TYPE vbrk-pltyp VALUE '27',
        fkart_reb        TYPE vbrk-fkart VALUE 'REB',
        fkart_zreb       TYPE vbrk-fkart VALUE 'ZREB',
        text_invoice     TYPE string     VALUE 'Fatura',
        text_return      TYPE string     VALUE 'Devolução',
        nf_reftyp        TYPE j_1bnflin-reftyp VALUE 'BI',
        tax_type_ics3    TYPE j_1bnfstx-taxtyp VALUE 'ICS3',
        acdoca_koart_d   TYPE acdoca-koart     VALUE 'D', "Customer
        acdoca_rldnr_0l  TYPE acdoca-rldnr     VALUE '0L',"Leading Ledger
      END OF gc_config.

    DATA:
      mv_bukrs         TYPE vbrk-bukrs,
      mt_kunrg_range   TYPE tt_kunrg_range,
      mt_fkdat_range   TYPE tt_fkdat_range,
      mv_kdgrp         TYPE vbrk-kdgrp,
      mv_perc          TYPE zfi_perc,
      mo_access_ctrl   TYPE REF TO zcl_controle_acesso.

    METHODS select_data
      IMPORTING
        it_vbrk                TYPE STANDARD TABLE OF ty_vbrk
      EXPORTING
        et_kna1                TYPE HASHED TABLE OF ty_kna1 WITH UNIQUE KEY kunnr
        et_nflin_agg           TYPE HASHED TABLE OF ty_nflin_agg WITH UNIQUE KEY refkey
        et_acdoca              TYPE STANDARD TABLE OF ty_acdoca
        et_tax                 TYPE HASHED TABLE OF ty_tax WITH UNIQUE KEY refkey
        et_customer_exceptions TYPE HASHED TABLE OF zfi_cli_excecao WITH UNIQUE KEY kunnr
        et_customer_percent    TYPE HASHED TABLE OF zfi_cliente_perc WITH UNIQUE KEY kunnr
      RAISING
        lcl_exception.

    METHODS select_billing_docs
      EXPORTING
        et_vbrk  TYPE STANDARD TABLE OF ty_vbrk
        et_fkart TYPE HASHED TABLE OF vbrk-fkart WITH UNIQUE KEY table_line
      RAISING
        lcl_exception.

    METHODS process_data
      IMPORTING
        it_vbrk                TYPE STANDARD TABLE OF ty_vbrk
        it_kna1                TYPE HASHED TABLE OF ty_kna1 WITH UNIQUE KEY kunnr
        it_nflin_agg           TYPE HASHED TABLE OF ty_nflin_agg WITH UNIQUE KEY refkey
        it_acdoca              TYPE STANDARD TABLE OF ty_acdoca
        it_tax                 TYPE HASHED TABLE OF ty_tax WITH UNIQUE KEY refkey
        it_customer_exceptions TYPE HASHED TABLE OF zfi_cli_excecao WITH UNIQUE KEY kunnr
        it_customer_percent    TYPE HASHED TABLE OF zfi_cliente_perc WITH UNIQUE KEY kunnr
      EXPORTING
        et_final_output        TYPE STANDARD TABLE OF ty_final_output.

    METHODS show_progress
      IMPORTING
        iv_text TYPE any.
ENDCLASS.

*---------------------------------------------------------------------*
* CLASS: LCL_ALV_HANDLER                                              *
*---------------------------------------------------------------------*
CLASS lcl_alv_handler DEFINITION FINAL.
  PUBLIC SECTION.
    METHODS display
      IMPORTING
        it_data TYPE STANDARD TABLE.

  PRIVATE SECTION.
    DATA:
      mo_alv TYPE REF TO cl_salv_table.

    METHODS setup_display_settings.
    METHODS setup_columns.
    METHODS setup_functions.
    METHODS setup_events.
    METHODS on_double_click
      FOR EVENT double_click OF cl_salv_events_table
      IMPORTING
        row
        column.
ENDCLASS.

*---------------------------------------------------------------------*
* CLASS: LCL_REPORT_LOGIC IMPLEMENTATION                              *
*---------------------------------------------------------------------*
CLASS lcl_report_logic IMPLEMENTATION.
  METHOD constructor.
    mv_bukrs = iv_bukrs.
    mt_kunrg_range = it_kunrg_range.
    mt_fkdat_range = it_fkdat_range.
    mv_kdgrp = iv_kdgrp.
    mv_perc = iv_perc.
  ENDMETHOD.

  METHOD run.
    TRY.
        mo_access_ctrl = NEW #( ).
      CATCH cx_sy_create_object_error.
        RAISE EXCEPTION TYPE lcl_exception MESSAGE e000(zfi_msg) WITH 'Failed to create access control object ZCL_CONTROLE_ACESS0'.
    ENDTRY.

    IF mv_bukrs NOT IN mo_access_ctrl->gs_acessos-tab_bukrs.
      mo_access_ctrl->msg_acesso_negado( 'BUKRS' ).
      RETURN.
    ENDIF.

    select_billing_docs(
      EXPORTING
        et_vbrk  = DATA(lt_vbrk)
        et_fkart = DATA(lt_excluded_fkart) ).

    IF lt_vbrk IS INITIAL.
      RAISE EXCEPTION TYPE lcl_exception MESSAGE s001(00) WITH 'No billing documents found for the given criteria'.
    ENDIF.

    select_data(
      EXPORTING
        it_vbrk                = lt_vbrk
      IMPORTING
        et_kna1                = DATA(lt_kna1)
        et_nflin_agg           = DATA(lt_nflin_agg)
        et_acdoca              = DATA(lt_acdoca)
        et_tax                 = DATA(lt_tax)
        et_customer_exceptions = DATA(lt_customer_exceptions)
        et_customer_percent    = DATA(lt_customer_percent)
    ).

    process_data(
      EXPORTING
        it_vbrk                = lt_vbrk
        it_kna1                = lt_kna1
        it_nflin_agg           = lt_nflin_agg
        it_acdoca              = lt_acdoca
        it_tax                 = lt_tax
        it_customer_exceptions = lt_customer_exceptions
        it_customer_percent    = lt_customer_percent
      IMPORTING
        et_final_output        = DATA(lt_final_output)
    ).

    IF lt_final_output IS INITIAL.
      RAISE EXCEPTION TYPE lcl_exception MESSAGE s001(00) WITH 'No data could be processed for the final report'.
    ENDIF.

    IF iv_is_dw_mode = abap_true.
      DATA(ls_totals) = REDUCE ty_final_output( INIT s = VALUE ty_final_output( ) FOR <fs> IN lt_final_output
                                                NEXT s-dmbtr = s-dmbtr + <fs>-dmbtr
                                                     s-taxval = s-taxval + <fs>-taxval ).

      ev_total_val_for_dw = ( ( ls_totals-dmbtr - ls_totals-taxval ) * mv_perc ) / 100.
    ELSE.
      et_output_data = lt_final_output.
    ENDIF.

  ENDMETHOD.

  METHOD select_billing_docs.
    show_progress( 'Selecting excluded billing types...' ).
    SELECT fkart FROM zfi_tfat_excecao INTO TABLE @DATA(lt_fkart_excecao).
    IF sy-subrc = 0.
      et_fkart = VALUE #( FOR ls_excl IN lt_fkart_excecao ( ls_excl-fkart ) ).
    ENDIF.

    show_progress( 'Selecting billing documents...' ).

    DATA(lt_pltyp_range) = VALUE tt_pltyp_range(
      ( sign = 'I' option = 'EQ' low = gc_config-pltyp_20 )
      ( sign = 'I' option = 'EQ' low = gc_config-pltyp_47 )
      ( sign = 'I' option = 'EQ' low = gc_config-pltyp_23 )
      ( sign = 'I' option = 'EQ' low = gc_config-pltyp_24 )
      ( sign = 'I' option = 'EQ' low = gc_config-pltyp_27 ) ).

    DATA(lt_vbtyp_range) = VALUE tt_vbtyp_range(
      ( sign = 'I' option = 'EQ' low = gc_config-vbtyp_m )
      ( sign = 'I' option = 'EQ' low = gc_config-vbtyp_n )
      ( sign = 'I' option = 'EQ' low = gc_config-vbtyp_o )
      ( sign = 'I' option = 'EQ' low = gc_config-vbtyp_p ) ).

    SELECT vbeln, fkart, vbtyp, fkdat, kunrg, bukrs
      FROM vbrk
      WHERE bukrs = @mv_bukrs
        AND fkdat IN @mt_fkdat_range
        AND kunrg IN @mt_kunrg_range
        AND kdgrp = @mv_kdgrp
        AND vbtyp IN @lt_vbtyp_range
        AND pltyp IN @lt_pltyp_range
        AND fkart NOT IN @et_fkart
        AND EXISTS ( SELECT 1 FROM j_1bnflin WHERE reftyp = @gc_config-nf_reftyp AND refkey = vbrk~vbeln )
      INTO TABLE @DATA(lt_selected_vbrk).

    IF sy-subrc <> 0.
      RETURN.
    ENDIF.

    et_vbrk = VALUE #( FOR ls_vbrk IN lt_selected_vbrk ( CORRESPONDING #( ls_vbrk ) gjahr = ls_vbrk-fkdat(4) ) ).

  ENDMETHOD.

  METHOD select_data.
    DATA(lt_vbrk_keys) = VALUE tt_vbrk_key( FOR ls_vbrk IN it_vbrk ( vbeln = ls_vbrk-vbeln bukrs = ls_vbrk-bukrs gjahr = ls_vbrk-gjahr kunrg = ls_vbrk-kunrg ) ).
    SORT lt_vbrk_keys BY kunrg.
    DELETE ADJACENT DUPLICATES FROM lt_vbrk_keys COMPARING kunrg.
    DATA(lt_customers) = VALUE tt_kunnr( FOR ls_key IN lt_vbrk_keys ( kunnr = ls_key-kunrg ) ).

    show_progress( 'Selecting customer data...' ).
    SELECT kunnr, name1, stcd1
      FROM kna1
      FOR ALL ENTRIES IN @lt_customers
      WHERE kunnr = @lt_customers-kunnr
      INTO TABLE @DATA(lt_kna1).
    IF sy-subrc = 0.
      et_kna1 = CORRESPONDING #( lt_kna1 ).
    ENDIF.

    show_progress( 'Selecting exception and percentage tables...' ).
    SELECT * FROM zfi_cli_excecao FOR ALL ENTRIES IN @lt_customers WHERE kunnr = @lt_customers-kunnr INTO TABLE @DATA(lt_cli_excecao).
    IF sy-subrc = 0.
      et_customer_exceptions = CORRESPONDING #( lt_cli_excecao ).
    ENDIF.

    SELECT * FROM zfi_cliente_perc FOR ALL ENTRIES IN @lt_customers WHERE kunnr = @lt_customers-kunnr INTO TABLE @DATA(lt_cliente_perc).
    IF sy-subrc = 0.
      et_customer_percent = CORRESPONDING #( lt_cliente_perc ).
    ENDIF.

    show_progress( 'Selecting Nota Fiscal items...' ).
    SELECT refkey, netwr, netfre, netdis
      FROM j_1bnflin
      FOR ALL ENTRIES IN @it_vbrk
      WHERE reftyp = @gc_config-nf_reftyp
        AND refkey = @it_vbrk-vbeln
      INTO TABLE @DATA(lt_nflin).

    IF sy-subrc = 0.
      et_nflin_agg = VALUE #( FOR ls_nflin IN lt_nflin
                               GROUP BY ls_nflin-refkey
                               ( refkey      = ls_nflin-refkey
                                 valor_bruto = REDUCE vbrk-netwr( INIT x = 0 FOR <group_mem> IN GROUP ls_nflin NEXT x = x + <group_mem>-netwr + <group_mem>-netdis + <group_mem>-netfre )
                                 valor_liq   = REDUCE vbrk-netwr( INIT y = 0 FOR <group_mem> IN GROUP ls_nflin NEXT y = y + <group_mem>-netwr + <group_mem>-netdis + <group_mem>-netfre ) ) ).
    ENDIF.

    show_progress( 'Selecting accounting documents from ACDOCA...' ).
    SELECT rbukrs, gjahr, kunnr, belnr, buzei, hsl, zfbdt, zterm, zbd1t, xblnr, vbeln
      FROM acdoca
      FOR ALL ENTRIES IN @lt_vbrk_keys
      WHERE rldnr = @gc_config-acdoca_rldnr_0l
        AND rbukrs = @lt_vbrk_keys-bukrs
        AND gjahr = @lt_vbrk_keys-gjahr
        AND kunnr = @lt_vbrk_keys-kunrg
        AND belnr = @lt_vbrk_keys-vbeln
        AND koart = @gc_config-acdoca_koart_d
      INTO TABLE @DATA(lt_acdoca_data).

    IF sy-subrc = 0.
      et_acdoca = CORRESPONDING #( lt_acdoca_data MAPPING dmbtr = hsl ).
    ENDIF.

    show_progress( 'Selecting tax information...' ).
    SELECT lin~refkey, doc~regio, stx~taxval
      FROM j_1bnflin AS lin
      INNER JOIN j_1bnfdoc AS doc ON doc~docnum = lin~docnum
      INNER JOIN j_1bnfstx AS stx ON stx~docnum = lin~docnum AND stx~itmnum = lin~itmnum
      FOR ALL ENTRIES IN @it_vbrk
      WHERE lin~reftyp = @gc_config-nf_reftyp
        AND lin~refkey = @it_vbrk-vbeln
        AND stx~taxtyp = @gc_config-tax_type_ics3
      INTO TABLE @DATA(lt_tax_items).

    IF sy-subrc = 0.
      et_tax = VALUE #( FOR ls_tax IN lt_tax_items
                         GROUP BY ls_tax-refkey
                         ( refkey = ls_tax-refkey
                           regio  = ls_tax-regio
                           taxval = REDUCE j_1bnfstx-taxval( INIT x = 0 FOR <group_mem> IN GROUP ls_tax NEXT x = x + <group_mem>-taxval ) ) ).
    ENDIF.
  ENDMETHOD.

  METHOD process_data.
    show_progress( 'Processing all collected data...' ).

    LOOP AT it_acdoca ASSIGNING FIELD-SYMBOL(<fs_acdoca>).
      DATA(lv_vbeln) = COND #( WHEN <fs_acdoca>-vbeln IS NOT INITIAL AND <fs_acdoca>-belnr <> <fs_acdoca>-vbeln
                               THEN <fs_acdoca>-vbeln
                               ELSE <fs_acdoca>-belnr ).

      DATA(ls_vbrk) = VALUE #( it_vbrk[ vbeln = lv_vbeln ] OPTIONAL ).
      IF ls_vbrk IS INITIAL.
        CONTINUE.
      ENDIF.

      IF line_exists( it_customer_exceptions[ kunnr = <fs_acdoca>-kunnr ] ).
        CONTINUE.
      ENDIF.

      DATA(ls_kna1) = VALUE #( it_kna1[ kunnr = <fs_acdoca>-kunnr ] OPTIONAL ).
      DATA(ls_nflin) = VALUE #( it_nflin_agg[ refkey = ls_vbrk-vbeln ] OPTIONAL ).
      DATA(ls_tax) = VALUE #( it_tax[ refkey = ls_vbrk-vbeln ] OPTIONAL ).

      DATA(lv_percent) = mv_perc.
      TRY.
          lv_percent = it_customer_percent[ kunnr = ls_kna1-kunnr ]-percentual.
        CATCH cx_sy_itab_line_not_found.
          " Use default percentage
      ENDTRY.

      DATA(ls_output) = VALUE ty_final_output(
        bukrs      = <fs_acdoca>-bukrs
        gjahr      = <fs_acdoca>-gjahr
        kunrg      = <fs_acdoca>-kunnr
        name1      = ls_kna1-name1
        stcd1      = ls_kna1-stcd1
        xblnr      = <fs_acdoca>-xblnr
        belnr      = <fs_acdoca>-belnr
        buzei      = <fs_acdoca>-buzei
        dmbtr      = <fs_acdoca>-dmbtr
        zfbdt      = ls_vbrk-fkdat
        zterm      = <fs_acdoca>-zterm
        zbd1t      = <fs_acdoca>-zbd1t
        data_venc  = <fs_acdoca>-zfbdt + <fs_acdoca>-zbd1t
        valor_bruto = ls_nflin-valor_bruto + ls_tax-taxval
        valor_liq  = ls_nflin-valor_liq
        percentual = lv_percent
        taxval     = ls_tax-taxval
        regio      = ls_tax-regio
      ).

      ls_output-perc_result = ( ls_output-valor_liq * ls_output-percentual ) / 100.

      DATA lv_sign TYPE i VALUE 1.

      CASE ls_vbrk-vbtyp.
        WHEN gc_config-vbtyp_m OR gc_config-vbtyp_o.
          IF ls_vbrk-fkart = gc_config-fkart_reb OR ls_vbrk-fkart = gc_config-fkart_zreb.
            ls_output-tipo = gc_config-text_return.
            lv_sign = -1.
          ELSE.
            ls_output-tipo = gc_config-text_invoice.
          ENDIF.

        WHEN gc_config-vbtyp_n OR gc_config-vbtyp_p.
          ls_output-tipo = gc_config-text_return.
          lv_sign = -1.

      ENDCASE.

      IF lv_sign = -1.
        ls_output-dmbtr       = ABS( ls_output-dmbtr ) * -1.
        ls_output-valor_liq   = ABS( ls_output-valor_liq ) * -1.
        ls_output-valor_bruto = ABS( ls_output-valor_bruto ) * -1.
        ls_output-perc_result = ABS( ls_output-perc_result ) * -1.
      ENDIF.

      APPEND ls_output TO et_final_output.

    ENDLOOP.

  ENDMETHOD.

  METHOD show_progress.
    IF sy-batch IS INITIAL.
      cl_progress_indicator=>progress_indicate(
        i_text               = CONV string( iv_text )
        i_processed          = 1
        i_total              = 10
        i_output_immediately = abap_true ).
    ENDIF.
  ENDMETHOD.

ENDCLASS.

*---------------------------------------------------------------------*
* CLASS: LCL_ALV_HANDLER IMPLEMENTATION                               *
*---------------------------------------------------------------------*
CLASS lcl_alv_handler IMPLEMENTATION.
  METHOD display.
    IF it_data IS INITIAL.
      RETURN.
    ENDIF.

    TRY.
        cl_salv_table=>factory(
          IMPORTING
            r_salv_table = mo_alv
          CHANGING
            t_table      = it_data ).

        setup_display_settings( ).
        setup_columns( ).
        setup_functions( ).
        setup_events( ).

        mo_alv->display( ).

      CATCH cx_salv_msg INTO DATA(lx_salv).
        MESSAGE lx_salv->get_text( ) TYPE 'E'.
    ENDTRY.

  ENDMETHOD.

  METHOD setup_display_settings.
    DATA(lo_display) = mo_alv->get_display_settings( ).
    lo_display->set_striped_pattern( abap_true ).
    lo_display->set_list_header( 'Franchise Concession Report (80 x 20)' ).

    DATA(lo_aggregations) = mo_alv->get_aggregations( ).
    lo_aggregations->add_aggregation( columnname = 'DMBTR'       ).
    lo_aggregations->add_aggregation( columnname = 'VALOR_BRUTO' ).
    lo_aggregations->add_aggregation( columnname = 'VALOR_LIQ'   ).
    lo_aggregations->add_aggregation( columnname = 'PERC_RESULT' ).
    lo_aggregations->add_aggregation( columnname = 'TAXVAL'      ).

    DATA(lo_sorts) = mo_alv->get_sorts( ).
    lo_sorts->add_sort( columnname = 'KUNRG' subtot = abap_true ).
  ENDMETHOD.

  METHOD setup_columns.
    DATA(lo_cols) = mo_alv->get_columns( ).
    lo_cols->set_optimize( abap_true ).

    TRY.
        lo_cols->get_column( 'KUNRG'       )->set_long_text( 'Payer' ).
        lo_cols->get_column( 'NAME1'       )->set_long_text( 'Name' ).
        lo_cols->get_column( 'STCD1'       )->set_long_text( 'Tax Number 1' ).
        lo_cols->get_column( 'TIPO'        )->set_long_text( 'Type' ).
        lo_cols->get_column( 'XBLNR'       )->set_long_text( 'Reference' ).
        lo_cols->get_column( 'BELNR'       )->set_long_text( 'Document No.' ).
        lo_cols->get_column( 'BELNR'       )->set_technical( abap_false ).
        lo_cols->get_column( 'BELNR'       )->set_cell_type( if_salv_c_cell_type=>hotspot ).
        lo_cols->get_column( 'BUZEI'       )->set_long_text( 'Line Item' ).
        lo_cols->get_column( 'DMBTR'       )->set_long_text( 'Amount in L.Crcy' ).
        lo_cols->get_column( 'ZFBDT'       )->set_long_text( 'Billing Date' ).
        lo_cols->get_column( 'ZTERM'       )->set_long_text( 'Terms of Payment' ).
        lo_cols->get_column( 'ZBD1T'       )->set_long_text( 'Cash discount days 1' ).
        lo_cols->get_column( 'DATA_VENC'   )->set_long_text( 'Due Date' ).
        lo_cols->get_column( 'VALOR_BRUTO' )->set_long_text( 'Gross Value' ).
        lo_cols->get_column( 'VALOR_LIQ'   )->set_long_text( 'Net Value' ).
        lo_cols->get_column( 'PERCENTUAL'  )->set_long_text( 'Percentage' ).
        lo_cols->get_column( 'PERC_RESULT' )->set_long_text( 'Calculated Value' ).
        lo_cols->get_column( 'TAXVAL'      )->set_long_text( 'Tax Value' ).
        lo_cols->get_column( 'REGIO'       )->set_long_text( 'Region' ).

        lo_cols->get_column( 'BUKRS' )->set_visible( abap_false ).
        lo_cols->get_column( 'GJAHR' )->set_visible( abap_false ).
      CATCH cx_salv_not_found.
        " Column not found, ignore in this context
    ENDTRY.
  ENDMETHOD.

  METHOD setup_functions.
    mo_alv->get_functions( )->set_all( abap_true ).
  ENDMETHOD.

  METHOD setup_events.
    DATA(lo_events) = mo_alv->get_event( ).
    SET HANDLER on_double_click FOR lo_events.
  ENDMETHOD.

  METHOD on_double_click.
    IF column = 'BELNR'.
      DATA(lt_data) = mo_alv->get_t_table( ).
      TRY.
          DATA(ls_clicked_row) = CAST ty_final_output( lt_data[ row ] ).
          SET PARAMETER ID 'BLN' FIELD ls_clicked_row-belnr.
          SET PARAMETER ID 'BUK' FIELD ls_clicked_row-bukrs.
          SET PARAMETER ID 'GJR' FIELD ls_clicked_row-gjahr.
          CALL TRANSACTION 'FB03' AND SKIP FIRST SCREEN.
        CATCH cx_sy_itab_line_not_found cx_sy_move_cast_error.
          " Should not happen if event is triggered correctly
      ENDTRY.
    ENDIF.
  ENDMETHOD.
ENDCLASS.

*---------------------------------------------------------------------*
* AT SELECTION-SCREEN                                                 *
*---------------------------------------------------------------------*
AT SELECTION-SCREEN.
  IF s_fkdat[] IS INITIAL.
    MESSAGE e208(00) WITH 'Please provide the billing date range.'.
    RETURN.
  ENDIF.

*---------------------------------------------------------------------*
* START-OF-SELECTION                                                  *
*---------------------------------------------------------------------*
START-OF-SELECTION.
  TRY.
      DATA(lo_logic) = NEW lcl_report_logic(
        iv_bukrs       = p_bukrs
        it_kunrg_range = s_kunrg[]
        it_fkdat_range = s_fkdat[]
        iv_kdgrp       = p_kdgrp
        iv_perc        = p_perc
      ).

      lo_logic->run(
        EXPORTING
          iv_is_dw_mode       = p_dw
        IMPORTING
          et_output_data      = DATA(lt_final_data)
          ev_total_val_for_dw = DATA(lv_total_dw)
       ).

      IF p_dw = abap_true.
        EXPORT lv_total_dw FROM lv_total_dw TO MEMORY ID 'Z_DW_8020'.
        MESSAGE |Data exported to memory ID 'Z_DW_8020'. Value: { lv_total_dw }| TYPE 'S'.
      ELSEIF lt_final_data IS NOT INITIAL.
        DATA(lo_alv) = NEW lcl_alv_handler( ).
        lo_alv->display( lt_final_data ).
      ENDIF.

    CATCH lcl_exception INTO DATA(lo_exc).
      MESSAGE lo_exc->get_text( ) TYPE 'I'.
  ENDTRY.