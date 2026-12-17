/**
 * Options of a server-filtered combobox: the loaded page plus the selected item when the page does not hold
 * it. Without that the Kendo ComboBox shows an empty input for such a value. While the author searches, the
 * list holds the matches only.
 */
export class SelectedItemOptions<T extends { rtId: string }> {
  private searching = false;
  private page: T[] = [];
  private selected: T | null = null;
  private merged: T[] = [];

  /** Bind to `(filterChange)`. */
  filterChanged(text: string | null | undefined): void {
    this.searching = !!text?.trim();
  }

  /** Bind to `(closed)`: the search is over. */
  closed(): void {
    this.searching = false;
  }

  /** The options to bind to `[data]`; the same array as long as page and selected item are the same. */
  of(page: T[], selected: T | null): T[] {
    if (this.searching || !selected || page.some(item => item.rtId === selected.rtId)) {
      return page;
    }
    if (this.page !== page || this.selected !== selected) {
      this.page = page;
      this.selected = selected;
      this.merged = [...page, selected];
    }
    return this.merged;
  }
}
