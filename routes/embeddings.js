'use strict';
const express = require('express');
const { validateApiKey } = require('../middleware/auth');
const { executeWithFailover } = require('../router/smartRouter');
const { callEmbeddings } = require('../adapters');

const router = express.Router();

// POST /v1/embeddings
router.post('/embeddings', validateApiKey, async (req, res) => {
  const { input, model = 'careerembed-v1', encoding_format = 'float' } = req.body;
  if (!input) return res.status(400).json({ code: 'INVALID_REQUEST', message: 'input is required' });

  try {
    const result = await executeWithFailover(model, (name, provider, providerModel) =>
      callEmbeddings(provider, providerModel, Array.isArray(input) ? input : [input])
    );

    res.json({
      object: 'list',
      model,
      data: result.data.map((d, i) => ({ object: 'embedding', index: i, embedding: d.embedding })),
      usage: result.usage || {},
    });
  } catch (err) {
    if (err.code === 'NO_PROVIDERS' || err.code === 'ALL_FAILED') {
      return res.status(503).json({ code: 'MODEL_UNAVAILABLE', message: 'CareerEmbed is temporarily unavailable.' });
    }
    res.status(500).json({ code: 'EMBED_ERROR', message: 'Embedding failed. Please retry.' });
  }
});

module.exports = router;
