import { useEffect, useMemo, useRef, useState } from "react";
import { create } from "zustand";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import {
  Archive, Bot, ChevronDown, CircleStop, Copy, Download, Library, Menu,
  MessageSquare, MoreHorizontal, Plus, Search, Settings, Trash2, Upload,
} from "lucide-react";
import type { ChatMessage, Conversation, ModelInfo, ProviderId } from "../shared/types";

interface AppState {
  conversations: Conversation[];
  activeId: string | null;
  setConversations: (value: Conversation[]) => void;
  setActiveId: (id: string | null) => void;
  upsertConversation: (conversation: Conversation) => void;
  removeConversation: (id: string) => void;
}

const useAppState = create<AppState>((set) => ({
  conversations: [],
  activeId: null,
  setConversations: (conversations) => set({ conversations }),
  setActiveId: (activeId) => set({ activeId }),
  upsertConversation: (conversation) => set((state) => ({
    conversations: [conversation, ...state.conversations.filter((item) => item.id !== conversation.id)],
  })),
  removeConversation: (id) => set((state) => ({
    conversations: state.conversations.filter((item) => item.id !== id),
  })),
}));

const uid = () => crypto.randomUUID();

function newConversation(model = "", provider: ProviderId = "ollama"): Conversation {
  const now = Date.now();
  return {
    id: uid(),
    title: "New conversation",
    model,
    provider,
    systemPrompt: "",
    temperature: 0.7,
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
}

export default function App() {
  const [page, setPage] = useState<"chat" | "library" | "knowledge" | "settings">("chat");
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [ollamaOnline, setOllamaOnline] = useState(false);
  const [baseUrl, setBaseUrl] = useState(() => localStorage.getItem("ollamaUrl") ?? "http://127.0.0.1:11434");
  const [search, setSearch] = useState("");
  const [input, setInput] = useState("");
  const [generating, setGenerating] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const { conversations, activeId, setConversations, setActiveId, upsertConversation, removeConversation } = useAppState();
  const active = conversations.find((item) => item.id === activeId) ?? null;
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void window.localAI.conversations.list().then((items) => {
      const list = items as Conversation[];
      setConversations(list);
      setActiveId(list[0]?.id ?? null);
    });
  }, [setConversations, setActiveId]);

  useEffect(() => {
    localStorage.setItem("ollamaUrl", baseUrl);
    void refreshModels();
  }, [baseUrl]);

  useEffect(() => {
    return window.localAI.onChatToken((token) => {
      const current = useAppState.getState().conversations.find((item) => item.id === useAppState.getState().activeId);
      if (!current) return;
      const messages = [...current.messages];
      const last = messages[messages.length - 1];
      if (last?.role === "assistant") {
        messages[messages.length - 1] = { ...last, content: last.content + token };
      } else {
        messages.push({ id: uid(), role: "assistant", content: token, createdAt: Date.now(), model: current.model });
      }
      const updated = { ...current, updatedAt: Date.now(), messages };
      useAppState.getState().upsertConversation(updated);
      void window.localAI.conversations.save(updated);
    });
  }, []);

  useEffect(() => {
    const offDone = window.localAI.onChatDone(() => setGenerating(false));
    const offError = window.localAI.onChatError((message) => {
      setGenerating(false);
      const current = useAppState.getState().conversations.find((item) => item.id === useAppState.getState().activeId);
      if (current) {
        const updated = {
          ...current,
          messages: [...current.messages, { id: uid(), role: "assistant" as const, content: `Error: ${message}`, createdAt: Date.now() }],
        };
        useAppState.getState().upsertConversation(updated);
      }
    });
    return () => { offDone(); offError(); };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [active?.messages.length]);

  async function refreshModels() {
    const online = await window.localAI.ollamaStatus(baseUrl);
    setOllamaOnline(online);
    if (!online) {
      setModels([]);
      return;
    }
    const raw = await window.localAI.ollamaModels(baseUrl) as Array<{ name: string; size?: number; modified_at?: string; details?: Record<string, unknown> }>;
    setModels(raw.map((item) => ({ name: item.name, provider: "ollama", size: item.size, modifiedAt: item.modified_at, details: item.details })));
  }

  async function createChat() {
    const chat = newConversation(models[0]?.name ?? "");
    upsertConversation(chat);
    setActiveId(chat.id);
    await window.localAI.conversations.save(chat);
    setPage("chat");
  }

  async function sendMessage() {
    const text = input.trim();
    if (!text || generating) return;
    let chat = active;
    if (!chat) {
      chat = newConversation(models[0]?.name ?? "");
      upsertConversation(chat);
      setActiveId(chat.id);
    }
    if (!chat.model) {
      alert("Install Ollama and pull a model before starting a chat.");
      return;
    }
    const message: ChatMessage = { id: uid(), role: "user", content: text, createdAt: Date.now(), model: chat.model };
    const title = chat.messages.length === 0 ? text.slice(0, 36) : chat.title;
    const updated = { ...chat, title, updatedAt: Date.now(), messages: [...chat.messages, message] };
    upsertConversation(updated);
    setInput("");
    setGenerating(true);
    await window.localAI.conversations.save(updated);
    const apiMessages = [
      ...(updated.systemPrompt ? [{ role: "system", content: updated.systemPrompt }] : []),
      ...updated.messages.map((item) => ({ role: item.role, content: item.content })),
    ];
    void window.localAI.chat({ baseUrl, model: updated.model, messages: apiMessages, temperature: updated.temperature });
  }

  async function deleteChat(id: string) {
    await window.localAI.conversations.delete(id);
    removeConversation(id);
    if (activeId === id) setActiveId(conversations.find((item) => item.id !== id)?.id ?? null);
  }

  const filteredConversations = useMemo(
    () => conversations.filter((item) => item.title.toLowerCase().includes(search.toLowerCase())),
    [conversations, search],
  );

  return (
    <div className="app-shell">
      {sidebarOpen && (
        <aside className="sidebar">
          <div className="brand"><div className="brand-mark"><Bot size={18} /></div><span>LocalAI</span></div>
          <button className="new-chat" onClick={createChat}><Plus size={16} />New chat</button>
          <label className="search-box"><Search size={14} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search" /></label>
          <nav className="nav-list">
            <button className={page === "chat" ? "active" : ""} onClick={() => setPage("chat")}><MessageSquare size={16} />Chats</button>
            <button className={page === "library" ? "active" : ""} onClick={() => setPage("library")}><Archive size={16} />Model Library</button>
            <button className={page === "knowledge" ? "active" : ""} onClick={() => setPage("knowledge")}><Library size={16} />Knowledge Base</button>
          </nav>
          <div className="history-label">RECENT</div>
          <div className="conversation-list">
            {filteredConversations.map((chat) => (
              <button key={chat.id} className={`conversation ${activeId === chat.id ? "active" : ""}`} onClick={() => { setActiveId(chat.id); setPage("chat"); }}>
                <span>{chat.title}</span><Trash2 size={13} onClick={(event) => { event.stopPropagation(); void deleteChat(chat.id); }} />
              </button>
            ))}
          </div>
          <div className="sidebar-footer">
            <div className="status"><i className={ollamaOnline ? "online" : ""} />Ollama {ollamaOnline ? "connected" : "offline"}</div>
            <button className={page === "settings" ? "active" : ""} onClick={() => setPage("settings")}><Settings size={16} />Settings</button>
          </div>
        </aside>
      )}
      <main className="main">
        <header className="topbar">
          <button className="icon-button" onClick={() => setSidebarOpen(!sidebarOpen)}><Menu size={17} /></button>
          {page === "chat" && active && <div className="conversation-title">{active.title}<ChevronDown size={14} /></div>}
          {page !== "chat" && <div className="conversation-title">{page === "library" ? "Model Library" : page === "knowledge" ? "Knowledge Base" : "Settings"}</div>}
          <button className="icon-button"><MoreHorizontal size={17} /></button>
        </header>
        {page === "chat" && <ChatView active={active} models={models} setActive={(chat) => upsertConversation(chat)} input={input} setInput={setInput} send={sendMessage} generating={generating} stop={() => void window.localAI.stopChat()} ollamaOnline={ollamaOnline} bottomRef={bottomRef} />}
        {page === "library" && <ModelLibrary models={models} baseUrl={baseUrl} refresh={refreshModels} ollamaOnline={ollamaOnline} active={active} setActive={(chat) => upsertConversation(chat)} />}
        {page === "knowledge" && <KnowledgeBase />}
        {page === "settings" && <SettingsPage baseUrl={baseUrl} setBaseUrl={setBaseUrl} />}
      </main>
    </div>
  );
}

