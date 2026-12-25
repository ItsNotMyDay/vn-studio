# VN Studio

**VN Studio** is a desktop workspace for creating visual novels. It combines a node-based scenario editor, a live scene preview, character and asset management, AI-assisted content creation, and an exportable game runtime.

## Features

### Visual scenario editor
- Build story logic on a node canvas powered by React Flow.
- Create dialogue sequences, character choices, conditional branches, variables, scene transitions, pauses, backgrounds, music, and sprite actions.
- Organize a project into multiple chapters/scenes and connect branches visually.
- Use the stage preview to position, resize, rotate, and animate characters and visual elements.
- Configure presentation settings such as typewriter speed, text size, autoplay, volume, and letterboxing.

### Characters and assets
- Maintain character profiles with appearance, personality, variables, and expression-specific sprites.
- Manage reusable backgrounds, character sprites, music tracks, and sound effects.
- Store project metadata in the WebView's local storage and binary assets in IndexedDB.
- Preview a scene or start playback from a selected node while editing.

### AI-assisted workflow
- Generate character sprites and backgrounds with local Diffusers image pipelines.
- Use transparent sprite output, configurable prompts, image dimensions, generation steps, and seeds.
- Chat with an AI writing assistant using local language models or a configured OpenAI-compatible API.
- Give the assistant context about the current scene, characters, dialogue, and related story fragments.
- Let the assistant propose and apply structured canvas operations: create or edit nodes, connect branches, arrange the graph, and manage scene settings.
- Run a chapter-level embedding index to retrieve related story context.

### Audio
- Generate background music and musical accents with ACE-Step 1.5.
- Create short procedural sound effects locally using configurable waveforms, pitches, envelopes, and patterns.
- Keep background music and one-shot sound effects on separate playback channels.

### Game export
- Package a project as a Windows ZIP archive containing a standalone HTML/JavaScript player, the game script, assets, a launcher batch file, and a short run guide.
- The exported runtime plays the visual novel without requiring the VN Studio editor or its AI server.

## Architecture and technology

| Layer | Technologies |
| --- | --- |
| Desktop shell | Tauri 2, Rust |
| UI | React 19, TypeScript, Vite, Tailwind CSS |
| Graph editor and state | React Flow, Zustand |
| AI API | Python, FastAPI, Pydantic |
| Local language and image models | PyTorch, Transformers, Diffusers, Accelerate |
| Music generation | ACE-Step 1.5 in an isolated Python environment |
| Local project storage | WebView localStorage and IndexedDB |

The AI server is a separate process exposed through an HTTP API. The application can use a local endpoint (default: `http://127.0.0.1:8765`) or a separately hosted server. Language-model chat can also use an OpenAI-compatible provider.

## Getting started

### Requirements

For frontend and desktop development:

- Node.js 22 or newer and npm.
- Rust stable (the project currently targets Rust 1.90).
- The platform prerequisites required by Tauri 2.
- On Windows, WebView2 Runtime and the MSVC C++ build tools.

For manually running the AI server:

- Python with the packages listed in `ai-server/requirements.txt`.
- A PyTorch build compatible with the installed hardware and driver for local model inference.
- Sufficient disk space and RAM/VRAM for the selected models.

### Run the desktop application

From the repository root:

```bash
cd app
npm ci
npm run tauri dev
```

To build the frontend independently:

```bash
npm run build
```

On Windows x64, the Tauri application can prepare and start its local AI-server environment on first launch. This setup downloads a managed Python runtime and installs the required packages; model weights are downloaded separately when selected.

On other platforms, automatic installation of the bundled local AI-server environment is not implemented. Start an AI server yourself or configure an endpoint that is already available, then set its address in the application settings.

### Run the AI server manually

From the repository root:

```bash
cd ai-server
python -m venv .venv
```

Activate the environment and install the server dependencies:

```bash
# Linux / macOS
source .venv/bin/activate

# Windows PowerShell
.venv\\Scripts\\Activate.ps1

python -m pip install --upgrade pip
python -m pip install -r requirements.txt
```

Install a PyTorch build appropriate for the machine, then start the API:

```bash
python -m uvicorn server:app --host 127.0.0.1 --port 8765
```

The desktop application uses the configured endpoint to communicate with the server. The first model load can take time and may require a substantial download.

## Project structure

```text
vn-studio/
├── app/
│   ├── src/                 # React UI, graph editor, preview, audio and AI clients
│   └── src-tauri/           # Tauri configuration and Rust desktop integration
├── ai-server/
│   ├── server.py            # FastAPI AI service
│   ├── audio_runtime.py     # ACE-Step installation and generation lifecycle
│   ├── compatibility.py     # Hardware/model compatibility analysis
│   ├── quantization_cache.py
│   └── test_*.py            # Runtime and compatibility tests
├── launcher.bat             # Windows development launcher
└── .github/workflows/       # Automated checks
```

## Current scope and limitations

- The in-app game export currently targets **Windows** and produces a ZIP-based player package. Linux and Android export options are not implemented yet.
- Automatic installation of the local AI-server runtime is currently implemented for **Windows x64**. Other platforms need a manually started or external server.
- Model compatibility checks are estimates, not a guarantee that a model will load or generate successfully.
- Transformers-based language models and Diffusers image pipelines have runtime adapters. GGUF and ONNX model formats can be identified by the compatibility checker, but their execution adapters are not connected yet. Models that require arbitrary remote repository code are blocked by default.
- Project data is stored locally in the application's WebView storage. Cloud synchronization between devices is not implemented; back up the application's local data before reinstalling or moving to another machine.
- Local inference is hardware-dependent. Model weights can occupy several gigabytes and generation performance varies significantly with the selected model and available memory.

## Tests and checks

The GitHub Actions workflow currently runs:

- Python syntax checks and unit tests for the compatibility analyzer, audio runtime, and quantization cache.
- Frontend dependency installation and production build.
- A Windows Tauri/Rust compile check.

To run the Python unit tests locally:

```bash
cd ai-server
python -m unittest -v test_compatibility.py test_audio_runtime.py test_quantization_cache.py
```

To run the frontend checks:

```bash
cd app
npm ci
npm run build
npm run lint
```

---

VN Studio is an experimental independent project focused on visual storytelling tools, desktop application development, and integrating local AI models into a creative workflow.
