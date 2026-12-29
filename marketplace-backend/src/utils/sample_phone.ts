/**
 * The app used to fill in this example number and send it as if the user had
 * typed it. Older app versions still do.
 */
export function isSamplePhone(phone: string | null | undefined): boolean {
  const digits = (phone ?? '').replace(/\D/g, '');
  return /^(0|92|0092)?3005551234$/.test(digits);
}
