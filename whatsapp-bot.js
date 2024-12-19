import "dotenv/config";
import fs from "fs";
import path from "path";
import wa from "@open-wa/wa-automate";
import axios from "axios";

const COMMANDS_DB_FILE = "commands.txt";
const VEHICLE_DB_FILE = "vehicles.txt";

const ContentTypes = {
  ".mp4":  "video/mp4",
  ".png":  "image/png",
  ".jpg":  "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif":  "image/gif",
  ".webp": "image/webp",
};

async function fileToBase64(filePath) {
  const fileContent = await fs.promises.readFile(filePath, { encoding: "base64" });
  const ext = path.extname(filePath).toLowerCase();
  const mimeType = ContentTypes[ext];
  if (!mimeType) throw new Error(`Unsupported file type: ${ext}`);
  return `data:${mimeType};base64,${fileContent}`;
}

async function queryOpenAI(prompt, userMessage, model) {
  try {
    const response = await axios.post(
      "https://api.openai.com/v1/chat/completions",
      {
        model,
        messages: [
          { role: "system", content: prompt },
          { role: "user",   content: userMessage },
        ],
      },
      {
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        },
      }
    );

    return response.data.choices[0].message.content.trim();
  } catch (error) {
    console.error("OpenAI API error:", error.response?.data || error.message);
    return "Bağışlayın, sualınıza cavab verə bilmədim.";
  }
}

function loadConfig() {
  try {
    return JSON.parse(fs.readFileSync("config.json", "utf-8"));
  } catch (err) {
    console.error("Error reading config.json:", err);
    return {
      model: "gpt-3.5-turbo",
      prompt: "You are a helpful assistant named 'Alisa'.",
      imagePath: "./images/",
      videoPath: "./videos/",
      welcomeMessage:
        "Xoş gəlmisiniz bizim qrupa, @user! Mənim adım Alisadır. Mən bu qrupun chat köməkçisiyəm. Sizi maraqlandıra biləcək suallara cavab tapmaq üçün zəhmət olmasa !faq və ya !help yazın.",
      manageCommand: "!!manage",
      findCommand: "!find",
      openAiLastMessageCount: "50",
    };
  }
}

function loadVehicleDatabase() {
  try {
    if (!fs.existsSync(VEHICLE_DB_FILE)) return [];
    return fs
      .readFileSync(VEHICLE_DB_FILE, "utf-8")
      .split("\n")
      .filter(Boolean)
      .map((line) => {
        const [vehicle, phone] = line.split(",");
        return { vehicle: vehicle.trim(), phone: phone.trim() };
      });
  } catch (err) {
    console.error("Error reading vehicle database:", err);
    return [];
  }
}

function saveVehicleDatabase(database) {
  try {
    const data = database.map(({ vehicle, phone }) => `${vehicle},${phone}`).join("\n");
    fs.writeFileSync(VEHICLE_DB_FILE, data, "utf-8");
  } catch (err) {
    console.error("Error saving vehicle database:", err);
  }
}

function isValidVehicleNumber(vehicle) {
  return /^[0-9]{2}[A-Z]{2}[0-9]{3}$/.test(vehicle);
}

function loadCommands() {
  const commands = {};
  try {
    const { imagePath, videoPath } = loadConfig();
    const lines = fs.readFileSync(COMMANDS_DB_FILE, "utf-8").split("\n");

    for (const line of lines) {
      if (!line.trim() || !line.includes("=")) continue;

      const [key, value] = line.split("=");
      const [text, ...attachments] = value.split("|");
      const commandData = { text: text.trim(), images: [], videos: [] };

      for (const attachment of attachments) {
        if (attachment.startsWith("images:")) {
          commandData.images = attachment
            .replace("images:", "")
            .split(",")
            .map((f) => path.join(imagePath, f.trim()));
        } else if (attachment.startsWith("videos:")) {
          commandData.videos = attachment
            .replace("videos:", "")
            .split(",")
            .map((f) => path.join(videoPath, f.trim()));
        }
      }

      commands[key.trim()] = commandData;
    }
  } catch (err) {
    console.error("Error reading commands.txt:", err);
  }
  return commands;
}

function updateCommandsFile(commands) {
  try {
    const lines = Object.entries(commands).map(([key, value]) => {
      const attachments = [];
      if (value.images.length > 0)
        attachments.push(`images:${value.images.map((f) => path.basename(f)).join(",")}`);
      if (value.videos.length > 0)
        attachments.push(`videos:${value.videos.map((f) => path.basename(f)).join(",")}`);
      return `${key}=${value.text}${attachments.length > 0 ? "|" + attachments.join("|") : ""}`;
    });
    fs.writeFileSync(COMMANDS_DB_FILE, lines.join("\n"), "utf-8");
  } catch (err) {
    console.error("Error updating commands.txt:", err);
  }
}

