# Connect your AI tool to Maintain

Run Maintain, open **Settings → AI agents**, generate a token, and use it in place of `YOUR_TOKEN`.

| Tool | File |
| --- | --- |
| Claude Code | [clients/claude-code.sh](clients/claude-code.sh). Run in a terminal. |
| Claude Desktop | [clients/claude-desktop.json](clients/claude-desktop.json). Add to claude_desktop_config.json (needs Node). |
| Antigravity | [clients/antigravity.json](clients/antigravity.json). Add to mcp_config.json (MCP servers, View raw config). |
| Codex | [clients/codex.toml](clients/codex.toml). Add to ~/.codex/config.toml. |
| Cursor | [clients/cursor.json](clients/cursor.json). Save as .cursor/mcp.json. |
| VS Code | [clients/vscode.json](clients/vscode.json). Save as .vscode/mcp.json. |
| Windsurf | [clients/windsurf.json](clients/windsurf.json). Add to ~/.codeium/windsurf/mcp_config.json. |
| Gemini CLI | [clients/gemini-cli.json](clients/gemini-cli.json). Add to ~/.gemini/settings.json. |
| OpenCode | [clients/opencode.json](clients/opencode.json). Add to opencode.json. |
| Cline | [clients/cline.json](clients/cline.json). Add to cline_mcp_settings.json. |

## Claude Code plugin

Set `MAINTAIN_TOKEN` in your environment, then in Claude Code:

```
/plugin marketplace add <path or GitHub repo of this project>
/plugin install maintain@maintain
```
