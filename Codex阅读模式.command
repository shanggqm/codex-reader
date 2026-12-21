#!/bin/zsh
set -eu
cd "${0:A:h}"
umask 077
runtime=/Applications/ChatGPT.app/Contents/Resources/node
[[ -x "$runtime" ]] || runtime=$(command -v node)
log="$HOME/Library/Logs/codex-reader.log"
mkdir -p "$HOME/Library/Logs"
nohup "$runtime" "$PWD/launch.mjs" </dev/null >"$log" 2>&1 &!
for i in {1..40}; do
  if [[ -s "$log" ]]; then
    cat "$log"
    grep -q "^已加载 reader.css" "$log" || exit 1
    exit 0
  fi
  sleep 0.25
done
echo "尚未确认样式加载，请查看 $log"
