import { resolveMeshBoardLabel, MeshBoardLabelRequest, MeshBoardTextResolver, resolveMeshBoardText } from './meshboard-labels';

describe('resolveMeshBoardLabel (AB#5622)', () => {
  const request: MeshBoardLabelRequest = { kind: 'chartCategory', attribute: 'paymentState', value: 'PAID', defaultText: 'Paid' };

  it('returns the default text without a resolver', () => {
    expect(resolveMeshBoardLabel(null, request)).toBe('Paid');
  });

  it('returns the resolver text and passes the request through', () => {
    const resolver = vi.fn().mockReturnValue('Bezahlt');
    expect(resolveMeshBoardLabel(resolver, request)).toBe('Bezahlt');
    expect(resolver).toHaveBeenCalledWith(request);
  });

  it('keeps the default for null, undefined and empty answers', () => {
    expect(resolveMeshBoardLabel(() => null, request)).toBe('Paid');
    expect(resolveMeshBoardLabel(() => undefined, request)).toBe('Paid');
    expect(resolveMeshBoardLabel(() => '', request)).toBe('Paid');
  });

  it('falls back to the default when the resolver throws and warns only once', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const resolver = () => { throw new Error('boom'); };
    expect(resolveMeshBoardLabel(resolver, request)).toBe('Paid');
    expect(resolveMeshBoardLabel(resolver, request)).toBe('Paid');
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});

describe('resolveMeshBoardText', () => {
  const seeded: MeshBoardTextResolver = (r) =>
    r.kind === 'widgetTitle' && r.rtId === 'w1' && r.text === 'Needs attention' ? 'Erfordert Aufmerksamkeit' : null;

  it('shows the resolver text for a text it knows and the stored text otherwise', () => {
    expect(resolveMeshBoardText(seeded, { kind: 'widgetTitle', rtId: 'w1', text: 'Needs attention' })).toBe('Erfordert Aufmerksamkeit');
    expect(resolveMeshBoardText(seeded, { kind: 'widgetTitle', rtId: 'w1', text: 'Renamed' })).toBe('Renamed');
    expect(resolveMeshBoardText(seeded, { kind: 'widgetTitle', rtId: 'w2', text: 'Needs attention' })).toBe('Needs attention');
    expect(resolveMeshBoardText(seeded, { kind: 'boardName', rtId: 'w1', text: 'Needs attention' })).toBe('Needs attention');
  });

  it('keeps the stored text without a resolver, for an empty answer or an empty text', () => {
    expect(resolveMeshBoardText(null, { kind: 'boardName', rtId: 'b', text: 'Board' })).toBe('Board');
    expect(resolveMeshBoardText(() => '', { kind: 'boardName', rtId: 'b', text: 'Board' })).toBe('Board');
    expect(resolveMeshBoardText(() => 'X', { kind: 'boardDescription', rtId: 'b', text: '' })).toBe('');
  });

  it('logs a throwing resolver once and shows the stored texts', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const broken: MeshBoardTextResolver = () => { throw new Error('boom'); };
    expect(resolveMeshBoardText(broken, { kind: 'widgetTitle', rtId: 'w', text: 'A' })).toBe('A');
    expect(resolveMeshBoardText(broken, { kind: 'widgetTitle', rtId: 'w', text: 'B' })).toBe('B');
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});
