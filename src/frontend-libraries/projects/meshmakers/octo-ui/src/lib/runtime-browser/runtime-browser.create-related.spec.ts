import type { Mock } from 'vitest';
import { convertToParamMap } from '@angular/router';
import { of, throwError } from 'rxjs';
import { RtEntityIdHelper } from './models/rt-entity-id';
import { RuntimeBrowserComponent } from './runtime-browser.component';
import {
  ANY_ENTITY_RT_CK_TYPE_ID,
  CREATE_RELATED_TO_QUERY_PARAM,
  ROOT_LEVEL_EXCLUDED_CK_MODELS,
} from './runtime-browser-create-context';

/**
 * The browser opens Create for a related entity from the query parameter the entity detail page's "Add related entity"
 * sets, and removes the parameter from the address bar afterwards (without a router navigation).
 */
describe('RuntimeBrowserComponent: create related entity from the route', () => {
  const ENTITY = { rtId: '65a000000000000000000001', ckTypeId: 'Test/Container' };

  function setUp(queryParams: Record<string, string>, fetchResult: unknown) {
    // Only the members the method reads; the rest of the browser is not under test.
    const component = Object.create(RuntimeBrowserComponent.prototype) as RuntimeBrowserComponent;
    const enterCreateMode = vi.fn();
    const fetch: Mock = vi.fn().mockReturnValue(fetchResult);
    const replaceState = vi.fn();
    const urlTree = { queryParams: { ...queryParams, keep: '1' } };
    Object.assign(component, {
      route: { snapshot: { queryParamMap: convertToParamMap(queryParams) } },
      getRuntimeEntityByIdGQL: { fetch },
      detailsPanel: { enterCreateMode },
      router: {
        url: '/t/data',
        parseUrl: vi.fn().mockReturnValue(urlTree),
        serializeUrl: vi.fn((tree: { queryParams: Record<string, string> }) => `/t/data?${new URLSearchParams(tree.queryParams)}`),
      },
      location: { replaceState },
    });
    const open = () => (component as unknown as { openCreateRelatedFromRoute(): Promise<void> }).openCreateRelatedFromRoute();
    return { open, enterCreateMode, fetch, replaceState };
  }

  const encoded = RtEntityIdHelper.encode(ENTITY.rtId, ENTITY.ckTypeId);

  it('opens Create for the entity with the related types only and its label as context name', async () => {
    const { open, enterCreateMode, fetch, replaceState } = setUp(
      { [CREATE_RELATED_TO_QUERY_PARAM]: encoded },
      of({
        data: {
          runtime: {
            runtimeEntities: {
              items: [{ ...ENTITY, rtDisplayName: `${ENTITY.ckTypeId}@${ENTITY.rtId}`, attributes: { items: [{ attributeName: 'name', value: 'Container A' }] } }],
            },
          },
        },
      }),
    );

    await open();

    // SECRET-safe: only the name attribute is read.
    expect(fetch).toHaveBeenCalledWith({ variables: { ...ENTITY, attributeNames: ['name'] } });
    expect(enterCreateMode).toHaveBeenCalledWith(null, ANY_ENTITY_RT_CK_TYPE_ID, ROOT_LEVEL_EXCLUDED_CK_MODELS, {
      entity: { ...ENTITY, name: 'Container A' },
      relatedTypesOnly: true,
    });
    expect(replaceState).toHaveBeenCalledWith('/t/data?keep=1');
  });

  it('does nothing without the parameter', async () => {
    const { open, enterCreateMode, fetch, replaceState } = setUp({}, of({}));

    await open();

    expect(fetch).not.toHaveBeenCalled();
    expect(enterCreateMode).not.toHaveBeenCalled();
    expect(replaceState).not.toHaveBeenCalled();
  });

  it('opens nothing for an unknown entity and still removes the parameter', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { open, enterCreateMode, replaceState } = setUp(
      { [CREATE_RELATED_TO_QUERY_PARAM]: encoded },
      of({ data: { runtime: { runtimeEntities: { items: [] } } } }),
    );

    await open();

    expect(enterCreateMode).not.toHaveBeenCalled();
    expect(replaceState).toHaveBeenCalledWith('/t/data?keep=1');
  });

  it('opens nothing for a malformed id or a failing read and still removes the parameter', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const malformed = setUp({ [CREATE_RELATED_TO_QUERY_PARAM]: 'not-an-id' }, of({}));
    await malformed.open();
    expect(malformed.enterCreateMode).not.toHaveBeenCalled();
    expect(malformed.fetch).not.toHaveBeenCalled();
    expect(malformed.replaceState).toHaveBeenCalled();

    const failing = setUp({ [CREATE_RELATED_TO_QUERY_PARAM]: encoded }, throwError(() => new Error('down')));
    await failing.open();
    expect(failing.enterCreateMode).not.toHaveBeenCalled();
    expect(failing.replaceState).toHaveBeenCalled();
  });
});
