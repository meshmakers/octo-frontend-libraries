import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AssistantProposal } from '@meshmakers/shared-ui/assistant-core';
import { AssistantProposalCardComponent } from './assistant-proposal-card.component';

const PROPOSAL: AssistantProposal = {
  id: 'p1', title: 'Update finapi-adapter to r1.0.11 and redeploy', toolName: 'deploy_adapter', writes: true,
  description: 'Recorded in the audit log', parameters: [{ name: 'adapter', value: 'finapi-adapter' }, { name: 'version', value: 'r1.0.11' }]
};

describe('AssistantProposalCardComponent', () => {
  let fixture: ComponentFixture<AssistantProposalCardComponent>;
  let element: HTMLElement;

  beforeEach(() => {
    fixture = TestBed.createComponent(AssistantProposalCardComponent);
    fixture.componentRef.setInput('proposal', PROPOSAL);
    fixture.detectChanges();
    element = fixture.nativeElement as HTMLElement;
  });

  const buttons = (): HTMLButtonElement[] => Array.from(element.querySelectorAll('button'));

  it('renders title, write marker, parameter table and tool', () => {
    expect(element.querySelector('.proposal-head')?.textContent).toContain('writes to the tenant');
    expect(element.querySelector('.proposal-title')?.textContent).toContain('r1.0.11');
    expect(Array.from(element.querySelectorAll('dt')).map(dt => dt.textContent)).toEqual(['adapter', 'version']);
    expect(element.querySelector('.proposal-meta')?.textContent).toContain('deploy_adapter');
    expect(buttons().map(b => b.textContent?.trim())).toEqual(['Run', 'Edit', 'Discard']);
  });

  it('only emits Run / Edit / Discard', () => {
    const emitted: string[] = [];
    fixture.componentInstance.run.subscribe(p => emitted.push(`run:${p.id}`));
    fixture.componentInstance.edit.subscribe(p => emitted.push(`edit:${p.id}`));
    fixture.componentInstance.discard.subscribe(p => emitted.push(`discard:${p.id}`));
    buttons().forEach(button => button.click());
    expect(emitted).toEqual(['run:p1', 'edit:p1', 'discard:p1']);
  });

  it('replaces the buttons with the decision once settled', () => {
    fixture.componentRef.setInput('decision', 'discard');
    fixture.detectChanges();
    expect(buttons()).toEqual([]);
    expect(element.querySelector('[role="status"]')?.textContent).toBe('Discarded');
  });

  describe('focus after a decision (AB#9576)', () => {
    beforeEach(() => document.body.appendChild(element));
    afterEach(() => element.remove());

    const button = (label: string): HTMLButtonElement => buttons().find(b => b.textContent?.trim() === label)!;

    async function settle(decision: 'run' | 'discard', outcome: object | null): Promise<void> {
      fixture.componentRef.setInput('decision', decision);
      fixture.componentRef.setInput('outcome', outcome);
      fixture.detectChanges();
      await fixture.whenStable();
    }

    it('Run moves the focus from the removed button to the decision text', async () => {
      button('Run').focus();
      button('Run').click();
      await settle('run', { status: 'executing' });

      expect(document.activeElement).toBe(element.querySelector('[data-testid="proposal-outcome"]'));
    });

    it('a refusal with Ask again focuses Ask again', async () => {
      button('Run').focus();
      button('Run').click();
      await settle('run', { status: 'refused', message: 'stale', askAgain: true });

      expect(document.activeElement).toBe(element.querySelector('[data-testid="proposal-ask-again"]'));
    });

    it('Discard without a backend outcome focuses the decision label', async () => {
      button('Discard').focus();
      button('Discard').click();
      await settle('discard', null);

      expect(document.activeElement?.textContent).toBe('Discarded');
    });

    it('leaves a focus elsewhere alone (e.g. the typed confirmation dialog)', async () => {
      const dialogInput = document.body.appendChild(document.createElement('input'));
      button('Run').click();
      dialogInput.focus();
      await settle('run', { status: 'executing' });

      expect(document.activeElement).toBe(dialogInput);
      dialogInput.remove();
    });

    it('never moves the focus for a decision this card did not make (restored conversation)', async () => {
      await settle('run', { status: 'executed' });

      expect(document.activeElement).toBe(document.body);
    });
  });
});
