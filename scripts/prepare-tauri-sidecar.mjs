import { chmodSync, copyFileSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { resolve } from 'node:path';

const rootDir = process.cwd();
const tauriBinariesDir = resolve(rootDir, 'src-tauri', 'binaries');
const ext = process.platform === 'win32' ? '.exe' : '';
const sourceNode = process.execPath;

function detectTargetTriple() {
  try {
    return execSync('rustc --print host-tuple', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    try {
      const rustInfo = execSync('rustc -vV', { stdio: ['ignore', 'pipe', 'ignore'] }).toString();
      const match = /host:\s+(\S+)/.exec(rustInfo);
      if (match) {
        return match[1];
      }
    } catch {
      // Ignore and fallback to platform/arch mapping below.
    }

    const fallbackTriples = {
      'darwin-arm64': 'aarch64-apple-darwin',
      'darwin-x64': 'x86_64-apple-darwin',
      'linux-arm64': 'aarch64-unknown-linux-gnu',
      'linux-x64': 'x86_64-unknown-linux-gnu',
      'win32-arm64': 'aarch64-pc-windows-msvc',
      'win32-x64': 'x86_64-pc-windows-msvc',
    };

    const key = `${process.platform}-${process.arch}`;
    const triple = fallbackTriples[key];
    if (!triple) {
      throw new Error(
        `[tauri:prepare-sidecar] Could not detect Rust target triple and no fallback is defined for ${key}`,
      );
    }
    return triple;
  }
}

if (!existsSync(sourceNode)) {
  throw new Error(`[tauri:prepare-sidecar] Node executable not found at ${sourceNode}`);
}

const targetTriple = detectTargetTriple();
const sidecarFilename = `backend-node-${targetTriple}${ext}`;
const sidecarDestination = resolve(tauriBinariesDir, sidecarFilename);

mkdirSync(tauriBinariesDir, { recursive: true });
for (const entry of readdirSync(tauriBinariesDir)) {
  if (entry.startsWith('backend-node-')) {
    rmSync(resolve(tauriBinariesDir, entry), { force: true });
  }
}

copyFileSync(sourceNode, sidecarDestination);
if (process.platform !== 'win32') {
  chmodSync(sidecarDestination, 0o755);
}

console.log(`[tauri:prepare-sidecar] Copied ${sourceNode} -> ${sidecarDestination}`);
