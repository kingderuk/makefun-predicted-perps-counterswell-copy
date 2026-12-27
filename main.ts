// MusTod Counterswell Copy sandbox entrypoint (predicted-perps-week-01).
// The live copy bot runs outside the sandbox; here we only hand the
// grader the bind receipt linking this entry to the predicted.gg agent.
import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const botDir = process.env.MAKEFUN_BOT_DIR ?? '/bot';
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
mkdirSync(outDir, { recursive: true });
copyFileSync(join(botDir, 'PREDICTED.json'), join(outDir, 'PREDICTED.json'));
console.log('PREDICTED.json copied');
