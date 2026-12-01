import { HttpBackend, HttpClient } from '@angular/common/http';
import { DestroyRef, EnvironmentProviders, Injectable, inject, makeEnvironmentProviders } from '@angular/core';
import { MM_LANGUAGE, MM_TRANSLATE, MmTranslateParams } from '@meshmakers/shared-ui';
import {
  TranslateLoader,
  TranslateService,
  TranslationObject,
  provideTranslateLoader,
  provideTranslateService,
} from '@ngx-translate/core';
import { MessageService } from '@progress/kendo-angular-l10n';
import { Observable, catchError, of } from 'rxjs';
import { DEFAULT_LANGUAGE } from './app-language';
import { AppLanguageService } from './app-language.service';

/** True when ngx-translate had no text for the key (it echoes the key, or returns nothing). */
export function isUntranslated(value: unknown, key: string): boolean {
  return value === undefined || value === null || value === '' || value === key;
}

/**
 * Loads `assets/i18n/<lang>.json`. A missing or broken file counts as empty: English and the
 * library defaults fill the gap, the start never fails on it. Uses `HttpBackend` so the static file
 * skips the auth and error interceptors.
 */
@Injectable()
export class AppTranslateLoader implements TranslateLoader {
  private readonly http = new HttpClient(inject(HttpBackend));

  getTranslation(lang: string): Observable<TranslationObject> {
    const url = `assets/i18n/${lang}.json`;
    return this.http.get<TranslationObject>(url).pipe(
      catchError((error: unknown) => {
        console.warn(`i18n: ${url} could not be loaded`, error);
        return of({} as TranslationObject);
      }),
    );
  }
}

/**
 * Kendo component texts (grid, pager, tree view, dialogs) from the `kendo` section of the
 * translation file, the pattern of the Refinery Studio. English serves nothing, so Kendo keeps its
 * own English defaults.
 */
@Injectable()
export class KendoTranslateMessageService extends MessageService {
  private readonly translate = inject(TranslateService);

  constructor() {
    super();
    const subscription = this.translate.onLangChange.subscribe(() => this.notify(false));
    inject(DestroyRef).onDestroy(() => subscription.unsubscribe());
  }

  override get(key: string): string | undefined {
    if (this.translate.getCurrentLang() === DEFAULT_LANGUAGE) {
      return undefined;
    }
    const value: unknown = this.translate.instant(key);
    return isUntranslated(value, key) ? undefined : (value as string);
  }
}

/** The library hook: `undefined` for a key without translation, so the library default applies. */
function libraryLookup(translate: TranslateService): (key: string, params?: MmTranslateParams) => string | undefined {
  return (key, params) => {
    const value: unknown = translate.instant(key, params as Record<string, unknown> | undefined);
    return isUntranslated(value, key) ? undefined : (value as string);
  };
}

/**
 * i18n of the demo / data app, wired the library way (as the Refinery Studio): ngx-translate with
 * English fallback, the Kendo message bridge and the library tokens `MM_TRANSLATE` / `MM_LANGUAGE`.
 * The start language is loaded by `initServices` (app.config.ts) before the navigation is built.
 */
export function provideAppI18n(): EnvironmentProviders {
  return makeEnvironmentProviders([
    provideTranslateService({
      loader: provideTranslateLoader(AppTranslateLoader),
      fallbackLang: DEFAULT_LANGUAGE,
    }),
    { provide: MessageService, useClass: KendoTranslateMessageService },
    { provide: MM_LANGUAGE, useFactory: () => inject(AppLanguageService).lang },
    { provide: MM_TRANSLATE, useFactory: () => libraryLookup(inject(TranslateService)) },
  ]);
}
