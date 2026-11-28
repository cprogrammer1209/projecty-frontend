// Where `ng serve` sends /api calls: the API gateway. Override with API_GATEWAY_URL, for example
//   API_GATEWAY_URL=https://api.example.com npx ng serve
// The gateway decides which backend service answers, so this is the only backend address the app needs.
const target = process.env.API_GATEWAY_URL || 'http://localhost:8080';

module.exports = {
  '/api': {
    target,
    secure: false,
    changeOrigin: true,
  },
};
