'use strict';
const { default: OpenAI }    = require('openai');
const { default: Anthropic } = require('@anthropic-ai/sdk');

// Reusable client cache — keyed by apiKey+baseURL
const _clients = new Map();
function _getOpenAIClient(provider) {
  const key = `${provider.apiKey}||${provider.baseUrl}`;
  if (!_clients.has(key)) {
    _clients.set(key, new OpenAI({
      apiKey: provider.apiKey,
      baseURL: provider.baseUrl,
      defaultHeaders: provider.extraHeaders || {},
      timeout: 12_000,   // fail fast — router tries next provider in <12s
      maxRetries: 0,
    }));
  }
  return _clients.get(key);
}

// ── OPENAI-COMPATIBLE (Groq, OpenRouter, Together, OpenAI, Ollama, vLLM) ──
async function callOpenAICompat(provider, providerModel, messages, opts, stream) {
  const client = _getOpenAIClient(provider);
  const params = {
    model:       providerModel,
    messages,
    temperature: opts.temperature ?? 0.78,
    max_tokens:  opts.max_tokens  ?? 4096,
    stream:      !!stream,
    ...(opts.top_p       && { top_p: opts.top_p }),
    ...(opts.presence_penalty  && { presence_penalty:  opts.presence_penalty }),
    ...(opts.frequency_penalty && { frequency_penalty: opts.frequency_penalty }),
  };
  return client.chat.completions.create(params);
}

// ── ANTHROPIC ADAPTER ─────────────────────────────────────────────────────
let _anthropicClient = null;
function _getAnthropicClient(provider) {
  if (!_anthropicClient || _anthropicClient.apiKey !== provider.apiKey) {
    _anthropicClient = new Anthropic({ apiKey: provider.apiKey, timeout: 55_000 });
  }
  return _anthropicClient;
}

async function callAnthropic(provider, providerModel, messages, opts, stream, cstmModel) {
  const client = _getAnthropicClient(provider);
  const systemMsg  = messages.find(m => m.role === 'system')?.content || '';
  const userMsgs   = messages
    .filter(m => m.role !== 'system')
    .map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content }));

  const params = {
    model:       providerModel,
    max_tokens:  opts.max_tokens ?? 4096,
    system:      systemMsg,
    messages:    userMsgs,
    temperature: opts.temperature ?? 0.78,
  };

  if (stream) {
    // Return a special wrapper that converts Anthropic stream → OpenAI chunks
    const anthropicStream = await client.messages.stream(params);
    return { __anthropicStream: true, stream: anthropicStream, cstmModel };
  }

  const resp = await client.messages.create(params);
  // Convert to OpenAI format
  return {
    id:      'cstm-' + Date.now(),
    object:  'chat.completion',
    created: Math.floor(Date.now() / 1000),
    model:   cstmModel,
    choices: [{
      index:         0,
      message:       { role: 'assistant', content: resp.content[0]?.text || '' },
      finish_reason: resp.stop_reason === 'end_turn' ? 'stop' : 'length',
    }],
    usage: {
      prompt_tokens:     resp.usage.input_tokens,
      completion_tokens: resp.usage.output_tokens,
      total_tokens:      resp.usage.input_tokens + resp.usage.output_tokens,
    },
  };
}

// ── MAIN DISPATCHER ────────────────────────────────────────────────────────
async function callProvider(providerName, provider, providerModel, messages, opts, stream, cstmModel) {
  if (!provider.isOpenAICompatible) {
    return callAnthropic(provider, providerModel, messages, opts, stream, cstmModel);
  }
  return callOpenAICompat(provider, providerModel, messages, opts, stream);
}

// ── EMBEDDINGS ─────────────────────────────────────────────────────────────
async function callEmbeddings(provider, providerModel, input) {
  const client = _getOpenAIClient(provider);
  return client.embeddings.create({ model: providerModel, input });
}

module.exports = { callProvider, callEmbeddings };
