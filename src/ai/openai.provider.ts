import type { LLMInput, LLMProvider, LLMResult } from "./llm.interface";
import { PRESCRIPTION_PROMPT } from "./prescription.prompt";
import { prescriptionSummarySchema } from "./prescription.schema";
import { z } from "zod";

const { $schema: _schemaVersion, ...schema } = z.toJSONSchema(prescriptionSummarySchema);
const envelope = z.object({
  status: z.literal("completed"),
  model: z.string().min(1).max(200),
  output: z.array(z.object({
    type: z.string(),
    content: z.array(z.object({ type: z.string(), text: z.string().optional() })).optional(),
  })),
});

export class OpenAILLMProvider implements LLMProvider {
  constructor(private readonly apiKey: string, private readonly model: string) {}

  async analyzePrescription({ buffer, mimeType, signal }: LLMInput): Promise<LLMResult> {
    if (!["application/pdf", "image/png", "image/jpeg"].includes(mimeType)) {
      throw new Error("Unsupported prescription MIME type");
    }
    const data = "data:" + mimeType + ";base64," + buffer.toString("base64");
    const document = mimeType === "application/pdf"
      ? { type: "input_file", filename: "prescription.pdf", file_data: data }
      : { type: "input_image", image_url: data, detail: "high" };

    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      redirect: "error",
      signal,
      headers: { Authorization: "Bearer " + this.apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: this.model,
        store: false,
        instructions: PRESCRIPTION_PROMPT,
        input: [{ role: "user", content: [document] }],
        max_output_tokens: 2000,
        text: { format: { type: "json_schema", name: "prescription_summary", strict: true, schema } },
      }),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error("Prescription provider request failed");
    }

    const result = envelope.parse(await response.json());
    const content = result.output.filter(item => item.type === "message").flatMap(item => item.content ?? []);
    const texts = content.filter(item => item.type === "output_text");
    if (content.some(item => item.type === "refusal") || texts.length !== 1 || !texts[0].text) {
      throw new Error("Prescription provider did not return a summary");
    }
    return { modelName: result.model, rawResponse: texts[0].text };
  }
}
