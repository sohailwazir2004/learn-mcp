import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchClientMetadata } from "../src/client-metadata-fetch";

afterEach(() => vi.restoreAllMocks());

const answer = (status: number) =>
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status }));

describe("downloading an app's description", () => {
  it.each([301, 302, 303, 307, 308])("refuses a %i redirect", async (status) => {
    answer(status);
    await expect(fetchClientMetadata("https://example.com/client.json")).rejects.toThrow("redirect");
  });

  it("lets 304 Not Modified through", async () => {
    answer(304);
    const response = await fetchClientMetadata("https://example.com/client.json");
    expect(response.status).toBe(304);
  });

  it.each([
    "http://example.com/client.json",
    "https://127.0.0.1/client.json",
    "https://[::1]/client.json",
    "https://localhost/client.json",
    "https://printer.local/client.json",
    "https://intranet/client.json",
  ])("never fetches %s", async (address) => {
    const spy = answer(200);
    await expect(fetchClientMetadata(address)).rejects.toThrow("public https");
    expect(spy).not.toHaveBeenCalled();
  });
});
