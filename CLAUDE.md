# Axtazia Discord Bot - Claude Context

## Project Overview
**Axtazia** is a Discord bot built with discord.js v14. It's both a functional Discord bot for Axtazer's server and a personal code training project.

- **Repository**: https://github.com/Axtazer/Axtazia
- **Author**: Axtazer
- **License**: MIT
- **Main Entry Point**: `index.js`

## Tech Stack
- **Runtime**: Node.js (CommonJS)
- **Framework**: discord.js v14.28.1
- **Config Management**: dotenv v17.3.1
- **Type**: CommonJS modules

## Project Structure

```
.
├── commands/                    # Slash commands
│   ├── games/                  # Games (morpion)
│   ├── interactions/           # Interactive commands (hug, kiss, nasaPicture)
│   └── utility/                # Utility commands (ping, botInformations, list, wol, stream)
├── events/                     # Discord event handlers
│   ├── interactionCreate.js    # Handles slash commands, autocomplete, buttons, select menus
│   └── ready.js                # Bot ready event (starts Twitch webhook + profile widget)
├── src/
│   ├── discord/profileWidget.js # Profile widget (server uptime from Prometheus)
│   ├── jellyfin/client.js      # Jellyfin API client (/stream)
│   ├── twitch/                 # Twitch EventSub (auth, webhook server, subscription, notifier)
│   └── utils/                  # fetchWithTimeout, ephemeral error helper
├── test/                       # node:test tests (npm test)
├── index.js                    # Main bot initialization
├── deploy-commands.js          # Script to register slash commands with Discord
├── package.json                # Dependencies
├── Dockerfile                  # Docker deployment config
├── .env.exemple                # Environment variables template
└── README.md                   # Project documentation
```

## Key Design Patterns

### Command Structure
Each command file exports:
```js
{
  data: SlashCommandBuilder(),  // Command metadata & options
  execute(interaction)           // Command handler
}
```

Commands are organized in subfolders (interactions, utility) and dynamically loaded in `index.js`.

### Event Handlers
Event files export:
```js
{
  name: Events.EventName,        // Discord.js event name
  once: boolean,                 // Execute once or on every event
  execute(...args)               // Event handler
}
```

All event handlers are dynamically loaded from `events/` directory.

### Bot Configuration
Uses `dotenv` to load environment variables from `.env` file:
- `DISCORD_TOKEN`: Bot authentication token
- `CLIENT_ID`: Bot application ID
- `GUILD_ID`: Target guild/server ID
- `OWNER_ID`: Owner user ID
- `NASA_APOD_KEY`: NASA Astronomy Picture of the Day API key
- `WOL_API_URL` & `WOL_API_TOKEN`: Wake-on-LAN endpoint config
- `JELLYFIN_BASE_URL`, `JELLYFIN_API_KEY`, `JELLYFIN_STREAM_TOKEN`: Jellyfin (/stream); the stream token (restricted user) goes into shared links, never the admin API key
- `PROMETHEUS_URL`: metrics API for the profile widget; `PROMETHEUS_UPTIME_QUERY` (optional) narrows the uptime query to one node
- `TWITCH_*`: Twitch EventSub (see `.env.exemple`)

## Current Commands

### Interactions
- **hug** - Interactive hug command
- **kiss** - Interactive kiss command
- **nasaPicture** - Fetch NASA's Astronomy Picture of the Day

### Utility
- **ping** - Show bot latency (WebSocket ping)
- **botInformations** - Display bot info
- **list** - List available commands
- **wol** - Wake-on-LAN functionality
- **stream** - Jellyfin streaming link for VRChat (bot owner / guild owner only)

### Games
- **morpion** - Tic-tac-toe between two users

### HTTP server (port 3000, `src/twitch/webhookServer.js`)
- `POST /webhook/twitch` - Twitch EventSub (HMAC signature, 10 min anti-replay, message-id dedupe, 64 KB body cap)
- `GET /healthz` - 200 when the Discord client is ready (not exposed publicly). Always served, even without `TWITCH_WEBHOOK_SECRET` (the webhook then answers 503)

## Important Implementation Details

1. **Message Caching**: Configured with zero message caching to reduce memory usage
2. **Intent**: Uses minimal intents (`GatewayIntentBits.Guilds` only)
3. **Error Handling**: Global unhandled rejection handler in index.js; per-command error handling in interactionCreate.js
6. **Slow APIs**: commands that call an external API must `deferReply()` first (Discord's 3 s limit) and use `fetchWithTimeout` (`src/utils/http.js`)
7. **Jellyfin auth**: API calls use the `Authorization: MediaBrowser Token="…"` header; shared stream links use the `ApiKey` query param with `JELLYFIN_STREAM_TOKEN` only (`api_key` / `X-Emby-Token` are legacy, removed in Jellyfin 12)
8. **Shutdown**: SIGTERM/SIGINT close the HTTP server, the profile widget timer and the Discord client
4. **Slash Commands**: Only slash commands supported (no prefix commands)
5. **Ephemeral Replies**: Most command responses are ephemeral (only visible to command user)

## Deployment
- Docker support via `Dockerfile`
- Kubernetes manifests live in the separate homelab repo `Axtazer/harkesh-k8s` (`bots/axtazia.yaml`, `bots/networkpolicy.yaml`, `bots/routes.yaml`), deployed by Argo CD; Renovate automerges new `latest` digests
- GitHub Actions: `ci.yml` (lint, tests, audit), `build.yml` (image GHCR on push to main), `deploy-commands.yml` (slash command registration)
- Network policy only allows egress to public IPs on port 443 and to vmsingle:8428: a new external API on another port needs a rule in harkesh-k8s

## Development Guidelines

### Adding a New Command
1. Create a `.js` file in `commands/{category}/`
2. Export object with `data` (SlashCommandBuilder) and `execute` function
3. Run `npm run deploy` to register with Discord
4. Commands are auto-loaded by index.js on startup

### Adding a New Event Handler
1. Create a `.js` file in `events/`
2. Export object with `name`, `once` (boolean), and `execute` function
3. Automatically loaded by index.js on startup

### Testing Locally
1. Create `.env` file from `.env.exemple`
2. Fill in required credentials
3. Run `node index.js`
4. Before pushing: `npm run lint` and `npm test`

## Language Note
Codebase mixes French and English comments/variable names. French is used for some comments and command descriptions.

## Notes for Claude
- This is an active learning project, so code may have room for improvement
- Focus on maintainability and clarity when making changes
- Preserve the dynamic loading pattern for commands/events
- Keep error handling consistent with existing approach
- Always test command registration via deploy-commands.js after adding new commands
