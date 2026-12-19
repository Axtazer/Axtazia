const fs = require('node:fs');
const path = require('node:path');
const { Client, Collection, GatewayIntentBits, Options } = require('discord.js');
require('dotenv').config();
const { stopWebhookServer } = require('./src/twitch/webhookServer');
const { stopProfileWidgetUpdates } = require('./src/discord/profileWidget');
const token = process.env.DISCORD_TOKEN;

if (!token) {
  console.error('DISCORD_TOKEN non défini : impossible de démarrer le bot.');
  process.exit(1);
}

const client = new Client({ 
  intents: [GatewayIntentBits.Guilds],
  makeCache: Options.cacheWithLimits({
    MessageManager: 0,
    ChannelManager: Infinity,
    GuildManager: Infinity,
    PresenceManager: 0,
    UserManager: 0,
  }),
  sweepers: {
    messages: {
      interval: 300,
      lifetime: 60,
    },
  }
});

// Chargement des commandes
client.commands = new Collection();
const foldersPath = path.join(__dirname, 'commands');
const commandFolders = fs.readdirSync(foldersPath);

for (const folder of commandFolders) {
  const commandsPath = path.join(foldersPath, folder);
  const commandFiles = fs.readdirSync(commandsPath).filter(file => file.endsWith('.js'));
  
  for (const file of commandFiles) {
    const filePath = path.join(commandsPath, file);
    const command = require(filePath);
    
    if ('data' in command && 'execute' in command) {
      client.commands.set(command.data.name, command);
    } else {
      console.log(`[WARNING] The command at ${filePath} is missing a required "data" or "execute" property.`);
    }
  }
}

// Chargement des événements
const eventsPath = path.join(__dirname, 'events');
const eventFiles = fs.readdirSync(eventsPath).filter(file => file.endsWith('.js'));

for (const file of eventFiles) {
  const filePath = path.join(eventsPath, file);
  const event = require(filePath);
  
  if (event.once) {
    client.once(event.name, (...args) => event.execute(...args));
  } else {
    client.on(event.name, (...args) => event.execute(...args));
  }
}

// Gestion des erreurs non catchées
process.on('unhandledRejection', error => {
  console.error('Unhandled promise rejection:', error);
});

// Arrêt propre : Kubernetes envoie SIGTERM avant chaque redéploiement, puis SIGKILL après
// terminationGracePeriodSeconds (30 s). Node en PID 1 ignore SIGTERM sans gestionnaire :
// sans ce code, le pod attendait les 30 s puis était tué sans fermer la gateway Discord.
const SHUTDOWN_TIMEOUT_MS = 10 * 1000;
let shuttingDown = false;

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} reçu, arrêt du bot…`);

  // Filet de sécurité si une fermeture reste bloquée
  setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS).unref();

  try {
    stopProfileWidgetUpdates();
    await stopWebhookServer();
    await client.destroy();
  } catch (error) {
    console.error('Erreur pendant l\'arrêt:', error);
  } finally {
    process.exit(0);
  }
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

client.login(token);