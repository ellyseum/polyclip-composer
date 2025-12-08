#!/bin/bash
# =============================================================================
# GCP Deployment Integration Tests for PolyClip Composer
# Tests the deployed Cloud Run service
# =============================================================================

set -e

# Load environment
if [ -f .env ]; then
    source .env
fi

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[0;33m'
CYAN='\033[0;36m'
NC='\033[0m'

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

# =============================================================================
# Pre-flight Checks
# =============================================================================

preflight_check() {
    log_info "Running pre-flight checks..."
    
    if [ -z "${GCP_PROJECT_ID}" ]; then
        log_fail "GCP_PROJECT_ID is not set"
        exit 1
    fi
    
    if [ -z "${GCP_REGION}" ]; then
        log_fail "GCP_REGION is not set"
        exit 1
    fi
    
    if ! command -v gcloud &> /dev/null; then
        log_fail "gcloud CLI is not installed"
        exit 1
    fi
    
    if ! command -v terraform &> /dev/null; then
        log_fail "terraform is not installed"
        exit 1
    fi
    
    log_pass "Pre-flight checks passed"
}

get_service_url() {
    cd terraform
    local url=$(terraform output -raw service_url 2>/dev/null)
    cd ..
    echo "$url"
}

# =============================================================================
# Test Functions
# =============================================================================

test_terraform_state() {
    log_info "Testing: Terraform state exists..."
    if [ -f "terraform/terraform.tfstate" ] || [ -d "terraform/.terraform" ]; then
        log_pass "Terraform state exists"
        return 0
    else
        log_fail "Terraform not initialized. Run 'make terraform-init' first."
        return 1
    fi
}

test_service_deployed() {
    log_info "Testing: Cloud Run service is deployed..."
    local service_name="polyclip-composer"
    
    if gcloud run services describe "${service_name}" \
        --project="${GCP_PROJECT_ID}" \
        --region="${GCP_REGION}" \
        --format="value(status.url)" > /dev/null 2>&1; then
        log_pass "Cloud Run service '${service_name}' is deployed"
        return 0
    else
        log_fail "Cloud Run service not found"
        return 1
    fi
}

test_service_responding() {
    log_info "Testing: Service URL responds..."
    local url=$(get_service_url)
    
    if [ -z "$url" ]; then
        log_fail "Could not get service URL from Terraform"
        return 1
    fi
    
    log_info "Service URL: ${url}"
    
    local status_code=$(curl -sf -o /dev/null -w "%{http_code}" "${url}" 2>/dev/null || echo "000")
    
    if [ "$status_code" = "200" ]; then
        log_pass "Service responds with HTTP 200"
        return 0
    else
        log_fail "Service returned HTTP ${status_code}"
        return 1
    fi
}

test_service_returns_html() {
    log_info "Testing: Service returns HTML..."
    local url=$(get_service_url)
    local response=$(curl -sf "${url}" 2>/dev/null)
    
    if echo "$response" | grep -qi "</html>"; then
        log_pass "Service returns valid HTML"
        return 0
    else
        log_fail "Service does not return valid HTML"
        return 1
    fi
}

test_service_spa_routing() {
    log_info "Testing: SPA routing works..."
    local url=$(get_service_url)
    local response=$(curl -sf "${url}/some-nonexistent-route" 2>/dev/null)
    
    if echo "$response" | grep -qi "</html>"; then
        log_pass "SPA routing works correctly"
        return 0
    else
        log_fail "SPA routing not working"
        return 1
    fi
}

test_service_response_time() {
    log_info "Testing: Response time is acceptable..."
    local url=$(get_service_url)
    local time_total=$(curl -sf -o /dev/null -w "%{time_total}" "${url}" 2>/dev/null)
    
    # Convert to milliseconds
    local time_ms=$(echo "$time_total * 1000" | bc | cut -d. -f1)
    
    if [ "$time_ms" -lt 3000 ]; then
        log_pass "Response time: ${time_ms}ms (< 3s)"
        return 0
    else
        log_warn "Response time: ${time_ms}ms (>= 3s, may be cold start)"
        return 0
    fi
}

test_service_https() {
    log_info "Testing: Service uses HTTPS..."
    local url=$(get_service_url)
    
    if [[ "$url" == https://* ]]; then
        log_pass "Service URL uses HTTPS"
        return 0
    else
        log_fail "Service URL does not use HTTPS: ${url}"
        return 1
    fi
}

test_service_revisions() {
    log_info "Testing: Service has healthy revision..."
    local service_name="polyclip-composer"
    
    local revision=$(gcloud run services describe "${service_name}" \
        --project="${GCP_PROJECT_ID}" \
        --region="${GCP_REGION}" \
        --format="value(status.latestReadyRevisionName)" 2>/dev/null)
    
    if [ -n "$revision" ]; then
        log_pass "Latest ready revision: ${revision}"
        return 0
    else
        log_fail "No ready revision found"
        return 1
    fi
}

test_iam_public_access() {
    log_info "Testing: Public access is configured..."
    local service_name="polyclip-composer"
    
    local policy=$(gcloud run services get-iam-policy "${service_name}" \
        --project="${GCP_PROJECT_ID}" \
        --region="${GCP_REGION}" \
        --format="json" 2>/dev/null)
    
    if echo "$policy" | grep -q "allUsers"; then
        log_pass "Public access (allUsers) is configured"
        return 0
    else
        log_fail "Public access not configured"
        return 1
    fi
}

# =============================================================================
# Main Test Runner
# =============================================================================

main() {
    echo ""
    echo "=============================================="
    echo "  PolyClip Composer - GCP Integration Tests"
    echo "=============================================="
    echo ""
    
    preflight_check
    
    echo ""
    
    test_terraform_state || exit 1
    test_service_deployed || exit 1
    test_service_responding || exit 1
    test_service_returns_html
    test_service_spa_routing
    test_service_response_time
    test_service_https
    test_service_revisions
    test_iam_public_access
    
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
