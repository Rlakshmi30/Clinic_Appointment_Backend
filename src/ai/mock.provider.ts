import type {
  LLMProvider,
  LLMInput,
  LLMResult,
} from "./llm.interface";

export class MockLLMProvider implements LLMProvider {
  async analyzePrescription(
    _input: LLMInput
  ): Promise<LLMResult> {
    return {
      modelName: "mock-v1",
      rawResponse: JSON.stringify({
        medicines: [],
        diagnosis: null,
        doctorName: null,
        date: null,
        advice: "MOCK TEST ONLY — No prescription analyzed.",
        confidence: null,
      }),
    };
  }
}