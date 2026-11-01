export function setClientCookie(name: string, value: string, maxAgeSeconds = 31_536_000) {
  document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}; path=/; max-age=${maxAgeSeconds}; samesite=lax`;
}
