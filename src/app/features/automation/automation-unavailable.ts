import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Routes } from '@angular/router';

/** Shown instead of the Automation pages when the Automation micro-frontend cannot be loaded. */
@Component({
  selector: 'py-automation-unavailable',
  template: `
    <section class="panel">
      <h2>Automation is not available right now</h2>
      <p>The Automation module could not be loaded. Everything else keeps working. Reload the page in a moment.</p>
    </section>
  `,
  styles: `
    .panel { max-width: 560px; margin: 48px auto; padding: 24px; border: 1px solid var(--py-border); border-radius: 10px; background: var(--py-surface-0); }
    h2 { font: 600 16px/24px var(--py-font-ui); margin-bottom: 6px; }
    p { color: var(--py-ink-muted); font-size: 13px; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AutomationUnavailable {}

export const UNAVAILABLE_ROUTES: Routes = [{ path: '**', title: 'Automation · ProjectY', data: { crumb: 'Automation' }, component: AutomationUnavailable }];
