export class AppError extends Error {
  constructor(readonly status: number, publicMessage: string, readonly code: string) {
    super(publicMessage);
  }
}

export class Unauthorized extends AppError {
  constructor(message: string) { super(401, message, "unauthorized"); }
}

export class Forbidden extends AppError {
  constructor(message: string) { super(403, message, "forbidden"); }
}

export class NotFound extends AppError {
  constructor(message: string) { super(404, message, "not_found"); }
}

export class Conflict extends AppError {
  constructor(message: string) { super(409, message, "conflict"); }
}

export class Validation extends AppError {
  constructor(message: string) { super(400, message, "invalid_input"); }
}

export class RateLimited extends AppError {
  constructor(message: string) { super(429, message, "rate_limited"); }
}

export class PayloadTooLarge extends AppError {
  constructor(message: string) { super(413, message, "payload_too_large"); }
}
