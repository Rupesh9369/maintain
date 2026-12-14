# Maintain

An open-source, local-first alternative to Linear and Plane, with AI agents built in. Your projects, tasks and documents stay in a SQLite database on your own computer.

> Online AI models (Claude, Antigravity, OpenCode) still receive what you send them. For fully local AI, use Ollama.

![Maintain home screen](docs/screenshots/home.png)

## Quick start

Needs [Node.js 24+](https://nodejs.org) and git.

```bash
npx github:Rupesh9369/maintain           # first run installs and builds, later runs start at once
npx github:Rupesh9369/maintain --app     # opens in its own window, like a desktop app
```

Data goes to `~/.maintain`. Use `--port 5000` to change the port.

From a clone:

```bash
npm install
npm run build
npm start            # http://localhost:4321   (Windows: start.bat)
npm run dev          # development
npm test
```

## Demo account

On an empty database only:

```bash
npm run demo
```

| Email | Password |
| --- | --- |
| `demo@maintain.local` | `maintain-demo-123` |

On your own computer no login is needed: the app opens as its owner. This applies to `npm start`, `npm run dev`, `start.bat` and `npx`, which listen on this computer only. Started any other way, from `start-phone`, or with `APP_HOSTS` or `REQUIRE_LOGIN=1` set, the app asks for the password.

It creates a sample workspace and project. **The password is public**, so use it only to try the app. Without it, sign up on first launch: the first account is the owner of the computer and the only one that can link folders and run agents.

## Features

**Plan**
- Workspaces and projects linked to real folders
- Tasks, errors, features, backlog, tech debt and security boards
- List (default), board, table and calendar views, with drag and drop
- Planning by week, roadmap timeline, releases
- Priorities, sizes, due dates, labels, sub-tasks, blocked by, repeating tasks
- Saved views, search and command menu (Ctrl+K)
- Templates, and import from GitHub issues or a Linear CSV export

**Review and ship**
- Approve or reject finished work with a reason; rejected work waits in Cancelled
- File tree, preview, editing and diffs with line numbers
- Pull requests through your GitHub CLI login: list, read, comment, merge, close
- Commits that say `fixes ABC-3` move that task to review
- Changelog from merged pull requests and finished tasks
- Launch list of 200+ points with the documents behind them, plus your own

**AI**
- Chat beside any page, a Workbench across all projects, and a chat per project
- Runs Claude Code, Antigravity, OpenCode and Ollama, with model and effort choice
- **Safe runs:** the agent works on its own git branch; you read the diff and approve
- Built-in and custom agents, with files and context
- Automations on new errors, rejected reviews, schedules and more
- Ask your project, and search by meaning
- Voice typing with a local Whisper model

**Around the project**
- Documents, stack and features, assets (logo, screenshots, demo video, taglines)
- Marketing channels, post planner and AI writer, YouTube planning
- Time tracking, weekly progress and burn-up charts
- Inbox updates, live alerts and desktop notifications
- Backup and restore, JSON export
- Works on phones

## Screenshots

### Project overview

![Project overview](docs/screenshots/overview.png)

### All issues

![All issues](docs/screenshots/issues.png)

### Planning

![Planning](docs/screenshots/planning.png)

### Roadmap

![Roadmap](docs/screenshots/roadmap.png)

### Insights

![Insights](docs/screenshots/insights.png)

### To do

![To do](docs/screenshots/todo.png)

### Features

![Features](docs/screenshots/features.png)

### Errors

![Errors](docs/screenshots/errors.png)

### Security

![Security](docs/screenshots/security.png)

### Tech debt

![Tech debt](docs/screenshots/debt.png)

### Releases

![Releases](docs/screenshots/releases.png)

### Changelog

![Changelog](docs/screenshots/changelog.png)

### Workbench

![Workbench](docs/screenshots/workbench.png)

### Project chat

![Project chat](docs/screenshots/chat.png)

### Agents

![Agents](docs/screenshots/agents.png)

### Automations

![Automations](docs/screenshots/automations.png)

### Ask your project

![Ask your project](docs/screenshots/ask.png)

### Documents

![Documents](docs/screenshots/documents.png)

### Files

![Files](docs/screenshots/files.png)

### Assets

![Assets](docs/screenshots/assets.png)

### Stack and features

![Stack and features](docs/screenshots/stack.png)

### Marketing

![Marketing](docs/screenshots/marketing.png)

### Marketing planner

![Marketing planner](docs/screenshots/marketing-planner.png)

### Launch list

![Launch list](docs/screenshots/launch-list.png)

### Inbox

![Inbox](docs/screenshots/inbox.png)

### Workspace settings

![Workspace settings](docs/screenshots/settings.png)

### On a phone

<img src="docs/screenshots/phone.png" alt="Phone view" width="300">

## AI setup (all optional)

| Tool | What to do |
| --- | --- |
| Claude Code, Antigravity, OpenCode | Install the CLI and sign in. Maintain uses your own login. |
| Ollama | Install from [ollama.com](https://ollama.com), then download models in the app. `nomic-embed-text` enables search by meaning. |
| Voice | Python with `faster-whisper`, plus `ffmpeg`. `WHISPER_MODEL` picks the model (default `small`). |
| GitHub | `gh auth login` |

Agents started by the app can edit files but cannot run shell commands.

## Connect your own AI (MCP)

The app is an MCP server at `http://localhost:4321/api/mcp`. Generate a token under **Settings → AI agents**, which also shows the exact setup for Claude Code, Claude Desktop, Antigravity, Codex, Cursor, VS Code, Windsurf, Gemini CLI, OpenCode and Cline. The same files are in [`plugins/`](plugins/).

A token can read, change and permanently delete your data and write project files. It cannot delete a project, manage members or tokens, restore backups, or push to GitHub. Give it only to tools you trust, and revoke it when done.

## Use it from your phone

`start-phone.bat` (or `node start-phone.mjs` after a build) shares the app on your Wi-Fi. It is plain HTTP, so use it only on a network you trust. New accounts are off while it runs.

## Settings

| Variable | Meaning |
| --- | --- |
| `DATA_DIR` | Where the database and uploads live (default `./data`) |
| `OLLAMA_URL` | Ollama address |
| `APP_HOSTS` | Host names allowed to reach the app |

This app is built for your own computer. Before putting it on the internet it needs HTTPS, signup limits and email verification at the least.

## Contributing

Code lives in `app/` (routes and the single page), `components/` (screens) and `lib/` (data and rules). Every action is in `lib/core.ts`, and an entry in its tool list makes it available to AI. Run `npm test` before a pull request. Ideas are in [ROADMAP.md](ROADMAP.md).

## License

[MIT](LICENSE)
