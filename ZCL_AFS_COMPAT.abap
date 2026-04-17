*&---------------------------------------------------------------------*
*& Classe: ZCL_AFS_COMPAT
*& Descrição: Camada de compatibilidade AFS → FMS para S/4HANA Fashion.
*&            Centraliza tipos, mapeamentos e métodos de seleção que
*&            substituem os objetos descontinuados do módulo AFS.
*&
*& Mapeamento ativo (AFS → FMS):
*&   j_3asize  → sgt_scat   (campo em j_1bnflin, vbrp)
*&   /afs/mvke → /fsh/mvke  (tabela de dados de vendas por material/grade)
*&   j_3amad   → Roteiro padrão plnal='1' (sem substituto direto por ora)
*&
*& Para tabelas Z customizadas (ztbpp_dados_prod, ztbar_dados_vend, etc.):
*&   Verificar se o campo foi renomeado para sgt_scat ou equivalente.
*&   Atualizar apenas os métodos fetch_* abaixo quando a migração ocorrer.
*&---------------------------------------------------------------------*
CLASS zcl_afs_compat DEFINITION
  PUBLIC
  FINAL
  CREATE PUBLIC.

  PUBLIC SECTION.

    "--------------------------------------------------------------------
    " Tipos base — usar em todas as estruturas que carregavam j_3asize
    "--------------------------------------------------------------------
    " Tipo unificado para grade/tamanho (substitui j_3asize do AFS)
    TYPES ty_size TYPE fsh_sgt_scat.

    " Range de seleção para filtro de tamanho nas telas de seleção
    TYPES ty_r_size TYPE RANGE OF fsh_sgt_scat.

    "--------------------------------------------------------------------
    " Tipo: Item de Nota Fiscal com mapeamento AFS→FMS
    " Uso: substituir seleção direta de j_1bnflin com j_3asize
    "--------------------------------------------------------------------
    TYPES:
      BEGIN OF ty_nflin,
        docnum   TYPE j_1bnflin-docnum,
        itmnum   TYPE j_1bnflin-itmnum,
        matnr    TYPE j_1bnflin-matnr,
        refkey   TYPE j_1bnflin-refkey,
        refitm   TYPE j_1bnflin-refitm,
        menge    TYPE j_1bnflin-menge,
        meins    TYPE j_1bnflin-meins,
        j_3asize TYPE ty_size,   " Lido como sgt_scat (FMS)
      END OF ty_nflin,
      ty_t_nflin TYPE STANDARD TABLE OF ty_nflin WITH EMPTY KEY.

    "--------------------------------------------------------------------
    " Tipo: Dados de vendas por material/grade (/fsh/mvke → /afs/mvke)
    "--------------------------------------------------------------------
    TYPES:
      BEGIN OF ty_fsh_mvke,
        matnr    TYPE matnr,
        vkorg    TYPE vkorg,
        vtweg    TYPE vtweg,
        j_3asize TYPE ty_size,        " Lido de /fsh/mvke-sgt_scat
        vmsta    TYPE /fsh/mvke-fsh_vmsta, " Lido de /fsh/mvke-fsh_vmsta
        vmstb    TYPE tvmst-vmstb,
      END OF ty_fsh_mvke,
      ty_t_fsh_mvke TYPE STANDARD TABLE OF ty_fsh_mvke
        WITH KEY matnr vkorg vtweg j_3asize.

    "--------------------------------------------------------------------
    " Tipo: Item de venda (vbrp) com mapeamento AFS→FMS
    "--------------------------------------------------------------------
    TYPES:
      BEGIN OF ty_vbrp_fms,
        vbeln    TYPE vbeln_vf,
        posnr    TYPE vbrp-posnr,
        matnr    TYPE vbrp-matnr,
        j_3asize TYPE ty_size,   " Lido como sgt_scat (FMS)
        aubel    TYPE vbeln_va,
        aupos    TYPE posnr_va,
      END OF ty_vbrp_fms,
      ty_t_vbrp_fms TYPE STANDARD TABLE OF ty_vbrp_fms WITH EMPTY KEY.

    "--------------------------------------------------------------------
    " Métodos de seleção — tabelas SAP padrão
    "--------------------------------------------------------------------

    " Seleciona itens de NF com mapeamento j_3asize → sgt_scat
    CLASS-METHODS fetch_nflin
      IMPORTING
        it_vbeln         TYPE ANY TABLE
        ir_cfop          TYPE REF TO data OPTIONAL
      RETURNING
        VALUE(rt_result) TYPE ty_t_nflin.

    " Seleciona /fsh/mvke (substitui /afs/mvke) com campos AFS-compatíveis
    CLASS-METHODS fetch_fsh_mvke
      IMPORTING
        it_matnr         TYPE ANY TABLE
        iv_vkorg         TYPE vkorg
        iv_vtweg         TYPE vtweg
      RETURNING
        VALUE(rt_result) TYPE ty_t_fsh_mvke.

    " Seleciona vbrp com mapeamento j_3asize → sgt_scat
    CLASS-METHODS fetch_vbrp_fms
      IMPORTING
        it_vbeln         TYPE ANY TABLE
      RETURNING
        VALUE(rt_result) TYPE ty_t_vbrp_fms.

