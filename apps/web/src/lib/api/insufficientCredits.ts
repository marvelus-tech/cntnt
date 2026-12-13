export class InsufficientCreditsError extends Error {
  readonly code = "insufficient_credits" as const;

  constructor(
    readonly balance: number,
    readonly required: number,
    readonly buyUrl: string | undefined,
    readonly apiMessage: string,
  ) {
    super(apiMessage);
    this.name = "InsufficientCreditsError";
  }
}

export function isInsufficientCreditsError(
  e: unknown,
): e is InsufficientCreditsError {
  return e instanceof InsufficientCreditsError;
}