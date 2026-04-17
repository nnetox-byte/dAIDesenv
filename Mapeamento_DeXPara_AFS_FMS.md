# Tabela DeXPara: SAP AFS (ECC) → S/4HANA Fashion (FMS)

Esta tabela serve como especificação técnica para a automação de migração e refatoração de programas.

| Objeto Origem (AFS) | Tabela Origem | Campo Origem | Objeto Destino (FMS) | Tabela Destino | Campo Destino | Regra de Transformação | API / Classe Recomendada | Notas |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Material / Artigo** | MARA | MARA | **Generic Article** | MARA | ATTYP = '01' | Identificar via KZKFG='X' | N/A | Raiz da hierarquia |
| **Grade (Size)** | J_3ASIZE | J_3ASIZ | **Variant / SKU** | MARA | SIZE1 | Mapear Grade Pos p/ Caract. | `cl_fsh_sgt_helper` | Cada tam. é uma variante |
| **Cor** | J_3ACOLOR | J_3ACOL | **Variant / SKU** | MARA | COLOR | Direto p/ Caract. Variante | `cl_fsh_sgt_helper` | |
| **Temporada** | /AFS/MVKE | J_3AVASG | **Season** | MARA/MVKE | FSH_SEASON | Mapear via Segmentation | `cl_fsh_sgt_helper` | Usar Caract. de Segmentação |
| **Vendas (Data)** | /AFS/MVKE | * | **Sales Data** | /FSH/MVKE | * | Substituição de Namespace | View `/FSH/MVKE_V` | Reativar campos nativos |
| **Segmentação** | J_3AVAL | * | **SGT Layout** | SGT_SCAT | * | SGT_SEGM_GUID Lookup | `cl_fsh_sgt_helper` | Novo modelo SGT |
| **Crédito (Limite)** | KNKK | SKFOR | **Credit Limit** | UKMBP_CMS | * | BP Credit Group | `cl_ukm_factory` | Migração p/ FSCM |
| **Crédito (Risco)** | KNKK | CTLPC | **Risk Class** | UKM_S_BP_CMS0 | * | Classificação de Risco | `lo_bp->get_risk_class` | |
| **Preços** | J_1APRC | * | **Condition Tech** | KONP / KONV | * | Migrar p/ Condition Types | `BAPI_PRICES_EXT_SAVE` | |
| **Gênero** | MARA | J_3AGEND | **Gender Char** | MARA | FSH_GENDER | Campo nativo Fashion | N/A | |
| **Coleção** | /AFS/MVKE | J_3ACOL | **Collection** | MARA | FSH_COLLECTION | Atributo de Temporada | `FSH_COLLECTION` | |
| **Linha Produto** | MARA | J_3APROD | **Product Line** | MARA | FSH_PRODUCT_LINE | Direto p/ campo nativo | N/A | |
| **Tabela Grade** | J_3AGRID | * | **Grid Value** | WSOF_DIM | * | Mapear dimensões (1,2,3) | `WSOF_DIM` | |

---

### Legenda de Regras:
- **Lookup**: Busca em variantes via `SATNR` (Material Genérico).
- **Segmentation API**: Uso da classe `cl_fsh_sgt_helper` para ler valores de características vinculadas ao material.
- **OO Call**: Chamada para o novo framework FSCM (Financial Supply Chain Management).
