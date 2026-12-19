'use strict';

const { helixFetch } = require('./auth');

/**
 * Vérifie si un abonnement stream.online existe déjà pour le broadcaster donné.
 * @param {string} broadcasterId - ID du broadcaster
 * @returns {Promise<boolean>}
 */
async function subscriptionExists(broadcasterId) {
    const callbackUrl = (process.env.TWITCH_WEBHOOK_URL || '') + '/webhook/twitch';

    // Filtre côté Twitch : seuls les abonnements stream.online (évite la pagination)
    const res = await helixFetch('/eventsub/subscriptions?type=stream.online');

    if (!res.ok) {
        const text = await res.text();
        throw new Error(`Échec de la vérification des abonnements (${res.status}): ${text}`);
    }

    const data = await res.json();
    const existing = (data.data || []).find(sub =>
        sub.type === 'stream.online' &&
        sub.condition?.broadcaster_user_id === broadcasterId &&
        sub.transport?.callback === callbackUrl &&
        (sub.status === 'enabled' || sub.status === 'webhook_callback_verification_pending')
    );

    return Boolean(existing);
}

/**
 * Crée un abonnement EventSub stream.online pour le broadcaster donné.
 * @param {string} broadcasterId - ID du broadcaster
 * @returns {Promise<void>}
 */
async function createSubscription(broadcasterId) {
    const webhookUrl = process.env.TWITCH_WEBHOOK_URL;
    const secret = process.env.TWITCH_WEBHOOK_SECRET;

    if (!webhookUrl) {
        throw new Error('TWITCH_WEBHOOK_URL non défini.');
    }
    if (!secret) {
        throw new Error('TWITCH_WEBHOOK_SECRET non défini.');
    }

    const body = {
        type: 'stream.online',
        version: '1',
        condition: {
            broadcaster_user_id: broadcasterId,
        },
        transport: {
            method: 'webhook',
            callback: webhookUrl + '/webhook/twitch',
            secret: secret,
        },
    };

    const res = await helixFetch('/eventsub/subscriptions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });

    if (!res.ok) {
        const text = await res.text();
        throw new Error(`Échec de la création de l'abonnement (${res.status}): ${text}`);
    }

    console.log(`[Twitch] Abonnement stream.online créé pour broadcaster_id: ${broadcasterId}`);
}

/**
 * S'abonne à l'événement stream.online pour un broadcaster.
 * Vérifie d'abord si l'abonnement existe déjà avant de le créer.
 * @param {string} broadcasterId - ID du broadcaster Twitch
 * @returns {Promise<void>}
 */
async function subscribeToStreamOnline(broadcasterId) {
    if (!broadcasterId) {
        console.error('[Twitch] TWITCH_BROADCASTER_ID non défini. Abonnement ignoré.');
        return;
    }

    try {
        const alreadyExists = await subscriptionExists(broadcasterId);
        if (alreadyExists) {
            console.log(`[Twitch] Abonnement stream.online déjà actif pour broadcaster_id: ${broadcasterId}`);
            return;
        }

        await createSubscription(broadcasterId);
    } catch (err) {
        console.error('[Twitch] Erreur lors de l\'abonnement EventSub:', err);
    }
}

module.exports = { subscribeToStreamOnline };
