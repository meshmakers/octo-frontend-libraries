import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DialogRef, DialogService } from '@progress/kendo-angular-dialog';
import { AssetRepoService, JobManagementService } from '@meshmakers/octo-services';
import { ConfirmationService, ImportStrategyDialogService, MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import DE from '../../../../i18n/de.json';
import { expectIconButtonsAccessible } from '@meshmakers/shared-ui/testing';
import { MeshBoardManagerDialogComponent } from './meshboard-manager-dialog.component';
import { of } from 'rxjs';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import { MESHBOARD_TEXT_RESOLVER, MeshBoardTextRequest } from '../../utils/meshboard-labels';

/** Row actions and delete confirmation of the MeshBoard manager (AB#5580). */
describe('MeshBoardManagerDialogComponent — actions (AB#5580)', () => {
  let stateService: {
    availableMeshBoards: ReturnType<typeof signal>;
    persistedMeshBoardId: ReturnType<typeof signal>;
    refreshMeshBoardList: ReturnType<typeof vi.fn>;
    deleteMeshBoard: ReturnType<typeof vi.fn>;
  };
  let confirmation: { showDangerConfirm: ReturnType<typeof vi.fn> };

  async function create(): Promise<HTMLElement> {
    stateService = {
      availableMeshBoards: signal([{ rtId: 'b1', name: 'Plant Overview', description: '' }]),
      persistedMeshBoardId: signal<string | null>(null),
      refreshMeshBoardList: vi.fn().mockResolvedValue(undefined),
      deleteMeshBoard: vi.fn().mockResolvedValue(undefined),
    };
    confirmation = { showDangerConfirm: vi.fn().mockResolvedValue(true) };
    TestBed.configureTestingModule({
      imports: [MeshBoardManagerDialogComponent],
      providers: [
        { provide: DialogRef, useValue: { close: vi.fn() } },
        { provide: DialogService, useValue: { open: vi.fn() } },
        { provide: MeshBoardStateService, useValue: stateService },
        { provide: AssetRepoService, useValue: {} },
        { provide: JobManagementService, useValue: {} },
        { provide: ImportStrategyDialogService, useValue: {} },
        { provide: ConfirmationService, useValue: confirmation },
      ],
    });
    const fixture = TestBed.createComponent(MeshBoardManagerDialogComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('names every icon-only action (AB#5581 guard)', async () => {
    const el = await create();
    expect(el.querySelector('button[aria-label="Delete MeshBoard Plant Overview"]')).not.toBeNull();
    expectIconButtonsAccessible(el);
  });

  it('deletes only after the danger confirmation naming the board', async () => {
    const el = await create();
    (el.querySelector('button[aria-label="Delete MeshBoard Plant Overview"]') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(stateService.deleteMeshBoard).toHaveBeenCalledWith('b1'));
    expect(confirmation.showDangerConfirm).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Delete MeshBoard Plant Overview?',
      targetName: 'Plant Overview',
      confirmText: 'Delete MeshBoard',
    }));
  });

  it('keeps the board when the confirmation is cancelled', async () => {
    const el = await create();
    confirmation.showDangerConfirm.mockResolvedValue(false);
    (el.querySelector('button[aria-label="Delete MeshBoard Plant Overview"]') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(confirmation.showDangerConfirm).toHaveBeenCalled());
    await Promise.resolve();
    expect(stateService.deleteMeshBoard).not.toHaveBeenCalled();
  });
});

