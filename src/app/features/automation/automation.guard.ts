import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { AutomationRemote } from '../../core/automation/automation-remote';
import { ActivePortalService } from '../../core/portal/active-portal.service';

/** The Automation pages need the Automation module to be deployed and AUTOMATION_VIEW; otherwise back to the portal's home. */
export const automationGuard: CanActivateFn = () => {
  const active = inject(ActivePortalService);
  return inject(AutomationRemote).available() || inject(Router).parseUrl(`/p/${active.portal()?.slug ?? ''}`);
};
