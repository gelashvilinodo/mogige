// QR data is read as a room code, never followed as a navigation destination.
export function roomCodeFromQr(value: string): string | null {
  const text = value.trim();
  if (/^\d{4}$/.test(text)) return text;
  try {
    const url = new URL(text);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password
    )
      return null;
    const code = url.searchParams.get("room");
    return code && /^\d{4}$/.test(code) ? code : null;
  } catch {
    return null;
  }
}