/** The delete confirmation names the board as the list shows it (host text resolver, AB#6082). */
describe('MeshBoardManagerDialogComponent — confirmation names the translated board', () => {
  const resolver = (request: MeshBoardTextRequest): string | undefined =>
    request.kind === 'boardName' && request.rtId === 'b1' ? 'Anlagenübersicht' : undefined;

  async function create(confirmation: unknown, open: ReturnType<typeof vi.fn>): Promise<{ el: HTMLElement; deleteMeshBoard: ReturnType<typeof vi.fn> }> {
    const deleteMeshBoard = vi.fn().mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      imports: [MeshBoardManagerDialogComponent],
      providers: [
        { provide: DialogRef, useValue: { close: vi.fn() } },
        { provide: DialogService, useValue: { open } },
        {
          provide: MeshBoardStateService, useValue: {
            availableMeshBoards: signal([{ rtId: 'b1', name: 'Plant Overview', description: '' }]),
            persistedMeshBoardId: signal<string | null>(null),
            refreshMeshBoardList: vi.fn().mockResolvedValue(undefined),
            deleteMeshBoard,
          }
        },
        { provide: AssetRepoService, useValue: {} },
        { provide: JobManagementService, useValue: {} },
        { provide: ImportStrategyDialogService, useValue: {} },
        { provide: ConfirmationService, useValue: confirmation },
        { provide: MESHBOARD_TEXT_RESOLVER, useValue: resolver },
      ],
    });
    // The component imports DialogModule, whose own DialogService would shadow a plain provider.
    TestBed.overrideProvider(DialogService, { useValue: { open } });
    const fixture = TestBed.createComponent(MeshBoardManagerDialogComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { el: fixture.nativeElement as HTMLElement, deleteMeshBoard };
  }

  it('uses the resolved name in the danger confirmation', async () => {
    const confirmation = { showDangerConfirm: vi.fn().mockResolvedValue(true) };
    const { el, deleteMeshBoard } = await create(confirmation, vi.fn());
    (el.querySelector('button[aria-label="Delete MeshBoard Anlagenübersicht"]') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(deleteMeshBoard).toHaveBeenCalledWith('b1'));
    expect(confirmation.showDangerConfirm).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Delete MeshBoard Anlagenübersicht?',
      targetName: 'Anlagenübersicht',
    }));
  });

  it('uses the resolved name in the fallback dialog of a host without ConfirmationService', async () => {
    const open = vi.fn().mockReturnValue({ result: of({ text: 'Delete MeshBoard' }) });
    const { el, deleteMeshBoard } = await create(null, open);
    (el.querySelector('button[aria-label="Delete MeshBoard Anlagenübersicht"]') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(deleteMeshBoard).toHaveBeenCalledWith('b1'));
    const options = open.mock.calls[0][0] as { title: string; content: string };
    expect(options.title).toBe('Delete MeshBoard Anlagenübersicht?');
    expect(options.content).toContain('Anlagenübersicht');
    expect(options.content).not.toContain('Plant Overview');
  });
});

/**
 * The delete confirmation follows the host language (AB#6082): German texts with the seeded board name
 * translated, a customer name as stored, and — in the fallback dialog of a host without
 * ConfirmationService — the German confirm button is the one that deletes. Then back to English.
 */
