import { SelectedItemOptions } from './selected-item-options';

describe('SelectedItemOptions', () => {
  const page = [{ rtId: 'a' }, { rtId: 'b' }];
  const beyond = { rtId: 'z' };

  it('adds the selected item only when the page does not hold it', () => {
    const options = new SelectedItemOptions<{ rtId: string }>();
    expect(options.of(page, null)).toBe(page);
    expect(options.of(page, { rtId: 'b' })).toBe(page);
    expect(options.of(page, beyond)).toEqual([...page, beyond]);
  });

  it('returns the same array until page or selected item change', () => {
    const options = new SelectedItemOptions<{ rtId: string }>();
    const first = options.of(page, beyond);
    expect(options.of(page, beyond)).toBe(first);
    expect(options.of([...page], beyond)).not.toBe(first);
  });

  it('shows the matches only while the author searches', () => {
    const options = new SelectedItemOptions<{ rtId: string }>();
    options.filterChanged('a');
    expect(options.of(page, beyond)).toBe(page);
    options.closed();
    expect(options.of(page, beyond)).toHaveLength(3);
    options.filterChanged('a');
    options.filterChanged('');
    expect(options.of(page, beyond)).toHaveLength(3);
  });
});
