import type { MockedObject } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { DialogRef } from '@progress/kendo-angular-dialog';
import { NotificationService } from '@progress/kendo-angular-notification';

import { UploadFileDialogComponent } from './upload-file-dialog.component';

describe('UploadFileDialogComponent', () => {
  let component: UploadFileDialogComponent;
  let fixture: ComponentFixture<UploadFileDialogComponent>;
  let mockDialogRef: MockedObject<DialogRef>;
  let mockNotificationService: MockedObject<NotificationService>;

  beforeEach(async () => {
    mockDialogRef = {
      close: vi.fn().mockName('DialogRef.close')
    } as unknown as MockedObject<DialogRef>;
    mockNotificationService = {
      show: vi.fn().mockName('NotificationService.show')
    } as unknown as MockedObject<NotificationService>;

    await TestBed.configureTestingModule({
      imports: [UploadFileDialogComponent],
      providers: [
        provideNoopAnimations(),
        { provide: DialogRef, useValue: mockDialogRef },
        { provide: NotificationService, useValue: mockNotificationService }
      ]
    })
      .compileComponents();

    fixture = TestBed.createComponent(UploadFileDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  function buttonTexts(): string[] {
    const buttons = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button'));
    return buttons.map((b) => (b.textContent ?? '').trim());
  }

  it('shows the English button texts without messages', () => {
    expect(buttonTexts()).toEqual(['Cancel', 'Upload']);
  });

  it('shows the button texts of its messages', () => {
    component.messages = { cancel: 'Abbrechen', upload: 'Hochladen' };
    fixture.detectChanges();

    expect(buttonTexts()).toEqual(['Abbrechen', 'Hochladen']);
  });

  it('keeps the English default for a missing or empty member', () => {
    component.messages = { cancel: 'Abbrechen', upload: '' };
    fixture.detectChanges();

    expect(buttonTexts()).toEqual(['Abbrechen', 'Upload']);
  });

  it('shows the not-supported notification in the text of its messages', () => {
    component.messages = { fileTypeNotSupported: 'Dateityp wird nicht unterstützt' };
    component.fileExtensions = '.zip';

    component.uploadFile(new File(['x'], 'model.txt', { type: 'text/plain' }));

    expect(mockNotificationService.show).toHaveBeenCalledWith(
      expect.objectContaining({ content: 'Dateityp wird nicht unterstützt' })
    );
  });

  it('shows the English not-supported notification without messages', () => {
    component.fileExtensions = '.zip';

    component.uploadFile(new File(['x'], 'model.txt', { type: 'text/plain' }));

    expect(mockNotificationService.show).toHaveBeenCalledWith(
      expect.objectContaining({ content: 'File type not supported!' })
    );
  });
});
