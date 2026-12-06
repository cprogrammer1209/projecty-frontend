import { initFederation } from '@angular-architects/native-federation';

// The Automation micro-frontend is attached later, from the address in /config.json (see core/automation/automation-remote.ts),
// so there is no static manifest of remotes.
initFederation()
  .catch(err => console.error(err))
  .then(_ => import('./bootstrap'))
  .catch(err => console.error(err));
