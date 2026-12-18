#!/bin/bash
set -e

CURRENT_BRANCH=$(git branch --show-current)

if [ "$CURRENT_BRANCH" != "main" ]; then
  echo "Switching to main..."
  git checkout main
fi

echo "Pulling latest main..."
git pull origin main

echo "Merging staging into main..."
git merge origin/staging

echo "Pushing to main..."
git push origin main

echo "Deploying to production..."
npm run deploy -- --production

echo "Done! Production is live."
