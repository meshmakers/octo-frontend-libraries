import type { Mock } from 'vitest';
import { EntityDetailComponent } from './entity-detail.component';
import { RtEntityIdHelper } from './models/rt-entity-id';
import { CREATE_RELATED_TO_QUERY_PARAM } from './runtime-browser-create-context';

/**
 * "Add related entity" of the entity detail page: it opens the browser route (the parent of `entity/:id`) with the
 * shown entity in the query parameter the browser reads to open Create for it.
 */
describe('EntityDetailComponent: add related entity', () => {
  function componentWith(
    entity: unknown,
    parent: object | null = { name: 'browser route' },
  ): { component: EntityDetailComponent; navigate: Mock; route: { parent: object | null } } {
    // The method only needs the router, the route and the entity; the rest of the page is not under test.
    const component = Object.create(EntityDetailComponent.prototype) as EntityDetailComponent;
    const navigate = vi.fn().mockResolvedValue(true);
    const route = { parent };
    Object.assign(component, { router: { navigate }, route, entity });
    return { component, navigate, route };
  }

  it('navigates to the parent (browser) route with the encoded entity id', async () => {
    const { component, navigate, route } = componentWith({ rtId: '65a000000000000000000001', ckTypeId: 'Test/Container' });

    await component.addRelatedEntity();

    // Not '..' from `entity/:id`: that removes only `:id` and lands on the host's fallback, which drops the parameter.
    expect(navigate).toHaveBeenCalledWith(['.'], {
      relativeTo: route.parent,
      queryParams: { [CREATE_RELATED_TO_QUERY_PARAM]: RtEntityIdHelper.encode('65a000000000000000000001', 'Test/Container') },
    });
    const encoded = navigate.mock.calls[0][1].queryParams[CREATE_RELATED_TO_QUERY_PARAM];
    expect(RtEntityIdHelper.decode(encoded)).toEqual({ rtId: '65a000000000000000000001', ckTypeId: 'Test/Container' });
  });

  it('falls back to the route itself when it has no parent', async () => {
    const { component, navigate, route } = componentWith({ rtId: '65a000000000000000000001', ckTypeId: 'Test/Container' }, null);

    await component.addRelatedEntity();

    expect(navigate).toHaveBeenCalledWith(['..'], expect.objectContaining({ relativeTo: route }));
  });

  it('does nothing while no entity is loaded', async () => {
    const { component, navigate } = componentWith(null);

    await component.addRelatedEntity();

    expect(navigate).not.toHaveBeenCalled();
  });
});
