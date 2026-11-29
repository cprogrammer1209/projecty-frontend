// Writes public/config.json, which the app reads at startup to learn where the API gateway is.
// The address comes from the API_GATEWAY_URL environment variable or from a .env file (the variable wins):
//   API_GATEWAY_URL=https://api.example.com
// Without it the file says "same site" and /api calls go to the page's own host (use proxy.conf.js or a rewrite).
// Runs before `npm start` and `npm run build`. The Docker image writes the same file from the variable at container start.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

function fromEnvFile() {
  if (!existsSync('.env')) {
    return undefined;
  }
  for (const line of readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*API_GATEWAY_URL\s*=\s*(.*?)\s*$/);
    if (match) {
      return match[1].replace(/^["']|["']$/g, '');
    }
  }
  return undefined;
}

const url = (process.env.API_GATEWAY_URL ?? fromEnvFile() ?? '').trim().replace(/\/+$/, '');
mkdirSync('public', { recursive: true });
writeFileSync('public/config.json', JSON.stringify({ apiBaseUrl: url }, null, 2) + '\n');
console.log(url ? `API gateway: ${url}` : 'API gateway: not set, /api calls stay on this site');
