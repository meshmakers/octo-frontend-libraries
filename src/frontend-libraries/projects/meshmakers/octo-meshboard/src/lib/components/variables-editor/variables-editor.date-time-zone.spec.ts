import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { VariablesEditorComponent } from './variables-editor.component';
import { MeshBoardVariableService } from '../../services/meshboard-variable.service';
import { MeshBoardVariable } from '../../models/meshboard.models';

/**
 * A `date` variable stores the calendar day the user picked in the browser's time zone, east and west of UTC.
 * The process time zone is global to the test process, so every switch stays inside one synchronous block and is
 * restored before it returns.
 */
describe('VariablesEditorComponent - date variables in a time zone', () => {
  const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;
  const originalTz = env['TZ'];

  function withProcessTimeZone<T>(tz: string, fn: () => T): T {
    env['TZ'] = tz;
    try {
      return fn();
    } finally {
      if (originalTz === undefined) {
        delete env['TZ'];
      } else {
        env['TZ'] = originalTz;
      }
    }
  }

  let editor: VariablesEditorComponent;
  let service: MeshBoardVariableService;
  let emitted: MeshBoardVariable[][];

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [VariablesEditorComponent],
      providers: [provideNoopAnimations()]
    });
    editor = TestBed.createComponent(VariablesEditorComponent).componentInstance;
    service = TestBed.inject(MeshBoardVariableService);
    emitted = [];
    editor.variablesChange.subscribe(v => emitted.push(v));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function variable(type: 'date' | 'datetime', value: string): MeshBoardVariable {
    return { name: 'day', type, source: 'static', value, defaultValue: value };
  }

  /** What the picker emits for a day picked in an empty field: local midnight of that day. */
  function pickFromEmptyField(tz: string, year: number, month: number, day: number): string {
    return withProcessTimeZone(tz, () => {
      editor.variables = [variable('date', '')];
      editor.onDateValueChange(0, new Date(year, month - 1, day));
      return editor.variables[0].value;
    });
  }

  describe.each([
    { tz: 'Europe/Vienna', offsetMinutes: -60 },
    { tz: 'America/New_York', offsetMinutes: 300 }
  ])('in $tz', ({ tz, offsetMinutes }) => {
    it('runs in that zone', () => {
      expect(withProcessTimeZone(tz, () => new Date(2026, 11, 16).getTimezoneOffset())).toBe(offsetMinutes);
    });

    it('stores the picked day after the field was cleared', () => {
      expect(pickFromEmptyField(tz, 2026, 12, 16)).toBe('2026-12-16');
      expect(emitted.at(-1)?.[0].value).toBe('2026-12-16');
    });

    it('stores a typed day on a summer date too', () => {
      expect(pickFromEmptyField(tz, 2026, 7, 1)).toBe('2026-07-01');
    });

    it('shows the stored day in the field', () => {
      const shown = withProcessTimeZone(tz, () => {
        const date = editor.getDateValue(variable('date', '2026-12-16'));
        return date ? [date.getFullYear(), date.getMonth() + 1, date.getDate()] : null;
      });
      expect(shown).toEqual([2026, 12, 16]);
    });

    it('stores the same day when the shown day is picked again', () => {
      const stored = withProcessTimeZone(tz, () => {
        editor.variables = [variable('date', '2026-12-16')];
        editor.onDateValueChange(0, editor.getDateValue(editor.variables[0]));
        return editor.variables[0].value;
      });
      expect(stored).toBe('2026-12-16');
    });

    it('keeps the exact instant of a datetime variable', () => {
      const stored = withProcessTimeZone(tz, () => {
        editor.variables = [variable('datetime', '')];
        editor.onDateValueChange(0, new Date(Date.UTC(2026, 11, 15, 23, 30)));
        return editor.variables[0].value;
      });
      expect(stored).toBe('2026-12-15T23:30:00.000Z');
    });

    it('shows a stored datetime at its instant', () => {
      const shown = withProcessTimeZone(tz, () => editor.getDateValue(variable('datetime', '2026-12-15T23:30:00.000Z'))?.toISOString());
      expect(shown).toBe('2026-12-15T23:30:00.000Z');
    });
  });

  it('gives a new date variable today\'s local date shortly after midnight in Vienna', () => {
    // 00:30 on 16 December in Vienna is 23:30 UTC on 15 December.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(Date.UTC(2026, 11, 15, 23, 30)));
    const created = withProcessTimeZone('Europe/Vienna', () => service.createDefaultVariable('day', 'date'));
    expect(created.value).toBe('2026-12-16');
    expect(created.defaultValue).toBe('2026-12-16');
  });

  it('gives a variable switched to type date today\'s local date shortly after midnight in Vienna (summer)', () => {
    // 01:30 on 1 July in Vienna (UTC+2) is 23:30 UTC on 30 June.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(Date.UTC(2026, 5, 30, 23, 30)));
    const changed = withProcessTimeZone('Europe/Vienna', () => {
      editor.variables = [{ name: 'day', type: 'string', source: 'static', value: '' }];
      editor.onTypeChange(0, 'date');
      return editor.variables[0];
    });
    expect(changed.value).toBe('2026-07-01');
    expect(changed.defaultValue).toBe('2026-07-01');
  });

  it('gives a new datetime variable the exact current instant', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(Date.UTC(2026, 11, 15, 23, 30)));
    const created = withProcessTimeZone('Europe/Vienna', () => service.createDefaultVariable('at', 'datetime'));
    expect(created.value).toBe('2026-12-15T23:30:00.000Z');
  });
});
