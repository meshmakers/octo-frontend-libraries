import { CommandItem } from '@meshmakers/shared-services';
import { areaId, tabId } from '@meshmakers/shared-ui/shell';
import { DATA_SPACE, DEMOS_SPACE } from '../data-app-mode';
import { storage } from '../custom-svg-icons';

/**
 * The command trees the shell rail renders (`ShellNavigationService` of
 * `@meshmakers/shared-ui/shell`): a top-level item `area-<space>` is a rail area, its children
 * (`<space>-<tab>`) are the tabs of the space header. Pure (translator and link factories in), so
 * both modes are unit-tested without DI.
 */

/** Data-app mode: one area "Data" that opens the tenant's Runtime Browser. */
export function buildDataAppItems(t: (key: string) => string, dataLink: () => Promise<string>): CommandItem[] {
  return [
    {
      id: areaId(DATA_SPACE),
      type: 'link',
      text: t('NAV.DATA'),
      svgIcon: storage,
      link: dataLink,
    },
  ];
}

/**
 * Demo mode: one area "Demos" whose tabs are the demo pages (a page with sub-pages becomes a tab
 * with a flyout). The area opens the tenant's start page.
 */
export function buildDemoItems(
  t: (key: string) => string,
  demoPages: readonly CommandItem[],
  homeLink: () => Promise<string>,
): CommandItem[] {
  return [
    {
      id: areaId(DEMOS_SPACE),
      type: 'link',
      text: t('NAV.DEMOS'),
      svgIcon: storage,
      link: homeLink,
      children: demoPages.map((page) => ({ ...page, id: tabId(DEMOS_SPACE, page.id) })),
    },
  ];
}
