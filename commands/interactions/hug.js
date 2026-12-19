const { SlashCommandBuilder, ChatInputCommandInteraction } = require('discord.js');
const { fetchWithTimeout } = require('../../src/utils/http');
const { replyEphemeralError } = require('../../src/utils/interactions');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('hug')
        .setDescription('Faites des câlins à qui vous voulez !')
        .addUserOption(option =>
			option
				.setName('target')
				.setDescription('Qui voulez-vous câliner ? 💖')
				.setRequired(true)),
        /**
         * @param {ChatInputCommandInteraction} interaction
         */
    async execute(interaction) {
        const target = interaction.options.getUser('target');
        // L'API d'images peut mettre plus de 3 s à répondre : on diffère la réponse pour ne pas
        // dépasser le délai d'interaction de Discord (« Unknown interaction »).
        await interaction.deferReply();
        try {
            const response = await fetchWithTimeout('https://nekos.life/api/v2/img/hug');
            if (!response.ok) {
                throw new Error(`nekos.life a répondu ${response.status}`);
            }
            const picLink = await response.json();
            await interaction.editReply({ content: `${interaction.user} fait un câlin à ${target}`, files: [picLink.url] });
        } catch (error) {
            console.error(error);
            await replyEphemeralError(interaction, 'Une erreur est survenue. Veuillez réessayer plus tard.');
        }
    },
};