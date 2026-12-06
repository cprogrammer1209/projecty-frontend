import { ChangeDetectionStrategy, Component, ViewEncapsulation, input, signal } from '@angular/core';

import { Icon } from '../../../shared/ui/icon/icon';

/** A block of code or JSON with a copy button. */
@Component({
  selector: 'py-code-block',
  imports: [Icon],
  template: `
    <div class="cb">
      <button type="button" class="btn ghost cb-copy" [attr.aria-label]="'Copy ' + label()" (click)="copy()">
        <py-icon [name]="copied() ? 'check' : 'copy'" />{{ copied() ? 'Copied' : 'Copy' }}
      </button>
      <pre class="mono"><code>{{ code() }}</code></pre>
    </div>
  `,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CodeBlock {
  readonly code = input.required<string>();
  readonly label = input('code');
  protected readonly copied = signal(false);

  protected async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.code());
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 1500);
    } catch {
      /* the text stays selectable for a manual copy */
    }
  }
}
