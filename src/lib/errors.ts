import type { OfflyErrorPayload } from '@/types/offly';

export class OfflyAppError extends Error {
  code: string;
  recoveryHint: string;

  constructor(payload: OfflyErrorPayload) {
    super(payload.message);
    this.name = 'OfflyAppError';
    this.code = payload.code;
    this.recoveryHint = payload.recoveryHint;
  }
}

export function normalizeError(err: unknown): OfflyErrorPayload {
  if (err instanceof OfflyAppError) {
    return {
      code: err.code,
      message: err.message,
      recoveryHint: err.recoveryHint,
    };
  }

  if (typeof err === 'object' && err !== null && 'code' in err && 'message' in err) {
    const obj = err as Record<string, unknown>;
    return {
      code: String(obj.code),
      message: String(obj.message),
      recoveryHint: String(
        obj.recoveryHint ?? 'Try the action again or inspect diagnostic logs in Settings.',
      ),
    };
  }

  if (err instanceof Error) {
    return {
      code: 'UNEXPECTED_ERROR',
      message: err.message,
      recoveryHint: 'Verify workspace files are accessible and try again.',
    };
  }

  return {
    code: 'UNKNOWN_ERROR',
    message: String(err ?? 'An unknown error occurred.'),
    recoveryHint: 'Restart the operation or check diagnostic logs in Settings.',
  };
}
