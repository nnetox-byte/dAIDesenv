import { AbapValidator } from './apps/server/src/services/abap-validator.js';

async function test() {
  const abap = `
    BEGIN OF ty_vbrp_ec,
      vbeln    TYPE vbeln_vf,
      posnr    TYPE vbrp-posnr,
      matnr    TYPE vbrp-matnr,
      j_3asize TYPE vbrp-j_3asize,
      aubel    TYPE vbeln_va,
      aupos    TYPE posnr_va,
    END OF ty_vbrp_ec,
  `;
  const errors = await AbapValidator.validate(abap, 'ZTEST');
  console.log("Validator Output:", errors);
}

test().catch(console.error);
