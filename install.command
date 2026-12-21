#!/bin/zsh
set -eu
umask 077
folder="${0:A:h}"
entry="$folder/.reader"
case "${0:t}" in
  安装或更新.command) set -- install "$@" ;;
  启动阅读模式.command) set -- start ;;
  启动Antigravity阅读模式.command) set -- antigravity ;;
  切换主题.command) set -- choose ;;
  卸载阅读模式.command)
    printf '卸载 Codex Reader？自定义主题会保留。输入 y 确认  '
    read -r answer
    [[ "$answer" == [yY] ]] || exit 0
    set -- uninstall ;;
  reader) ;;
  *) entry="$folder"; set -- install "$@" ;;
esac
if [[ -z "${CODEX_READER_APP:-}" && -f "$entry/app-path" ]]; then
  export CODEX_READER_APP="$(<"$entry/app-path")"
fi
runtime=''
for bundle in "${CODEX_READER_APP:-}" /Applications/{Codex,ChatGPT}.app "$HOME"/Applications/{Codex,ChatGPT}.app; do
  [[ -n "$bundle" && -x "$bundle/Contents/Resources/node" ]] || continue
  bundleid=$(/usr/bin/plutil -extract CFBundleIdentifier raw -o - "$bundle/Contents/Info.plist" 2>/dev/null) || continue
  if [[ "$bundleid" == com.openai.codex ]]; then runtime="$bundle/Contents/Resources/node"; break; fi
done
if [[ -z "$runtime" && -f "$entry/node-path" ]]; then runtime="$(<"$entry/node-path")"; fi
if [[ ! -x "$runtime" ]]; then runtime=$(command -v node || true); fi
if [[ ! -x "$runtime" ]]; then
  for candidate in /opt/homebrew/bin/node /usr/local/bin/node; do
    if [[ -x "$candidate" ]]; then runtime="$candidate"; break; fi
  done
fi
if [[ ! -x "$runtime" ]]; then
  echo '未找到可用的 Node.js。请先安装 Codex 桌面端或 Node.js 20 以上版本。'
  exit 1
fi
cd "$HOME"
if [[ "${0:t}" == 安装或更新.command && -t 0 ]]; then
  "$runtime" "$entry/cli.mjs" "$@"
  /usr/bin/open "$HOME/Applications/Codex Reader" || true
  exit 0
fi
exec "$runtime" "$entry/cli.mjs" "$@"
