// An error that carries an HTTP status and a short machine-readable code.
// The central error handler (middlewares/error.middleware.js) turns it into a JSON reply.
class HttpError extends Error {
  constructor(statusCode, message, code = 'error', details) {
    super(message);
    this.name = 'HttpError';
    this.statusCode = statusCode;
    this.code = code;
    if (details !== undefined) this.details = details;
  }
}

module.exports = { HttpError };
