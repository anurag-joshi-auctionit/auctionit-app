/** "forward" / "Reverse" / "YANKEE" → "Forward" / "Reverse" / "Yankee"; null when empty. */
export function auctionTypeLabel(
  type: string | null | undefined,
): string | null {
  const t = type?.trim();
  if (!t) return null;
  return t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
}
