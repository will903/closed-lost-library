// All local mutations require a browser origin on this server's loopback host.
export function localOrigin(request: Request) {
  const value = request.headers.get("origin");
  if (!value || !URL.canParse(value)) return null;
  const url = new URL(value);
  return url.origin === value &&
    (url.protocol === "http:" || url.protocol === "https:") &&
    (url.hostname === "localhost" || url.hostname === "127.0.0.1") &&
    url.host === request.headers.get("host")
    ? value
    : null;
}
