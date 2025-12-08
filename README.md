<div align="center">

# ✂️ PolyClip Composer

**A powerful 2D vector shape editor for creating polygon masks with image clipping, vertex manipulation, and per-edge stroke customization.**

[![React](https://img.shields.io/badge/React-19.2-61DAFB?style=flat-square&logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-6.2-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Docker](https://img.shields.io/badge/Docker-Ready-2496ED?style=flat-square&logo=docker&logoColor=white)](https://docker.com/)
[![GCP](https://img.shields.io/badge/GCP-Cloud%20Run-4285F4?style=flat-square&logo=googlecloud&logoColor=white)](https://cloud.google.com/run)
[![License](https://img.shields.io/badge/License-MIT-green?style=flat-square)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg?style=flat-square)](http://makeapullrequest.com)
[![Version](https://img.shields.io/badge/version-1.0.0-blue?style=flat-square)](package.json)


[Features](#-features) • [Quick Start](#-quick-start) • [Usage](#-usage) • [Deployment](#-deployment) • [Development](#-development) • [Contributing](#-contributing)

</div>

---

## ✨ Features

- **🎯 Vertex Manipulation** — Click and drag vertices to reshape polygons with precision
- **✏️ Per-Edge Styling** — Customize stroke color, width, and transparency for each edge individually
- **🖼️ Image Clipping** — Use polygon shapes as masks to clip background images
- **📄 Multi-Page Support** — Create and manage multiple pages/canvases in a single project
- **📑 Layer Management** — Organize shapes with drag-and-drop reordering and rename support
- **↩️ Undo/Redo** — Full history support with `Ctrl+Z` / `Ctrl+Shift+Z` (or `⌘` on Mac)
- **💾 Project Save/Load** — Export projects to JSON and reload them anytime
- **🎨 Background Images** — Add, zoom, and pan background images on pages and shapes
- **➕ Add Vertices** — Click on edges to insert new vertices for complex shapes
- **🐳 Docker Ready** — Production-ready containerization for cloud deployment
- **☁️ GCP Cloud Run** — One-command deployment with Terraform infrastructure

---

## 🚀 Quick Start

### Prerequisites

- [Node.js](https://nodejs.org/) v18+ 
- [npm](https://npmjs.com/) or [yarn](https://yarnpkg.com/)
- (Optional) [Docker](https://docker.com/) for containerization
- (Optional) [Terraform](https://terraform.io/) + [gcloud CLI](https://cloud.google.com/sdk) for GCP deployment

### Installation

```bash
# Clone the repository
git clone https://github.com/ellyseum/polyclip-composer.git
cd polyclip-composer

# Install dependencies
npm install

# Copy environment template
cp .env.example .env

# Start development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `GEMINI_API_KEY` | Yes | Google Gemini API key ([get one here](https://aistudio.google.com/app/apikey)) |
| `GCP_PROJECT_ID` | For deploy | Your GCP project ID |
| `GCP_REGION` | For deploy | GCP region (default: `us-central1`) |
| `PORT` | No | Server port (default: `3000`) |

---

## 📖 Usage

### Creating Shapes

1. **Draw a new shape** — Click and drag on the canvas to create a rectangular polygon
2. **Edit vertices** — Click on a shape to select it, then click "Edit" or double-click to enter vertex editing mode
3. **Add vertices** — Click on any edge to insert a new vertex at that point
4. **Delete vertices** — Select a vertex and press `Delete` or `Backspace`

### Styling Shapes

| Action | How to |
|--------|--------|
| Change fill color | Select shape → Use sidebar color picker |
| Add background image | Select shape → Click "Upload Image" in sidebar |
| Style individual edges | Click on an edge → Adjust stroke color/width in sidebar |
| Make edge transparent | Select edge → Toggle "Transparent" option |

### Managing Pages & Layers

- **Add page** — Click the `+` button in the page navigator
- **Switch pages** — Use arrow buttons or page indicators
- **Reorder layers** — Drag shapes in the Layers panel to change z-order
- **Rename shapes** — Click the edit icon next to shape names

### Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl/⌘ + Z` | Undo |
| `Ctrl/⌘ + Shift + Z` | Redo |
| `Delete` / `Backspace` | Delete selected vertex |
| `Space` + Drag | Pan background image |

### Save & Load Projects

- **Save** — Click the save icon to download your project as a `.json` file
- **Load** — Click the folder icon to load a previously saved project

---

## 🐳 Deployment

### Docker (Local)

```bash
# Build Docker image
make docker-build

# Run container locally
make docker-run

# Run integration tests
make test-docker
```

### GCP Cloud Run

```bash
# 1. Configure GCP credentials
make gcp-auth

# 2. Set your project ID in .env
echo "GCP_PROJECT_ID=your-project-id" >> .env

# 3. Initialize Terraform
make terraform-init

# 4. Deploy everything (build, push, terraform apply)
make gcp-deploy

# 5. Run GCP integration tests
make test-gcp
```

### Makefile Commands

| Command | Description |
|---------|-------------|
| `make help` | Show all available commands |
| `make dev` | Start development server |
| `make build` | Build for production |
| `make docker-build` | Build Docker image (linux/amd64) |
| `make docker-run` | Run container locally |
| `make gcp-deploy` | Full deployment to GCP |
| `make terraform-plan` | Preview infrastructure changes |
| `make test-docker` | Run Docker integration tests |
| `make test-gcp` | Run GCP deployment tests |
| `make logs` | Tail Cloud Run logs |

### Infrastructure

The Terraform configuration provisions:

- **Cloud Run Service** — Serverless container hosting with auto-scaling
- **IAM Bindings** — Public access for the web application
- **Container Registry** — Docker image storage

Configuration options in `terraform/terraform.tfvars`:

```hcl
min_instances = 0    # Scale to zero (cost savings)
max_instances = 10   # Maximum concurrent instances
cpu           = "1"
memory        = "512Mi"
```

---

## 🛠️ Development

### Tech Stack

| Technology | Purpose |
|------------|---------|
| [React 19](https://react.dev/) | UI framework with hooks |
| [TypeScript 5.8](https://www.typescriptlang.org/) | Type-safe development |
| [Vite 6](https://vitejs.dev/) | Fast build tooling & HMR |
| [Lucide React](https://lucide.dev/) | Beautiful icon library |
| [IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API) | Client-side image storage |
| [Docker](https://docker.com/) | Containerization |
| [Terraform](https://terraform.io/) | Infrastructure as Code |
| [GCP Cloud Run](https://cloud.google.com/run) | Serverless hosting |

### Project Structure

```
polyclip-composer/
├── App.tsx                    # Main application component
├── types.ts                   # TypeScript type definitions
├── index.tsx                  # React entry point
├── vite.config.ts             # Vite configuration
├── Dockerfile                 # Production Docker image
├── Makefile                   # Build & deploy automation
├── components/
│   ├── CanvasEditor.tsx       # Vertex/edge editing canvas
│   ├── PageView.tsx           # Page-level canvas with shape management
│   └── Sidebar.tsx            # Property panels and layer management
├── utils/
│   ├── geometry.ts            # Vector math utilities
│   └── storage.ts             # IndexedDB & JSON serialization
├── terraform/
│   ├── main.tf                # GCP infrastructure definition
│   └── terraform.tfvars.example
└── tests/
    └── integration/
        ├── docker-test.sh     # Docker container tests
        └── gcp-test.sh        # GCP deployment tests
```

### Coding Guidelines

1. **TypeScript** — Use strict types; avoid `any`
2. **Components** — Prefer functional components with hooks
3. **State** — Keep state lifted to `App.tsx`; pass down via props
4. **Styling** — Use Tailwind CSS classes inline
5. **Canvas** — Use 2D canvas context for all drawing operations

### Running Tests

```bash
# All tests
make test-all

# Docker tests only
make test-docker

# GCP tests (requires deployment)
make test-gcp
```

---

## 🤝 Contributing

Contributions are welcome! Please read our coding guidelines above.

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

### Commit Messages

Follow [Conventional Commits](https://conventionalcommits.org/):

```
feat: add new polygon tool
fix: resolve canvas rendering issue
docs: update deployment guide
chore: bump dependencies
```

---

## 📄 License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.

---

<div align="center">

**Made with ❤️ using React + TypeScript**

[⬆ Back to top](#-polyclip-composer)

</div>
