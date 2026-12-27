#!/bin/sh
set -eu

cd "$(dirname "$0")"

for file in index.html style.css game.js app.js; do
  if [ ! -f "$file" ]; then
    printf '必要なファイルがありません: %s\n' "$file" >&2
    exit 1
  fi
done

if [ -L deploy ] || { [ -e deploy ] && [ ! -d deploy ]; }; then
  printf 'deploy はシンボリックリンクではないフォルダにしてください。\n' >&2
  exit 1
fi

mkdir -p deploy
(
  cd deploy
  for file in * .[!.]* ..?*; do
    [ -e "$file" ] || [ -L "$file" ] || continue
    case "$file" in
      index.html|style.css|game.js|app.js)
        if [ ! -f "$file" ] || [ -L "$file" ]; then
          printf 'デプロイ先のファイルが通常のファイルではありません: %s\n' "$file" >&2
          exit 1
        fi
        ;;
      *)
        printf 'デプロイ先に不要なファイルがあります。確認してください: %s\n' "$file" >&2
        exit 1
        ;;
    esac
  done
)

for file in index.html style.css game.js app.js; do
  cp "$file" deploy
done
printf 'deploy フォルダを更新しました。\n'
