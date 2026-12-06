import { ChangeDetectionStrategy, Component, Type, inject, input, signal } from '@angular/core';
import { NgComponentOutlet } from '@angular/common';

import { AutomationRemote } from '../../core/automation/automation-remote';

/**
 * The runs of workflows caused by events on one task or one project. The list itself lives in the Automation micro-frontend
 * (RecordRunsComponent); this wrapper loads it and says so quietly when it cannot be loaded.
 */
@Component({
  selector: 'py-automation-runs',
  imports: [NgComponentOutlet],
  template: `
    @if (component(); as c) {
      <ng-container *ngComponentOutlet="c; inputs: { subjectId: subjectId(), projectId: projectId(), noun: noun(), backLabel: backLabel() }" />
    } @else if (failed()) {
      <p class="note" role="status">The Automation module is not available right now. Try again in a moment.</p>
    }
  `,
  styles: `.note { color: var(--py-ink-muted); font-size: 13px; padding: 16px 4px; }`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AutomationRuns {
  readonly subjectId = input('');
  readonly projectId = input('');
  readonly noun = input.required<string>();
  readonly backLabel = input.required<string>();

  protected readonly component = signal<Type<unknown> | null>(null);
  protected readonly failed = signal(false);

  constructor() {
    inject(AutomationRemote)
      .loadRecordRuns()
      .then((c) => (c ? this.component.set(c) : this.failed.set(true)));
  }
}
