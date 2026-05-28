'use strict';
const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { validateApiKey, sanitizeResponse, sanitizeBranding } = require('../middleware/auth');
const { executeWithFailover } = require('../router/smartRouter');
const { callProvider } = require('../adapters');
const { getSystemPrompt } = require('../prompts/careerSystem');

const router = express.Router();

// POST /v1/chat/completions
router.post('/chat/completions', validateApiKey, async (req, res) => {
  const {
    model          = 'careerlm-base',
    messages       = [],
    stream         = false,
    temperature,
    max_tokens,
    top_p,
    career_context,
    country,
    sector,
    experience_level,
    target_role,
    language,
  } = req.body;

  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ code: 'INVALID_REQUEST', message: 'messages array is required' });
  }

  // Build career context from top-level or nested fields
  const ctx = career_context || (country || sector || target_role ? { country, sector, experience_level, target_role, language } : null);

  // Inject CareerLM system prompt (merges with any user-provided system message)
  const userSystem = messages.find(m => m.role === 'system')?.content || '';
  const careerSystem = getSystemPrompt(model, ctx);
  const system = userSystem ? `${careerSystem}\n\n${userSystem}` : careerSystem;
  const enhancedMessages = [
    { role: 'system', content: system },
    ...messages.filter(m => m.role !== 'system'),
  ];

  // Default to 1024 tokens — covers most career responses, 4x faster than 4096
  const opts = { temperature, max_tokens: max_tokens ?? 1024, top_p, cstmModel: model };

  try {
    const result = await executeWithFailover(model, (name, provider, providerModel) =>
      callProvider(name, provider, providerModel, enhancedMessages, opts, stream, model)
    );

    // ── STREAMING ──────────────────────────────────────────────────
    if (stream) {
      res.setHeader('Content-Type',  'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection',    'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');

      const sendChunk = (content, finishReason = null) => {
        const chunk = {
          id:      'cstm-' + uuidv4().replace(/-/g, '').slice(0, 16),
          object:  'chat.completion.chunk',
          created: Math.floor(Date.now() / 1000),
          model,
          choices: [{ index: 0, delta: finishReason ? {} : { content: sanitizeBranding(content) }, finish_reason: finishReason }],
        };
        res.write(`data: ${JSON.stringify(chunk)}\n\n`);
      };

      try {
        if (result.__anthropicStream) {
          // Anthropic streaming
          for await (const text of result.stream.textStream) {
            sendChunk(text);
          }
        } else {
          // OpenAI-compatible streaming
          for await (const chunk of result) {
            const content = chunk.choices?.[0]?.delta?.content || '';
            if (content) sendChunk(content);
          }
        }
        sendChunk('', 'stop');
      } catch (e) {
        console.error('[Stream error]', e.message);
      }

      res.write('data: [DONE]\n\n');
      return res.end();
    }

    // ── NON-STREAMING ──────────────────────────────────────────────
    const response = sanitizeResponse({
      id:             'cstm-' + uuidv4().replace(/-/g, '').slice(0, 16),
      object:         'chat.completion',
      created:        Math.floor(Date.now() / 1000),
      model,
      choices:        result.choices,
      usage:          result.usage || {},
      cstm_version:   '1.0.0',
      career_context: ctx || null,
    });

    res.json(response);

  } catch (err) {
    if (err.code === 'NO_PROVIDERS' || err.code === 'ALL_FAILED') {
      return res.status(503).json({ code: 'MODEL_UNAVAILABLE', message: 'CareerLM is temporarily unavailable. Please retry.' });
    }
    console.error('[Chat error]', err.message);
    res.status(500).json({ code: 'INFERENCE_ERROR', message: 'Request failed. Please retry.' });
  }
});

module.exports = router;
