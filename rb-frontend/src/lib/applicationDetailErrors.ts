export class ApplicationViewTokenExpiredError extends Error {
  readonly code = 'VIEW_TOKEN_EXPIRED' as const;

  constructor(message = 'Application view link has expired or was already used.') {
    super(message);
    this.name = 'ApplicationViewTokenExpiredError';
  }
}

export function isApplicationViewTokenExpiredError(err: unknown): err is ApplicationViewTokenExpiredError {
  return err instanceof ApplicationViewTokenExpiredError;
}
