import { javaTrim } from '../common/java-compat';

/**
 * Port of validations/InputValidator.java.
 * `input.matches(".*(['\";<>]).*")`: Java's `.` does not match line terminators
 * (\n, \r, \u0085, \u2028, \u2029) and matches() must cover the whole string.
 */
// JAVA-PARITY: a value containing a line terminator never matches, so e.g. "a\nb'" is NOT rejected.
const FORBIDDEN = /^[^\n\r\u0085\u2028\u2029]*['";<>][^\n\r\u0085\u2028\u2029]*$/;

export class InputValidator {
  static isInvalid(input: string | null): boolean {
    if (input == null || javaTrim(input).length === 0) return true;
    return FORBIDDEN.test(input) || input.length > 30;
  }
}
