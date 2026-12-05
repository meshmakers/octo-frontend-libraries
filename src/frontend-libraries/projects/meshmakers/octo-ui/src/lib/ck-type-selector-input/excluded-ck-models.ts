import { CkTypeSelectorItem } from '@meshmakers/octo-services';

/**
 * The CK model name of a type id in RtCkTypeId or full-name format, without a version suffix:
 * `System/Tenant` and `System-2.8.0/Tenant-1` give `System`, `System.Ui/Dashboard` gives `System.Ui`.
 */
export function ckModelNameOf(ckTypeId: string): string {
  const slash = ckTypeId.indexOf('/');
  const model = slash >= 0 ? ckTypeId.substring(0, slash) : ckTypeId;
  return model.replace(/-\d[\w.-]*$/, '');
}

/**
 * True when the type belongs to one of the excluded CK models. An entry matches the model itself and every model
 * below it: `System` matches `System`, `System.Ui` and `System.Ai`, but not `SystemTools` or `Basic`.
 */
export function isInExcludedCkModel(ckTypeId: string, excludedCkModels: readonly string[] | null | undefined): boolean {
  if (!excludedCkModels?.length) {
    return false;
  }
  const model = ckModelNameOf(ckTypeId);
  return excludedCkModels.some((excluded) => model === excluded || model.startsWith(`${excluded}.`));
}

/** The items whose type is not in one of the excluded CK models. */
export function withoutExcludedCkModels<T extends Pick<CkTypeSelectorItem, 'rtCkTypeId'>>(
  items: readonly T[],
  excludedCkModels: readonly string[] | null | undefined,
): T[] {
  if (!excludedCkModels?.length) {
    return [...items];
  }
  return items.filter((item) => !isInExcludedCkModel(item.rtCkTypeId, excludedCkModels));
}
