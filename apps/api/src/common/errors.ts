/**
 * A single application error type with a machine-readable code and an HTTP
 * status. Routes and services throw these; the error-handling middleware is
 * the only place that turns them into an HTTP response. This keeps the API
 * error format consistent and keeps internal details out of responses.
 */
export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.details = details;
  }

  static badRequest(code: string, message: string, details?: unknown) {
    return new AppError(400, code, message, details);
  }

  static unauthorized(message = "Authentication is required.") {
    return new AppError(401, "UNAUTHORIZED", message);
  }

  static forbidden(message = "You do not have permission to perform this action.") {
    return new AppError(403, "FORBIDDEN", message);
  }

  static notFound(message = "The requested resource was not found.") {
    return new AppError(404, "NOT_FOUND", message);
  }

  static conflict(code: string, message: string, details?: unknown) {
    return new AppError(409, code, message, details);
  }
}
