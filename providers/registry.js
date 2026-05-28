'use strict';

// All keys read at call-time — paste key + restart = instant activation.
// Groq pool: 8 models registered as separate sub-tiers (1.0 → 1.7).
// When one gets rate-limited it is skipped; the next sub-tier picks up.
function getProviders() {
  const groqKey = () => process.env.GROQ_API_KEY || '';
  const groqEnabled = () => !!process.env.GROQ_API_KEY;

  // All CareerLM models that a Groq model can serve
  const GROQ_FULL = {
    'careerlm-nano':            null,  // filled per entry
    'careerlm-small':           null,
    'careerlm-base':            null,
    'careerlm-large':           null,
    'careerlm-xl':              null,
    'careerscore-v1':           null,
    'careerscore-cv-v2':        null,
    'careerscore-interview-v2': null,
    'careerscore-linkedin-v1':  null,
    'careeragent-v1':           null,
    'careervoice-asr':          'whisper-large-v3',
    'careervoice-asr-turbo':    'whisper-large-v3-turbo',
  };

  function groqEntry(subTier, primaryModel, fastModel) {
    const models = {};
    Object.keys(GROQ_FULL).forEach(k => {
      if (k.startsWith('careervoice-asr')) { models[k] = GROQ_FULL[k]; return; }
      models[k] = (k === 'careerlm-nano' || k === 'careerlm-small')
        ? fastModel : primaryModel;
    });
    return {
      name:    `CareerLM/Fast-${subTier}`,
      tier:    subTier,
      baseUrl: 'https://api.groq.com/openai/v1',
      get apiKey()  { return groqKey(); },
      get enabled() { return groqEnabled(); },
      isOpenAICompatible: true,
      models,
      dailyLimit: Infinity,
      rpm: 30,
    };
  }

  return {
    // ── TIER 0 — Your Own Model (Ollama / vLLM / HF Endpoint) ─────
    custom: {
      name:  'CareerLM',
      tier:  0,
      get baseUrl() { return process.env.CUSTOM_MODEL_URL; },
      get apiKey()  { return process.env.CUSTOM_MODEL_KEY || 'ollama'; },
      get enabled() { return !!process.env.CUSTOM_MODEL_URL; },
      isOpenAICompatible: true,
      models: {
        'careerlm-nano':           () => process.env.CUSTOM_NANO_MODEL  || 'llama3.1:8b',
        'careerlm-small':          () => process.env.CUSTOM_SMALL_MODEL || 'llama3.1:8b',
        'careerlm-base':           () => process.env.CUSTOM_BASE_MODEL  || 'llama3.3',
        'careerlm-large':          () => process.env.CUSTOM_LARGE_MODEL || 'llama3.3',
        'careerlm-xl':             () => process.env.CUSTOM_XL_MODEL    || 'llama3.3',
        'careerscore-v1':          () => process.env.CUSTOM_BASE_MODEL  || 'llama3.3',
        'careerscore-cv-v2':       () => process.env.CUSTOM_BASE_MODEL  || 'llama3.3',
        'careerscore-interview-v2':() => process.env.CUSTOM_BASE_MODEL  || 'llama3.3',
        'careerscore-linkedin-v1': () => process.env.CUSTOM_BASE_MODEL  || 'llama3.3',
        'careeragent-v1':          () => process.env.CUSTOM_LARGE_MODEL || 'llama3.3',
        'careerembed-v1':          () => process.env.CUSTOM_EMBED_MODEL || 'nomic-embed-text',
      },
      dailyLimit: Infinity,
      rpm: 999,
    },

    // ── TIER 1.0–1.7 — Groq 8-model pool ─────────────────────────
    // Each sub-tier is a different Groq model. When one hits 429 it cools
    // down for 62 min while the others continue serving requests.
    groq_70b:     groqEntry(1.0, 'llama-3.3-70b-versatile',                  'llama-3.1-8b-instant'),
    groq_llama4:  groqEntry(1.1, 'meta-llama/llama-4-scout-17b-16e-instruct', 'llama-3.1-8b-instant'),
    groq_compound:groqEntry(1.2, 'groq/compound',                             'groq/compound-mini'),
    groq_compound_mini: groqEntry(1.3, 'groq/compound-mini',                  'llama-3.1-8b-instant'),
    groq_gpt120b: groqEntry(1.4, 'openai/gpt-oss-120b',                       'openai/gpt-oss-20b'),
    groq_gpt20b:  groqEntry(1.5, 'openai/gpt-oss-20b',                        'llama-3.1-8b-instant'),
    groq_qwen:    groqEntry(1.6, 'qwen/qwen3-32b',                            'llama-3.1-8b-instant'),
    groq_8b:      groqEntry(1.7, 'llama-3.1-8b-instant',                      'llama-3.1-8b-instant'),

    // ── TIER 2 — OpenRouter (unlimited free models) ───────────────
    openrouter: {
      name:  'CareerLM/Extended',
      tier:  2,
      baseUrl: 'https://openrouter.ai/api/v1',
      get apiKey()  { return process.env.OPENROUTER_API_KEY || ''; },
      get enabled() { return !!(process.env.OPENROUTER_API_KEY); },
      isOpenAICompatible: true,
      extraHeaders: {
        'HTTP-Referer': 'https://careerstudio.ai',
        'X-Title': 'Career Studio AI',
      },
      models: {
        'careerlm-nano':           'meta-llama/llama-3.2-3b-instruct:free',
        'careerlm-small':          'meta-llama/llama-3.1-8b-instruct:free',
        'careerlm-base':           'meta-llama/llama-3.1-8b-instruct:free',
        'careerlm-large':          'meta-llama/llama-3.1-8b-instruct:free',
        'careerlm-xl':             'meta-llama/llama-3.1-8b-instruct:free',
        'careerscore-v1':          'meta-llama/llama-3.1-8b-instruct:free',
        'careerscore-cv-v2':       'meta-llama/llama-3.1-8b-instruct:free',
        'careerscore-interview-v2':'meta-llama/llama-3.1-8b-instruct:free',
        'careerscore-linkedin-v1': 'meta-llama/llama-3.1-8b-instruct:free',
        'careeragent-v1':          'meta-llama/llama-3.1-8b-instruct:free',
        'careerembed-v1':          'meta-llama/llama-3.1-8b-instruct:free',
      },
      dailyLimit: Infinity,
      rpm: 20,
    },

    // ── TIER 3 — Together AI ($25 free credits) ───────────────────
    together: {
      name:  'CareerLM/Pro',
      tier:  3,
      baseUrl: 'https://api.together.xyz/v1',
      get apiKey()  { return process.env.TOGETHER_API_KEY || ''; },
      get enabled() { return !!(process.env.TOGETHER_API_KEY); },
      isOpenAICompatible: true,
      models: {
        'careerlm-nano':  'meta-llama/Llama-3.2-3B-Instruct-Turbo',
        'careerlm-small': 'meta-llama/Llama-3.1-8B-Instruct-Turbo',
        'careerlm-base':  'meta-llama/Llama-3.3-70B-Instruct-Turbo',
        'careerlm-large': 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
        'careerlm-xl':    'meta-llama/Llama-3.3-70B-Instruct-Turbo',
        'careeragent-v1': 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
        'careerscore-v1': 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
        'careerscore-cv-v2':       'meta-llama/Llama-3.3-70B-Instruct-Turbo',
        'careerscore-interview-v2':'meta-llama/Llama-3.3-70B-Instruct-Turbo',
        'careerscore-linkedin-v1': 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
      },
      dailyLimit: Infinity,
      rpm: 60,
    },

    // ── TIER 5 — OpenAI (for embeddings, $5 free) ─────────────────
    openai: {
      name:  'CareerLM/Embed',
      tier:  5,
      baseUrl: 'https://api.openai.com/v1',
      get apiKey()  { return process.env.OPENAI_API_KEY || ''; },
      get enabled() { return !!(process.env.OPENAI_API_KEY && !process.env.OPENAI_API_KEY.includes('your-')); },
      isOpenAICompatible: true,
      models: {
        'careerembed-v1':    'text-embedding-3-small',
        'careerembed-large': 'text-embedding-3-large',
        'careerlm-base':     'gpt-4o-mini',
        'careerlm-large':    'gpt-4o-mini',
      },
      dailyLimit: Infinity,
      rpm: 60,
    },

    // ── TIER 6 — Mistral (free tier) ──────────────────────────────
    mistral: {
      name:  'CareerLM/Lite',
      tier:  6,
      baseUrl: 'https://api.mistral.ai/v1',
      get apiKey()  { return process.env.MISTRAL_API_KEY || ''; },
      get enabled() { return !!(process.env.MISTRAL_API_KEY); },
      isOpenAICompatible: true,
      models: {
        'careerlm-nano':  'open-mistral-7b',
        'careerlm-small': 'open-mistral-7b',
        'careerlm-base':  'mistral-small-latest',
        'careerlm-large': 'mistral-small-latest',
        'careerscore-v1': 'mistral-small-latest',
      },
      dailyLimit: Infinity,
      rpm: 30,
    },
  };
}

const CSTM_MODELS = [
  'careerlm-nano','careerlm-small','careerlm-base','careerlm-large','careerlm-xl',
  'careerscore-v1','careerscore-cv-v2','careerscore-interview-v2','careerscore-linkedin-v1',
  'careeragent-v1','careerembed-v1','careerembed-large',
  'careervoice-asr','careervoice-asr-turbo',
];

module.exports = { getProviders, CSTM_MODELS };
