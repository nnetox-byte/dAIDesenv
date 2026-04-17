*---------------------------------------------------------------------*
* Classe: ZCL_SD_PERF_COMERCIAL_NOTAS
* Descrição: Motor de Cálculo de Performance Comercial (SD/FMS)
*---------------------------------------------------------------------*
CLASS zcl_sd_perf_comercial_notas DEFINITION
  PUBLIC
  FINAL
  CREATE PUBLIC.

  PUBLIC SECTION.
    TYPES: BEGIN OF ty_s_report_data.
             INCLUDE TYPE zsd_notas. " Mantendo a estrutura de saída comum
    TYPES:   color TYPE lvc_t_scol,
           END OF ty_s_report_data,
           ty_t_report_data TYPE STANDARD TABLE OF ty_s_report_data WITH EMPTY KEY.

    METHODS: 
      execute
        IMPORTING
          iv_bukrs TYPE vbrk-bukrs
          iv_werks TYPE werks_d
          iv_vkorg TYPE vbrk-vkorg
          iv_vtweg TYPE vbrk-vtweg
          iv_spart TYPE vbak-spart
          it_erdat TYPE rs_t_r_erdat
          it_kunag TYPE rs_t_r_kunag OPTIONAL.

  PRIVATE SECTION.
    TYPES: BEGIN OF ty_vbrk,
             vbeln TYPE vbrk-vbeln,
             fkart TYPE vbrk-fkart,
             knumv TYPE vbrk-knumv,
             bukrs TYPE vbrk-bukrs,
             netwr TYPE vbrk-netwr,
             erdat TYPE vbrk-erdat,
             kunrg TYPE vbrk-kunrg,
             vkorg TYPE vbrk-vkorg,
             vtweg TYPE vbrk-vtweg,
             kunag TYPE vbrk-kunag,
           END OF ty_vbrk.

    DATA: mt_report_data TYPE ty_t_report_data,
          mt_vbrk        TYPE STANDARD TABLE OF ty_vbrk,
          mt_nflin       TYPE STANDARD TABLE OF j_1bnflin,
          mt_nfdoc       TYPE STANDARD TABLE OF j_1bnfdoc,
          mt_marc        TYPE STANDARD TABLE OF marc,
          mt_mvke        TYPE STANDARD TABLE OF mvke,
          mt_fsh_mvke    TYPE STANDARD TABLE OF /fsh/mvke.

    METHODS:
      fetch_sales_data
        IMPORTING
          iv_bukrs TYPE vbrk-bukrs
          it_erdat TYPE rs_t_r_erdat,

      process_fashion_logic,
      
      calculate_reporting_values,
      
      calculate_margin_values,

      display_alv.

ENDCLASS.

