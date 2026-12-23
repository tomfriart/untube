/** Without accents and capitals, so "cafe" finds "Café". */
export const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
