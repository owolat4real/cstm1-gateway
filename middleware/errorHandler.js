'use strict';
const { sanitizeBranding } = require('./auth');

function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  const isProd = process.env.NODE_ENV === 'production';

  if (err.code === 'NO_PROVIDERS' || err.code === 'ALL_FAILED') {
    return res.status(503).json({
      code:    'MODEL_UNAVAILABLE',
      message: 'CareerLM is temporarily unavailable. Please retry in a moment.',
    });
  }

  const status  = err.status || err.statusCode || 500;
  const message = isProd
    ? 'An error occurred. Please retry.'
    : sanitizeBranding(err.message || 'Internal error');

  res.status(status).json({ code: 'INFERENCE_ERROR', message });
}

module.exports = { errorHandler };
