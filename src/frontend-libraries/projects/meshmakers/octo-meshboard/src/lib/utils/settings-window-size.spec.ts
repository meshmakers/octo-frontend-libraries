import { TestBed } from '@angular/core/testing';
import type { WindowRef } from '@progress/kendo-angular-dialog';
import { WindowDimensions, WindowStateService } from '@meshmakers/shared-ui';
import { Subject } from 'rxjs';
import { applySettingsWindowBehavior, meshBoardSettingsWindowSize } from './settings-window-size';

describe('meshBoardSettingsWindowSize', () => {
  let windowState: WindowStateService;

  function viewport(width: number, height: number): void {
    vi.spyOn(windowState as unknown as { viewportSize: () => WindowDimensions }, 'viewportSize')
      .mockReturnValue({ width, height });
  }

  beforeEach(() => {
    sessionStorage.clear();
    windowState = TestBed.inject(WindowStateService);
  });

  afterEach(() => sessionStorage.clear());

  it('opens at 1000 x 750 with an 850 x 550 minimum on a large screen', () => {
    viewport(1920, 1080);

    expect(meshBoardSettingsWindowSize(windowState)).toEqual({ width: 1000, height: 750, minWidth: 850, minHeight: 550 });
  });

  it('fits a 768 px wide viewport: the minimum never exceeds the clamped size', () => {
    viewport(768, 1024);

    const size = meshBoardSettingsWindowSize(windowState);

    expect(size.width).toBe(720);
    expect(size.minWidth).toBeLessThanOrEqual(size.width);
    expect(size.minWidth + 48).toBeLessThanOrEqual(768);
    expect(size.height).toBe(750);
    expect(size.minHeight).toBe(550);
  });

  it('fits a short viewport in height too', () => {
    viewport(1366, 500);

    const size = meshBoardSettingsWindowSize(windowState);

    expect(size.height).toBe(452);
    expect(size.minHeight).toBe(452);
    expect(size.minWidth).toBe(850);
  });

  it('a size stored on a bigger screen is clamped as well', () => {
    windowState.saveDimensions('meshboard-settings', { width: 1400, height: 900 });
    viewport(768, 1024);

    const size = meshBoardSettingsWindowSize(windowState);

    expect(size.width).toBe(720);
    expect(size.minWidth).toBe(720);
  });

  describe('size remembered after closing', () => {
    /** Opens the window like MeshBoardViewComponent, optionally drags it, and closes it. */
    function openAndClose(dragTo: Partial<WindowDimensions> = {}): void {
      const size = meshBoardSettingsWindowSize(windowState);
      const element = document.createElement('div');
      element.style.width = `${size.width}px`;
      element.style.height = `${size.height}px`;
      const result = new Subject<unknown>();
      const windowRef = {
        window: { location: { nativeElement: element }, instance: { minWidth: size.minWidth, minHeight: size.minHeight } },
        result
      } as unknown as WindowRef;

      applySettingsWindowBehavior(windowState, windowRef, size);
      if (dragTo.width) {
        element.style.width = `${dragTo.width}px`;
      }
      if (dragTo.height) {
        element.style.height = `${dragTo.height}px`;
      }
      result.next({});
    }

    it('a size only clamped by a small viewport is not reused on a large screen', () => {
      viewport(624, 768);
      openAndClose();
      viewport(1920, 1080);

      expect(meshBoardSettingsWindowSize(windowState)).toEqual({ width: 1000, height: 750, minWidth: 850, minHeight: 550 });
    });

    it('a dragged size is remembered', () => {
      viewport(1920, 1080);
      openAndClose({ width: 1300, height: 900 });

      expect(meshBoardSettingsWindowSize(windowState)).toMatchObject({ width: 1300, height: 900 });
    });

    it('a dragged size survives an open and close on a small viewport', () => {
      viewport(1920, 1080);
      openAndClose({ width: 1300, height: 900 });
      viewport(624, 768);
      openAndClose();
      viewport(1920, 1080);

      expect(meshBoardSettingsWindowSize(windowState)).toMatchObject({ width: 1300, height: 900 });
    });

    it('dragging one dimension on a small viewport does not store the clamped other one', () => {
      viewport(900, 768);
      openAndClose({ height: 600 });
      viewport(1920, 1080);

      expect(meshBoardSettingsWindowSize(windowState)).toMatchObject({ width: 1000, height: 600 });
    });
  });
});
