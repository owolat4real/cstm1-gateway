'use strict';
require('dotenv').config();

const express    = require('express');
const helmet     = require('helmet');
const cors       = require('cors');
const compression= require('compression');
const morgan     = require('morgan');
const rateLimit  = require('express-rate-limit');

const chatRoutes       = require('./routes/chat');
const embeddingRoutes  = require('./routes/embeddings');
const healthRoutes     = require('./routes/health');
const modelRoutes      = require('./routes/models');
const { errorHandler } = require('./middleware/errorHandler');

const app  = express();
const PORT = process.env.PORT || 3002;

// ── SECURITY ─────────────────────────────────────────────────────
app.use(helmet({
  contentSecurityPolicy: false,   // API server — no HTML
  crossOriginEmbedderPolicy: false,
}));

// CORS — allow any origin (API gateway)
const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',').map(s => s.trim()).filter(Boolean);

app.use(cors({
  origin: allowedOrigins.length ? allowedOrigins : true,
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-ID'],
}));

app.use(compression());
app.use(express.json({ limit: '50mb' }));

// Request logging — redact Authorization headers
if (process.env.NODE_ENV !== 'test') {
  morgan.token('auth', (req) => req.headers.authorization ? '[REDACTED]' : '-');
  app.use(morgan(':method :url :status :response-time ms'));
}

// IP-level rate limit — prevents abuse, not a billing gate
const ipLimiter = rateLimit({
  windowMs: 60_000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { code: 'RATE_LIMITED', message: 'Too many requests. Please slow down.' },
});
app.use(ipLimiter);

// ── ROUTES ───────────────────────────────────────────────────────
// Health (no auth)
app.use('/health', healthRoutes);
app.use('/',       healthRoutes);      // /v1/status served here too

// OpenAI-compatible API
app.use('/v1',     chatRoutes);
app.use('/v1',     embeddingRoutes);
app.use('/v1/models', modelRoutes);

// 404 for unknown routes
app.use((req, res) => {
  res.status(404).json({ code: 'NOT_FOUND', message: `Route not found: ${req.method} ${req.path}` });
});

// Central error handler
app.use(errorHandler);

// ── STARTUP ──────────────────────────────────────────────────────
const { getProviders } = require('./providers/registry');

app.listen(PORT, () => {
  const providers = getProviders();
  const active = Object.entries(providers).filter(([, p]) => p.enabled);

  console.log(`
╔══════════════════════════════════════════════════════════════╗
║  CSTM-1 GATEWAY — Career Studio AI Model Platform           ║
║  http://localhost:${PORT}                                        ║
╚══════════════════════════════════════════════════════════════╝`);

  // Log active tiers (never log provider names)
  active.forEach(([name, p]) => {
    console.log(`  ✅ Tier ${p.tier} — ${p.name} — active`);
  });

  if (active.length === 0) {
    console.warn('  ⚠  No providers configured — add keys to .env');
  }

  console.log(`\n  Endpoints:`);
  console.log(`    POST /v1/chat/completions`);
  console.log(`    POST /v1/embeddings`);
  console.log(`    GET  /v1/models`);
  console.log(`    GET  /health`);
  console.log(`    GET  /v1/status\n`);
});

module.exports = app;
