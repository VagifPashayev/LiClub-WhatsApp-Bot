# LiClub WhatsApp Bot

A WhatsApp group assistant bot built for a car owner community. Handles predefined commands, answers questions via OpenAI GPT, maintains a vehicle plate database, and greets new members automatically.

## Features

- **Command system** — text (and media) responses to custom commands stored in `commands.txt`
- **AI chat** — any `!` message triggers GPT with the last 50 messages as context
- **Vehicle lookup** — search member cars by plate number with `!find`
- **Welcome messages** — auto-greet new members with a personalized mention
- **Runtime management** — add, update and delete commands and vehicle records on the fly via `!!manage`

## Setup

**1. Install dependencies**
```bash
npm install
```

**2. Configure environment**
```bash
cp .env.example .env
```
Edit `.env` and set your OpenAI API key:
```
OPENAI_API_KEY=sk-...
```

**3. Configure the bot**

Edit `config.json`:
```json
{
  "model": "gpt-4o",
  "prompt": "System prompt for the AI assistant",
  "imagePath": "./images/",
  "videoPath": "./videos/",
  "welcomeMessage": "Welcome @user!",
  "manageCommand": "!!manage",
  "findCommand": "!find",
  "openAiLastMessageCount": "50"
}
```

**4. Run**
```bash
npm start
```

Scan the QR code in the browser popup to connect your WhatsApp account.

> Requires a Linux machine with Chromium installed at `/usr/bin/chromium-browser`.

---

## Commands

### User commands

| Command | Description |
|---------|-------------|
| `!help` | Show help message |
| `!faq` | Show frequently asked questions |
| `!ping` | Connection check |
| `!<key>` | Any command defined in `commands.txt` |
| `!find <query>` | Search vehicle plate database (min 5 chars) |
| `! <message>` | Ask the AI assistant |

### Admin commands (`!!manage`)

**Text commands:**
```
!!manage add <key> <text>        — Add a new command
!!manage update <key> <text>     — Update command text
!!manage delete <key>            — Remove a command
!!manage show                    — List all commands
```

**Media attachments** — append to the value in `commands.txt`:
```
!cmd=Response text|images:photo.jpg,photo2.png|videos:clip.mp4
```

**Vehicle database:**
```
!!manage addnumber    <plate> <phone>   — Add vehicle (plate format: 00AA000)
!!manage updatenumber <plate> <phone>   — Update record
!!manage deletenumber <plate> <phone>   — Remove record
!!manage shownumbers                    — List all records
```

---

## File Structure

```
├── whatsapp-bot.js     — Main bot logic
├── config.json         — Bot configuration
├── commands.txt        — Command definitions (key=text|images:...|videos:...)
├── .env.example        — Environment variable template
├── images/             — Images referenced in commands
└── videos/             — Videos referenced in commands
```

> `vehicles.txt` and `.env` are excluded from version control.

---

## Requirements

- Node.js 18+
- Chromium browser
- OpenAI API key

## License

MIT
