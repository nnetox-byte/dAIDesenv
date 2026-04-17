import { AbapValidator } from './services/abap-validator.js';
import * as fs from 'fs';
import * as path from 'path';
import { logger } from './lib/logger.js';

async function verify() {
  const codePath = path.resolve(process.cwd(), '../../ZCL_SD_PERF_COMERCIAL_NOTAS.abap');
  const code = fs.readFileSync(codePath, 'utf-8');

  console.log('--- AUTO-HEALING VALIDATION TEST ---');
  const result = await AbapValidator.validate(code, 'ZCL_SD_PERF_COMERCIAL_NOTAS');

  if (result.errors.length > 0) {
    console.log('CRITICAL ERRORS FOUND:');
    result.errors.forEach(e => console.log(e));
  } else {
    console.log('✅ NO CRITICAL ERRORS FOUND. S/4HANA COMPLIANT.');
  }

  if (result.warnings.length > 0) {
    console.log('\nWARNINGS FOUND:');
    result.warnings.forEach(w => console.log(w));
  }

  if (result.afsFields.length > 0) {
    console.log('\nAFS LEGACY FIELDS DETECTED (Requires Manual Validation):');
    result.afsFields.forEach(f => console.log(`- ${f.field}: ${f.s4Equivalent}`));
  }
}

verify().catch(console.error);
