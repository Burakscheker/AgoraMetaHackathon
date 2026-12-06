/** Error body every route returns: an English message the app can show, and a stable code. */
export interface ErrorBody {
  error: string;
  code: string;
  /** Which request fields were rejected, for developers. Never contains the values themselves. */
  issues?: string[];
}

/** An error with an HTTP status and a message that is safe to show to the user. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly issues?: string[];

  constructor(status: number, code: string, message: string, issues?: string[]) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.issues = issues;
  }
}
