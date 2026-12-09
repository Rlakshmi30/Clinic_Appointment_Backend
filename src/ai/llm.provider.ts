import type { LLMProvider } from "./llm.interface";
import { MockLLMProvider } from "./mock.provider";
import { OpenAILLMProvider } from "./openai.provider";

export function getLLMProvider(): LLMProvider {
  const provider = process.env.LLM_PROVIDER;

  if (
    provider === "mock" &&
    process.env.NODE_ENV !== "production"
  ) {
    return new MockLLMProvider();
  }

  if (provider === "openai") {
    const key = process.env.OPENAI_API_KEY?.trim();
    const model = process.env.OPENAI_MODEL?.trim();
    if (!key || !model || process.env.LLM_ALLOW_EXTERNAL_PROCESSING !== "true") {
      throw new Error("OpenAI prescription processing requires a model, API key, and explicit opt-in");
    }
    return new OpenAILLMProvider(key, model);
  }

  throw new Error("LLM provider is not configured");
}