import fs from 'fs';

const content = fs.readFileSync('c:/Users/neton/OneDrive/Projetos IA/Antigravit/dAIDesenv/ZCO04/ZP_CO_RP_ANALISE_PRECO_MAT_F01.txt', 'utf-8');

// O EXATO REGEX usado no pipeline atual
const regex = /^\s*FORM\s+(\w+)[^.]*\.[\s\S]*?^\s*ENDFORM\s*\.\s*(?:"[^\n]*)?\n?/gim;

console.log('--- TESTANDO EXTRATOR DE FORMs ---');
console.log('Tamanho do arquivo:', content.length, 'caracteres');

const matches = [];
let match;
while ((match = regex.exec(content)) !== null) {
  matches.push({
    name: match[1],
    start: match.index,
    length: match[0].length
  });
}

console.log('Blocos encontrados:', matches.length);
if (matches.length > 0) {
  console.log('Primeiros 3 nomes:', matches.slice(0, 3).map(m => m.name).join(', '));
} else {
  console.log('NENHUM BLOCO ENCONTRADO.');
  // Teste alternativo para ver se é o ^ (âncora de linha)
  const regexNoAnchor = /\s*FORM\s+(\w+)[^.]*\.[\s\S]*?\s*ENDFORM\s*\.\s*(?:"[^\n]*)?\n?/gi;
  const matches2 = content.match(regexNoAnchor);
  console.log('Teste sem âncora (^):', matches2 ? matches2.length : 0, 'encontrados');
}
