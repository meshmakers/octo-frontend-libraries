import { Roles } from '@meshmakers/shared-auth';
import { DEFAULT_RUNTIME_BROWSER_MESSAGES } from './runtime-browser.model';
import { createRuntimeBrowserRoutes } from './runtime-browser.routes';
import { RUNTIME_BROWSER_MESSAGES } from './runtime-browser.tokens';

describe('createRuntimeBrowserRoutes', () => {
  const messages = { provide: RUNTIME_BROWSER_MESSAGES, useValue: DEFAULT_RUNTIME_BROWSER_MESSAGES };

  it('gives the route providers to the main view and the entity detail', () => {
    const [main, entity] = createRuntimeBrowserRoutes({ basePath: 'data', providers: [messages] });

    expect(main.providers).toEqual([messages]);
    expect(entity.path).toBe('entity/:id');
    expect(entity.providers).toEqual([messages]);
  });

  it('adds no providers when none are given', () => {
    const [main, entity] = createRuntimeBrowserRoutes({ basePath: 'data' });

    expect(main.providers).toBeUndefined();
    expect(entity.providers).toBeUndefined();
  });

  it('requires the admin role on both routes', () => {
    const routes = createRuntimeBrowserRoutes({ basePath: 'data' });

    expect(routes.map((route) => route.data?.['roles'])).toEqual([
      [Roles.AdminPanelManagement],
      [Roles.AdminPanelManagement],
    ]);
  });
});

describe('DEFAULT_RUNTIME_BROWSER_MESSAGES', () => {
  it('has an empty-state text for a type without entities', () => {
    expect(DEFAULT_RUNTIME_BROWSER_MESSAGES.noEntitiesOfType).toBe('No entities of this type yet');
    expect(DEFAULT_RUNTIME_BROWSER_MESSAGES.noEntitiesOfTypeText).toBeTruthy();
  });
});
