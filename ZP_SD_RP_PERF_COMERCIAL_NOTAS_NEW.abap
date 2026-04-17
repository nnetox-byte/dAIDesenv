*---------------------------------------------------------------------*
* Programa   : ZP_SD_RP_PERF_COMERCIAL_NOTAS_NEW
* Descrição  : Relatório de Performance Comercial (S/4HANA Modernizado)
*---------------------------------------------------------------------*
REPORT zp_sd_rp_perf_comercial_notas_new.

TABLES: vbrk, mara, vbkd.

*---------------------------------------------------------------------*
* Tela de Seleção - Preservando UX do Usuário
*---------------------------------------------------------------------*
SELECTION-SCREEN BEGIN OF BLOCK b1 WITH FRAME TITLE TEXT-001.
  PARAMETERS: p_bukrs TYPE t001-bukrs OBLIGATORY DEFAULT '1000',
              p_werks TYPE werks_d    OBLIGATORY DEFAULT '1010',
              p_vkorg TYPE vbak-vkorg OBLIGATORY DEFAULT '1000',
              p_vtweg TYPE vbak-vtweg OBLIGATORY DEFAULT '10',
              p_spart TYPE vbak-spart OBLIGATORY DEFAULT '00'.

  SELECT-OPTIONS: s_erdat FOR vbrk-erdat OBLIGATORY, " Data Faturamento
                  s_kunag FOR vbrk-kunag,            " Emissor da Ordem
                  s_matnr FOR mara-matnr.            " Material
SELECTION-SCREEN END OF BLOCK b1.

*---------------------------------------------------------------------*
* Processamento
*---------------------------------------------------------------------*
START-OF-SELECTION.

  DATA(lo_engine) = NEW zcl_sd_perf_comercial_notas( ).

  lo_engine->execute(
    iv_bukrs = p_bukrs
    iv_werks = p_werks
    iv_vkorg = p_vkorg
    iv_vtweg = p_vtweg
    iv_spart = p_spart
    it_erdat = s_erdat[]
    it_kunag = s_kunag[]
  ).
