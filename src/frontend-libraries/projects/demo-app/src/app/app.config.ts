import {inject, ApplicationConfig, provideAppInitializer, provideZoneChangeDetection, LOCALE_ID, importProvidersFrom} from '@angular/core';
import {provideAnimations} from '@angular/platform-browser/animations';
import {
  HTTP_INTERCEPTORS,
  provideHttpClient,
  withInterceptors,
  withInterceptorsFromDi,
  withXhr
} from '@angular/common/http';
import {authorizeInterceptor, AuthorizeOptions, AuthorizeService} from '@meshmakers/shared-auth';
import {defaultAuthorizeOptions} from './config/defaultAuthorizeOptions';
import {defaultOctoServiceOptions} from './config/defaultOctoServiceOptions';
import {AppConfigurationService} from './services/configuration.service';
import {CONFIGURATION_SERVICE} from '@meshmakers/octo-services';
import {provideRouter} from '@angular/router';
import {routes} from './app.routes';
import {CommandService, CommandSettingsService, MmHttpErrorInterceptor} from '@meshmakers/shared-services';
import {provideApollo} from 'apollo-angular';
import {ApolloLink, InMemoryCache} from '@apollo/client/core';
import {MyCommandSettingsService} from './services/my-command-settings.service';
import { registerLocaleData } from '@angular/common';
import localeDe from '@angular/common/locales/de';
import {provideOctoUi} from '@meshmakers/octo-ui';
import {provideOctoBranding} from '@meshmakers/octo-ui/branding';
import { MessageListenerService } from '@meshmakers/shared-ui';
import {ApolloClient} from '@apollo/client';
import {HttpLink} from 'apollo-angular/http';
import {OctoErrorLink, TENANT_ID_PROVIDER} from '@meshmakers/octo-services';
import {provideMeshBoard, provideProcessWidget} from '@meshmakers/octo-meshboard';
import {provideMarkdown} from 'ngx-markdown';
import {ActivatedRoute} from '@angular/router';
import {firstValueFrom} from 'rxjs';
import {GaugesModule} from '@progress/kendo-angular-gauges';
import {SHELL_SETTINGS_SPACE} from '@meshmakers/shared-ui/shell';
import {provideAppI18n} from './i18n/i18n.providers';
import {AppLanguageService} from './i18n/app-language.service';

// Direct ES imports ensure Kendo CLDR locale data is registered before localeData('de') is called below.
import '@progress/kendo-angular-intl/locales/de/all';
import '@progress/kendo-angular-intl/locales/en/all';
// Re-register under "de-DE" so CldrIntlService finds it when LOCALE_ID is "de-DE"
import { localeData, setData } from '@progress/kendo-angular-intl';

registerLocaleData(localeDe, 'de-DE');

