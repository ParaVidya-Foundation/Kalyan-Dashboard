/**
 * Error types for the calculation engine. Client-safe: no imports.
 *
 * - {@link ChartInputError}: the caller's input cannot be calculated (bad date, unknown
 *   time zone, coordinates out of range). API routes answer 400 with its message.
 * - Anything else thrown from the engine is a defect and is reported as a 500 without
 *   exposing details. Never swallow a calculation error and return a partial result.
 */

export type AstroErrorCode = "invalid_input"

export class AstroError extends Error {
  constructor(
    message: string,
    public readonly code: AstroErrorCode,
  ) {
    super(message)
    this.name = "AstroError"
  }
}

export class ChartInputError extends AstroError {
  constructor(message: string) {
    super(message, "invalid_input")
    this.name = "ChartInputError"
  }
}