function ChatView({ active, models, setActive, input, setInput, send, generating, stop, ollamaOnline, bottomRef }: {
  active: Conversation | null;
  models: ModelInfo[];
  setActive: (chat: Conversation) => void;
  input: string;
  setInput: (value: string) => void;
  send: () => void;
  generating: boolean;
  stop: () => void;
  ollamaOnline: boolean;
  bottomRef: React.RefObject<HTMLDivElement | null>;
}) {
  if (!active) return (
    <div className="empty-state"><div className="empty-icon"><Bot size={28} /></div><h1>How can I help?</h1><p>{ollamaOnline ? "Choose a model and start a private local conversation." : "Start Ollama on this computer to begin."}</p></div>
  );
  return (
    <div className="chat-layout">
      <div className="messages">
        {active.messages.length === 0 && (
          <div className="welcome"><div className="welcome-mark"><Bot size={22} /></div><h1>How can I help you today?</h1></div>
        )}
        {active.messages.map((message) => (
          <article key={message.id} className={`message ${message.role}`}>
            <div className="avatar">{message.role === "assistant" ? <Bot size={15} /> : "Y"}</div>
            <div className="message-body">
              <div className="message-meta"><strong>{message.role === "assistant" ? "LocalAI" : "You"}</strong></div>
              {message.role === "assistant" ? <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>{message.content}</ReactMarkdown> : <p>{message.content}</p>}
            </div>
          </article>
        ))}
        <div ref={bottomRef} />
      </div>
      <div className="composer-wrap">
        <div className="composer">
          <textarea value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) send(); }} placeholder="Message LocalAI..." rows={2} />
          <div className="composer-actions">
            <div>
              <select value={active.provider} onChange={(event) => setActive({ ...active, provider: event.target.value as ProviderId })}><option value="ollama">Ollama</option></select>
              <select value={active.model} onChange={(event) => setActive({ ...active, model: event.target.value })}>
                <option value="">Select model</option>
                {models.map((model) => <option value={model.name} key={model.name}>{model.name}</option>)}
              </select>
              <label className="temperature">Temp <input type="range" min="0" max="1" step="0.1" value={active.temperature} onChange={(event) => setActive({ ...active, temperature: Number(event.target.value) })} /></label>
            </div>
            {generating ? <button className="send stop" onClick={stop}><CircleStop size={17} /></button> : <button className="send" onClick={send} disabled={!input.trim()}><Upload size={16} /></button>}
          </div>
        </div>
      </div>
    </div>
  );
}

