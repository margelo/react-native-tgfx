#!/bin/bash
set -e

ensure_github_token() {
  if [ -n "${GITHUB_TOKEN:-}" ]; then
    return
  fi

  if [ -n "${GH_TOKEN:-}" ]; then
    export GITHUB_TOKEN="$GH_TOKEN"
    return
  fi

  if command -v gh >/dev/null 2>&1; then
    local token
    token="$(gh auth token 2>/dev/null || true)"
    if [ -n "$token" ]; then
      export GITHUB_TOKEN="$token"
      return
    fi
  fi

  echo "error: GITHUB_TOKEN is required to create the GitHub release automatically." >&2
  echo "Run 'gh auth login' or export a GitHub token with repo scope before running this release script." >&2
  exit 1
}

selected="${RELEASE_PACKAGES:-all}"
echo "Packages: $selected"

packages=()
for pkg in $(node -p "require('./package.json').workspaces.filter(w => w.startsWith('packages/')).join(' ')"); do
  [ -d "$pkg" ] || continue
  name="$(basename "$pkg")"
  if [ "$selected" != all ] && [ "$selected" != "$name" ]; then
    continue
  fi
  if [ "$(node -p "require('./$pkg/package.json').private === true")" = true ]; then
    if [ "$selected" = "$name" ]; then
      echo "error: '$name' is private" >&2
      exit 1
    fi
    echo "Skipping '$name': it is private"
    continue
  fi
  if ! npm view "$name" name > /dev/null; then
    echo "error: could not find '$name' on npm. Trusted publishing can't create a package:" >&2
    echo "publish its first version by hand, add release.yml as its trusted publisher, then run this again." >&2
    exit 1
  fi
  packages+=("$pkg")
done

if [ ${#packages[@]} -eq 0 ]; then
  echo "error: no publishable package matches '$selected'" >&2
  exit 1
fi

if [ "${1:-}" = --check ]; then
  echo "Ready to publish: ${packages[*]}"
  exit 0
fi

echo "Starting the release process..."
echo "Provided options: $*"

ensure_github_token

bumps=()
for pkg in "${packages[@]}"; do
  name="$(basename "$pkg")"
  bumps+=("--plugins.@release-it/bumper.out=$pkg/package.json")
  if [ -n "$(npm view "$name@$1" version 2>/dev/null)" ]; then
    echo "Skipping '$name': $1 is already on NPM"
    continue
  fi
  echo "Publishing '$name' to NPM"
  (cd "$pkg" && bun run release "$@")
done

echo "Creating a Git bump commit and GitHub release"
bunx release-it "$@" "${bumps[@]}"

echo "Successfully released $selected!"
