// Central error handler. Express 5 also sends errors thrown in async routes here.
// Express recognises error handlers by their 4 arguments, so `next` must stay.
// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  // Malformed JSON from a client is a 400, not a server error.
  const statusCode = err.statusCode || err.status || 500;
  const isProduction = process.env.NODE_ENV === 'production';

  if (statusCode >= 500) {
    console.error('❌', err);
  }

  res.status(statusCode).json({
    success: false,
    code: err.code && typeof err.code === 'string' && statusCode < 500 ? err.code : undefined,
    message: statusCode >= 500 && isProduction ? 'Internal server error' : err.message,
    ...(err.details ? { details: err.details } : {}),
    ...(isProduction ? {} : { stack: err.stack }),
  });
};

module.exports = errorHandler;