ENDCLASS.


CLASS zcl_afs_compat IMPLEMENTATION.

  METHOD fetch_nflin.
    " MAPEAMENTO ATIVO: j_1bnflin-sgt_scat → j_3asize
    " O campo j_3asize foi descontinuado no S/4HANA. O equivalente FMS
    " é sgt_scat (FSH Segmentation Category), lido aqui com alias.
    CHECK it_vbeln IS NOT INITIAL.

    IF ir_cfop IS BOUND.
      " Seleção com filtro de CFOP (via range dinâmico)
      FIELD-SYMBOLS <r_cfop> TYPE ANY.
      ASSIGN ir_cfop->* TO <r_cfop>.

      SELECT docnum, itmnum, matnr, refkey, refitm, menge, meins,
             sgt_scat AS j_3asize
        FROM j_1bnflin
        FOR ALL ENTRIES IN @it_vbeln
        WHERE refkey = @it_vbeln-table_line
          AND cfop IN @<r_cfop>
        INTO TABLE @rt_result.
    ELSE.
      SELECT docnum, itmnum, matnr, refkey, refitm, menge, meins,
             sgt_scat AS j_3asize
        FROM j_1bnflin
        FOR ALL ENTRIES IN @it_vbeln
        WHERE refkey = @it_vbeln-table_line
        INTO TABLE @rt_result.
    ENDIF.
  ENDMETHOD.


  METHOD fetch_fsh_mvke.
    " MAPEAMENTO ATIVO: /afs/mvke → /fsh/mvke
    " /afs/mvke foi descontinuado. O equivalente é /fsh/mvke onde:
    "   vmsta  → fsh_vmsta
    "   grade  → sgt_scat
    CHECK it_matnr IS NOT INITIAL.

    SELECT t1~matnr, t1~vkorg, t1~vtweg,
           t1~sgt_scat AS j_3asize,
           t1~fsh_vmsta AS vmsta,
           t2~vmstb
      FROM /fsh/mvke AS t1
      INNER JOIN tvmst AS t2
        ON t2~vmsta = t1~fsh_vmsta
       AND t2~spras = @sy-langu
      FOR ALL ENTRIES IN @it_matnr
      WHERE t1~matnr  = @it_matnr-table_line
        AND t1~vkorg  = @iv_vkorg
        AND t1~vtweg  = @iv_vtweg
      INTO TABLE @rt_result.
  ENDMETHOD.


  METHOD fetch_vbrp_fms.
    " MAPEAMENTO ATIVO: vbrp-sgt_scat → j_3asize
    CHECK it_vbeln IS NOT INITIAL.

    SELECT vbeln, posnr, matnr,
           sgt_scat AS j_3asize,
           aubel, aupos
      FROM vbrp
      FOR ALL ENTRIES IN @it_vbeln
      WHERE vbeln = @it_vbeln-table_line
      INTO TABLE @rt_result.
  ENDMETHOD.

ENDCLASS.
