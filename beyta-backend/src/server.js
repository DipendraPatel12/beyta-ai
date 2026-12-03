const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env'), quiet: true });

const { connectDB } = require('./config/db');
const app = require('./app');

const HOST = process.env.HOST || '127.0.0.1';
const PORT = process.env.PORT || 4100;

const start = async () => {
  await connectDB();

  app.listen(PORT, HOST, () => {
    console.log(`🚀 Server running on http://${HOST}:${PORT}`);
  });
};

start();
