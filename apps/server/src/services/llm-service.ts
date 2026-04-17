import { GoogleGenerativeAI } from '@google/generative-ai';
import Anthropic from '@anthropic-ai/sdk';
import { logger } from '../lib/logger.js';
import dotenv from 'dotenv';

// Force reload of .env
dotenv.config();

let genAI: GoogleGenerativeAI | null = null;
let currentKey = '';
let anthropicClient: Anthropic | null = null;
let currentAnthropicKey = '';

function getGeminiClient(): GoogleGenerativeAI {
  dotenv.config({ override: true });
  const rawKey = process.env.GEMINI_API_KEY;
  const key = rawKey ? rawKey.trim() : '';

  if (!genAI || currentKey !== key) {
    if (!key || key === 'your_gemini_key_here') {
      throw new Error('GEMINI_API_KEY is not configured or invalid in apps/server/.env');
    }
    genAI = new GoogleGenerativeAI(key);
    currentKey = key;
  }
  return genAI;
}

function getAnthropicClient(): Anthropic {
  dotenv.config({ override: true });
  const rawKey = process.env.ANTHROPIC_API_KEY;
  const key = rawKey ? rawKey.trim() : '';

  if (!anthropicClient || currentAnthropicKey !== key) {
    if (!key || key === 'your_anthropic_key_here') {
      throw new Error('ANTHROPIC_API_KEY is not configured or invalid in apps/server/.env');
    }
    anthropicClient = new Anthropic({ apiKey: key });
    currentAnthropicKey = key;
  }
  return anthropicClient;
}

export interface LlmCallOptions {
  systemPrompt: string;
  userMessage: string;
  maxTokens?: number;
  jsonMode?: boolean;
  provider?: 'gemini' | 'anthropic' | 'deepseek' | 'gemini-flash';
}

/** 
 * Helper function for retry logic with exponential backoff 
 */
async function executeWithRetry<T>(fn: () => Promise<T>, maxRetries = 5): Promise<T> {
  let lastError: any;
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await fn();
    } catch (err: any) {
      lastError = err;
      const status = err?.status || err?.response?.status;
      const errStr = String(err);
      
      // If it's a 404, we don't retry same model
      if (status === 404 || errStr.includes('404')) throw err;

      const isRetryable = status === 429 || status === 503 || errStr.includes('503') || errStr.includes('high demand');
      if (!isRetryable || i === maxRetries - 1) throw err;
      
      const delay = Math.pow(2, i + 1) * 1500; // slightly longer delays
      logger.warn(`[LLM] Request failed (${status || 'BUSY'}), retrying in ${delay/1000}s... (Attempt ${i + 1}/${maxRetries})`);
      await new Promise(r => setTimeout(r, delay));
    }
  }
  throw lastError;
}

