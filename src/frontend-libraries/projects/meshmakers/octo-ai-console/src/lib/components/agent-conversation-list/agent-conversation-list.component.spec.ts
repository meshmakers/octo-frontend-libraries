import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AgentConversationSummaryDto } from '../../agent-assistant/agent-contract';
import { AgentConversationListComponent } from './agent-conversation-list.component';

const AGENT = { agentRtId: 'a1', wellKnownName: 'builder-agent', name: 'System Builder', version: 1, writeMode: 'Propose' as const };

function conversation(sessionId: string, state: AgentConversationSummaryDto['state'], title = `Build ${sessionId}`): AgentConversationSummaryDto {
  return { sessionId, title, agent: AGENT, createdAt: '2026-12-02T17:00:00Z', lastActivityAt: '2026-12-02T17:51:00Z', state, openProposals: state === 'AwaitingConfirmation' ? 2 : 0 };
}

describe('AgentConversationListComponent', () => {
  let fixture: ComponentFixture<AgentConversationListComponent>;

  function render(conversations: AgentConversationSummaryDto[], activeSessionId: string | null = null): HTMLElement {
    TestBed.configureTestingModule({ imports: [AgentConversationListComponent] });
    fixture = TestBed.createComponent(AgentConversationListComponent);
    fixture.componentRef.setInput('conversations', conversations);
    fixture.componentRef.setInput('activeSessionId', activeSessionId);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows title, agent and state of each conversation and marks the active one', () => {
    const element = render([conversation('s1', 'Running'), conversation('s2', 'AwaitingConfirmation'), conversation('s3', 'Idle', '')], 's2');

    const rows = Array.from(element.querySelectorAll('li'));
    expect(rows.map(row => row.querySelector('.mm-agent-conversation-list__title')?.textContent?.trim()))
      .toEqual(['Build s1', 'Build s2', 'Conversation']);
    expect(rows.map(row => row.querySelector('.mm-agent-conversation-list__state')?.textContent?.trim()))
      .toEqual(['Working', 'Waiting for confirmation', 'Done']);
    expect(rows[0].textContent).toContain('System Builder');
    expect(rows[1].classList).toContain('mm-agent-conversation-list__row--active');
  });

  it('continues a conversation with an icon action that names it', () => {
    const element = render([conversation('s1', 'Idle')]);
    const continued: string[] = [];
    fixture.componentInstance.continueRequested.subscribe(id => continued.push(id));

    const action = element.querySelector<HTMLButtonElement>('[data-testid="agent-conversation-continue"]')!;
    expect(action.getAttribute('aria-label')).toBe('Continue “Build s1” in the builder chat');
    expect(action.querySelector('svg')).not.toBeNull();
    expect(action.textContent?.trim()).toBe('');
    action.click();

    expect(continued).toEqual(['s1']);
  });

  it('says so when there is no conversation', () => {
    expect(render([]).textContent).toContain('No builder conversations yet.');
  });
});
