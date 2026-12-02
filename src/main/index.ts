import { app, BrowserWindow, ipcMain, dialog } from "electron";
import path from "node:path";
import { Database } from "./database";
import { OllamaProvider } from "./providers/ollama";

let mainWindow: BrowserWindow | null = null;
let chatAbort: AbortController | null = null;
const database = new Database();

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1000,
    minHeight: 650,
    titleBarStyle: "hiddenInset",
    backgroundColor: "#0b0d10",
    webPreferences: {
      preload: path.join(__dirname, "../preload/index.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  if (process.env.NODE_ENV === "development") {
    void mainWindow.loadURL("http://127.0.0.1:5173");
  } else {
    void mainWindow.loadFile(path.join(__dirname, "../renderer/index.html"));
  }
}

function getProvider(baseUrl?: string) {
  return new OllamaProvider(baseUrl);
}

ipcMain.handle("ollama:status", async (_event, baseUrl?: string) => getProvider(baseUrl).status());
ipcMain.handle("ollama:list", async (_event, baseUrl?: string) => getProvider(baseUrl).models());
ipcMain.handle("ollama:pull", async (event, model: string, baseUrl?: string) => {
  await getProvider(baseUrl).pull(model, (progress) => event.sender.send("ollama:pull-progress", progress));
});
ipcMain.handle("ollama:delete", async (_event, model: string, baseUrl?: string) => getProvider(baseUrl).delete(model));

ipcMain.handle("chat:stream", async (event, payload: {
  baseUrl?: string;
  model: string;
  messages: unknown[];
  temperature?: number;
}) => {
  chatAbort = new AbortController();
  try {
    await getProvider(payload.baseUrl).streamChat(payload.model, payload.messages, { temperature: payload.temperature }, chatAbort.signal, (token) => {
      event.sender.send("chat:token", token);
    });
    event.sender.send("chat:done");
  } catch (error) {
    if (chatAbort.signal.aborted) event.sender.send("chat:done");
    else event.sender.send("chat:error", error instanceof Error ? error.message : "Chat generation failed");
  }
});

ipcMain.handle("chat:stop", () => {
  chatAbort?.abort();
});

ipcMain.handle("conversations:list", async () => {
  const rows = await database.all("SELECT * FROM conversations ORDER BY updated_at DESC");
  return (rows as Array<Record<string, unknown>>).map((row) => ({
    id: row.id,
    title: row.title,
    model: row.model,
    provider: row.provider,
    systemPrompt: row.system_prompt,
    temperature: row.temperature,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    messages: JSON.parse(String(row.messages)),
  }));
});

ipcMain.handle("conversations:get", async (_event, id: string) => {
  const rows = await database.all("SELECT * FROM conversations WHERE id = ?", [id]);
  const row = (rows as Array<Record<string, unknown>>)[0];
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    model: row.model,
    provider: row.provider,
    systemPrompt: row.system_prompt,
    temperature: row.temperature,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    messages: JSON.parse(String(row.messages)),
  };
});

ipcMain.handle("conversations:save", async (_event, conversation: {
  id: string;
  title: string;
  model: string;
  provider: string;
  systemPrompt: string;
  temperature: number;
  createdAt: number;
  updatedAt: number;
  messages: unknown[];
}) => {
  await database.run(
    `INSERT INTO conversations (id,title,model,provider,system_prompt,temperature,created_at,updated_at,messages)
     VALUES (?,?,?,?,?,?,?,?,?)
     ON CONFLICT(id) DO UPDATE SET title=excluded.title,model=excluded.model,provider=excluded.provider,
     system_prompt=excluded.system_prompt,temperature=excluded.temperature,updated_at=excluded.updated_at,messages=excluded.messages`,
    [conversation.id, conversation.title, conversation.model, conversation.provider, conversation.systemPrompt,
      conversation.temperature, conversation.createdAt, conversation.updatedAt, JSON.stringify(conversation.messages)],
  );
});

ipcMain.handle("conversations:delete", async (_event, id: string) => {
  await database.run("DELETE FROM conversations WHERE id = ?", [id]);
});

ipcMain.handle("files:open", async (_event, filters: Electron.FileFilter[]) => {
  const result = await dialog.showOpenDialog(mainWindow!, { properties: ["openFile", "multiSelections"], filters });
  return result.canceled ? [] : result.filePaths;
});

app.whenReady().then(createWindow);
app.on("window-all-closed", () => {
  database.close();
  if (process.platform !== "darwin") app.quit();
});
