/**
 * Script de teste para validar o refactoring do programa ZP_CO_RP_ANALISE_PRECO_MAT_F01.txt
 * focado em resolver o problema de truncamento e vazamento de JSON.
 */
import { refactorAbap } from './tools/refactor-abap';
import fs from 'fs';
import path from 'path';

async function runLupoTest() {
  const filePath = 'C:/Users/neton/OneDrive/Projetos IA/LUPO/Programas/ZCO04/ZP_CO_RP_ANALISE_PRECO_MAT_F01.txt';
  
  if (!fs.existsSync(filePath)) {
    console.error(`ERRO: Arquivo não encontrado em ${filePath}`);
    return;
  }

  const sourceCode = fs.readFileSync(filePath, 'utf-8');
  console.log(`Lendo arquivo: ${filePath} (${sourceCode.split('\n').length} linhas)`);

  console.log('Iniciando refatoração ABAP (Processo Multi-passo)...');
  
  try {
    const result: any = await refactorAbap({
      program_name: 'ZP_CO_RP_ANALISE_PRECO_MAT_F01',
      target_version: 'S4HANA_2023',
      refactoring_scope: 'FULL',
      sourceCode: sourceCode,
      include_tests: true,
      preserve_comments: true,
      provider: 'gemini',
      jobId: 'TEST-LUPO-001'
    });

    if (result.status === 'FAILED') {
      console.error('O refactoring falhou:', result.error_message);
      return;
    }

    console.log('\n--- RESULTADO DO TESTE ---');
    console.log(`Status Final: ${result.status}`);
    console.log(`Linhas de Entrada: ${result.summary?.total_lines}`);
    console.log(`Linhas Geradas: ${result.summary?.refactored_lines}`);
    
    if (result.unresolved_issues) {
      console.log('Issues pendentes:', result.unresolved_issues);
    }

    const outputDir = path.join(process.cwd(), 'temp_output');
    if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir);
    
    const outputPath = path.join(outputDir, 'ZP_CO_RP_ANALISE_PRECO_MAT_F01_REFACTORED.abap');
    fs.writeFileSync(outputPath, result.abap_code || '');
    
    console.log(`\nCódigo refatorado salvo em: ${outputPath}`);
    
    // Verificação de Sanitização
    if (result.abap_code && result.abap_code.includes('"refactoring_summary"')) {
      console.error('ALERTA: O código gerado ainda contém artefatos de JSON!');
    } else {
      console.log('SUCESSO: Código ABAP puro gerado sem artefatos JSON.');
    }

  } catch (err) {
    console.error('Falha catastrófica no teste:', err);
  }
}

runLupoTest();
