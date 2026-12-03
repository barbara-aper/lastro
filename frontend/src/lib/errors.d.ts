export const CONTRACT_ERRORS: Record<string, (...args: any[]) => string>;
export const GENERIC_ERROR: string;
export const CONTRACT_REJECTED: string;

export function explainError(err: unknown, revert: { name: string; args?: Iterable<unknown> } | null): string;
