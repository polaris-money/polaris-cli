/** Plain-text table with left-aligned columns. */
export function table(headers: string[], rows: string[][]): string {
  const widths = headers.map((h, i) =>
    Math.max(h.length, ...rows.map((r) => (r[i] ?? "").length)),
  );
  const line = (cells: string[]) =>
    cells
      .map((c, i) => (c ?? "").padEnd(widths[i]))
      .join("  ")
      .trimEnd();
  return [line(headers), ...rows.map(line)].join("\n");
}

/** 0x1234…abcd */
export function short(address: string, chars = 4): string {
  return address.length <= chars * 2 + 3
    ? address
    : `${address.slice(0, chars + (address.startsWith("0x") ? 2 : 0))}…${address.slice(-chars)}`;
}
