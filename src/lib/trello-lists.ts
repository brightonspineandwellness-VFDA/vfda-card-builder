// Finds the list a card should go to by name, forgiving case, spacing, emoji and punctuation
// ("VFDA Review", "vfda  review ✅", "VFDA REVIEW:"). Exact match first, then one that contains it.
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");
export function findList<T extends { name: string }>(lists: T[], want: string): T | undefined {
  const w = norm(want);
  if (!w) return undefined;
  return lists.find((l) => norm(l.name) === w) ?? lists.find((l) => norm(l.name).includes(w));
}
