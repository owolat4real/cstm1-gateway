'use strict';
const express = require('express');
const { getHealthReport } = require('../router/smartRouter');
const { CSTM_MODELS } = require('../providers/registry');

const router = express.Router();

// GET /health — public, no auth
router.get('/', (req, res) => {
  const report = getHealthReport();
  const activeTiers = report.filter(t => t.available).length;
  res.json({
    status:       activeTiers > 0 ? 'operational' : 'degraded',
    version:      'CSTM-1',
    api:          process.env.APP_URL || 'https://api.careerstudio.ai',
    uptime_s:     Math.floor(process.uptime()),
    active_tiers: activeTiers,
    total_tiers:  report.filter(t => t.enabled).length,
    timestamp:    new Date().toISOString(),
  });
});

// GET /v1/status — detailed, no auth
router.get('/v1/status', (req, res) => {
  const report = getHealthReport();
  res.json({
    status:       report.some(t => t.available) ? 'operational' : 'degraded',
    version:      'CSTM-1',
    api:          process.env.APP_URL || 'https://api.careerstudio.ai',
    active_tiers: report.filter(t => t.available).length,
    models:       CSTM_MODELS,
    tiers:        report,
    timestamp:    new Date().toISOString(),
  });
});

module.exports = router;
