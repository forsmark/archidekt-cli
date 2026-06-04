export function maskToken(token: string): string {
  if (!token) return "none";
  const last4 = token.slice(-4);
  const masked = token.slice(0, -4).replace(/[^-]/g, "x");
  return masked + last4;
}
