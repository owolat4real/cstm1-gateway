'use strict';
const { getProviders } = require('../providers/registry');

// ── Health state (in-memory, resets on restart) ──────────────
const _health = new Map();   // providerName → { healthy, retryAfter, reason }
const _usage  = new Map();   // "providerName-YYYY-MM-DD" → count

function _today() { return new Date().toISOString().slice(0, 10); }

function markHealthy(name) {
  _health.set(name, { healthy: true, since: Date.now() });
}

function markUnhealthy(name, reason, cooldownMs = 60_000) {
  console.warn(`[Router] ${name} → unhealthy (${reason}) — retry in ${cooldownMs / 1000}s`);
  _health.set(name, { healthy: false, retryAfter: Date.now() + cooldownMs, reason });
}

function isAvailable(name, provider) {
  if (!provider.enabled) return false;

  const h = _health.get(name);
  if (h && !h.healthy) {
    if (Date.now() < h.retryAfter) return false;
    markHealthy(name);  // cooldown expired — try again
  }

  // Daily usage cap
  const used = _usage.get(`${name}-${_today()}`) || 0;
  if (used >= provider.dailyLimit) {
    console.log(`[Router] ${name} daily limit (${provider.dailyLimit}) reached`);
    return false;
  }

  return true;
}

function recordUsage(name) {
  const k = `${name}-${_today()}`;
  _usage.set(k, (_usage.get(k) || 0) + 1);
}

// Returns providers sorted by tier, filtered to those that support the model
function getChain(cstmModel) {
  const providers = getProviders();
  return Object.entries(providers)
    .filter(([name, p]) => {
      if (!isAvailable(name, p)) return false;
      const modelEntry = p.models[cstmModel];
      return !!modelEntry;
    })
    .sort((a, b) => a[1].tier - b[1].tier);
}

// Resolve provider model name (handles functions for Tier 0)
function resolveModel(provider, cstmModel) {
  const entry = provider.models[cstmModel];
  return typeof entry === 'function' ? entry() : entry;
}

// Execute request with automatic failover across the provider chain
async function executeWithFailover(cstmModel, requestFn) {
  const chain = getChain(cstmModel);

  if (chain.length === 0) {
    throw Object.assign(new Error('No providers available for ' + cstmModel), { code: 'NO_PROVIDERS' });
  }

  const errors = [];

  for (const [name, provider] of chain) {
    const providerModel = resolveModel(provider, cstmModel);
    try {
      console.log(`[Router] → ${provider.name} (tier ${provider.tier}, model: ${providerModel})`);
      const result = await requestFn(name, provider, providerModel);
      markHealthy(name);
      recordUsage(name);
      console.log(`[Router] ✓ ${provider.name}`);
      return result;
    } catch (err) {
      const status = err.status || err.statusCode || 0;
      errors.push({ tier: provider.tier, error: err.message });
      console.warn(`[Router] ✗ ${provider.name} (${status || err.message})`);

      if (status === 429)                          { markUnhealthy(name, 'rate_limit',   62_000);  continue; }
      if (status === 401 || status === 403)        { markUnhealthy(name, 'auth_error', 3_600_000); continue; }
      if (status >= 500)                           { markUnhealthy(name, 'server_error',  30_000); continue; }
      if (err.code === 'ECONNREFUSED' ||
          err.code === 'ENOTFOUND' ||
          err.message?.includes('Connection'))     { markUnhealthy(name, 'unreachable',   30_000); continue; }
      // Unknown — short cooldown
      markUnhealthy(name, err.message?.slice(0, 60) || 'unknown', 30_000);
    }
  }

  const err = new Error('All providers failed');
  err.code  = 'ALL_FAILED';
  err.details = errors;
  throw err;
}

// Public health report (tiers only — never provider names)
function getHealthReport() {
  const providers = getProviders();
  return Object.entries(providers)
    .map(([name, p]) => ({
      tier:      p.tier,
      label:     `inference-tier-${p.tier}`,
      available: isAvailable(name, p),
      enabled:   p.enabled,
    }))
    .sort((a, b) => a.tier - b.tier);
}

module.exports = { executeWithFailover, getHealthReport, resolveModel };
