import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { injectMmLanguage } from '@meshmakers/shared-ui';
import { injectAiConsoleMessages } from '../ai-console.messages';

/**
 * Two-bar usage indicator (daily + monthly) with threshold colour state.
 * Inputs are unit-agnostic counts and caps; the component does not parse the
 * tenant's `AiQuotaLimit` itself — the host is expected to feed numbers the
 * adapter already aggregated.
 */
@Component({
  selector: 'mm-ai-quota-indicator',
  imports: [],
  templateUrl: './ai-quota-indicator.component.html',
  styleUrl: './ai-quota-indicator.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AiQuotaIndicatorComponent {
  readonly dailyConsumed = input.required<number>();
  readonly dailyCap = input.required<number>();
  readonly monthlyConsumed = input<number | null>(null);
  readonly monthlyCap = input<number | null>(null);

  /** Component texts in the host language (`MM.AI_CONSOLE.QUOTA`; AB#10963). */
  protected readonly m = injectAiConsoleMessages();
  private readonly language = injectMmLanguage();

  /** "consumed / cap (percent)" with the numbers in the host language. */
  protected count(consumed: number | null, cap: number | null, percent: number | null): string {
    const n = new Intl.NumberFormat(this.language());
    const p = new Intl.NumberFormat(this.language(), { style: 'percent', maximumFractionDigits: 0 });
    return `${n.format(consumed ?? 0)} / ${n.format(cap ?? 0)} (${p.format((percent ?? 0) / 100)})`;
  }

  protected readonly dailyPercent = computed(() =>
    this.percent(this.dailyConsumed(), this.dailyCap()),
  );
  protected readonly monthlyPercent = computed(() => {
    const consumed = this.monthlyConsumed();
    const cap = this.monthlyCap();
    if (consumed == null || cap == null) {
      return null;
    }
    return this.percent(consumed, cap);
  });

  protected readonly dailyState = computed(() => this.toState(this.dailyPercent()));
  protected readonly monthlyState = computed(() => {
    const pct = this.monthlyPercent();
    return pct == null ? null : this.toState(pct);
  });

  private percent(consumed: number, cap: number): number {
    if (cap <= 0) {
      return 0;
    }
    return Math.min(100, Math.round((consumed / cap) * 100));
  }

  private toState(percent: number): 'ok' | 'warning' | 'critical' {
    if (percent >= 100) {
      return 'critical';
    }
    if (percent >= 80) {
      return 'warning';
    }
    return 'ok';
  }
}
