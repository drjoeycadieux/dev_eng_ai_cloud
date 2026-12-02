export interface OllamaModel {
  name: string;
  size?: number;
  modified_at?: string;
  details?: Record<string, unknown>;
}

export class OllamaProvider {
  constructor(private baseUrl = "http://127.0.0.1:11434") {}

  async status() {
    try {
      const response = await fetch(`${this.baseUrl}/api/tags`);
      return response.ok;
    } catch {
      return false;
    }
  }

  async models(): Promise<OllamaModel[]> {
    const response = await fetch(`${this.baseUrl}/api/tags`);
    if (!response.ok) throw new Error(`Ollama returned ${response.status}`);
    const data = await response.json() as { models?: OllamaModel[] };
    return data.models ?? [];
  }

  async pull(model: string, onProgress: (progress: unknown) => void) {
    const response = await fetch(`${this.baseUrl}/api/pull`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model, stream: true }),
    });
    if (!response.ok || !response.body) throw new Error(`Could not pull ${model}`);
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (line.trim()) onProgress(JSON.parse(line));
      }
    }
  }

  async delete(model: string) {
    const response = await fetch(`${this.baseUrl}/api/delete`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: model }),
    });
    if (!response.ok) throw new Error(`Could not delete ${model}`);
  }

  async streamChat(model: string, messages: unknown[], options: { temperature?: number }, signal: AbortSignal, onToken: (token: string) => void) {
    const response = await fetch(`${this.baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({ model, messages, stream: true, options: { temperature: options.temperature ?? 0.7 } }),
    });
    if (!response.ok || !response.body) throw new Error(`Ollama chat failed (${response.status})`);
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.trim()) continue;
        const packet = JSON.parse(line) as { message?: { content?: string } };
        if (packet.message?.content) onToken(packet.message.content);
      }
    }
  }
}
