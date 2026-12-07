/** Rules for a new password. Returns an error message, or null when it is fine. */
export const MIN_PASSWORD = 10;
export function checkNewPassword(pw: string, confirm: string): string | null {
  if (pw.length < MIN_PASSWORD) return `Password must be at least ${MIN_PASSWORD} characters.`;
  if (pw !== confirm) return "The two passwords do not match.";
  if (/^(.)\1+$/.test(pw)) return "Choose a password that is not one repeated character.";
  return null;
}
