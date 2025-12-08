#!/bin/bash
# =============================================================================
# Docker Integration Tests for PolyClip Composer
# Tests the Docker container build and runtime functionality
# =============================================================================

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[0;33m'
CYAN='\033[0;36m'
NC='\033[0m'

# Configuration
CONTAINER_NAME="polyclip-test-$$"
IMAGE_NAME="polyclip-composer:latest"
PORT=3001
TIMEOUT=30
HEALTH_ENDPOINT="http://localhost:${PORT}/"

# Test counters
PASSED=0
FAILED=0

# =============================================================================
# Helper Functions
# =============================================================================

log_info() {
    echo -e "${CYAN}[INFO]${NC} $1"
}

log_pass() {
    echo -e "${GREEN}[PASS]${NC} $1"
    PASSED=$((PASSED + 1))
}

log_fail() {
    echo -e "${RED}[FAIL]${NC} $1"
    FAILED=$((FAILED + 1))
}

log_warn() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

cleanup() {
    log_info "Cleaning up test container..."
    docker stop "${CONTAINER_NAME}" 2>/dev/null || true
    docker rm "${CONTAINER_NAME}" 2>/dev/null || true
}

wait_for_healthy() {
    local max_attempts=$1
    local attempt=0
    
    while [ $attempt -lt $max_attempts ]; do
        if curl -sf "${HEALTH_ENDPOINT}" > /dev/null 2>&1; then
            return 0
        fi
        sleep 1
        ((attempt++))
    done
    return 1
}

# =============================================================================
# Test Functions
# =============================================================================

test_image_exists() {
    log_info "Testing: Docker image exists..."
    if docker image inspect "${IMAGE_NAME}" > /dev/null 2>&1; then
        log_pass "Docker image '${IMAGE_NAME}' exists"
        return 0
    else
        log_fail "Docker image '${IMAGE_NAME}' not found. Run 'make docker-build' first."
        return 1
    fi
}

test_image_platform() {
    log_info "Testing: Image platform is linux/amd64..."
    local platform=$(docker image inspect "${IMAGE_NAME}" --format '{{.Os}}/{{.Architecture}}')
    if [ "$platform" = "linux/amd64" ]; then
        log_pass "Image platform is linux/amd64"
        return 0
    else
        log_warn "Image platform is '${platform}' (expected linux/amd64)"
        # Not a failure on non-amd64 build hosts
        return 0
    fi
}

test_container_starts() {
    log_info "Testing: Container starts successfully..."
    if docker run -d --name "${CONTAINER_NAME}" -p ${PORT}:3000 "${IMAGE_NAME}" > /dev/null; then
        sleep 2
        if docker ps --filter "name=${CONTAINER_NAME}" --filter "status=running" | grep -q "${CONTAINER_NAME}"; then
            log_pass "Container started successfully"
            return 0
        else
            log_fail "Container started but is not running"
            docker logs "${CONTAINER_NAME}" 2>&1 | tail -20
            return 1
        fi
    else
        log_fail "Container failed to start"
        return 1
    fi
}

test_health_endpoint() {
    log_info "Testing: Health endpoint responds..."
    if wait_for_healthy ${TIMEOUT}; then
        log_pass "Health endpoint responds at ${HEALTH_ENDPOINT}"
        return 0
    else
        log_fail "Health endpoint not responding after ${TIMEOUT}s"
        docker logs "${CONTAINER_NAME}" 2>&1 | tail -20
        return 1
    fi
}

test_serves_html() {
    log_info "Testing: Server returns HTML content..."
    local response=$(curl -sf "${HEALTH_ENDPOINT}" 2>/dev/null)
    if echo "$response" | grep -qi "</html>"; then
        log_pass "Server returns valid HTML"
        return 0
    else
        log_fail "Server does not return valid HTML"
        return 1
    fi
}

test_serves_static_assets() {
    log_info "Testing: Static assets are served..."
    # Check if main JS bundle is served
    local index_html=$(curl -sf "${HEALTH_ENDPOINT}" 2>/dev/null)
    local js_file=$(echo "$index_html" | grep -oE 'src="[^"]+\.js"' | head -1 | sed 's/src="//;s/"//')
    
    if [ -n "$js_file" ]; then
        local asset_url="http://localhost:${PORT}${js_file}"
        if curl -sf "${asset_url}" > /dev/null 2>&1; then
            log_pass "Static assets are served correctly"
            return 0
        else
            log_fail "Cannot fetch static asset: ${js_file}"
            return 1
        fi
    else
        log_warn "No JS file reference found in HTML (may be inline)"
        return 0
    fi
}

test_spa_routing() {
    log_info "Testing: SPA routing (404 returns index.html)..."
    local response=$(curl -sf "http://localhost:${PORT}/nonexistent-route" 2>/dev/null)
    if echo "$response" | grep -qi "</html>"; then
        log_pass "SPA routing works (404 returns index.html)"
        return 0
    else
        log_fail "SPA routing not configured correctly"
        return 1
    fi
}

test_container_logs_clean() {
    log_info "Testing: Container logs are clean (no errors)..."
    local logs=$(docker logs "${CONTAINER_NAME}" 2>&1)
    if echo "$logs" | grep -qiE "(error|exception|fatal)" && ! echo "$logs" | grep -qi "error.js"; then
        log_warn "Container logs contain potential errors:"
        echo "$logs" | grep -iE "(error|exception|fatal)" | head -5
        return 0 # Warning only, not failure
    else
        log_pass "Container logs are clean"
        return 0
    fi
}

test_security_headers() {
    log_info "Testing: Security headers present..."
    local headers=$(curl -sI "${HEALTH_ENDPOINT}" 2>/dev/null)
    # 'serve' doesn't add security headers by default, this is informational
    log_warn "Consider adding security headers (X-Content-Type-Options, etc.) in production"
    return 0
}

# =============================================================================
# Main Test Runner
# =============================================================================

main() {
    echo ""
    echo "=============================================="
    echo "  PolyClip Composer - Docker Integration Tests"
    echo "=============================================="
    echo ""
    
    # Ensure cleanup on exit
    trap cleanup EXIT
    
    # Run tests
    test_image_exists || exit 1
    test_image_platform
    test_container_starts || exit 1
    test_health_endpoint || exit 1
    test_serves_html
    test_serves_static_assets
    test_spa_routing
    test_container_logs_clean
    test_security_headers
    
    # Summary
    echo ""
    echo "=============================================="
    echo "  Test Results: ${GREEN}${PASSED} passed${NC}, ${RED}${FAILED} failed${NC}"
    echo "=============================================="
    echo ""
    
    if [ $FAILED -gt 0 ]; then
        exit 1
    fi
    
    exit 0
}

main "$@"
