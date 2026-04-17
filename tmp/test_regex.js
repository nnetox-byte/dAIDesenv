import fs from 'fs';
import path from 'path';

const content = fs.readFileSync('c:/Users/neton/OneDrive/Projetos IA/Antigravit/dAIDesenv/ZCO04/ZP_CO_RP_ANALISE_PRECO_MAT_F01.txt', 'utf-8');

const regex = /^\s*FORM\s+(\w+)[^.]*\.[\s\S]*?^\s*ENDFORM\s*\.\s*(?:"[^\n]*)?\n?/gim;

let count = 0;
let match;
while ((match = regex.exec(content)) !== null) {
  count++;
  console.log(`Match ${count}: ${match[1]}`);
}

console.log(`Total Found: ${count}`);
