const path = require('path');

const isWindows = process.platform === 'win32';
const rustBinary = isWindows 
  ? './rust-server/target/release/rust-server.exe' 
  : './rust-server/target/release/rust-server';

module.exports = {
  apps: [
    {
      name: 'rust-engine',
      script: rustBinary,
      cwd: __dirname,
      env: {
        PORT: 4000,
        RUST_LOG: 'info',
      },
      autorestart: true,
      restart_delay: 2000,
      max_memory_restart: '1G',
    },
    {
      name: 'media-downloader',
      script: 'node_modules/next/dist/bin/next',
      args: 'start',
      cwd: __dirname,
      env: {
        PORT: 3000,
        NODE_ENV: 'production',
        RUST_BACKEND_URL: 'http://127.0.0.1:4000',
      },
      autorestart: true,
      restart_delay: 2000,
      max_memory_restart: '1G',
    },
  ],
};

