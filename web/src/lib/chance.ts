/** `n` of the items, picked by chance. */
export function some<T>(items: readonly T[], n: number): T[] {
  const all = [...items]
  for (let i = 0; i < Math.min(n, all.length); i++) { const j = i + Math.floor(Math.random() * (all.length - i)); [all[i], all[j]] = [all[j]!, all[i]!] }
  return all.slice(0, n)
}
