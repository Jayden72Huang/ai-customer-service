export interface IdentityCapabilities { email: boolean; registration: boolean; github: boolean; google: boolean; configured: boolean }
export interface RegistrationInput { email: string; password: string; name: string }
export function validateRegistration(value: unknown): { value: RegistrationInput; error?: never } | { error: string; value?: never } {
  if (!value || typeof value !== "object") return { error: "Invalid registration details" };
  const input = value as Record<string, unknown>;
  if (typeof input.email !== "string" || typeof input.password !== "string") return { error: "Email and password required" };
  const email = input.email.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a valid email address" };
  if (input.password.length < 6 || new TextEncoder().encode(input.password).length > 72) return { error: "Password must contain at least 6 characters and no more than 72 bytes" };
  const name = typeof input.name === "string" ? input.name.trim() : email.split("@")[0];
  if (!name || name.length > 80) return { error: "Name must contain between 1 and 80 characters" };
  return { value: { email, password: input.password, name } };
}
