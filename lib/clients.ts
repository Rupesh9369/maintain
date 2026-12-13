/** How each AI tool is told about an MCP server over HTTP. Used by the app and to write plugins/. */
export function clients(url: string, token: string) {
  const headers = { Authorization: `Bearer ${token}` };
  const json = (o: object) => JSON.stringify(o, null, 2);
  return [
    { id: "claude-code", name: "Claude Code", file: "claude-code.sh", where: "Run in a terminal.", text: `claude mcp add --transport http maintain ${url} --header "Authorization: Bearer ${token}"` },
    { id: "claude-desktop", name: "Claude Desktop", file: "claude-desktop.json", where: "Add to claude_desktop_config.json (needs Node).", text: json({ mcpServers: { maintain: { command: "npx", args: ["-y", "mcp-remote", url, "--allow-http", "--header", `Authorization: Bearer ${token}`] } } }) },
    { id: "antigravity", name: "Antigravity", file: "antigravity.json", where: "Add to mcp_config.json (MCP servers, View raw config).", text: json({ mcpServers: { maintain: { serverUrl: url, headers } } }) },
    { id: "codex", name: "Codex", file: "codex.toml", where: "Add to ~/.codex/config.toml.", text: `[mcp_servers.maintain]\nurl = "${url}"\nhttp_headers = { Authorization = "Bearer ${token}" }` },
    { id: "cursor", name: "Cursor", file: "cursor.json", where: "Save as .cursor/mcp.json.", text: json({ mcpServers: { maintain: { url, headers } } }) },
    { id: "vscode", name: "VS Code", file: "vscode.json", where: "Save as .vscode/mcp.json.", text: json({ servers: { maintain: { type: "http", url, headers } } }) },
    { id: "windsurf", name: "Windsurf", file: "windsurf.json", where: "Add to ~/.codeium/windsurf/mcp_config.json.", text: json({ mcpServers: { maintain: { serverUrl: url, headers } } }) },
    { id: "gemini", name: "Gemini CLI", file: "gemini-cli.json", where: "Add to ~/.gemini/settings.json.", text: json({ mcpServers: { maintain: { httpUrl: url, headers } } }) },
    { id: "opencode", name: "OpenCode", file: "opencode.json", where: "Add to opencode.json.", text: json({ mcp: { maintain: { type: "remote", url, headers, enabled: true } } }) },
    { id: "cline", name: "Cline", file: "cline.json", where: "Add to cline_mcp_settings.json.", text: json({ mcpServers: { maintain: { type: "streamableHttp", url, headers } } }) },
  ];
}
