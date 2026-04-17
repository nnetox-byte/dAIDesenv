import fs from 'fs';
import path from 'path';
import { resolveIncludes } from '../apps/server/src/tools/refactor-abap.js';

const zco04Path = 'c:/Users/neton/OneDrive/Projetos IA/Antigravit/dAIDesenv/ZCO04';
const fileNames = [
  'ZP_CO_RP_ANALISE_PRECO_MAT.txt',
  'ZP_CO_RP_ANALISE_PRECO_MAT_F01.txt',
  'ZP_CO_RP_ANALISE_PRECO_MAT_I01.txt',
  'ZP_CO_RP_ANALISE_PRECO_MAT_O01.txt'
];

const files = fileNames.map(name => ({
  name,
  content: fs.readFileSync(path.join(zco04Path, name), 'utf-8')
}));

console.log('--- RUNNING LINKER REPRO ---');
const result = resolveIncludes(files);

fs.writeFileSync('c:/Users/neton/OneDrive/Projetos IA/Antigravit/dAIDesenv/tmp/linked_source_repro.abap', result);
console.log('Linked source saved to tmp/linked_source_repro.abap');
console.log('Result length:', result.length);
