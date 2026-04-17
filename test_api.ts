import fs from 'fs';
import path from 'path';

async function run() {
  const code = fs.readFileSync(path.resolve('./test_payload.txt'), 'utf-8');
  const payload = {
    program_name: 'ZTEST',
    abap_code: code
  };
  
  const res = await fetch('http://localhost:3001/api/tools/refactor_abap', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  
  const data = await res.json();
  console.log("Status:", data.status);
  console.log("Unresolved Issues:", data.unresolved_issues?.length);
}
run().catch(console.error);