const deData = localeData('de');
setData({...deData, name: 'de-DE'});

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({eventCoalescing: true}),
    provideAnimations(),
    provideRouter(routes),
    provideOctoUi(),
    provideOctoBranding({
      defaults: { appName: 'OctoMesh Data', appTitle: 'OctoMesh Data' },
      fallbackAssets: { headerLogo: '/favicon.svg', favicon: '/favicon.svg' },
    }),
    provideMeshBoard(),
    provideProcessWidget(),
    provideMarkdown(),
    provideAppI18n(),
    // The app has no Settings space (the shell's side navigation stays off).
    {provide: SHELL_SETTINGS_SPACE, useValue: null},
    {
      provide: TENANT_ID_PROVIDER,
      useFactory: () => {
        const route = inject(ActivatedRoute);
        const configService = inject(CONFIGURATION_SERVICE);
        return async (): Promise<string | null> => {
          if (route.firstChild) {
            const params = await firstValueFrom(route.firstChild.params);
            const tenantId = params['tenantId'] as string;
            if (tenantId) {
              return tenantId;
            }
          }
          return configService.config?.systemTenantId ?? null;
        };
      }
    },
    importProvidersFrom(GaugesModule),
    provideHttpClient(withXhr(), withInterceptors([authorizeInterceptor]), withInterceptorsFromDi()),
    // Provide the app-specific ConfigurationService implementation
    { provide: CONFIGURATION_SERVICE, useClass: AppConfigurationService },
    provideAppInitializer(initServices),
    provideApollo(() : ApolloClient.Options => {
      const httpLink = inject(HttpLink);
      const octoErrorLink = inject(OctoErrorLink);
      const configurationService = inject(CONFIGURATION_SERVICE) as AppConfigurationService;
      // Before a tenant route sets up its client: the data app's own tenant (its origin is allowed
      // there, not in the system tenant), else the system tenant.
      const tenantId = (): string => configurationService.defaultTenant ?? 'octosystem';

      const apolloClientLink = ApolloLink.from([
        octoErrorLink,
        httpLink.create({
          uri: () => `${configurationService.config.assetServices ?? ''}tenants/${tenantId()}/GraphQL`,
        })
      ]);

      return {
        // We create a minimal Apollo client here, the actual client will be created in the TenantComponent
        link: apolloClientLink,
        cache: new InMemoryCache(),
      };
    }),
    {provide: HTTP_INTERCEPTORS, useClass: MmHttpErrorInterceptor, multi: true},
    {provide: LOCALE_ID, useValue: 'de-DE'},
    {provide: CommandSettingsService, useClass: MyCommandSettingsService}
  ]
};

/**
 * In data-app mode (config defaultTenant / DEFAULT_TENANT) every login without an explicit tenant goes to
 * that tenant (acr_values tenant:<tenant>); without it the options stay as they are.
 */
export function applyDataAppTenant(
  options: AuthorizeOptions,
  configurationService: { defaultTenant?: string | null }
): void {
  if (configurationService.defaultTenant) {
    options.defaultTenantId = configurationService.defaultTenant;
  }
}

export async function initServices(): Promise<void> {
  const configurationService = inject(CONFIGURATION_SERVICE) as AppConfigurationService;
  const language = inject(AppLanguageService);
  const authorizeService = inject(AuthorizeService);
  const commandService = inject(CommandService);
  const messageListener = inject(MessageListenerService);

  // The language first: its files come from the app itself, so even the connection-error panel is
  // translated.
  await language.init();

  // The platform's discovery document and its identity provider: when either cannot be reached
  // the app shows the connection-error panel instead of a blank page, and no sign-in starts.
  try {
    await configurationService.loadConfigAsync();

    defaultAuthorizeOptions.wellKnownServiceUris = [
      configurationService.config.assetServices,
      configurationService.config.botServices,
      configurationService.config.issuer,
    ];

    defaultOctoServiceOptions.assetServices = configurationService.config.assetServices;
    defaultAuthorizeOptions.issuer = configurationService.config.issuer;
    defaultAuthorizeOptions.clientId = configurationService.config.clientId;
    defaultAuthorizeOptions.showDebugInformation = true;
    // A tenant's data app signs in to its tenant, where its OIDC client is seeded.
    applyDataAppTenant(defaultAuthorizeOptions, configurationService);

    await authorizeService.initialize(defaultAuthorizeOptions);
  } catch (error) {
    console.error('Platform could not be reached at start-up', error);
    configurationService.setConnectionError(describeConnectionError(error));
    return;
  }

  await commandService.initialize();

  // Initialize the message listener to start displaying messages as notifications
  messageListener.initialize();
}

/**
 * The technical detail of a failed start-up request, shown (translated frame, untranslated detail)
 * below the connection-error text: the address that did not answer, or the HTTP status and address.
 */
export function describeConnectionError(error: unknown): string {
  const http = error as { status?: number; url?: string | null } | null;
  if (http && typeof http.status === 'number') {
    const url = http.url ?? '';
    return http.status === 0 ? url : `HTTP ${http.status} ${url}`.trim();
  }
  return error instanceof Error ? error.message : String(error);
}
