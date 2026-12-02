// Central error handler. Express 5 also sends errors thrown in async routes here.
// Express recognises error handlers by their 4 arguments, so `next` must stay.
// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  const statusCode = err.statusCode || err.status || 500;
  const isProduction = process.env.NODE_ENV === 'production';

  if (statusCode >= 500) {
    console.error('❌', err);
  }

  res.status(statusCode).json({
    success: false,
    message: statusCode >= 500 && isProduction ? 'Internal server error' : err.message,
    ...(isProduction ? {} : { stack: err.stack }),
  });
};

module.exports = errorHandler;
