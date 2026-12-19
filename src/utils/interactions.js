'use strict';

const { MessageFlags } = require('discord.js');

/**
 * Affiche une erreur à l'utilisateur seul, même après un deferReply() public :
 * la réponse différée (« réfléchit… ») est supprimée puis remplacée par un message éphémère.
 * @param {import('discord.js').ChatInputCommandInteraction} interaction
 * @param {string} content
 * @returns {Promise<void>}
 */
async function replyEphemeralError(interaction, content) {
    if (interaction.deferred || interaction.replied) {
        await interaction.deleteReply().catch(() => {});
        await interaction.followUp({ content, flags: MessageFlags.Ephemeral });
    } else {
        await interaction.reply({ content, flags: MessageFlags.Ephemeral });
    }
}

module.exports = { replyEphemeralError };