CLASS zcl_sd_perf_comercial_notas IMPLEMENTATION.

  METHOD execute.
    " 1. Coleta de dados com Guardrails HANA (VBRK + J_1BNFLIN)
    fetch_sales_data( iv_bukrs = iv_bukrs it_erdat = it_erdat ).

    " 2. Processamento de Segmentação Fashion (Substituindo Legado AFS)
    process_fashion_logic( ).

    " 3. Cálculo de Resultados (Impostos, Royalties e Margem)
    calculate_reporting_values( ).
    
    " 4. Cálculo de Margem de Contribuição (Material Ledger / CKM3)
    calculate_margin_values( ).

    " 5. Saída Profissional
    display_alv( ).
  ENDMETHOD.

  METHOD fetch_sales_data.
    " Seleção de Cabeçalho (VBRK) - S/4HANA Optimized
    SELECT vbeln, fkart, knumv, bukrs, netwr, erdat, kunrg, vkorg, vtweg, kunag
      FROM vbrk
      WHERE bukrs = @iv_bukrs
        AND fkdat IN @it_erdat
        AND sfakn = @space
        AND fksto = @space
      INTO TABLE @mt_vbrk.

    IF mt_vbrk IS INITIAL.
      RETURN.
    ENDIF.

    " Seleção de Itens de NF (J_1BNFLIN) com Mapeamento FMS Ativo
    " MAPEAMENTO ATIVO: J_3ASIZE -> FSH_SGT_SCAT (Segmentation)
    SELECT docnum, itmnum, matnr, refkey, refitm, menge, meins, 
           sgt_scat AS j_3asize 
      FROM j_1bnflin
      FOR ALL ENTRIES IN @mt_vbrk
      WHERE refkey = @mt_vbrk-vbeln
        AND reftyp IN ('BE', 'BI', 'EC', 'IV', 'LI', 'MD') 
      INTO TABLE @mt_nflin.

    IF mt_nflin IS INITIAL.
      RETURN.
    ENDIF.

    " Populando tabela de saída inicial
    LOOP AT mt_nflin ASSIGNING FIELD-SYMBOL(<fs_lin>).
      APPEND INITIAL LINE TO mt_report_data ASSIGNING FIELD-SYMBOL(<fs_out>).
      MOVE-CORRESPONDING <fs_lin> TO <fs_out>.
      <fs_out>-j_3asize = <fs_lin>-j_3asize. " Mapeamento Fashion
    ENDLOOP.

    " Seleção de Cabeçalho de NF (J_1BNFDOC)
    SELECT *
      FROM j_1bnfdoc
      FOR ALL ENTRIES IN @mt_nflin
      WHERE docnum = @mt_nflin-docnum
      INTO TABLE @mt_nfdoc.

    " Dados de Mestre - S/4HANA Fashion Extensions (FMS)
    SELECT * FROM marc FOR ALL ENTRIES IN @mt_nflin WHERE matnr = @mt_nflin-matnr INTO TABLE @mt_marc.
    
    " MAPEAMENTO ATIVO: /AFS/MVKE (Legado) -> /FSH/MVKE (S/4HANA Modern)
    SELECT * FROM /fsh/mvke 
      FOR ALL ENTRIES IN @mt_nflin 
      WHERE matnr = @mt_nflin-matnr 
      INTO TABLE @mt_fsh_mvke.

  ENDMETHOD.

  METHOD process_fashion_logic.
    " Conversão Ativa de Dados Mestres de Moda
    LOOP AT mt_report_data ASSIGNING FIELD-SYMBOL(<fs_data>).
      
      " Lógica de Segmentação (SGT_SCAT)
      READ TABLE mt_nflin ASSIGNING FIELD-SYMBOL(<fs_lin>) 
        WITH KEY docnum = <fs_data>-docnum itmnum = <fs_data>-itmnum.
      IF sy-subrc = 0.
        <fs_data>-j_3asize = <fs_lin>-j_3asize. " Transferência de Segmento
      ENDIF.

      " Lógica de Status de Vendas Fashion (/FSH/MVKE)
      READ TABLE mt_fsh_mvke ASSIGNING FIELD-SYMBOL(<fs_fsh>)
        WITH KEY matnr = <fs_data>-matnr.
      IF sy-subrc = 0.
        <fs_data>-vmsta = <fs_fsh>-fsh_vmsta. " Substituindo o antigo /AFS/MVKE-VMSTA
      ENDIF.

    ENDLOOP.
  ENDMETHOD.

  METHOD calculate_reporting_values.
    " 1. Leitura de Condições via PRCD_ELEMENTS (HANA Optimized)
    SELECT knumv, kposn, kschl, kawrt, kbetr, kwert
      FROM prcd_elements
      FOR ALL ENTRIES IN @mt_vbrk
      WHERE knumv = @mt_vbrk-knumv
        AND kschl IN ('ZCOM', 'BXZF')
      INTO TABLE @DATA(lt_conditions).

    " 2. Loop de Processamento Centralizado
    LOOP AT mt_report_data ASSIGNING FIELD-SYMBOL(<fs_data>).
      
      " Cálculo de Impostos (Substituindo J_1B_NF_VALUE_DETERMINATION manual)
      SELECT SUM( taxval ) FROM j_1bnfstx 
        WHERE docnum = @<fs_data>-docnum 
          AND itmnum = @<fs_data>-itmnum 
          AND taxtyp IN ('IPI3', 'ICS3', 'ICM3')
        INTO @DATA(lv_total_tax).
      
      " Busca netwr da VBRK correspondente
      READ TABLE mt_vbrk WITH KEY vbeln = <fs_data>-refkey ASSIGNING FIELD-SYMBOL(<fs_vbrk>).
      IF sy-subrc = 0.
        <fs_data>-kawrt = <fs_vbrk>-netwr + lv_total_tax. 
      ENDIF.

      " Cálculo de Royalties Baseado em FMS
      READ TABLE lt_conditions WITH KEY knumv = <fs_vbrk>-knumv kposn = <fs_data>-itmnum kschl = 'BXZF' 
        ASSIGNING FIELD-SYMBOL(<fs_cond>).
      IF sy-subrc = 0.
        <fs_data>-kawrt_zfm = <fs_cond>-kwert.
      ENDIF.

    ENDLOOP.
  ENDMETHOD.

  METHOD calculate_margin_values.
    " Integração Material Ledger (CKM3) para S/4HANA
    SELECT h~matnr, h~bwtar, c~stprs, c~pvprs, c~peinh
      FROM ckmlhd AS h
      INNER JOIN ckmlcr AS c ON h~kalnr = c~kalnr
      FOR ALL ENTRIES IN @mt_report_data
      WHERE h~matnr = @mt_report_data-matnr
        AND h~bwtar = @mt_report_data-j_3asize " Matriz Fashion
        AND c~curtp = '10' " Moeda Empresa
      INTO TABLE @DATA(lt_costs).

    LOOP AT mt_report_data ASSIGNING FIELD-SYMBOL(<fs_data>).
      READ TABLE lt_costs WITH KEY matnr = <fs_data>-matnr bwtar = <fs_data>-j_3asize 
        ASSIGNING FIELD-SYMBOL(<fs_cost>).
      IF sy-subrc = 0 AND <fs_cost>-peinh > 0.
        " Cálculo de Custo Padrão
        <fs_data>-vlr_custo_padrao = ( <fs_cost>-stprs / <fs_cost>-peinh ) * <fs_data>-menge.
      ENDIF.
    ENDLOOP.
  ENDMETHOD.

  METHOD display_alv.
    " Chamada do SALV_TABLE em padrão OO modernizado
    TRY.
        cl_salv_table=>factory(
          IMPORTING
            r_salv_table = DATA(lo_salv)
          CHANGING
            t_table      = mt_report_data
        ).
        
        " Ativar funções padrão e zebra
        lo_salv->get_functions( )->set_all( ).
        lo_salv->get_display_settings( )->set_striped_pattern( abap_true ).
        
        lo_salv->display( ).
      CATCH cx_salv_msg.
        " Tratar erro de display
    ENDTRY.
  ENDMETHOD.

ENDCLASS.
