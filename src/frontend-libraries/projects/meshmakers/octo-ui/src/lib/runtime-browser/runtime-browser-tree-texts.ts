import { effect, untracked } from '@angular/core';
import { DEFAULT_RUNTIME_BROWSER_MESSAGES, RuntimeBrowserMessages } from './runtime-browser.model';

/** The texts the runtime browser tree's data source renders into its nodes. */
export interface RuntimeBrowserTreeTextTarget {
  ckModelsRootText: string;
  loadMoreText: string;
  loadingText: string;
  loadErrorText: string;
}

/**
 * Writes the tree texts of the messages (root label of the models, paging entries) into the data
 * source. Returns whether any text changed — then the tree has to fetch its roots again to show them.
 */
export function applyRuntimeBrowserTreeTexts(target: RuntimeBrowserTreeTextTarget, messages: RuntimeBrowserMessages): boolean {
  const d = DEFAULT_RUNTIME_BROWSER_MESSAGES;
  const next: RuntimeBrowserTreeTextTarget = {
    ckModelsRootText: messages.ckModelsRoot ?? d.ckModelsRoot ?? target.ckModelsRootText,
    loadMoreText: messages.treeLoadMore ?? d.treeLoadMore ?? target.loadMoreText,
    loadingText: messages.treeLoading ?? d.treeLoading ?? target.loadingText,
    loadErrorText: messages.treeLoadError ?? d.treeLoadError ?? target.loadErrorText,
  };
  let changed = false;
  for (const key of Object.keys(next) as (keyof RuntimeBrowserTreeTextTarget)[]) {
    if (target[key] !== next[key]) {
      target[key] = next[key];
      changed = true;
    }
  }
  return changed;
}

/**
 * Keeps the tree texts in step with the messages (injection context only): a language switch or
 * new host messages write the texts into the data source and call `refresh` so the tree fetches its
 * roots again. The first run only writes the texts, before the tree fetched anything.
 */
export function bindRuntimeBrowserTreeTexts(
  target: RuntimeBrowserTreeTextTarget,
  messages: () => RuntimeBrowserMessages,
  refresh: () => void,
): void {
  let first = true;
  effect(() => {
    const current = messages();
    untracked(() => {
      const changed = applyRuntimeBrowserTreeTexts(target, current);
      if (changed && !first) {
        refresh();
      }
      first = false;
    });
  });
}
