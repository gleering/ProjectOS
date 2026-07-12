/**
 * Token estimation heuristic: ~4 characters per token. Intentionally not a
 * real tokenizer — this only needs to be consistent for budgeting, and no
 * local tokenizer is correct for every provider anyway.
 */
export function estimateTokens(text: string): number {
  if (text.length === 0) return 0;
  return Math.ceil(text.length / 4);
}

export function fitsBudget(usedTokens: number, addTokens: number, budget: number): boolean {
  return usedTokens + addTokens <= budget;
}
