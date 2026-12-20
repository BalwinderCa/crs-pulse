#!/usr/bin/env node
// Connects the admin.crspulse.com dashboard to RevenueCat (read-only). Run once in your own
// terminal from the repo root:
//
//   node scripts/revenuecat-setup.mjs
//
// First create a v2 secret API key in RevenueCat → project IRCC Tracker → API keys → "+ New secret
// API key", API version V2, with only "Charts & metrics: read" (read-only). Also copy the project ID
// (proj…) from the URL or Project settings. The script asks for both (the key is not echoed), checks
// RevenueCat answers, prints the current numbers, and stores REVENUECAT_API_KEY and
// REVENUECAT_PROJECT_ID in Vercel Production. Redeploy afterwards.
import { spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import { revenuecatStats } from '../api/_revenuecat.mjs';

const who = spawnSync('vercel', ['whoami'], { encoding: 'utf8' }).stdout.trim();
if (who !== 'developeryxe-5778') {
  console.error(`Vercel CLI is logged in as "${who}". Log in as developeryxe-5778 (owner of team CRS Tracker, project crs-pulse) first (vercel login).`);
  process.exit(1);
}

const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
const ask = (q, hidden) => new Promise((res) => {
  if (hidden) { rl._writeToOutput = (s) => { if (s.includes(q)) process.stdout.write(s); }; }
  rl.question(q, (a) => { if (hidden) process.stdout.write('\n'); res(a.trim()); });
});
const projectId = await ask('RevenueCat project ID (proj…): ');
const key = await ask('v2 secret API key (sk_…): ', true);
rl.close();
if (!projectId || !key) { console.error('Both values are required.'); process.exit(1); }

const env = { REVENUECAT_PROJECT_ID: projectId, REVENUECAT_API_KEY: key };
try {
  const s = (await revenuecatStats(env)).currencies.USD;
  console.log('RevenueCat answered:');
  for (const k of s.order) console.log(`  ${s.metrics[k].name}: ${s.metrics[k].value}`);
} catch (e) { console.error(`Check failed: ${e.message}`); process.exit(1); }

console.log('\nSaving to Vercel (Production):');
for (const [name, value] of Object.entries(env)) {
  spawnSync('vercel', ['env', 'rm', name, 'production', '--yes'], { stdio: 'ignore' });
  const r = spawnSync('vercel', ['env', 'add', name, 'production'], { input: value, stdio: ['pipe', 'ignore', 'inherit'] });
  if (r.status !== 0) { console.error(`vercel env add ${name} failed`); process.exit(1); }
  console.log(`  ${name} saved`);
}
console.log('\nDone. Redeploy (vercel deploy --prod) so the dashboard picks it up.');
