declare module "*.css";

interface LocalAIAPI {
  ollamaStatus: (baseUrl?: string) => Promise<boolean>;
  ollamaModels: (baseUrl?: string) => Promise<unknown[]>;
  ollamaPull: (model: string, baseUrl?: string) => Promise<void>;
  ollamaDelete: (model: string, baseUrl?: string) => Promise<void>;
  onOllamaPullProgress: (listener: (progress: unknown) => void) => () => void;
  chat: (payload: unknown) => Promise<void>;
  stopChat: () => Promise<void>;
  onChatToken: (listener: (token: string) => void) => () => void;
  onChatDone: (listener: () => void) => () => void;
  onChatError: (listener: (message: string) => void) => () => void;
  conversations: {
    list: () => Promise<unknown[]>;
    get: (id: string) => Promise<unknown>;
    save: (conversation: unknown) => Promise<void>;
    delete: (id: string) => Promise<void>;
  };
  openFiles: (filters: Array<{ name: string; extensions: string[] }>) => Promise<string[]>;
}

interface Window {
  localAI: LocalAIAPI;
}
