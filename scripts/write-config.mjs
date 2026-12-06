// Writes public/config.json, which the app reads at startup to learn where the API gateway and the Automation micro-frontend are.
// The address comes from the API_GATEWAY_URL environment variable or from a .env file (the variable wins):
//   API_GATEWAY_URL=https://api.example.com
// AUTOMATION_REMOTE_URL (same two places) is the address of the Automation remote's remoteEntry.json, for example
//   AUTOMATION_REMOTE_URL=http://localhost:4400/remoteEntry.json
// API_DOCS_URL (same two places) is the address of the API docs site (api-docs/), for example http://localhost:4500; empty hides the link.
// Empty AUTOMATION_REMOTE_URL means the Automation module is not offered (no sidebar item, no Automation tabs).
// Without it the file says "same site" and /api calls go to the page's own host (use proxy.conf.js or a rewrite).
// Runs before `npm start` and `npm run build`. The Docker image writes the same file from the variable at container start.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

function fromEnvFile(name) {
  if (!existsSync('.env')) {
    return undefined;
  }
  for (const line of readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const match = line.match(new RegExp(`^\\s*${name}\\s*=\\s*(.*?)\\s*$`));
    if (match) {
      return match[1].replace(/^["']|["']$/g, '');
    }
  }
  return undefined;
}

const url = (process.env.API_GATEWAY_URL ?? fromEnvFile('API_GATEWAY_URL') ?? '').trim().replace(/\/+$/, '');
const remote = (process.env.AUTOMATION_REMOTE_URL ?? fromEnvFile('AUTOMATION_REMOTE_URL') ?? '').trim();
const docs = (process.env.API_DOCS_URL ?? fromEnvFile('API_DOCS_URL') ?? '').trim().replace(/\/+$/, '');
mkdirSync('public', { recursive: true });
writeFileSync('public/config.json', JSON.stringify({ apiBaseUrl: url, automationRemoteUrl: remote, apiDocsUrl: docs }, null, 2) + '\n');
console.log(url ? `API gateway: ${url}` : 'API gateway: not set, /api calls stay on this site');
console.log(remote ? `Automation remote: ${remote}` : 'Automation remote: not set, the Automation module is hidden');
