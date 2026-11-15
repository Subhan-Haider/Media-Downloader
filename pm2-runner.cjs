const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const isWin = process.platform === 'win32';
const rustBinName = isWin ? 'rust-server.exe' : 'rust-server';
const rustBinPath = path.join(__dirname, 'rust-server', 'target', 'release', rustBinName);

let rustProc = null;
function startRust() {
  if (fs.existsSync(rustBinPath)) {
    console.log(`[pm2-runner] Starting Rust acceleration engine on port 4000...`);
    rustProc = spawn(rustBinPath, [], {
      cwd: path.join(__dirname, 'rust-server'),
      env: {
        ...process.env,
        PORT: '4000',
        RUST_LOG: process.env.RUST_LOG || 'info',
      },
      stdio: 'inherit',
    });

    rustProc.on('exit', (code) => {
      console.warn(`[pm2-runner] Rust engine exited with code ${code}. Restarting in 3s...`);
      rustProc = null;
      setTimeout(startRust, 3000);
    });
  } else {
    console.log(`[pm2-runner] Rust binary not found at ${rustBinPath}, running with Node.js fast engines.`);
  }
}

startRust();

console.log('[pm2-runner] Starting Next.js frontend/API server...');
const proc = spawn("npm start", [], { stdio: 'inherit', shell: true, cwd: __dirname });
proc.on('exit', code => process.exit(code || 0));

function cleanup() {
  if (rustProc) {
    try { rustProc.kill('SIGTERM'); } catch (e) {}
  }
  try { proc.kill('SIGTERM'); } catch (e) {}
}

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);
