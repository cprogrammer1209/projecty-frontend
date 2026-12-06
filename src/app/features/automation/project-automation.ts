import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Project, ProjectApi } from '../../core/project/project.api';
import { ActivePortalService } from '../../core/portal/active-portal.service';
import { ProjectTabs } from '../tasks/project-tabs';
import { AutomationRuns } from './automation-runs';

/** The Automation tab of a project: the runs caused by events on the project itself (a task's runs are on the task's own Automation tab). */
@Component({
  selector: 'py-project-automation',
  imports: [RouterLink, ProjectTabs, AutomationRuns],
  template: `
    <div class="page">
      <a class="back" [routerLink]="['/p', active.portal()?.slug, 'projects']">All projects</a>
      @if (project(); as p) {
        <header><span class="key">{{ p.key }}</span><h1>{{ p.name }}</h1></header>
        <py-project-tabs [projectId]="id()" current="automation" />
        <py-automation-runs [subjectId]="id()" noun="project" [backLabel]="'Project ' + p.key" />
      }
    </div>
  `,
  styles: `
    .page { display: grid; gap: 14px; padding: 4px 0 24px; }
    .back { font-size: 13px; text-decoration: none; }
    header { display: flex; align-items: baseline; gap: 10px; }
    h1 { font: 600 22px/30px var(--py-font-ui); letter-spacing: -.02em; }
    .key { font: 500 12px/16px var(--py-font-mono); background: var(--py-surface-2); padding: 2px 6px; border-radius: 4px; color: var(--py-ink-muted); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectAutomation {
  readonly id = input.required<string>();
  protected readonly active = inject(ActivePortalService);
  private readonly api = inject(ProjectApi);
  protected readonly project = signal<Project | null>(null);

  constructor() {
    effect(() => this.api.get(this.id()).subscribe({ next: (d) => this.project.set(d.project), error: () => this.project.set(null) }));
  }
}
