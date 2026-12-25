#!/bin/sh
# Runs all tests in Docker. Nothing else has to be installed, and a running app is not touched.
cd "$(dirname "$0")" || exit 1
compose() { docker compose -f docker-compose.test.yml "$@"; }
trap 'compose down -v >/dev/null 2>&1' EXIT
compose build && compose run --rm tests
