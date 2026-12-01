import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { IConfigurationService, AddInConfiguration, AdminPanelConfigurationDto, ConfigurationDto } from '@meshmakers/octo-services';

/**
 * App-specific implementation of IConfigurationService.
 * Loads configuration from /assets/config.json and the admin panel endpoint.
 */
@Injectable({
  providedIn: 'root'
})
export class AppConfigurationService implements IConfigurationService {
  private readonly httpClient = inject(HttpClient);

  private readonly _config: AddInConfiguration;
  private _defaultTenant: string | null = null;
  private readonly _connectionError = signal<string | null>(null);

  /**
   * Set when the platform could not be reached at start-up (the discovery document failed); the
   * app then shows the connection-error panel instead of the shell. Null when the start worked.
   */
  public readonly connectionError = this._connectionError.asReadonly();

  constructor() {
    this._config = {} as AddInConfiguration;
  }

  public get config(): AddInConfiguration {
    return this._config;
  }

  /**
   * The tenant the app runs for (config key defaultTenant, DEFAULT_TENANT of the container). When set, the app
   * runs as that tenant's data app: it reads the tenant's discovery document (`<tenant>/_configuration`), signs in to
   * that tenant (acr_values tenant:<tenant>, its OIDC client lives there), the start route opens the tenant's data
   * (`/<tenant>/data`) and no demo page is routed. Null when empty or not configured (the demo app as before).
   */
  public get defaultTenant(): string | null {
    return this._defaultTenant;
  }

  /** Records that the platform could not be reached (see {@link connectionError}). */
  public setConnectionError(message: string): void {
    this._connectionError.set(message);
  }

  public async loadConfigAsync(): Promise<void> {
    console.debug('loading config');

    const config = await firstValueFrom(this.httpClient.get<ConfigurationDto>('/assets/config.json'));
    // Prefer the new platformUri (Phase 1 of the platform-services initiative)
    // and fall back to the legacy adminUri so configs baked into older Office
    // add-ins / PowerBI connectors keep working.
    let platformUri = config.platformUri ?? config.adminUri;
    if (!platformUri.endsWith('/')) {
      platformUri = `${platformUri}/`;
    }
    console.debug('platformUri', platformUri);

    // AB#10273: a tenant's data app reads the discovery document of its own tenant. Its OIDC client lives in that
    // tenant, and the platform answers CORS for a tenant's path with the origins of that tenant's clients.
    this._defaultTenant = AppConfigurationService.normalizeTenant(
      (config as ConfigurationDto & { defaultTenant?: string }).defaultTenant);
    const discoveryTenant = this._defaultTenant ?? 'octosystem';
    const adminPanelConfig = await firstValueFrom(
      this.httpClient.get<AdminPanelConfigurationDto>(`${platformUri}${discoveryTenant}/_configuration`));

    this._config.issuer = adminPanelConfig.issuer;
    this._config.assetServices = adminPanelConfig.assetServices;
    this._config.botServices = adminPanelConfig.botServices;
    this._config.communicationServices = adminPanelConfig.communicationServices;
    this._config.meshAdapterUrl = adminPanelConfig.meshAdapterUrl;
    this._config.reportingServices = adminPanelConfig.reportingServices;
    this._config.grafanaUrl = adminPanelConfig.grafanaUrl;
    this._config.crateDbAdminUrl = adminPanelConfig.crateDbAdminUrl;
    this._config.systemTenantId = adminPanelConfig.systemTenantId;
    this._config.clientId = config.clientId;
    this._config.redirectUri = config.redirectUri;
    this._config.postLogoutRedirectUri = config.postLogoutRedirectUri;

    console.debug('end loading config function', this._config);
  }

  /** A tenant id as the routes use it, or null for an empty, blank or unsubstituted (`${...}`) value. */
  public static normalizeTenant(value: string | null | undefined): string | null {
    const tenant = value?.trim().toLowerCase() ?? '';
    return tenant.length === 0 || tenant.includes('${') || !/^[a-z0-9][a-z0-9_-]*$/.test(tenant) ? null : tenant;
  }
}
