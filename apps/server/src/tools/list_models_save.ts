import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';

dotenv.config({ path: path.resolve('apps/server/.env') });

async function listModelsSave() {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return;

  const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${key}`;
  try {
    const response = await fetch(url);
    const data = await response.json();
    fs.writeFileSync('tmp/models_raw.json', JSON.stringify(data, null, 2));
    console.log('✅ Lista de modelos salva em tmp/models_raw.json');
  } catch (err) {
    console.error('Erro:', err);
  }
}

if (!fs.existsSync('tmp')) fs.mkdirSync('tmp');
listModelsSave();
