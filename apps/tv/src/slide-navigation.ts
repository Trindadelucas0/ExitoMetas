export function adjacentSlideIndex(current: number, total: number, direction: 1 | -1): number {
  if (total <= 0) throw new Error('A navegação exige pelo menos uma tela.');
  return (current + direction + total) % total;
}
