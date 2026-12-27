#!/bin/sh
set -eu

cd "$(dirname "$0")"

for file in index.html style.css game.js app.js; do
  if [ ! -f "$file" ]; then
    printf '必要なファイルがありません: %s\n' "$file" >&2
    exit 1
  fi
done

if [ ! -d movies ] || [ -L movies ]; then
  printf 'デフォルト動画の movies フォルダがありません。\n' >&2
  exit 1
fi
(
  cd movies
  if [ ! -f attack2026-final.mp4 ] || [ -L attack2026-final.mp4 ]; then
    printf 'デフォルト動画 attack2026-final.mp4 がありません。\n' >&2
    exit 1
  fi
)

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
      movies)
        if [ ! -d "$file" ] || [ -L "$file" ]; then
          printf 'デプロイ先の movies は通常のフォルダではありません。\n' >&2
          exit 1
        fi
        (
          cd movies
          for movie in * .[!.]* ..?*; do
            [ -e "$movie" ] || [ -L "$movie" ] || continue
            if [ "$movie" != attack2026-final.mp4 ] || [ ! -f "$movie" ] || [ -L "$movie" ]; then
              printf 'デプロイ先の動画フォルダに不要なファイルがあります: %s\n' "$movie" >&2
              exit 1
            fi
          done
        )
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
(
  cd deploy
  mkdir -p movies
)
destination=$(cd deploy && cd movies && pwd)
(
  cd movies
  cp attack2026-final.mp4 "$destination"
)
printf 'deploy フォルダを更新しました。\n'
