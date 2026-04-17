import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve('apps/server/.env') });

async function listModels() {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    console.error('Erro: GEMINI_API_KEY nao encontrada no .env');
    return;
  }

  const genAI = new GoogleGenerativeAI(key);
  try {
    // Note: The library might not expose a direct listModels easily without REST
    // But we can try a few standard ones and log the response
    const models = ['gemini-1.5-pro', 'gemini-1.5-flash', 'gemini-pro', 'gemini-1.5-pro-002'];
    console.log('--- Verificando modelos ---');
    
    for (const m of models) {
      try {
        const model = genAI.getGenerativeModel({ model: m });
        await model.generateContent('test');
        console.log(`✅ DISPONÍVEL: ${m}`);
      } catch (e: any) {
        console.log(`❌ INDISPONÍVEL: ${m} (Erro: ${e.status || e.message})`);
      }
    }
  } catch (err) {
    console.error('Erro ao listar modelos:', err);
  }
}

listModels();
