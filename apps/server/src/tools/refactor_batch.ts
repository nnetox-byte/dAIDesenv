import fs from 'fs';
import path from 'path';
import { callLlm } from '../services/llm-service.js';
import { logger } from '../lib/logger.js';
import dotenv from 'dotenv';

dotenv.config();

/**
 * Script de Automação para Refatoração ABAP em Lote
 * Uso: npx tsx src/tools/refactor_batch.ts <diretorio_origem> <diretorio_destino> <provedor>
 */

async function runBatch() {
  const args = process.argv.slice(2);
  if (args.length < 2) {
    console.log('Uso: npx tsx src/tools/refactor_batch.ts <diretorio_origem> <diretorio_destino> [provedor]');
    process.exit(1);
  }

  const sourceDir = path.resolve(args[0]);
  const outputDir = path.resolve(args[1]);
  const provider: any = args[2] || 'gemini-flash'; // Default para economia e velocidade

  if (!fs.existsSync(sourceDir)) {
    console.error(`Erro: Diretorio de origem nao encontrado: ${sourceDir}`);
    process.exit(1);
  }

  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const files = fs.readdirSync(sourceDir).filter(f => 
    f.endsWith('.abap') || f.endsWith('.txt') || f.endsWith('.prog')
  );

  console.log(`\n🚀 Iniciando processamento de ${files.length} arquivos...`);
  console.log(`📂 Origem: ${sourceDir}`);
  console.log(`📂 Destino: ${outputDir}`);
  console.log(`🤖 Provedor: ${provider}\n`);

  for (let i = 0; i < files.length; i++) {
    const fileName = files[i];
    const sourcePath = path.join(sourceDir, fileName);
    const programName = fileName.split('.')[0];
    const programOutputDir = path.join(outputDir, programName);

    if (!fs.existsSync(programOutputDir)) {
      fs.mkdirSync(programOutputDir, { recursive: true });
    }

    console.log(`[${i + 1}/${files.length}] Processando ${fileName}...`);

    try {
      const code = fs.readFileSync(sourcePath, 'utf8');

      // ── Prompt de Refatoração (Mesmo usado no dashboard) ──
      const systemPrompt = `Voce e um Arquiteto SAP S/4HANA Senior especializado em Clean Core e Modernizacao.
Sua missao e refatorar o codigo ABAP legado (ECC) para os padroes modernos do S/4HANA.
REGRAS:
1. Use ABAP OO (Classes e Metodos) sempre que possível.
2. Substitua comandos obsoletos (READ TABLE com index, MOVE, etc) por sintaxe moderna (VALUE, NEW, etc).
3. Troque tabelas FI/CO e SD obsoletas por CDS Views protegidas (ex: ACDOCA, I_SalesDocument).
4. Se identificar um objeto que NAO pode ser automatizado por falta de contexto, comente claramente no codigo.
5. Retorne os dados em formato JSON com campos: "abap_code" e "migration_guide".`;

      const userMessage = `Refatore o seguinte programa ABAP para S/4HANA 2023:\n\n${code}`;

      const llmResponse = await callLlm({
        systemPrompt,
        userMessage,
        provider,
        jsonMode: true,
        maxTokens: 16384
      });

      const result = JSON.parse(llmResponse);

      // Salvar Código Refatorado
      const codePath = path.join(programOutputDir, `${programName}_S4.abap`);
      fs.writeFileSync(codePath, result.abap_code || result.refactored_code || '');

      // Salvar Guia de Migração / EF
      const guidePath = path.join(programOutputDir, `MIGRATION_GUIDE.md`);
      const guideContent = typeof result.migration_guide === 'string' 
        ? result.migration_guide 
        : JSON.stringify(result.migration_guide, null, 2);
      fs.writeFileSync(guidePath, guideContent);

      console.log(` ✅ Sucesso: ${fileName} -> ${programOutputDir}`);
    } catch (err) {
      console.error(` ❌ Erro ao processar ${fileName}:`, err instanceof Error ? err.message : String(err));
      // Salvar log de erro
      fs.writeFileSync(path.join(programOutputDir, `ERROR.log`), String(err));
    }
  }

  console.log(`\n✨ Processamento concluído! Verifique a pasta: ${outputDir}`);
}

runBatch().catch(err => {
  console.error('Erro fatal no script de batch:', err);
  process.exit(1);
});
