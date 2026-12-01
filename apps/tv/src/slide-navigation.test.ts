import { describe, expect, it } from 'vitest';
import { adjacentSlideIndex } from './slide-navigation';

describe('adjacentSlideIndex', () => {
  it('avança e volta entre telas', () => {
    expect(adjacentSlideIndex(2, 7, 1)).toBe(3);
    expect(adjacentSlideIndex(2, 7, -1)).toBe(1);
  });

  it('mantém a navegação circular nas extremidades', () => {
    expect(adjacentSlideIndex(6, 7, 1)).toBe(0);
    expect(adjacentSlideIndex(0, 7, -1)).toBe(6);
  });
});
