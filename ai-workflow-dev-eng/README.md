# LocalAI Desktop

LocalAI Desktop is a private, local-first Electron application for running and chatting with local AI models. It uses React, TypeScript, Vite, Tailwind CSS, SQLite, and a secure context-isolated Electron preload.

## Features

- Dark, desktop-native chat interface
- Ollama connection detection, model discovery, model pulling, model deletion, and streaming chat
- Persistent local conversations with SQLite
- Per-conversation model and temperature settings
- Model Library with download progress
- Knowledge Base document registration for PDF, TXT, Markdown, DOCX, and CSV files
- Settings for the Ollama server URL
- Secure IPC boundaries with node integration disabled in the renderer

## Requirements

- Windows 10/11, macOS, or Linux
- Node.js 20 or newer
- Ollama for local model support

## Install and run

```powershell
npm install
npm run dev
```

Start Ollama separately, or install it and run `ollama serve`.

## Pull a model

In the Model Library, enter a model name such as `llama3.2` and select **Pull model**, or run:

```powershell
ollama pull llama3.2
```

## Build

```powershell
npm run build
npm run package
```

Packaged installers are written to `release/`.

## Automatic Windows builds

The GitHub Actions workflow at `.github/workflows/windows-exe.yml` runs tests and builds a Windows x64 NSIS installer on every push and pull request. To download the `.exe`, open the completed workflow run on GitHub and download the `LocalAI-Windows-Installer` artifact. Artifacts are retained for 30 days.

## Supported providers

- Ollama: implemented
- LM Studio/OpenAI-compatible: provider architecture is prepared but not yet exposed in the UI
- Cloud providers: not enabled; the application defaults to offline/local processing

## Privacy

Local conversations are stored in SQLite under the Electron user-data directory. Provider API keys are not exposed to the renderer. Ollama traffic is sent only to the configured local server URL.
