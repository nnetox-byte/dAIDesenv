import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.join(process.cwd(), 'apps/server/.env') });

async function listModels() {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    console.error('GEMINI_API_KEY not found');
    return;
  }
  const genAI = new GoogleGenerativeAI(key);
  try {
    // There is no listModels in the standard SDK easily, but we can try to get a model and fail
    // Actually, we can use the fetch API to list them
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${key}`);
    const data = await response.json();
    console.log(JSON.stringify(data, null, 2));
  } catch (err) {
    console.error('Error listing models:', err);
  }
}

listModels();
