import { Client, Events, GatewayIntentBits } from "discord.js";
import { config as dotenvConfig } from "dotenv";

dotenvConfig();

const client = new Client({
    intents: [GatewayIntentBits.Guilds],
});

client.once(Events.ClientReady, (readyClient) => {
    console.log(
        `Successfully started! Logged in as ${readyClient.user.username}`
    );
});

void client.login(process.env.DISCORD_TOKEN);
