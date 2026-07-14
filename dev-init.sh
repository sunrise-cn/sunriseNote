#!/bin/bash
# Development environment startup for Sunrise Note
# Assumes PostgreSQL with pgvector is already running externally (per .env config)

set -e

echo "=== Sunrise Note Dev Startup ==="

# Check PostgreSQL connectivity
POSTGRES_PORT=${POSTGRES_PORT:-5432}
echo "Checking PostgreSQL on port $POSTGRES_PORT..."
if ! nc -z localhost "$POSTGRES_PORT" 2>/dev/null; then
  echo "❌ PostgreSQL not reachable on port $POSTGRES_PORT. Please start it first."
  echo "   Hint: docker compose up -d postgres"
  exit 1
fi
echo "✅ PostgreSQL is running"

# Install dependencies if needed
echo "Syncing Python dependencies..."
uv sync

echo "Syncing frontend dependencies..."
cd frontend && npm install && cd ..

# Start API backend in background
# Note: background command queue is now handled inside the API process via pg_commands.
echo "Starting API backend (port 5055)..."
uv run --env-file .env run_api.py &
sleep 3

# Start frontend (foreground)
echo "Starting Next.js frontend (port 3000)..."
echo ""
echo "✅ All services starting!"
echo "  Frontend: http://localhost:3000"
echo "  API:      http://localhost:5055"
echo "  API Docs: http://localhost:5055/docs"
echo ""
cd frontend && npm run dev
