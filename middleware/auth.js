'use strict';

// CSTM-1 Gateway API key prefixes that are accepted
// pk_live_ / sk_live_ added for CareerCamp-compatible keys
const VALID_PREFIXES = ['cstm_', 'csk_live_', 'csk_test_', 'pk_live_', 'sk_live_'];
// Banned words that must NEVER appear in any outbound response
const BRAND_LEAKS = /\b(groq|openrouter|openai|anthropic|claude|llama|meta|together|mistral|qwen|huggingface|gpt-4|gpt-3|gpt4|chatgpt)\b/gi;

function validateApiKey(req, res, next) {
  const header = req.headers['authorization'] || '';
  if (!header.startsWith('Bearer ')) {
    return res.status(401).json({
      code:    'MISSING_API_KEY',
      message: 'Authorization: Bearer <your-key> header is required',
    });
  }

  const key = header.slice(7).trim();

  // Accept master gateway key (for the Career Studio app itself)
  const masterKey = process.env.GATEWAY_API_KEY;
  if (masterKey && key === masterKey) { req.apiKey = key; return next(); }

  // Accept any valid CSTM key prefix
  const isValid = VALID_PREFIXES.some(p => key.startsWith(p)) && key.length >= 20;
  if (!isValid) {
    return res.status(401).json({
      code:    'INVALID_API_KEY',
      message: 'Invalid API key. Generate a key at careerstudio.ai/developer',
    });
  }

  req.apiKey = key;
  next();
}

// Strip any provider/model brand names from text before sending to client
function sanitizeBranding(text) {
  if (typeof text !== 'string') return text;
  return text.replace(BRAND_LEAKS, 'CareerLM');
}

// Sanitize entire response object recursively
function sanitizeResponse(obj, depth = 0) {
  if (depth > 6) return obj;
  if (typeof obj === 'string') return sanitizeBranding(obj);
  if (Array.isArray(obj))      return obj.map(i => sanitizeResponse(i, depth + 1));
  if (obj && typeof obj === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(obj)) {
      // Drop internal fields that could leak provider info
      if (['system_fingerprint', 'x_groq', 'logprobs'].includes(k)) continue;
      out[k] = sanitizeResponse(v, depth + 1);
    }
    return out;
  }
  return obj;
}

module.exports = { validateApiKey, sanitizeResponse, sanitizeBranding };
