const PIN_PATTERN = /^\d{6}$/;

export function validatePin(rawPin: string): string | null {
  const trimmed = rawPin.trim();
  return PIN_PATTERN.test(trimmed) ? trimmed : null;
}

/** Keeps only the digits of what the student typed or pasted, up to 6. */
export function sanitizePinInput(value: string): string {
  return value.replace(/\D/g, "").slice(0, 6);
}
