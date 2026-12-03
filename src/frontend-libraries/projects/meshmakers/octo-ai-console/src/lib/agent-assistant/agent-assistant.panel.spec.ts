import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router } from '@angular/router';
import { BreadCrumbService } from '@meshmakers/shared-services';
import { ASSISTANT_ENABLED, AssistantService } from '@meshmakers/shared-ui/assistant-core';
import { AssistantPanelComponent } from '@meshmakers/shared-ui/assistant';
import { BehaviorSubject, Subject } from 'rxjs';
import { provideAgentAssistant } from './provide-agent-assistant';
import { AgentAssistantTransport } from './agent-assistant.transport';
import { FakeAgentConversationApi } from './fake-agent-conversation-api';
import { AGENT_CONVERSATION_API } from './agent-conversation-api';

/**
 * The builder chat end to end in the panel: the real assistant service and panel, the agent
 * transport and the contract fake that continues after every confirm, as the AI service does.
 */
describe('builder chat in the assistant panel (confirm, continuation, next card)', () => {
  let fixture: ComponentFixture<AssistantPanelComponent>;
  let element: HTMLElement;
  let assistant: AssistantService;

  async function setup(continueAfterConfirm = 8): Promise<void> {
    const root = { params: {}, firstChild: null } as unknown as ActivatedRouteSnapshot;
    await TestBed.configureTestingModule({
      imports: [AssistantPanelComponent],
      providers: [
        provideAgentAssistant({ api: 'fake', fake: { continueAfterConfirm } }),
        { provide: ASSISTANT_ENABLED, useValue: true },
        { provide: Router, useValue: { events: new Subject(), url: '/t1/home', routerState: { snapshot: { root } } } },
        { provide: BreadCrumbService, useValue: { breadCrumbItems: new BehaviorSubject([]) } }
      ]
    }).compileComponents();
    assistant = TestBed.inject(AssistantService);
    assistant.open();
    fixture = TestBed.createComponent(AssistantPanelComponent);
    element = fixture.nativeElement as HTMLElement;
    document.body.appendChild(element);
    await settle();
  }

  async function settle(): Promise<void> {
    for (let round = 0; round < 5; round++) {
      fixture.detectChanges();
      await fixture.whenStable();
      await new Promise(resolve => setTimeout(resolve));
    }
    fixture.detectChanges();
  }

  const cards = (): HTMLElement[] => Array.from(element.querySelectorAll<HTMLElement>('mm-assistant-proposal-card'));
  const runButton = (card: HTMLElement): HTMLButtonElement | null => card.querySelector<HTMLButtonElement>('button.btn.primary');
  const activity = (): string => element.querySelector('[data-testid="assistant-activity"]')?.textContent?.trim() ?? '';

  afterEach(() => document.body.replaceChildren());

  it('shows the continuation after Run: its text, a second card that can be run, and the state line', async () => {
    await setup();

    assistant.send('Track my pumps');
    await settle();
    expect(cards()).toHaveLength(1);
    expect(activity()).toBe('Waiting for your confirmation (1)');

    runButton(cards()[0])!.click();
    await settle();

    expect(cards()).toHaveLength(2);
    expect(cards()[0].textContent).toContain('Done');
    expect(cards()[1].textContent).toContain('Deploy the pipeline (step 1)');
    expect(element.textContent).toContain('Next step 1');
    expect(element.querySelectorAll('.msg.user')).toHaveLength(1);
    expect(activity()).toBe('Waiting for your confirmation (1)');

    const second = runButton(cards()[1]);
    expect(second).not.toBeNull();
    expect(second!.disabled).toBe(false);
    second!.click();
    await settle();

    expect(cards()).toHaveLength(3);
    expect(cards()[1].textContent).toContain('Done');
    expect(cards()[2].textContent).toContain('Deploy the pipeline (step 2)');
    expect(element.textContent).not.toContain('still running');
  });

  it('without a continuation the chat says it is done after Run', async () => {
    await setup(0);

    assistant.send('Track my pumps');
    await settle();
    runButton(cards()[0])!.click();
    await settle();

    expect(cards()).toHaveLength(1);
    expect(activity()).toBe('Done');
  });

  it('after a reload the remembered conversation reopens with its cards, the open one still runs', async () => {
    await setup();
    assistant.send('Track my pumps');
    await settle();
    runButton(cards()[0])!.click();
    await settle();
    const sessionId = TestBed.inject(AgentAssistantTransport).activeSessionId()!;
    const api = TestBed.inject(AGENT_CONVERSATION_API) as FakeAgentConversationApi;
    document.body.replaceChildren();
    TestBed.resetTestingModule();

    // A new page with the same backend.
    const root = { params: {}, firstChild: null } as unknown as ActivatedRouteSnapshot;
    await TestBed.configureTestingModule({
      imports: [AssistantPanelComponent],
      providers: [
        provideAgentAssistant({ api: 'fake' }),
        { provide: AGENT_CONVERSATION_API, useValue: api },
        { provide: ASSISTANT_ENABLED, useValue: true },
        { provide: Router, useValue: { events: new Subject(), url: '/t1/home', routerState: { snapshot: { root } } } },
        { provide: BreadCrumbService, useValue: { breadCrumbItems: new BehaviorSubject([]) } }
      ]
    }).compileComponents();
    assistant = TestBed.inject(AssistantService);
    assistant.open();
    fixture = TestBed.createComponent(AssistantPanelComponent);
    element = fixture.nativeElement as HTMLElement;
    document.body.appendChild(element);

    expect(await assistant.openSession(sessionId)).toBe(true);
    await settle();

    expect(cards()).toHaveLength(2);
    expect(cards()[0].textContent).toContain('Done');
    expect(runButton(cards()[1])).not.toBeNull();
    expect(activity()).toBe('Waiting for your confirmation (1)');
    runButton(cards()[1])!.click();
    await settle();
    expect(cards()).toHaveLength(3);
  });
});
