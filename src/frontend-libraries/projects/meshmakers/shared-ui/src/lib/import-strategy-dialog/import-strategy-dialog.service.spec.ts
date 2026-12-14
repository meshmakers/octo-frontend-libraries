import type { MockedObject } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { DialogRef, DialogService } from '@progress/kendo-angular-dialog';
import { Subject } from 'rxjs';

import { ImportStrategyDialogService } from './import-strategy-dialog.service';
import { ImportStrategyDialogResult } from './import-strategy-dialog.component';
import { ImportStrategyDto } from '../models/importStrategyDto';

describe('ImportStrategyDialogService', () => {
  let service: ImportStrategyDialogService;
  let dialogServiceMock: MockedObject<DialogService>;
  let resultSubject: Subject<unknown>;
  let instance: { message: string; messages: unknown };

  beforeEach(() => {
    resultSubject = new Subject<unknown>();
    instance = { message: '', messages: undefined };
    const dialogRefMock = {
      result: resultSubject.asObservable(),
      content: { instance }
    } as unknown as DialogRef;
    dialogServiceMock = {
      open: vi.fn().mockName('DialogService.open').mockReturnValue(dialogRefMock)
    } as unknown as MockedObject<DialogService>;

    TestBed.configureTestingModule({
      providers: [ImportStrategyDialogService, { provide: DialogService, useValue: dialogServiceMock }]
    });
    service = TestBed.inject(ImportStrategyDialogService);
  });

  it('returns the chosen strategy', async () => {
    const result = service.showImportStrategyDialog('Abfragen importieren');
    resultSubject.next(new ImportStrategyDialogResult(ImportStrategyDto.InsertOnly));

    expect(await result).toBe(ImportStrategyDto.InsertOnly);
    expect(dialogServiceMock.open).toHaveBeenCalledWith(expect.objectContaining({ title: 'Abfragen importieren' }));
  });

  it('returns null when cancelled', async () => {
    const result = service.showImportStrategyDialog();
    resultSubject.next(null);

    expect(await result).toBeNull();
  });

  it('leaves the message empty without one, so the dialog shows selectStrategy', async () => {
    const result = service.showImportStrategyDialog('Import');
    expect(instance.message).toBe('');
    resultSubject.next(null);
    await result;
  });

  it('passes message and messages of the call to the dialog', async () => {
    service.defaultMessages = { cancel: 'Default' };
    const result = service.showImportStrategyDialog('Import', 'Wie importieren?', { cancel: 'Abbrechen' });

    expect(instance.message).toBe('Wie importieren?');
    expect(instance.messages).toEqual({ cancel: 'Abbrechen' });
    resultSubject.next(null);
    await result;
  });

  it('falls back to defaultMessages when the call passes none', async () => {
    service.defaultMessages = { import: 'Importieren' };
    const result = service.showImportStrategyDialog('Import');

    expect(instance.messages).toEqual({ import: 'Importieren' });
    resultSubject.next(null);
    await result;
  });
});
