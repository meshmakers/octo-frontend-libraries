import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';
import { APP_LANGUAGES, initialLanguage, LANGUAGE_STORAGE_KEY, supportedLanguage } from './app-language';

/**
 * The app language: chosen once at start-up (stored choice, else the browser), kept in
 * localStorage, mirrored to `<html lang>`. A switch in the avatar menu stores the new language and
 * reloads the page: the library pages read their message tokens once, so a reload is the one way
 * every text (shell, rail, Runtime Browser, Kendo) follows the switch.
 */
@Injectable({ providedIn: 'root' })
export class AppLanguageService {
  private readonly translate = inject(TranslateService);
  private readonly document = inject(DOCUMENT);
  private readonly _lang = signal<string>(initialLanguage(null, []));

  readonly languages = APP_LANGUAGES;
  /** The current language code (`en`, `de`). */
  readonly lang = this._lang.asReadonly();

  /** Loads the start language. Called once by the app initializer. */
  async init(): Promise<void> {
    const browser = this.document.defaultView?.navigator?.languages ?? [];
    const language = initialLanguage(this.readStored(), browser);
    await this.use(language);
  }

  /** Avatar menu: store the language and reload, so every page shows it. */
  change(code: string): void {
    const language = supportedLanguage(code);
    if (!language || language === this._lang()) {
      return;
    }
    this.store(language);
    this.document.defaultView?.location.reload();
  }

  private async use(language: string): Promise<void> {
    this._lang.set(language);
    this.document.documentElement.lang = language;
    try {
      await firstValueFrom(this.translate.use(language));
    } catch (error) {
      console.warn(`i18n: language ${language} could not be loaded`, error);
    }
  }

  private readStored(): string | null {
    try {
      return this.document.defaultView?.localStorage.getItem(LANGUAGE_STORAGE_KEY) ?? null;
    } catch {
      return null;
    }
  }

  private store(language: string): void {
    try {
      this.document.defaultView?.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    } catch {
      // Private mode: the choice holds until the reload only.
    }
  }
}
