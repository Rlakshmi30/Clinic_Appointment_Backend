import { afterEach, describe, expect, it, vi } from "vitest";
import { OpenAILLMProvider } from "../src/ai/openai.provider";

describe("OpenAI prescription transport", () => {
  afterEach(() => vi.unstubAllGlobals());

  const signal = new AbortController().signal;
  const provider = new OpenAILLMProvider("test-transport-credential", "configured-test-model");
  const bytes = Buffer.from("isolated adapter test only");

  it.each([
    ["application/pdf", "input_file", "file_data"],
    ["image/png", "input_image", "image_url"],
    ["image/jpeg", "input_image", "image_url"],
  ])("sends %s inline in a strict non-stored request", async (mime, type, dataKey) => {
    const fetchStub = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      status: "completed",
      model: "configured-test-model",
      output: [{ type: "message", content: [{ type: "output_text", text: "{}" }] }],
    })));
    vi.stubGlobal("fetch", fetchStub);
    expect(await provider.analyzePrescription({ buffer: bytes, mimeType: mime, signal }))
      .toEqual({ modelName: "configured-test-model", rawResponse: "{}" });

    const [endpoint, request] = fetchStub.mock.calls[0];
    expect(endpoint).toBe("https://api.openai.com/v1/responses");
    expect(request).toMatchObject({ redirect: "error", signal });
    const body = JSON.parse(request!.body as string);
    expect(body).toMatchObject({
      model: "configured-test-model",
      store: false,
      text: { format: { type: "json_schema", strict: true, schema: { additionalProperties: false } } },
      input: [{ role: "user", content: [{ type, [dataKey]: "data:" + mime + ";base64," + bytes.toString("base64") }] }],
    });
  });

  it("rejects a provider refusal", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      status: "completed",
      model: "configured-test-model",
      output: [{ type: "message", content: [{ type: "refusal" }] }],
    }))));
    await expect(provider.analyzePrescription({ buffer: bytes, mimeType: "application/pdf", signal }))
      .rejects.toThrow("did not return a summary");
  });
});

