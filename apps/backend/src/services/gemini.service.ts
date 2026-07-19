import { GoogleGenerativeAI } from '@google/generative-ai';
import { env } from '../config/env.js';

function getApiKey(): string {
  const key = env.GOOGLE_API_KEY?.trim();
  if (!key) {
    throw new Error('GOOGLE_API_KEY is not set. Add it to .env (see README).');
  }
  return key;
}

// Prefer flash-lite for free-tier quota; fall back to flash
const MODEL_PRIORITY = [
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
];

const GEMINI_REST_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

// Max retries per model+approach (keep low to avoid long waits)
const MAX_RETRIES = 1;

// ──────────────────────────────────────────
// Parse retry delay from 429 error message
// ──────────────────────────────────────────
function parseRetryDelay(errorMessage: string): number {
  // "Please retry in 31.776954031s"
  const match = errorMessage.match(/retry in ([\d.]+)s/i);
  if (match) {
    const seconds = parseFloat(match[1]);
    // Cap at 5s — don't wait longer, just move to next model/approach
    return Math.min(Math.ceil(seconds + 1) * 1000, 5000);
  }
  // Default: 3 seconds
  return 3000;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ──────────────────────────────────────────
// SDK call
// ──────────────────────────────────────────
async function callWithSDK(
  modelName: string,
  prompt: string,
  systemInstruction?: string,
  jsonMode?: boolean
): Promise<string> {
  const client = new GoogleGenerativeAI(getApiKey());
  const model = client.getGenerativeModel({
    model: modelName,
    ...(systemInstruction && { systemInstruction }),
    ...(jsonMode && {
      generationConfig: { responseMimeType: 'application/json' },
    }),
  });

  const result = await model.generateContent(prompt);
  return result.response.text();
}

// ──────────────────────────────────────────
// REST call (fallback)
// ──────────────────────────────────────────
async function callWithRest(
  modelName: string,
  prompt: string,
  systemInstruction?: string,
  jsonMode?: boolean
): Promise<string> {
  const url = `${GEMINI_REST_BASE}/${modelName}:generateContent?key=${getApiKey()}`;

  const body: any = {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
  };

  if (systemInstruction) {
    body.systemInstruction = { parts: [{ text: systemInstruction }] };
  }

  if (jsonMode) {
    body.generationConfig = { responseMimeType: 'application/json' };
  }

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errorText = await response.text();
    const error: any = new Error(`REST API ${response.status}: ${errorText.substring(0, 300)}`);
    error.status = response.status;
    throw error;
  }

  const data = await response.json();
  const candidates = data.candidates;
  if (!candidates || !candidates[0]?.content?.parts) {
    throw new Error('No content in response');
  }

  return candidates[0].content.parts.map((p: any) => p.text).join('');
}

// ──────────────────────────────────────────
// Main: try models with retry on rate limit
// ──────────────────────────────────────────

async function tryAllAttempts(
  prompt: string,
  systemInstruction?: string,
  jsonMode?: boolean
): Promise<string> {
  let lastError: any = null;

  for (const model of MODEL_PRIORITY) {
    // Try SDK first — only fall back to REST if SDK fails with non-rate-limit error
    for (const approach of ['SDK', 'REST'] as const) {
      const callFn = approach === 'SDK'
        ? () => callWithSDK(model, prompt, systemInstruction, jsonMode)
        : () => callWithRest(model, prompt, systemInstruction, jsonMode);

      for (let retry = 0; retry < MAX_RETRIES; retry++) {
        try {
          const label = `${approach} ${model}${retry > 0 ? ` (retry ${retry})` : ''}`;
          console.log(`[Gemini] Trying ${label}...`);
          const result = await callFn();
          console.log(`[Gemini] Success with ${label} (${result.length} chars)`);
          return result;
        } catch (err: any) {
          lastError = err;
          const status = err?.status;
          const msg = err?.message || 'unknown error';

          if (status === 429) {
            if (msg.includes('limit: 0')) {
              console.warn(`[Gemini] ${approach} ${model}: quota permanently 0, skipping model`);
              break;
            }
            // Brief wait then move on — don't burn time on long retries
            const delay = parseRetryDelay(msg);
            console.warn(`[Gemini] ${approach} ${model}: rate limited, waiting ${delay}ms...`);
            await sleep(delay);
            continue;
          }

          if (status === 404) {
            console.warn(`[Gemini] ${approach} ${model}: not found, skipping`);
            break;
          }

          if (status === 401 || status === 403) {
            console.warn(`[Gemini] ${approach} ${model}: auth error, skipping`);
            break;
          }

          console.warn(`[Gemini] ${approach} ${model} failed: ${msg.substring(0, 100)}`);
          break;
        }
      }
    }
  }

  console.error(`[Gemini] All attempts exhausted`);
  throw lastError;
}

// ──────────────────────────────────────────
// Public API
// ──────────────────────────────────────────

export async function generateContent(
  prompt: string,
  systemInstruction?: string
): Promise<string> {
  return tryAllAttempts(prompt, systemInstruction, false);
}

export async function generateJSON<T>(
  prompt: string,
  systemInstruction?: string
): Promise<T> {
  const text = await tryAllAttempts(prompt, systemInstruction, true);
  return JSON.parse(text) as T;
}
