'use strict';

const { fetchWithTimeout } = require('../utils/http');

// Marge avant expiration : on redemande un token un peu avant qu'il n'expire réellement
const EXPIRY_MARGIN_MS = 5 * 60 * 1000;

let cachedToken = null;
let cachedExpiresAt = 0;

/**
 * Obtient un App Access Token Twitch (client_credentials), mis en cache jusqu'à son expiration.
 * @param {{ forceRefresh?: boolean }} [options]
 * @returns {Promise<string>}
 */
async function getAppAccessToken({ forceRefresh = false } = {}) {
    if (!forceRefresh && cachedToken && Date.now() < cachedExpiresAt) {
        return cachedToken;
    }

    const clientId = process.env.TWITCH_CLIENT_ID;
    const clientSecret = process.env.TWITCH_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
        throw new Error('TWITCH_CLIENT_ID ou TWITCH_CLIENT_SECRET non définis.');
    }

    const url = new URL('https://id.twitch.tv/oauth2/token');
    url.searchParams.set('client_id', clientId);
    url.searchParams.set('client_secret', clientSecret);
    url.searchParams.set('grant_type', 'client_credentials');

    const res = await fetchWithTimeout(url, { method: 'POST' });

    if (!res.ok) {
        const text = await res.text();
        throw new Error(`Échec de l'obtention du token Twitch (${res.status}): ${text}`);
    }

    const data = await res.json();
    cachedToken = data.access_token;
    cachedExpiresAt = Date.now() + (Number(data.expires_in) || 0) * 1000 - EXPIRY_MARGIN_MS;
    return cachedToken;
}

/**
 * Appel authentifié à l'API Helix. Sur un 401 (token révoqué ou expiré plus tôt que prévu),
 * redemande un token et réessaie une fois.
 * @param {string} pathAndQuery - ex: '/streams?user_id=123'
 * @param {RequestInit} [options]
 * @returns {Promise<Response>}
 */
async function helixFetch(pathAndQuery, options = {}) {
    const doFetch = async forceRefresh => {
        const token = await getAppAccessToken({ forceRefresh });
        return fetchWithTimeout(`https://api.twitch.tv/helix${pathAndQuery}`, {
            ...options,
            headers: {
                ...options.headers,
                'Client-ID': process.env.TWITCH_CLIENT_ID,
                'Authorization': `Bearer ${token}`,
            },
        });
    };

    const res = await doFetch(false);
    if (res.status !== 401) return res;
    return doFetch(true);
}

module.exports = { getAppAccessToken, helixFetch };
