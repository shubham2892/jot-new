#!/bin/bash
set -e

TARGET="staging"
MODE="staging"
SUPABASE_PROJECT_REF="noyuclstauinzckxsfiw"  # staging

for arg in "$@"; do
  if [ "$arg" = "--production" ]; then
    TARGET="production"
    MODE="production"
    SUPABASE_PROJECT_REF="keczswwtxmxltqsphpsx"  # production
  fi
done

echo "Running Supabase migrations for $TARGET..."
supabase link --project-ref "$SUPABASE_PROJECT_REF"
supabase db push

echo "Building for $TARGET (mode=$MODE)..."
npx tsc -b
npx vite build --mode "$MODE"

echo "Deploying to Firebase ($TARGET)..."
npx firebase-tools deploy --only "hosting:$TARGET"