describe('MeshBoardManagerDialogComponent — delete confirmation in DE and EN', () => {
  const language = signal('de');
  // A seeded board stored with its generated English name; the host translates it only in German.
  const resolver = (request: MeshBoardTextRequest): string | undefined =>
    language() === 'de' && request.kind === 'boardName' && request.rtId === 'seeded' ? 'Anlagenübersicht' : undefined;

  async function create(confirmation: unknown, open: ReturnType<typeof vi.fn>) {
    const deleteMeshBoard = vi.fn().mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      imports: [MeshBoardManagerDialogComponent],
      providers: [
        { provide: DialogRef, useValue: { close: vi.fn() } },
        { provide: DialogService, useValue: { open } },
        {
          provide: MeshBoardStateService, useValue: {
            availableMeshBoards: signal([
              { rtId: 'seeded', name: 'Plant Overview', description: '' },
              { rtId: 'customer', name: 'Halle 3 Linie A', description: '' },
            ]),
            persistedMeshBoardId: signal<string | null>(null),
            refreshMeshBoardList: vi.fn().mockResolvedValue(undefined),
            deleteMeshBoard,
          }
        },
        { provide: AssetRepoService, useValue: {} },
        { provide: JobManagementService, useValue: {} },
        { provide: ImportStrategyDialogService, useValue: {} },
        { provide: ConfirmationService, useValue: confirmation },
        { provide: MESHBOARD_TEXT_RESOLVER, useValue: resolver },
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) },
      ],
    });
    // The component imports DialogModule, whose own DialogService would shadow a plain provider.
    TestBed.overrideProvider(DialogService, { useValue: { open } });
    const fixture = TestBed.createComponent(MeshBoardManagerDialogComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const clickDelete = (ariaLabel: string): void => {
      const button = el.querySelector(`button[aria-label="${ariaLabel}"]`) as HTMLButtonElement | null;
      expect(button, ariaLabel).not.toBeNull();
      button!.click();
    };
    const switchTo = (lang: string): void => {
      language.set(lang);
      fixture.detectChanges();
    };
    return { clickDelete, switchTo, deleteMeshBoard };
  }

  beforeEach(() => language.set('de'));

  it('fallback dialog: German title, content and buttons; only the German confirm deletes; English after a switch', async () => {
    const open = vi.fn();
    const { clickDelete, switchTo, deleteMeshBoard } = await create(null, open);
    interface Options { title: string; content: string; actions: { text: string }[] }

    // DE, seeded board: the translated name and German texts; the English confirm text does not delete.
    open.mockReturnValueOnce({ result: of({ text: 'Delete MeshBoard' }) });
    clickDelete('MeshBoard Anlagenübersicht löschen');
    await vi.waitFor(() => expect(open).toHaveBeenCalledTimes(1));
    const de = open.mock.calls[0][0] as Options;
    expect(de.title).toBe('MeshBoard Anlagenübersicht löschen?');
    expect(de.content).toBe('Das MeshBoard „Anlagenübersicht“ wird mit seinen Widgets, Variablen und dem Zeitfilter gelöscht. Dies kann nicht rückgängig gemacht werden.');
    expect(de.actions.map((a) => a.text)).toEqual(['Abbrechen', 'MeshBoard löschen']);

    // DE, customer board: the stored name stays untranslated; the German confirm deletes.
    open.mockReturnValueOnce({ result: of({ text: 'MeshBoard löschen' }) });
    clickDelete('MeshBoard Halle 3 Linie A löschen');
    await vi.waitFor(() => expect(deleteMeshBoard).toHaveBeenCalledWith('customer'));
    expect((open.mock.calls[1][0] as Options).title).toBe('MeshBoard Halle 3 Linie A löschen?');
    // The first (English-confirmed) request in German did not delete the seeded board.
    expect(deleteMeshBoard).toHaveBeenCalledTimes(1);

    // EN: the stored English name and English texts; the English confirm deletes.
    switchTo('en');
    open.mockReturnValueOnce({ result: of({ text: 'Delete MeshBoard' }) });
    clickDelete('Delete MeshBoard Plant Overview');
    await vi.waitFor(() => expect(deleteMeshBoard).toHaveBeenCalledWith('seeded'));
    const en = open.mock.calls[2][0] as Options;
    expect(en.title).toBe('Delete MeshBoard Plant Overview?');
    expect(en.content).toBe('The MeshBoard "Plant Overview" with its widgets, variables and time filter is deleted. This cannot be undone.');
    expect(en.actions.map((a) => a.text)).toEqual(['Cancel', 'Delete MeshBoard']);
  });

  it('danger confirmation: German texts with the translated name, English after a switch', async () => {
    const confirmation = { showDangerConfirm: vi.fn().mockResolvedValue(false) };
    const { clickDelete, switchTo } = await create(confirmation, vi.fn());

    clickDelete('MeshBoard Anlagenübersicht löschen');
    await vi.waitFor(() => expect(confirmation.showDangerConfirm).toHaveBeenCalledTimes(1));
    expect(confirmation.showDangerConfirm).toHaveBeenLastCalledWith({
      title: 'MeshBoard Anlagenübersicht löschen?',
      targetName: 'Anlagenübersicht',
      consequence: 'Das MeshBoard wird mit seinen Widgets, Variablen und dem Zeitfilter gelöscht. Dies kann nicht rückgängig gemacht werden.',
      confirmText: 'MeshBoard löschen',
    });

    switchTo('en');
    clickDelete('Delete MeshBoard Plant Overview');
    await vi.waitFor(() => expect(confirmation.showDangerConfirm).toHaveBeenCalledTimes(2));
    expect(confirmation.showDangerConfirm).toHaveBeenLastCalledWith({
      title: 'Delete MeshBoard Plant Overview?',
      targetName: 'Plant Overview',
      consequence: 'The MeshBoard with its widgets, variables and time filter is deleted. This cannot be undone.',
      confirmText: 'Delete MeshBoard',
    });
  });
});
