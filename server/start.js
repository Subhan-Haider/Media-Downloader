const { spawn, execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const rootDir = path.resolve(__dirname, '..');
const isWindows = process.platform === 'win32';
const rustBinaryPath = path.join(
  rootDir,
  'rust-server',
  'target',
  'release',
  isWindows ? 'rust-server.exe' : 'rust-server'
);

// 1. Ensure Rust binary exists
if (!fs.existsSync(rustBinaryPath)) {
  console.log('🦀 Rust release binary not found. Building with cargo --release...');
  try {
    execSync('cargo build --release --manifest-path rust-server/Cargo.toml', {
      cwd: rootDir,
      stdio: 'inherit',
    });
    console.log('✅ Rust build complete!');
  } catch (err) {
    console.error('❌ Failed to build Rust binary:', err.message);
    process.exit(1);
  }
}

console.log('🚀 Starting Media Downloader Server (Rust Backend + Next.js Frontend)...');

// 2. Spawn Rust Backend (port 4000)
const rustProcess = spawn(rustBinaryPath, [], {
  cwd: rootDir,
  env: { ...process.env, PORT: '4000', RUST_LOG: 'info' },
  stdio: 'inherit',
});

rustProcess.on('error', (err) => {
  console.error('❌ Rust process error:', err);
});

// 3. Spawn Next.js Frontend (port 3000)
const npmCmd = isWindows ? 'npm.cmd' : 'npm';
const nextProcess = spawn(npmCmd, ['run', 'start'], {
  cwd: rootDir,
  env: {
    ...process.env,
    PORT: '3000',
    NODE_ENV: 'production',
    RUST_BACKEND_URL: 'http://127.0.0.1:4000',
  },
  stdio: 'inherit',
});

nextProcess.on('error', (err) => {
  console.error('❌ Next.js process error:', err);
});

// Handle graceful shutdown
function shutdown() {
  console.log('\n🛑 Shutting down server processes...');
  try {
    rustProcess.kill('SIGINT');
  } catch (e) {}
  try {
    nextProcess.kill('SIGINT');
  } catch (e) {}
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

