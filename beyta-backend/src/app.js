// Builds the Express app (no listening here, so tests can use it directly).
const express = require('express');
const routes = require('./routes');
const notFound = require('./middlewares/not-found.middleware');
const errorHandler = require('./middlewares/error.middleware');

const app = express();

// No CORS: browsers never call Node. Only the WordPress plugin does, from the same machine.
app.disable('x-powered-by');

// Keep the raw bytes: the signature check hashes exactly what was sent.
app.use(
  express.json({
    limit: '100kb',
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

app.use('/api', routes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
