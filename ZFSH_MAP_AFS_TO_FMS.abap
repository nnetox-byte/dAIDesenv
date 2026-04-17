CLASS zfsh_map_afs_to_fsh DEFINITION
  PUBLIC
  FINAL
  CREATE PUBLIC.

  PUBLIC SECTION.
    TYPES: BEGIN OF ty_variant_result,
             matnr_variant TYPE matnr,
             action        TYPE string, " 'FOUND', 'CREATE_NEEDED'
           END OF ty_variant_result.

    "! Obtém o valor de uma característica de segmentação com tratamento de erro
    CLASS-METHODS get_sgt_char_safe
      IMPORTING
        iv_matnr   TYPE matnr
        iv_char    TYPE string
      RETURNING
        VALUE(rv) TYPE string.

    "! Localiza a variante SKU correspondente a uma posição de grade/cor do AFS
    CLASS-METHODS get_variant_for_grade
      IMPORTING
        iv_matnr_generic TYPE matnr
        iv_size_val      TYPE string
        iv_color_val     TYPE string
      RETURNING
        VALUE(rs_result) TYPE ty_variant_result.

    "! Processa em lote a migração de grades AFS para variantes FMS
    CLASS-METHODS migrate_grade_to_variants_batch
      IMPORTING
        it_mats_generic TYPE matnr_tty
      RETURNING
        VALUE(rt_log)  TYPE string_table.

  PRIVATE SECTION.
    "! Registra necessidade de criação de variante SKU
    CLASS-METHODS log_missing_variant
      IMPORTING
        iv_generic TYPE matnr
        iv_size    TYPE string
        iv_color   TYPE string.

ENDCLASS.

CLASS zfsh_map_afs_to_fsh IMPLEMENTATION.

  METHOD migrate_grade_to_variants_batch.
    " Lógica para iterar em materiais genéricos e localizar/mapear variantes
    LOOP AT it_mats_generic INTO DATA(lv_generic).
      " 1. Buscar todas as variações AFS (Simulado via Grade)
      " 2. Para cada combinação Size/Color, chamar get_variant_for_grade
      " 3. Se action = 'CREATE_NEEDED', chamar log_missing_variant
      
      APPEND |Processando material genérico: { lv_generic }| TO rt_log.
      
      " Exemplo de busca de variantes existentes p/ o log
      SELECT matnr FROM mara 
        APPENDING TABLE @DATA(lt_vars) 
        WHERE satnr = @lv_generic.
        
      APPEND |  Variantes encontradas: { lines( lt_vars ) }| TO rt_log.
      FREE lt_vars.
    ENDLOOP.
  ENDMETHOD.

  METHOD log_missing_variant.
    " Registro em tabela Z para posterior criação via BAPI/Cockpit
    " INSERT INTO z_mig_needed_variants ( generic, size_val, color_val ) ...
    " Para este esqueleto, logamos apenas para fins de trace
  ENDMETHOD.

  METHOD get_sgt_char_safe.
    rv = ''.
    TRY.
        " Uso da API Standard do Fashion
        rv = cl_fsh_sgt_helper=>get_sgt_char_val(
          EXPORTING
            iv_matnr = iv_matnr
            iv_char  = iv_char
        ).
      CATCH cx_fsh_sgt.
        " Fallback: Mantém vazio e evita dump
        rv = ''.
    ENDTRY.
  ENDMETHOD.

  METHOD detect_material_type.
    CLEAR: ev_is_generic, ev_is_variant, ev_satnr.

    SELECT SINGLE attyp, kzkfg, satnr
      FROM mara
      INTO @DATA(ls_mara)
      WHERE matnr = @iv_matnr.

    IF sy-subrc = 0.
      IF ls_mara-attyp = '01' AND ls_mara-kzkfg = 'X'.
        ev_is_generic = abap_true.
      ELSEIF ls_mara-attyp = '02'.
        ev_is_variant = abap_true.
        ev_satnr = ls_mara-satnr.
      ENDIF.
    ENDIF.
  ENDMETHOD.

  METHOD get_variant_for_grade.
    CLEAR rs_result.

    " 1. Verifica se já é uma variante
    detect_material_type(
      EXPORTING iv_matnr = iv_matnr_generic
      IMPORTING ev_is_variant = DATA(lv_is_var)
    ).

    IF lv_is_var = abap_true.
      rs_result-matnr_variant = iv_matnr_generic.
      rs_result-action = 'FOUND'.
      RETURN.
    ENDIF.

    " 2. Busca variante SKU por atributos de Cor e Tamanho (Padrão FMS)
    SELECT SINGLE matnr
      FROM mara
      INTO @rs_result-matnr_variant
      WHERE satnr = @iv_matnr_generic
        AND color = @iv_color_val
        AND size1 = @iv_size_val.

    IF sy-subrc = 0.
      rs_result-action = 'FOUND'.
    ELSE.
      " 3. Se não existe, sinaliza necessidade de criação (Payload para Cockpit/BAPI)
      rs_result-action = 'CREATE_NEEDED'.
    ENDIF.
  ENDMETHOD.

ENDCLASS.
