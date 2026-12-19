'use strict';

const { EmbedBuilder } = require('discord.js');
const { helixFetch } = require('./auth');

// Juste après stream.online, Helix renvoie souvent encore une liste vide (propagation) :
// on réessaie quelques fois avant d'envoyer la notification sans titre ni jeu.
const STREAM_INFO_ATTEMPTS = 4;
const STREAM_INFO_RETRY_DELAY_MS = 5000;

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Récupère les informations d'un stream Twitch en cours.
 * @param {string} userId - ID de l'utilisateur Twitch
 * @returns {Promise<Object|null>}
 */
async function fetchStreamInfo(userId) {
    const res = await helixFetch(`/streams?user_id=${encodeURIComponent(userId)}`);

    if (!res.ok) {
        const text = await res.text();
        throw new Error(`Échec de la récupération du stream (${res.status}): ${text}`);
    }

    const data = await res.json();
    return data.data?.[0] || null;
}

/**
 * Récupère les informations d'un utilisateur Twitch.
 * @param {string} userId - ID de l'utilisateur Twitch
 * @returns {Promise<Object|null>}
 */
async function fetchUserInfo(userId) {
    const res = await helixFetch(`/users?id=${encodeURIComponent(userId)}`);

    if (!res.ok) {
        const text = await res.text();
        throw new Error(`Échec de la récupération de l'utilisateur (${res.status}): ${text}`);
    }

    const data = await res.json();
    return data.data?.[0] || null;
}

/**
 * Récupère les infos du stream en réessayant tant que Helix ne le voit pas encore en live.
 * @param {string} userId
 * @returns {Promise<Object|null>}
 */
async function fetchStreamInfoWithRetry(userId) {
    for (let attempt = 1; attempt <= STREAM_INFO_ATTEMPTS; attempt++) {
        const info = await fetchStreamInfo(userId);
        if (info) return info;
        if (attempt < STREAM_INFO_ATTEMPTS) await sleep(STREAM_INFO_RETRY_DELAY_MS);
    }
    return null;
}

/**
 * Envoie une notification Discord quand un streamer passe en live.
 * @param {import('discord.js').Client} client - Le client Discord
 * @param {Object} event - Les données de l'événement EventSub stream.online
 * @param {string} event.broadcaster_user_id - ID du broadcaster
 * @param {string} event.broadcaster_user_name - Nom du broadcaster
 * @param {string} event.broadcaster_user_login - Login du broadcaster
 * @returns {Promise<void>}
 */
async function sendLiveNotification(client, event) {
    const channelId = process.env.TWITCH_NOTIFY_CHANNEL_ID;

    if (!channelId) {
        console.error('[Twitch] TWITCH_NOTIFY_CHANNEL_ID non défini. Notification ignorée.');
        return;
    }

    const channel = client.channels.cache.get(channelId);
    if (!channel) {
        console.error(`[Twitch] Salon Discord introuvable avec l'ID: ${channelId}`);
        return;
    }

    const userId = event.broadcaster_user_id;
    const userName = event.broadcaster_user_name || event.broadcaster_user_login || 'Streamer inconnu';
    const userLogin = event.broadcaster_user_login || '';

    // Récupération des infos stream et utilisateur en parallèle
    let streamInfo = null;
    let userInfo = null;

    try {
        [streamInfo, userInfo] = await Promise.all([
            fetchStreamInfoWithRetry(userId),
            fetchUserInfo(userId),
        ]);
    } catch (err) {
        console.error('[Twitch] Erreur lors de la récupération des infos Twitch:', err);
        // On continue avec les infos disponibles
    }

    const streamTitle = streamInfo?.title || 'Pas de titre';
    const gameName = streamInfo?.game_name || 'Jeu inconnu';
    const viewerCount = streamInfo?.viewer_count ?? null;
    const profileImage = userInfo?.profile_image_url || null;

    // Thumbnail de la vignette du stream (1280x720), avec cache-busting
    const thumbnailUrl = streamInfo?.thumbnail_url
        ? streamInfo.thumbnail_url
            .replace('{width}', '1280')
            .replace('{height}', '720') + `?t=${Date.now()}`
        : null;

    const twitchUrl = `https://www.twitch.tv/${userLogin}`;

    const embed = new EmbedBuilder()
        .setColor(0x9146FF) // Violet Twitch
        .setTitle(`🔴 ${userName} est en live !`)
        .setURL(twitchUrl)
        .setDescription(`**${streamTitle}**`)
        .addFields(
            { name: 'Jeu', value: gameName, inline: true },
            ...(viewerCount !== null
                ? [{ name: 'Spectateurs', value: viewerCount.toString(), inline: true }]
                : []),
        )
        .setFooter({ text: 'Twitch' })
        .setTimestamp();

    if (thumbnailUrl) {
        embed.setImage(thumbnailUrl);
    }

    if (profileImage) {
        embed.setThumbnail(profileImage);
    }

    try {
        await channel.send({
            content: `**${userName}** est maintenant en live sur Twitch ! 🎮`,
            embeds: [embed],
        });
        console.log(`[Twitch] Notification envoyée dans le salon ${channelId} pour ${userName}`);
    } catch (err) {
        console.error('[Twitch] Erreur lors de l\'envoi du message Discord:', err);
    }
}

module.exports = { sendLiveNotification };
