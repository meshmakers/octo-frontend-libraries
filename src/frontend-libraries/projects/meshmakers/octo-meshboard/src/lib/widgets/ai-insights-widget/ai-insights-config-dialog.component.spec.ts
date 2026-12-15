import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { WindowRef } from '@progress/kendo-angular-dialog';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import DE from '../../../../i18n/de.json';
import { AiInsightsConfigDialogComponent, AiInsightsConfigResult } from './ai-insights-config-dialog.component';
import { WidgetRegistryService } from '../../services/widget-registry.service';
import { registerDefaultWidgets } from '../../registrations/default-widget-registrations';
import { AiInsightsWidgetConfig } from '../../models/meshboard.models';

/**
 * The prompt field of the AI insights configuration (AB#6082): the default prompt is shown in the UI
 * language and is never stored as the user's prompt; a prompt the user entered is stored as entered.
 */
describe('AiInsightsConfigDialogComponent — prompt', () => {
  const language = signal('en');
  let fixture: ComponentFixture<AiInsightsConfigDialogComponent>;
  let close: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    language.set('en');
    close = vi.fn();
    TestBed.configureTestingModule({
      imports: [AiInsightsConfigDialogComponent],
      providers: [
        provideNoopAnimations(),
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) },
        { provide: WindowRef, useValue: { close } }
      ]
    });
    fixture = TestBed.createComponent(AiInsightsConfigDialogComponent);
    fixture.detectChanges();
  });

  function promptField(): HTMLTextAreaElement {
    return (fixture.nativeElement as HTMLElement).querySelector('.system-prompt textarea') as HTMLTextAreaElement;
  }

  function saved(): AiInsightsConfigResult {
    return close.mock.calls.at(-1)![0] as AiInsightsConfigResult;
  }

  it('shows the default prompt in the UI language and follows a switch', () => {
    expect(promptField().placeholder).toContain('in English');

    language.set('de');
    fixture.detectChanges();
    expect(promptField().placeholder).toContain('auf Deutsch');
    expect(promptField().placeholder).toContain('Dashboard zum Thema Energiemanagement');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('System-Prompt');
  });

  it('saving without editing stores no prompt, also after a language switch', () => {
    language.set('de');
    fixture.detectChanges();
    fixture.componentInstance.onSave();
    expect(saved().systemPrompt).toBeUndefined();
  });

  it('does not store the unchanged default copied into the field', () => {
    language.set('de');
    fixture.detectChanges();
    fixture.componentInstance.systemPrompt = fixture.componentInstance.defaultPrompt;
    fixture.componentInstance.onSave();
    expect(saved().systemPrompt).toBeUndefined();
  });

  it('stores a prompt the user entered as entered, whatever the language', () => {
    fixture.componentInstance.systemPrompt = 'Antworte knapp.\nNur Warnungen.';
    language.set('en');
    fixture.detectChanges();
    fixture.componentInstance.onSave();
    expect(saved().systemPrompt).toBe('Antworte knapp.\nNur Warnungen.');
  });

  it('the registration opens the dialog with the stored prompt and keeps or clears it on save', () => {
    const registry = TestBed.inject(WidgetRegistryService);
    registerDefaultWidgets(registry);
    const widget = {
      id: 'ai', type: 'aiInsights', title: 'AI', col: 1, row: 1, colSpan: 3, rowSpan: 2,
      dataSource: { type: 'static' }, systemPrompt: 'Own prompt'
    } as unknown as AiInsightsWidgetConfig;

    expect(registry.getInitialConfig(widget)['systemPrompt']).toBe('Own prompt');
    expect(registry.getInitialConfig({ ...widget, systemPrompt: undefined } as AiInsightsWidgetConfig)['systemPrompt']).toBe('');

    const kept = registry.applyConfigResult(widget, { ckTypeId: '', systemPrompt: 'Own prompt' } as AiInsightsConfigResult) as AiInsightsWidgetConfig;
    expect(kept.systemPrompt).toBe('Own prompt');
    const cleared = registry.applyConfigResult(widget, { ckTypeId: '', systemPrompt: undefined } as AiInsightsConfigResult) as AiInsightsWidgetConfig;
    expect(cleared.systemPrompt).toBeUndefined();
  });
});