export async function callLlm(options: LlmCallOptions): Promise<string> {
  const { systemPrompt, userMessage, maxTokens = 8192, jsonMode = false, provider = 'gemini' } = options;

  try {
    // 1. GEMINI (PROACTIVE FALLBACK)
    if (provider === 'gemini' || provider === 'gemini-flash') {
      const client = getGeminiClient();
      
      // We prioritize exact verified names
      const geminiModels = provider === 'gemini' 
        ? ['gemini-2.5-pro', 'gemini-2.0-flash', 'gemini-2.5-flash'] 
        : ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-pro-latest'];

      let lastGeminiErr: any;
      for (const modelName of geminiModels) {
        try {
          return await executeWithRetry(async () => {
            logger.info(`[LLM] Attempting model: ${modelName}`);
            const model = client.getGenerativeModel({ model: modelName });
            const combinedPrompt = `SYSTEM RULES:
- You are an expert ABAP Refactoring Engine for S/4HANA.
- **Credit Management (FSCM) Migration Rules:**
    - REPLACE SELECTs on KNKK/KNKA/S066/S067 with cl_ukm_bp=>get or UKM_COMMITMENTS_GET.
    - KNKK-KNKLI -> PARTNER, KNKK-KLIMK -> CREDIT_LIMIT, KNKK-CTLPC -> RISK_CLASS.
    - Exposure Types: 100 (Orders), 400 (Deliveries), 500 (Invoices).
- ALWAYS replace obsolete /AFS/ namespace objects with S/4HANA Fashion Standard.
- **Generic Articles vs Variants Rules:**
    - Material Generic: MARA-ATTYP = '01' and MARA-KZKFG = 'X'.
    - Material Variant: MARA-ATTYP = '02' and MARA-SATNR = [Generic Code].
    - Transactions (Sales/Purch/Prod) must ALWAYS use the Variant MATNR.
- When encountering /AFS/MVKE-J_3ASIZE, use INNER JOIN MARA and MVKE, filtering by MARA-ATTYP = '02'.
- Use MARA-SIZE1 for sizing and MARA-SATNR to link to Generic Articles.
- Follow the simplification_list_s4.md rules strictly.
${systemPrompt}

USER REQUEST:
${userMessage}`;

            const result = await model.generateContent({
              contents: [{ role: 'user', parts: [{ text: combinedPrompt }] }],
              generationConfig: { 
                maxOutputTokens: maxTokens, 
                responseMimeType: jsonMode ? 'application/json' : 'text/plain' 
              }
            });
            
            return result.response.text();
          });
        } catch (err: any) {
          lastGeminiErr = err;
          const status = err?.status || err?.response?.status;
          const errStr = String(err);

          // IMPORTANT: If 404 OR 503 (Busy) persistent, skip to NEXT model immediately
          if (status === 404 || status === 503 || errStr.includes('404') || errStr.includes('503')) {
            logger.warn(`[LLM] Gemini ${modelName} failed with ${status || 'BUSY'}. Proactively skipping to next model...`);
            continue;
          }
          throw err;
        }
      }
      throw lastGeminiErr;
    } 
    
    // 2. ANTHROPIC (Fallback on Busy too)
    else if (provider === 'anthropic') {
      const client = getAnthropicClient();
      const anthropicModels = ['claude-sonnet-4-6', 'claude-opus-4-6'];
      const finalSystem = jsonMode ? `${systemPrompt}\n\nIMPORTANT: You must return ONLY valid JSON.` : systemPrompt;

      let lastAnthropicErr: any;
      for (const modelName of anthropicModels) {
        try {
          return await executeWithRetry(async () => {
            logger.info(`[LLM] Attempting Anthropic: ${modelName}`);
            const msg = await client.messages.create({
              model: modelName,
              max_tokens: maxTokens,
              system: finalSystem,
              messages: [{ role: 'user', content: userMessage }],
            });
            const textOutput = msg.content.find(c => c.type === 'text');
            return textOutput?.type === 'text' ? textOutput.text : '';
          });
        } catch (err: any) {
          lastAnthropicErr = err;
          const status = err?.status;
          if (status === 404 || status === 503 || status === 429) {
            logger.warn(`[LLM] Anthropic ${modelName} failed (${status}), trying next fallback...`);
            continue;
          }
          throw err;
        }
      }
      throw lastAnthropicErr;
    }
    
    // 3. DEEPSEEK
    else {
      return await executeWithRetry(async () => {
        const apiKey = process.env.DEEPSEEK_API_KEY?.trim();
        if (!apiKey) throw new Error('DEEPSEEK_API_KEY not found in .env');
        const response = await fetch('https://api.deepseek.com/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
          body: JSON.stringify({
            model: 'deepseek-chat',
            messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userMessage }],
            max_tokens: maxTokens,
            response_format: jsonMode ? { type: 'json_object' } : undefined
          })
        });
        if (!response.ok) throw new Error(`DeepSeek API error: ${response.status}`);
        const data: any = await response.json();
        return data.choices[0]?.message?.content || '';
      });
    }

  } catch (err) {
    const errStr = String(err);
    logger.error(`[LLM ${provider}] All models/fallbacks failed`, { error: errStr });
    throw new Error(`LLM request failed (${provider}): ${errStr}`);
  }
}
