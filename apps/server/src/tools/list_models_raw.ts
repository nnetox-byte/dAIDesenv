import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve('apps/server/.env') });

async function listModelsRaw() {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    console.error('Erro: GEMINI_API_KEY nao encontrada.');
    return;
  }

  // Testar v1 e v1beta
  const versions = ['v1', 'v1beta'];
  
  for (const v of versions) {
    console.log(`\n--- Testando Versão ${v} ---`);
    try {
      const url = `https://generativelanguage.googleapis.com/${v}/models?key=${key}`;
      const response = await fetch(url);
      const data: any = await response.json();
      
      if (data.models) {
        console.log(`✅ Modelos encontrados em ${v}:`);
        data.models.forEach((m: any) => console.log(` - ${m.name}`));
      } else {
        console.log(`❌ Nenhum modelo retornado para ${v}.`);
        console.log('Resposta do Google:', JSON.stringify(data));
      }
    } catch (err) {
      console.error(`Falha ao conectar na ${v}:`, err);
    }
  }
}

listModelsRaw();
