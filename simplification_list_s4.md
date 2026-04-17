# S/4HANA Global Simplification List - Knowledge Base

Este documento é a base de conhecimento central para os especialistas modulares da Antigravity.

---

## 🏛️ UNIVERSAL: CLEAN_CORE & CLOUD_ALM
- **Ambiente Alvo:** SAP S/4HANA Private Cloud Edition (PCE).
- **Governança:** SAP Cloud ALM (Substitui o Solution Manager).
- **Princípio Clean Core:** Minimizar modificações no core. Priorizar APIs standard e evitar o uso de objetos obsoletos que bloqueiem upgrades.
- **Integração:** Toda ação técnica deve ser documentada como um Requirement/Task no SAP Cloud ALM.

---

## 👔 MODULE: FASHION_MANAGEMENT (FMS)
- **Regra:** Substituir J-Tables (AFS) por Variantes SKU e Características.
- **Tabelas:** `J_3ASIZE` -> `MARA-SIZE1`, `J_3AVASG` -> `cl_fsh_sgt_helper`.
- **Snippet:** `SELECT matnr, size1 FROM mara WHERE satnr = @lv_generic AND attyp = '02'.`

---

## 💰 MODULE: FSCM_CREDIT_MANAGEMENT
- **Regra:** Fim da `KNKK`. Migração para `UKMBP_CMS`.
- **API:** `cl_ukm_factory=>get_instance( )->get_business_partner( )`.
- **Snippet:** `lo_factory->get_business_partner( iv_partner = @lv_partner )->get_credit_limit( ).`

---

## 🏦 MODULE: FINANCE_FI
- **Regra:** Unificação no **Universal Journal (ACDOCA)**. Fim das tabelas de totais (`GLT0`, `FAGLFLEXT`).
- **Tabelas:** `BSEG`, `BKPF` (Leitura agora via views), `ACDOCA` (Source of Truth).
- **Snippet:** `SELECT sum( hsl ) FROM acdoca INTO @DATA(lv_total) WHERE rldnr = '0L' AND rbukrs = @lv_bukrs.`

---

## 🏗️ MODULE: ASSET_ACCOUNTING (AA)
- **Regra:** Novo Asset Accounting integrado ao `ACDOCA`. 
- **Tabelas:** `ANLA`, `ANLB`, `ANEK`, `ANLC` -> Migrar p/ `ACDOCA` e `FAAT_DOC_IT`.
- **Snippet:** `SELECT * FROM faat_doc_it INTO TABLE @DATA(lt_assets) WHERE bukrs = @lv_bukrs AND anln1 = @lv_anln1.`

---

## 🏷️ MODULE: SALES_DISTRIBUTION (SD)
- **Regra:** Fim das tabelas de status (`VBUK`, `VBUP`). Status agora direto na `VBAK`/`VBAP`.
- **Preços:** `KONV` -> `PRCD_ELEMENTS`.
- **Snippet:** `SELECT * FROM prcd_elements INTO TABLE @DATA(lt_pricing) WHERE knumv = @lv_knumv.`

---

## 📦 MODULE: MATERIALS_MANAGEMENT (MM)
- **Regra:** Migração de Inventário p/ **MATDOC**. Fim da `MKPF`/`MSEG`.
- **Material Number:** Extensão p/ 40 caracteres.
- **Snippet:** `SELECT * FROM matdoc INTO TABLE @DATA(lt_mats) WHERE mjahr = @lv_year AND mblnr = @lv_doc.`

---

## 📉 MODULE: CONTROLLING (CO)
- **Regra:** Unificação com FI no `ACDOCA`. Fim das tabelas `COEP`, `COSP`, `COSS`.
- **Snippet:** `SELECT * FROM acdoca INTO TABLE @DATA(lt_co) WHERE objnr = @lv_objnr AND gjahr = @lv_year.`

---

## 🏭 MODULE: PRODUCTION_PLANNING (PP)
- **Regra:** MRP Live e Versões de Produção Obrigatórias.
- **Tabelas:** `MD04` logic -> `MRP Live`. `PLAF`, `RESB`.
- **Snippet:** `SELECT * FROM plaf WHERE matnr = @lv_matnr AND plnum = @lv_plnum.`

---

## ⚙️ MODULE: PLANT_MAINTENANCE (PM)
- **Regra:** Simplificação de Objetos Técnicos.
- **Tabelas:** `EQUI`, `IFLOT`, `ILOA`.
- **Snippet:** `SELECT * FROM equi INNER JOIN iloa ON iloa~objnr = equi~objnr INTO TABLE @DATA(lt_equi).`

---

## 🧪 MODULE: QUALITY_MANAGEMENT (QM)
- **Regra:** Integração QIE (Quality Inspection Engine).
- **Tabelas:** `QALS`, `QAVE`.
- **Snippet:** `SELECT * FROM qals INTO TABLE @DATA(lt_lots) WHERE matnr = @lv_matnr AND werk = @lv_plant.`

---

## 🚛 MODULE: WAREHOUSE_MANAGEMENT (EWM)
- **Regra:** Embedded EWM. Namespace `/SCWM/`.
- **Tabelas:** `/SCWM/AQUA` (Stock), `/SCWM/ORDIM_O` (Tasks).
- **Snippet:** `SELECT * FROM /scwm/aqua INTO TABLE @DATA(lt_stock) WHERE lgnum = @lv_whouse.`
