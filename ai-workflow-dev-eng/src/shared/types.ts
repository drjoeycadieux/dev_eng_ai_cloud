export type ProviderId = "ollama" | "lmstudio" | "openai-compatible";

export interface ModelInfo {
  name: string;
  provider: ProviderId;
  size?: number;
  modifiedAt?: string;
  details?: Record<string, unknown>;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  createdAt: number;
  model?: string;
}

export interface Conversation {
  id: string;
  title: string;
  model: string;
  provider: ProviderId;
  systemPrompt: string;
  temperature: number;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
}
