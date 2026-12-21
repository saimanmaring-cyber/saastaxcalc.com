#!/usr/bin/env bash
set -euo pipefail

REPO_DIR="${REPO_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
LOG_FILE="$HOME/Library/Logs/saastaxcalc-git-sync.log"
LOCK_DIR="/tmp/saastaxcalc-git-sync.lock"
SETTLE_SECONDS=15

mkdir -p "$(dirname "$LOG_FILE")"

log() {
  printf '[%s] %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*" >> "$LOG_FILE"
}

# Acquire atomic lock; clean up stale lock if owning process is gone.
if ! mkdir "$LOCK_DIR" 2>/dev/null; then
  if [ -f "$LOCK_DIR/pid" ]; then
    OLD_PID="$(cat "$LOCK_DIR/pid" 2>/dev/null || true)"
    if [ -n "$OLD_PID" ] && ! kill -0 "$OLD_PID" 2>/dev/null; then
      rm -rf "$LOCK_DIR"
      mkdir "$LOCK_DIR" 2>/dev/null || exit 0
    else
      exit 0
    fi
  else
    exit 0
  fi
fi
echo $$ > "$LOCK_DIR/pid"
trap 'rm -rf "$LOCK_DIR"' EXIT

cd "$REPO_DIR" || exit 1

# Bail out if a merge, rebase, or cherry-pick is already in progress.
if [ -d .git/rebase-merge ] || [ -d .git/rebase-apply ] || [ -f .git/MERGE_HEAD ] || [ -f .git/CHERRY_PICK_HEAD ]; then
  log "SKIP: git merge/rebase/cherry-pick in progress; resolve manually."
  exit 0
fi

BRANCH="$(git symbolic-ref --short HEAD 2>/dev/null || true)"
if [ "$BRANCH" != "main" ]; then
  exit 0
fi

# 1. Fetch latest from GitHub
if ! git fetch origin main --quiet; then
  log "WARN: git fetch origin main failed (offline or auth issue)."
  exit 0
fi

BEHIND="$(git rev-list --count HEAD..origin/main 2>/dev/null || echo 0)"
DIRTY="$(git status --porcelain)"

# 2. Pull remote changes if origin/main is ahead
if [ "$BEHIND" -gt 0 ]; then
  log "Remote origin/main is ahead by $BEHIND commit(s). Pulling..."
  if [ -n "$DIRTY" ]; then
    STASH_MSG="auto-sync-$(date '+%Y%m%d-%H%M%S')"
    git stash push -u -m "$STASH_MSG" --quiet
    if ! git pull --rebase origin main --quiet; then
      log "ERROR: Rebase conflict while pulling origin/main. Aborting rebase and restoring stash."
      git rebase --abort 2>/dev/null || true
      git stash pop --quiet 2>/dev/null || true
      exit 1
    fi
    if ! git stash pop --quiet; then
      log "ERROR: Conflict restoring local changes after pull. Please resolve manually in $REPO_DIR."
      exit 1
    fi
  else
    if ! git pull --rebase origin main --quiet; then
      log "ERROR: Pull --rebase failed. Aborting."
      git rebase --abort 2>/dev/null || true
      exit 1
    fi
  fi
  log "Pulled $BEHIND commit(s) from origin/main."
fi

# 3. Commit & push local changes once files have settled for SETTLE_SECONDS
DIRTY="$(git status --porcelain)"
if [ -n "$DIRTY" ]; then
  NOW="$(date +%s)"
  NEWEST_MTIME=0
  while IFS= read -r line; do
    # Extract path (handle rename "R  old -> new" and standard "XY path")
    FILE_PATH="${line:3}"
    FILE_PATH="${FILE_PATH##* -> }"
    FILE_PATH="${FILE_PATH%\"}"
    FILE_PATH="${FILE_PATH#\"}"
    if [ -e "$FILE_PATH" ]; then
      MTIME="$(stat -f %m "$FILE_PATH" 2>/dev/null || echo 0)"
      if [ "$MTIME" -gt "$NEWEST_MTIME" ]; then
        NEWEST_MTIME="$MTIME"
      fi
    fi
  done <<< "$DIRTY"

  AGE=$((NOW - NEWEST_MTIME))
  if [ "$AGE" -lt "$SETTLE_SECONDS" ]; then
    # Wait for active edits to finish before committing
    exit 0
  fi

  git add -A
  if ! git diff --cached --quiet; then
    CHANGED_COUNT="$(git diff --cached --name-only | wc -l | tr -d ' ')"
    if git commit -m "chore(sync): auto-sync $CHANGED_COUNT local change(s)" --quiet; then
      log "Committed $CHANGED_COUNT local file(s)."
    fi
  fi
fi

# 4. Push if local main is ahead of origin/main
AHEAD="$(git rev-list --count origin/main..HEAD 2>/dev/null || echo 0)"
if [ "$AHEAD" -gt 0 ]; then
  if git push origin main --quiet; then
    log "Pushed $AHEAD commit(s) to origin/main."
  else
    log "WARN: git push origin main failed; will retry on next cycle."
  fi
fi
