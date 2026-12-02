import { contextBridge, ipcRenderer } from "electron";

const api = {
  ollamaStatus: (baseUrl?: string) => ipcRenderer.invoke("ollama:status", baseUrl),
  ollamaModels: (baseUrl?: string) => ipcRenderer.invoke("ollama:list", baseUrl),
  ollamaPull: (model: string, baseUrl?: string) => ipcRenderer.invoke("ollama:pull", model, baseUrl),
  ollamaDelete: (model: string, baseUrl?: string) => ipcRenderer.invoke("ollama:delete", model, baseUrl),
  onOllamaPullProgress: (listener: (progress: unknown) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, progress: unknown) => listener(progress);
    ipcRenderer.on("ollama:pull-progress", handler);
    return () => ipcRenderer.removeListener("ollama:pull-progress", handler);
  },
  chat: (payload: unknown) => ipcRenderer.invoke("chat:stream", payload),
  stopChat: () => ipcRenderer.invoke("chat:stop"),
  onChatToken: (listener: (token: string) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, token: string) => listener(token);
    ipcRenderer.on("chat:token", handler);
    return () => ipcRenderer.removeListener("chat:token", handler);
  },
  onChatDone: (listener: () => void) => {
    const handler = () => listener();
    ipcRenderer.on("chat:done", handler);
    return () => ipcRenderer.removeListener("chat:done", handler);
  },
  onChatError: (listener: (message: string) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, message: string) => listener(message);
    ipcRenderer.on("chat:error", handler);
    return () => ipcRenderer.removeListener("chat:error", handler);
  },
  conversations: {
    list: () => ipcRenderer.invoke("conversations:list"),
    get: (id: string) => ipcRenderer.invoke("conversations:get", id),
    save: (conversation: unknown) => ipcRenderer.invoke("conversations:save", conversation),
    delete: (id: string) => ipcRenderer.invoke("conversations:delete", id),
  },
  openFiles: (filters: Electron.FileFilter[]) => ipcRenderer.invoke("files:open", filters),
};

contextBridge.exposeInMainWorld("localAI", api);

declare global {
  interface Window {
    localAI: typeof api;
  }
}