async function handleManageCommand(client, message, config) {
  const commands = loadCommands();
  const [, action, key, ...rest] = message.body.split(" ");
  const value = rest.join(" ");
  const reply = (text) => client.sendText(message.from, text);

  // Text command CRUD
  if (action === "add" && key && value) {
    commands[key] = { text: value, images: [], videos: [] };
    updateCommandsFile(commands);
    return reply(`Command '${key}' added successfully.`);
  }

  if (action === "update" && key && value) {
    if (!commands[key]) return reply(`Command '${key}' does not exist.`);
    commands[key].text = value;
    updateCommandsFile(commands);
    return reply(`Command '${key}' updated successfully.`);
  }

  if (action === "delete" && key) {
    if (!commands[key]) return reply(`Command '${key}' does not exist.`);
    delete commands[key];
    updateCommandsFile(commands);
    return reply(`Command '${key}' deleted successfully.`);
  }

  if (action === "show") {
    const list = Object.keys(commands).map((cmd) => `- ${cmd}`).join("\n");
    return reply(`Commands:\n${list}`);
  }

  // Vehicle database CRUD
  const database = loadVehicleDatabase();

  if (action === "addnumber") {
    if (!key || !value) return reply("Usage: !!manage addnumber <plate> <phone>");
    if (!isValidVehicleNumber(key)) return reply("Invalid plate format. Expected: 00AA000");
    database.push({ vehicle: key, phone: value });
    saveVehicleDatabase(database);
    return reply(`Vehicle ${key} with phone ${value} added.`);
  }

  if (action === "updatenumber") {
    if (!key || !value) return reply("Usage: !!manage updatenumber <plate> <phone>");
    const index = database.findIndex((e) => e.vehicle === key);
    if (index === -1) return reply("Record not found.");
    database[index] = { vehicle: key, phone: value };
    saveVehicleDatabase(database);
    return reply(`Vehicle ${key} updated.`);
  }

  if (action === "deletenumber") {
    if (!key || !value) return reply("Usage: !!manage deletenumber <plate> <phone>");
    const updated = database.filter((e) => e.vehicle !== key || e.phone !== value);
    saveVehicleDatabase(updated);
    return reply(`Vehicle ${key} deleted.`);
  }

  if (action === "shownumbers") {
    if (database.length === 0) return reply("Database is empty.");
    const list = database.map((e, i) => `${i + 1}. ${e.vehicle} - ${e.phone}`).join("\n");
    return reply(`Vehicles:\n${list}`);
  }

  return reply(
    `Unknown action. Available actions:\n` +
    `${config.manageCommand} add/update/delete/show <key> [value]\n` +
    `${config.manageCommand} addnumber/updatenumber/deletenumber/shownumbers <plate> [phone]`
  );
}

wa.create({
  sessionId: "bot",
  executablePath: "/usr/bin/chromium-browser",
  args: [
    "--no-sandbox",
    "--disable-setuid-sandbox",
    "--disable-dev-shm-usage",
    "--disable-accelerated-2d-canvas",
    "--disable-gpu",
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
    "--disable-backgrounding-occluded-windows",
    "--disable-infobars",
  ],
  headless: true,
  multiDevice: true,
  authTimeout: 60,
  blockCrashLogs: true,
  disableSpins: true,
  logConsole: false,
  useChrome: true,
  autoRefresh: true,
  cacheEnabled: true,
  popup: true,
  qrTimeout: 0,
}).then((client) => start(client));

function start(client) {
  client.onMessage(async (message) => {
    const config = loadConfig();
    const { model, prompt, manageCommand, findCommand, openAiLastMessageCount } = config;
    const commands = loadCommands();
    const command = commands[message.body.toLowerCase()];

    if (message.body.startsWith(manageCommand)) {
      await handleManageCommand(client, message, config);

    } else if (command) {
      if (command.text) {
        await client.sendText(message.from, command.text);
      }
      for (const imgPath of command.images) {
        try {
          await client.sendImage(message.from, await fileToBase64(imgPath), path.basename(imgPath), "");
        } catch (err) {
          console.error(`Failed to send image ${imgPath}:`, err.message);
        }
      }
      for (const vidPath of command.videos) {
        try {
          await client.sendFile(message.from, await fileToBase64(vidPath), path.basename(vidPath), "");
        } catch (err) {
          console.error(`Failed to send video ${vidPath}:`, err.message);
        }
      }

    } else if (message.body.startsWith(findCommand)) {
      const query = message.body.replace(findCommand, "").trim().toUpperCase();
      if (query.length < 5) {
        return client.sendText(message.from, "Axtarış üçün minimum 5 simvol olmalıdır.");
      }
      const database = loadVehicleDatabase();
      const results = database.filter((e) => e.vehicle.includes(query));
      if (results.length === 0) {
        return client.sendText(message.from, "Axtardığınıza uyğun məlumat tapa bilmədim.");
      }
      const response = results.map((e) => `${e.vehicle} (@${e.phone.replace("+", "")})`).join("\n");
      await client.sendTextWithMentions(message.from, `Axtarışın nəticəsi:\n${response}`);

    } else if (message.body.startsWith("!")) {
      try {
        const gptArray = await client.getGptArray(message.chatId, openAiLastMessageCount);
        const context = gptArray.map((m) => `${m.role}: ${m.content}`).join("\n");
        const reply = await queryOpenAI(prompt, context, model);
        await client.sendText(message.from, reply);
      } catch (err) {
        console.error("OpenAI request failed:", err);
        await client.sendText(message.from, "Bağışlayın, sizin mesajınıza cavab verə bilməyəcəm.");
      }
    }
  });

  client.onGlobalParticipantsChanged(async (event) => {
    if (event.action !== "add") return;
    const { welcomeMessage } = loadConfig();
    const userTag = `@${event.who.split("@")[0]}`;
    try {
      await client.sendTextWithMentions(event.chat, welcomeMessage.replace("@user", userTag));
    } catch (err) {
      console.error("Failed to send welcome message:", err.message);
    }
  });
}
