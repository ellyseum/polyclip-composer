# PolyClip Composer

[![quality](https://github.com/ellyseum/polyclip-composer/actions/workflows/quality.yml/badge.svg)](https://github.com/ellyseum/polyclip-composer/actions/workflows/quality.yml)
[![License: MIT](https://img.shields.io/github/license/ellyseum/polyclip-composer)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D20-339933)](package.json)
[![React](https://img.shields.io/badge/React-19-61DAFB)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6)](https://www.typescriptlang.org/)

A browser-based 2D polygon editor: draw shapes, drag and add vertices, style each edge, and use a shape as a mask to clip a background image. Projects save to JSON, and the app ships with a Dockerfile and Terraform for Cloud Run.

## Features

- **Vertex manipulation**: click and drag vertices to reshape polygons
- **Per-edge styling**: stroke color, width, and transparency for each edge
- **Image clipping**: use a polygon as a mask over a background image
- **Multiple pages**: several canvases in one project
- **Layers**: drag-and-drop reordering and renaming
- **Undo/redo**: `Ctrl+Z` / `Ctrl+Shift+Z` (or `⌘` on Mac)
- **Save/load**: export a project to JSON and reload it
- **Background images**: zoom and pan on pages and shapes

## Quick start

Prerequisites: [Node.js](https://nodejs.org/) 20 or newer. Docker, Terraform and the gcloud CLI are only needed for deployment.

```bash
git clone https://github.com/ellyseum/polyclip-composer.git
cd polyclip-composer
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The editor runs entirely in the browser; no API key is needed.

Other scripts: `npm run build` (production bundle in `dist/`), `npm run preview`, `npm run typecheck`.

### Environment variables (deployment only)

Copy `.env.example` to `.env` for the Makefile deployment targets.

| Variable | Required | Description |
|----------|----------|-------------|
| `GCP_PROJECT_ID` | For deploy | Your GCP project ID |
| `GCP_REGION` | For deploy | GCP region (default: `us-central1`) |
| `DOCKER_REGISTRY` | For deploy | Image registry host (default: `gcr.io`) |
| `PORT` | No | Server port (default: `3000`) |

---

## Usage

### Creating Shapes

1. **Draw a new shape**: Click and drag on the canvas to create a rectangular polygon
2. **Edit vertices**: Click on a shape to select it, then click "Edit" or double-click to enter vertex editing mode
3. **Add vertices**: In vertex editing mode, `Ctrl/⌘` + click on an edge to insert a new vertex at that point
4. **Delete vertices**: Select a vertex and press `Delete` or `Backspace`

### Styling Shapes

| Action | How to |
|--------|--------|
| Change fill color | Select shape → Use sidebar color picker |
| Add background image | Select shape → Click "Upload Image" in sidebar |
| Style individual edges | Click on an edge → Adjust stroke color/width in sidebar |
| Make edge transparent | Select edge → Toggle "Transparent" option |

### Managing Pages & Layers

- **Add page**: Click the `+` button in the page navigator
- **Switch pages**: Use arrow buttons or page indicators
- **Reorder layers**: Drag shapes in the Layers panel to change z-order
- **Rename shapes**: Click the edit icon next to shape names

### Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl/⌘ + Z` | Undo |
| `Ctrl/⌘ + Shift + Z` | Redo |
| `Delete` / `Backspace` | Delete selected vertex |
| `Space` + Drag | Pan background image |

### Save & Load Projects

- **Save**: Click the save icon to download your project as a `.json` file
- **Load**: Click the folder icon to load a previously saved project

---

## Deployment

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

- **Cloud Run Service**: Serverless container hosting with auto-scaling
- **IAM Bindings**: Public access for the web application
- **Container Registry API**: enabled so the image can be pushed

Configuration options in `terraform/terraform.tfvars`:

```hcl
min_instances = 0    # Scale to zero (cost savings)
max_instances = 10   # Maximum concurrent instances
cpu           = "1"
memory        = "512Mi"
```

---

## Development

### Tech Stack

| Technology | Purpose |
|------------|---------|
| [React 19](https://react.dev/) | UI framework |
| [TypeScript 5.8](https://www.typescriptlang.org/) | Type-safe development |
| [Vite 6](https://vitejs.dev/) | Build tooling and dev server |
| [Lucide React](https://lucide.dev/) | Icon library |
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
├── LICENSE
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

1. **TypeScript**: Use strict types; avoid `any`
2. **Components**: Prefer functional components with hooks
3. **State**: Keep state lifted to `App.tsx`; pass down via props
4. **Styling**: Use Tailwind CSS classes inline (Tailwind is loaded from its CDN script in `index.html`)
5. **Canvas**: Use 2D canvas context for all drawing operations

### Running Tests

```bash
# Type check
npm run typecheck

# Docker integration tests (builds and runs the container; needs Docker)
make test-docker

# GCP integration tests (requires a deployed service)
make test-gcp
```

---

This repository does not accept outside contributions; issues are welcome.

Licensed under the MIT License; see [LICENSE](LICENSE). Author: [Jocelyn Ellyse](https://github.com/ellyseum).
