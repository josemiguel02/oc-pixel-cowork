import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const rootDir = process.cwd();
const serverDir = resolve(rootDir, 'server');
const serverDistDir = resolve(serverDir, 'dist');
const serverNodeModulesDir = resolve(serverDir, 'node_modules');
const rootNodeModulesDir = resolve(rootDir, 'node_modules');
const serverPackageJson = resolve(serverDir, 'package.json');
const tauriBackendDir = resolve(rootDir, 'src-tauri', 'backend');

function assertExists(path, label) {
  if (!existsSync(path)) {
    throw new Error(`[tauri:prepare-backend] Missing ${label}: ${path}`);
  }
}

assertExists(serverDistDir, 'server dist output. Run `npm run build:server` first');
assertExists(serverPackageJson, 'server package.json');

const runtimeNodeModulesDir = existsSync(serverNodeModulesDir) ? serverNodeModulesDir : rootNodeModulesDir;
assertExists(runtimeNodeModulesDir, 'server dependencies. Run `npm install` first');

rmSync(tauriBackendDir, { force: true, recursive: true });
mkdirSync(tauriBackendDir, { recursive: true });

cpSync(serverDistDir, resolve(tauriBackendDir, 'dist'), { recursive: true });
cpSync(runtimeNodeModulesDir, resolve(tauriBackendDir, 'node_modules'), {
  recursive: true,
  dereference: true,
});
cpSync(serverPackageJson, resolve(tauriBackendDir, 'package.json'));

console.log(
  `[tauri:prepare-backend] Copied runtime backend into ${tauriBackendDir} (node_modules source: ${runtimeNodeModulesDir})`,
);
