export const CONTRACT_ERRORS: Record<string, (...args: any[]) => string>;

export function explainError(err: unknown, revert: { name: string; args?: Iterable<unknown> } | null): string;
