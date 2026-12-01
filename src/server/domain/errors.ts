export class DomainError extends Error {
  readonly status: number;
  readonly code: string;
  readonly title: string;

  constructor(status: number, code: string, title: string, detail: string) {
    super(detail);
    this.name = "DomainError";
    this.status = status;
    this.code = code;
    this.title = title;
  }
}

export class BadRequestError extends DomainError {
  constructor(detail: string, code = "bad_request") {
    super(400, code, "Bad Request", detail);
  }
}

export class UnauthorizedError extends DomainError {
  constructor(detail = "Authentication is required.", code = "unauthorized") {
    super(401, code, "Unauthorized", detail);
  }
}

export class ForbiddenError extends DomainError {
  constructor(detail = "You do not have permission to access this resource.", code = "forbidden") {
    super(403, code, "Forbidden", detail);
  }
}

export class NotFoundError extends DomainError {
  constructor(detail = "Resource not found.", code = "not_found") {
    super(404, code, "Not Found", detail);
  }
}

export class ConflictError extends DomainError {
  constructor(detail: string, code = "conflict") {
    super(409, code, "Conflict", detail);
  }
}

export class UnprocessableError extends DomainError {
  constructor(detail: string, code = "validation_error") {
    super(422, code, "Unprocessable Content", detail);
  }
}

export class RateLimitError extends DomainError {
  constructor(detail = "Too many requests. Please try again shortly.") {
    super(429, "rate_limited", "Too Many Requests", detail);
  }
}

export class BadGatewayError extends DomainError {
  constructor(detail: string, code = "upstream_error") {
    super(502, code, "Bad Gateway", detail);
  }
}
