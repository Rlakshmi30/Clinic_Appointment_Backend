export interface LLMInput {
  buffer: Buffer;
  mimeType: string;
  signal: AbortSignal;
}

export interface LLMResult {
  rawResponse: string;
  modelName: string;
}

export interface LLMProvider {
  analyzePrescription(
    input: LLMInput
  ): Promise<LLMResult>;
}