function ModelLibrary({ models, baseUrl, refresh, ollamaOnline, active, setActive }: {
  models: ModelInfo[];
  baseUrl: string;
  refresh: () => Promise<void>;
  ollamaOnline: boolean;
  active: Conversation | null;
  setActive: (chat: Conversation) => void;
}) {
  const [query, setQuery] = useState("");
  const [pullModel, setPullModel] = useState("");
  const [progress, setProgress] = useState("");
  useEffect(() => window.localAI.onOllamaPullProgress((value) => {
    const packet = value as { status?: string; completed?: number; total?: number };
    setProgress(packet.total ? `${packet.status ?? "Downloading"} — ${Math.round((packet.completed ?? 0) / packet.total * 100)}%` : packet.status ?? "");
  }), []);

  const filtered = models.filter((model) => model.name.toLowerCase().includes(query.toLowerCase()));
  async function pull() {
    if (!pullModel.trim()) return;
    setProgress("Starting download...");
    await window.localAI.ollamaPull(pullModel.trim(), baseUrl);
    setPullModel("");
    setProgress("Download complete");
    await refresh();
  }
  async function remove(model: string) {
    await window.localAI.ollamaDelete(model, baseUrl);
    await refresh();
  }
  const formatSize = (size?: number) => size ? `${(size / 1024 / 1024 / 1024).toFixed(1)} GB` : "Unknown";

  return (
    <div className="page">
      <div className="page-header"><div><h1>Model Library</h1><p>Manage models installed through Ollama</p></div><button className="secondary-button" onClick={() => void refresh()}>Refresh</button></div>
      <div className="connection-card"><span className={ollamaOnline ? "status-dot online" : "status-dot"} />Ollama at {baseUrl}<strong>{ollamaOnline ? "Connected" : "Offline"}</strong></div>
      <div className="library-toolbar"><label className="search-box large"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search downloaded models" /></label><div className="pull-box"><input value={pullModel} onChange={(event) => setPullModel(event.target.value)} placeholder="Model name, e.g. llama3.2" /><button onClick={() => void pull()}><Download size={15} />Pull model</button></div></div>
      {progress && <div className="progress-banner">{progress}</div>}
      <div className="model-grid">
        {filtered.map((model) => (
          <article className="model-card" key={model.name}>
            <div className="model-icon"><Bot size={18} /></div><div className="model-details"><h3>{model.name}</h3><p>{formatSize(model.size)} · Ollama</p></div>
            <button className="icon-button" title="Use in active conversation" onClick={() => { if (active) setActive({ ...active, model: model.name }); }}><MessageSquare size={15} /></button>
            <button className="icon-button danger" title="Delete model" onClick={() => void remove(model.name)}><Trash2 size={15} /></button>
          </article>
        ))}
      </div>
      {ollamaOnline && filtered.length === 0 && <div className="empty-panel">No downloaded models match this search.</div>}
      {!ollamaOnline && <div className="empty-panel"><Bot size={24} /><h3>Ollama is offline</h3><p>Install Ollama and start its service, then refresh this page.</p></div>}
    </div>
  );
}

