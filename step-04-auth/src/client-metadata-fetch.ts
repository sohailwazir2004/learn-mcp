// Downloads an AI app's description (its Client ID Metadata Document). The address
// comes from whoever is connecting, so we are careful about what we fetch.

const TIMEOUT_MS = 5_000;

export async function fetchClientMetadata(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const request = new Request(input, init);
  const url = new URL(request.url);
  // Only public https host names: no plain http, IP addresses or local names.
  const host = url.hostname;
  const isIpAddress = /^[\d.]+$/.test(host) || host.startsWith("[");
  const isLocalName = host === "localhost" || /\.(localhost|local|internal)$/.test(host);
  if (url.protocol !== "https:" || isIpAddress || isLocalName || !host.includes(".")) {
    throw new TypeError("Client metadata must be on a public https address");
  }

  const response = await fetch(request.url, {
    method: request.method,
    headers: request.headers,
    // Never follow a redirect to somewhere we did not check.
    redirect: "manual",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  // 304 means "your saved copy is still right". It is not a redirect.
  if (response.status >= 300 && response.status < 400 && response.status !== 304) {
    await response.body?.cancel();
    throw new TypeError("Client metadata must not redirect");
  }
  return response;
}
