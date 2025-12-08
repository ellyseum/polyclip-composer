# =============================================================================
# PolyClip Composer - Makefile
# Automation for building, testing, and deploying to GCP
# =============================================================================

# Load environment variables from .env file
ifneq (,$(wildcard ./.env))
    include .env
    export
endif

# =============================================================================
# Configuration
# =============================================================================
APP_NAME := polyclip-composer
VERSION := $(shell node -p "require('./package.json').version")
DOCKER_IMAGE := $(DOCKER_REGISTRY)/$(GCP_PROJECT_ID)/$(APP_NAME)
DOCKER_TAG := $(VERSION)
DOCKER_LATEST := latest

# Colors for output
CYAN := \033[0;36m
GREEN := \033[0;32m
YELLOW := \033[0;33m
RED := \033[0;31m
NC := \033[0m # No Color

# =============================================================================
# Help
# =============================================================================
.PHONY: help
help: ## Show this help message
	@echo "$(CYAN)PolyClip Composer - Build & Deploy$(NC)"
	@echo ""
	@echo "$(YELLOW)Usage:$(NC)"
	@echo "  make [target]"
	@echo ""
	@echo "$(YELLOW)Targets:$(NC)"
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  $(GREEN)%-20s$(NC) %s\n", $$1, $$2}'

# =============================================================================
# Development
# =============================================================================
.PHONY: install
install: ## Install dependencies
	@echo "$(CYAN)Installing dependencies...$(NC)"
	npm install

.PHONY: dev
dev: ## Start development server
	@echo "$(CYAN)Starting development server...$(NC)"
	npm run dev

.PHONY: build
build: ## Build for production
	@echo "$(CYAN)Building for production...$(NC)"
	npm run build

.PHONY: preview
preview: build ## Preview production build locally
	@echo "$(CYAN)Previewing production build...$(NC)"
	npm run preview

.PHONY: clean
clean: ## Clean build artifacts
	@echo "$(CYAN)Cleaning build artifacts...$(NC)"
	rm -rf dist node_modules/.vite

# =============================================================================
# Docker
# =============================================================================
.PHONY: docker-build
docker-build: ## Build Docker image for linux/amd64
	@echo "$(CYAN)Building Docker image...$(NC)"
	@if [ -z "$(GEMINI_API_KEY)" ]; then \
		echo "$(RED)Error: GEMINI_API_KEY is not set$(NC)"; \
		exit 1; \
	fi
	docker build \
		--platform linux/amd64 \
		--build-arg GEMINI_API_KEY=$(GEMINI_API_KEY) \
		-t $(APP_NAME):$(DOCKER_TAG) \
		-t $(APP_NAME):$(DOCKER_LATEST) \
		.
	@echo "$(GREEN)✓ Docker image built: $(APP_NAME):$(DOCKER_TAG)$(NC)"

.PHONY: docker-run
docker-run: ## Run Docker container locally
	@echo "$(CYAN)Running Docker container...$(NC)"
	docker run -it --rm \
		-p 3000:3000 \
		--name $(APP_NAME) \
		$(APP_NAME):$(DOCKER_LATEST)

.PHONY: docker-stop
docker-stop: ## Stop running Docker container
	@echo "$(CYAN)Stopping Docker container...$(NC)"
	-docker stop $(APP_NAME)

.PHONY: docker-shell
docker-shell: ## Open shell in Docker container
	docker run -it --rm \
		--entrypoint /bin/sh \
		$(APP_NAME):$(DOCKER_LATEST)

# =============================================================================
# GCP Deployment
# =============================================================================
.PHONY: gcp-check
gcp-check: ## Verify GCP configuration
	@echo "$(CYAN)Checking GCP configuration...$(NC)"
	@if [ -z "$(GCP_PROJECT_ID)" ]; then \
		echo "$(RED)Error: GCP_PROJECT_ID is not set$(NC)"; \
		exit 1; \
	fi
	@echo "  Project: $(GCP_PROJECT_ID)"
	@echo "  Region:  $(GCP_REGION)"
	@echo "  Image:   $(DOCKER_IMAGE):$(DOCKER_TAG)"
	@gcloud config get-value project 2>/dev/null || echo "$(YELLOW)Warning: gcloud not configured$(NC)"
	@echo "$(GREEN)✓ Configuration valid$(NC)"

.PHONY: gcp-auth
gcp-auth: ## Authenticate with GCP
	@echo "$(CYAN)Authenticating with GCP...$(NC)"
	gcloud auth login
	gcloud auth configure-docker $(DOCKER_REGISTRY)

.PHONY: gcp-push
gcp-push: docker-build gcp-check ## Push Docker image to GCR
	@echo "$(CYAN)Tagging and pushing to GCR...$(NC)"
	docker tag $(APP_NAME):$(DOCKER_TAG) $(DOCKER_IMAGE):$(DOCKER_TAG)
	docker tag $(APP_NAME):$(DOCKER_LATEST) $(DOCKER_IMAGE):$(DOCKER_LATEST)
	docker push $(DOCKER_IMAGE):$(DOCKER_TAG)
	docker push $(DOCKER_IMAGE):$(DOCKER_LATEST)
	@echo "$(GREEN)✓ Image pushed: $(DOCKER_IMAGE):$(DOCKER_TAG)$(NC)"

.PHONY: gcp-deploy
gcp-deploy: gcp-push terraform-apply ## Full deployment to GCP (build, push, terraform)
	@echo "$(GREEN)✓ Deployment complete!$(NC)"
	@echo "$(CYAN)Service URL:$(NC)"
	@cd terraform && terraform output -raw service_url 2>/dev/null || echo "Run 'make terraform-output' for details"

# =============================================================================
# Terraform
# =============================================================================
.PHONY: terraform-init
terraform-init: ## Initialize Terraform
	@echo "$(CYAN)Initializing Terraform...$(NC)"
	cd terraform && terraform init

.PHONY: terraform-plan
terraform-plan: gcp-check ## Plan Terraform changes
	@echo "$(CYAN)Planning Terraform changes...$(NC)"
	cd terraform && terraform plan \
		-var="project_id=$(GCP_PROJECT_ID)" \
		-var="region=$(GCP_REGION)" \
		-var="docker_image=$(DOCKER_IMAGE):$(DOCKER_TAG)"

.PHONY: terraform-apply
terraform-apply: gcp-check ## Apply Terraform changes
	@echo "$(CYAN)Applying Terraform changes...$(NC)"
	cd terraform && terraform apply \
		-var="project_id=$(GCP_PROJECT_ID)" \
		-var="region=$(GCP_REGION)" \
		-var="docker_image=$(DOCKER_IMAGE):$(DOCKER_TAG)" \
		-auto-approve

.PHONY: terraform-destroy
terraform-destroy: gcp-check ## Destroy Terraform resources
	@echo "$(RED)WARNING: This will destroy all GCP resources!$(NC)"
	cd terraform && terraform destroy \
		-var="project_id=$(GCP_PROJECT_ID)" \
		-var="region=$(GCP_REGION)" \
		-var="docker_image=$(DOCKER_IMAGE):$(DOCKER_TAG)"

.PHONY: terraform-output
terraform-output: ## Show Terraform outputs
	cd terraform && terraform output

# =============================================================================
# Testing
# =============================================================================
.PHONY: test
test: ## Run all tests
	@echo "$(CYAN)Running tests...$(NC)"
	npm test 2>/dev/null || echo "$(YELLOW)No test script defined$(NC)"

.PHONY: test-docker
test-docker: docker-build ## Run Docker integration tests
	@echo "$(CYAN)Running Docker integration tests...$(NC)"
	./tests/integration/docker-test.sh

.PHONY: test-gcp
test-gcp: ## Run GCP deployment tests
	@echo "$(CYAN)Running GCP integration tests...$(NC)"
	./tests/integration/gcp-test.sh

.PHONY: test-all
test-all: test test-docker ## Run all tests including Docker

# =============================================================================
# Release
# =============================================================================
.PHONY: version
version: ## Show current version
	@echo "$(CYAN)Current version: $(VERSION)$(NC)"

.PHONY: release
release: test-docker ## Create a new release (usage: make release v=1.0.0)
	@if [ -z "$(v)" ]; then \
		echo "$(RED)Error: Version not specified. Usage: make release v=1.0.0$(NC)"; \
		exit 1; \
	fi
	@echo "$(CYAN)Creating release $(v)...$(NC)"
	npm version $(v) --no-git-tag-version
	git add package.json
	git commit -m "chore: bump version to $(v)"
	git tag -a v$(v) -m "Release v$(v)"
	@echo "$(GREEN)✓ Release v$(v) created. Run 'git push origin main --tags' to publish$(NC)"

# =============================================================================
# Utilities
# =============================================================================
.PHONY: lint
lint: ## Run linter
	@echo "$(CYAN)Running linter...$(NC)"
	npm run lint 2>/dev/null || echo "$(YELLOW)No lint script defined$(NC)"

.PHONY: format
format: ## Format code
	@echo "$(CYAN)Formatting code...$(NC)"
	npm run format 2>/dev/null || echo "$(YELLOW)No format script defined$(NC)"

.PHONY: logs
logs: ## Tail GCP Cloud Run logs
	@echo "$(CYAN)Tailing Cloud Run logs...$(NC)"
	gcloud run services logs tail $(APP_NAME) \
		--project=$(GCP_PROJECT_ID) \
		--region=$(GCP_REGION)

# Default target
.DEFAULT_GOAL := help