function KnowledgeBase() {
  const [documents, setDocuments] = useState(() => {
    try { return JSON.parse(localStorage.getItem("knowledgeDocuments") ?? "[]") as Array<{ name: string; path: string }>; } catch { return []; }
  });
  async function upload() {
    const paths = await window.localAI.openFiles([
      { name: "Documents", extensions: ["pdf", "txt", "md", "docx", "csv"] },
    ]);
    const additions = paths.map((filePath) => ({ name: filePath.split(/[\\/]/).pop() ?? "Document", path: filePath }));
    const next = [...documents, ...additions.filter((item) => !documents.some((old) => old.path === item.path))];
    setDocuments(next);
    localStorage.setItem("knowledgeDocuments", JSON.stringify(next));
  }
  return (
    <div className="page">
      <div className="page-header"><div><h1>Knowledge Base</h1><p>Upload local documents for private retrieval</p></div><button className="primary-button" onClick={() => void upload()}><Plus size={15} />Add documents</button></div>
      {documents.length === 0 ? <div className="empty-panel"><Library size={24} /><h3>No documents yet</h3><p>Add PDF, TXT, Markdown, DOCX, or CSV files.</p></div> : (
        <div className="document-list">{documents.map((document) => (
          <article className="document-row" key={document.path}><div className="document-icon"><Library size={16} /></div><div><h3>{document.name}</h3><p>{document.path}</p></div><button className="icon-button" onClick={() => { const next = documents.filter((item) => item.path !== document.path); setDocuments(next); localStorage.setItem("knowledgeDocuments", JSON.stringify(next)); }}><Trash2 size={15} /></button></article>
        ))}</div>
      )}
    </div>
  );
}

function SettingsPage({ baseUrl, setBaseUrl }: { baseUrl: string; setBaseUrl: (url: string) => void }) {
  const [theme, setTheme] = useState("dark");
  return (
    <div className="page settings-page">
      <div className="page-header"><div><h1>Settings</h1><p>Configure providers and application behavior</p></div></div>
      <section className="settings-section"><h2>General</h2><div className="setting-row"><div><strong>Theme</strong><p>Choose the application appearance</p></div><select value={theme} onChange={(event) => setTheme(event.target.value)}><option value="dark">Dark</option><option value="light" disabled>Light (coming soon)</option></select></div></section>
      <section className="settings-section"><h2>Ollama</h2><div className="setting-row"><div><strong>Server URL</strong><p>Local Ollama API endpoint</p></div><input className="url-input" value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} /></div></section>
      <section className="settings-section"><h2>Privacy</h2><div className="privacy-card"><Bot size={18} /><div><strong>Local-first processing</strong><p>Conversations and documents are stored on this computer. No cloud provider is used unless you configure one.</p></div></div></section>
    </div>
  );
}
