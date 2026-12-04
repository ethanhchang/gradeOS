/** Validated categorical palette (dataviz reference instance). Fixed order — never cycled. */
export const SERIES_LIGHT = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
export const SERIES_DARK = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"];
export const MAX_SERIES = 8;

export function seriesColor(i: number, dark: boolean): string | null {
  const list = dark ? SERIES_DARK : SERIES_LIGHT;
  return i < list.length ? list[i]! : null;
}
