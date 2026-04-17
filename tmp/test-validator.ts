
import { AbapValidator } from './apps/server/src/services/abap-validator.js';

const multiObjectCode = `
INTERFACE zif_test.
  METHODS do_something.
ENDINTERFACE.

CLASS zcx_error DEFINITION INHERITING FROM cx_static_check.
ENDCLASS.

CLASS zcl_main DEFINITION.
  PUBLIC SECTION.
    INTERFACES zif_test.
ENDCLASS.

CLASS zcl_main IMPLEMENTATION.
  METHOD zif_test~do_something.
  ENDMETHOD.
ENDCLASS.
`;

async function test() {
  console.log('Testing Multi-Object Validation...');
  const result = await AbapValidator.validate(multiObjectCode, 'ZTEST_PROG');
  console.log('Result:', JSON.stringify(result, null, 2));
}

test().catch(console.error);
