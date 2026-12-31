#!/bin/sh
# Uso: pnpm ship "o que mudou"
# Faz commit, push normal (nunca force), deploy no homelab e confere o site.
set -e

host="${SELFHOST_SSH:?defina SELFHOST_SSH=usuario@host no .env.local}"
site="${SHIP_SITE:-https://cs2.allanpinheiro.com}"

branch="$(git rev-parse --abbrev-ref HEAD)"
if [ "$branch" != "main" ]; then
  echo "erro: você está em '$branch'; o deploy usa a main" >&2
  exit 1
fi

if [ -n "$(git status --porcelain)" ]; then
  git status --short
  if [ -z "$*" ]; then
    echo 'erro: há mudanças sem commit; use: pnpm ship "o que mudou"' >&2
    exit 1
  fi
  echo "==> commit"
  git add -A
  git commit -m "$*"
else
  echo "==> nada novo para commitar"
fi

echo "==> push"
git push origin main

commit="$(git rev-parse HEAD)"
echo "==> deploy em $host"
ssh "$host" 'sh ~/deploy-cs2stats.sh'

echo "==> conferindo $site"
tries=0
until curl -fsS -m 10 "$site/" 2>/dev/null | grep -q "commit/$commit"; do
  tries=$((tries + 1))
  if [ "$tries" -ge 15 ]; then
    echo "erro: $site não mostra o commit $commit" >&2
    exit 1
  fi
  sleep 2
done
echo "==> no ar: $(git rev-parse --short=7 HEAD) em $site"
