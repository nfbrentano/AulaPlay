const PIN_PATTERN = /^\d{6}$/;

export function validatePin(rawPin: string): string | null {
  const trimmed = rawPin.trim();
  return PIN_PATTERN.test(trimmed) ? trimmed : null;
}
