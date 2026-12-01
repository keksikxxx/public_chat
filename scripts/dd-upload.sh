#!/usr/bin/env bash
# Usage: dd-upload.sh "<DefectDojo scan type>" <report file> [test title]
# Required env: DD_URL, DD_TOKEN, DD_PRODUCT, DD_PRODUCT_TYPE
set -euo pipefail

SCAN_TYPE="$1"
REPORT="$2"
TEST_TITLE="${3:-$SCAN_TYPE}"
ENGAGEMENT="ci-${GITHUB_REF_NAME:-local}"

curl -sS --fail-with-body -X POST "${DD_URL}/api/v2/import-scan/" \
  -H "Authorization: Token ${DD_TOKEN}" \
  -F "scan_type=${SCAN_TYPE}" \
  -F "file=@${REPORT}" \
  -F "test_title=${TEST_TITLE}" \
  -F "product_type_name=${DD_PRODUCT_TYPE}" \
  -F "product_name=${DD_PRODUCT}" \
  -F "engagement_name=${ENGAGEMENT}" \
  -F "auto_create_context=true" \
  -F "build_id=${GITHUB_RUN_NUMBER:-0}" \
  -F "commit_hash=${GITHUB_SHA:-unknown}" \
  -F "tags=ci"
echo
echo "Uploaded ${REPORT} to DefectDojo as '${TEST_TITLE}'"
