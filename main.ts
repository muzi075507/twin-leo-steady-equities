// Sandbox entrypoint: copy the bind receipt to the output directory.
// The live bot runs outside the sandbox (node/bot.mjs) with its own key.
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
mkdirSync(outDir, { recursive: true });
copyFileSync(resolve(here, 'PREDICTED.json'), resolve(outDir, 'PREDICTED.json'));
console.log('PREDICTED.json copied to', outDir);
