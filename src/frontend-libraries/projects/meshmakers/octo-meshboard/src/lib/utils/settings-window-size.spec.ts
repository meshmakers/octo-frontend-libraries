import { TestBed } from '@angular/core/testing';
import { WindowDimensions, WindowStateService } from '@meshmakers/shared-ui';
import { meshBoardSettingsWindowSize } from './settings-window-size';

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
});
