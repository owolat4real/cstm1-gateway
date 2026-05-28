'use strict';
const express = require('express');
const { CSTM_MODELS } = require('../providers/registry');

const router = express.Router();

const MODEL_INFO = {
  'careerlm-nano':           { description: 'Ultra-fast responses, simple queries',             context_length: 8192  },
  'careerlm-small':          { description: 'Fast generation, concise outputs',                 context_length: 32768 },
  'careerlm-base':           { description: 'Standard career intelligence (recommended)',        context_length: 131072 },
  'careerlm-large':          { description: 'Deep analysis, complex career documents',          context_length: 131072 },
  'careerlm-xl':             { description: 'Maximum depth — executive strategy, multi-step',   context_length: 131072 },
  'careerscore-v1':          { description: 'Career content scoring (0-100)',                   context_length: 32768 },
  'careerscore-cv-v2':       { description: '5-dimension CV scoring with rewrites',             context_length: 32768 },
  'careerscore-interview-v2':{ description: 'Interview answer scoring with coaching',           context_length: 32768 },
  'careerscore-linkedin-v1': { description: 'LinkedIn profile 5-dimension scoring',             context_length: 32768 },
  'careeragent-v1':          { description: 'Autonomous multi-step career task execution',      context_length: 131072 },
  'careerembed-v1':          { description: 'Career-native text embeddings (768d)',             context_length: 8192  },
  'careerembed-large':       { description: 'High-precision embeddings (1536d)',                context_length: 8192  },
  'careervoice-asr':         { description: 'Speech-to-text transcription',                     context_length: null  },
  'careervoice-asr-turbo':   { description: 'Fast speech-to-text transcription',                context_length: null  },
};

// GET /v1/models
router.get('/', (req, res) => {
  const created = Math.floor(Date.now() / 1000);
  res.json({
    object: 'list',
    data: CSTM_MODELS.map(id => ({
      id,
      object:       'model',
      created,
      owned_by:     'career-studio',
      permission:   [],
      root:         id,
      parent:       null,
      description:  MODEL_INFO[id]?.description  || 'Career Studio AI model',
      context_length: MODEL_INFO[id]?.context_length || 32768,
    })),
  });
});

module.exports = router;
