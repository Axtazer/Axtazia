'use strict';

const { fetchWithTimeout } = require('../utils/http');

// L'autocomplétion Discord doit répondre en moins de 3 s : on coupe avant.
const JELLYFIN_TIMEOUT_MS = 2500;

/**
 * Lit et valide la config Jellyfin depuis l'environnement.
 * @returns {{ baseUrl: string, apiKey: string }}
 */
function getConfig() {
    const baseUrl = process.env.JELLYFIN_BASE_URL;
    const apiKey = process.env.JELLYFIN_API_KEY;

    if (!baseUrl || !apiKey) {
        throw new Error('JELLYFIN_BASE_URL ou JELLYFIN_API_KEY non défini(e).');
    }

    return { baseUrl, apiKey };
}

/**
 * Effectue un GET authentifié vers l'API Jellyfin.
 * @param {string} pathname - Chemin de l'endpoint (ex: '/Search/Hints')
 * @param {Record<string, string|number>} params - Paramètres de requête additionnels
 * @returns {Promise<any>}
 */
async function jellyfinGet(pathname, params) {
    const { baseUrl, apiKey } = getConfig();
    const url = new URL(pathname, baseUrl);

    for (const [key, value] of Object.entries(params)) {
        url.searchParams.set(key, value);
    }

    // En-tête Authorization (schéma MediaBrowser) : la seule méthode non dépréciée. Le paramètre
    // api_key et X-Emby-Token sont refusés quand l'autorisation « legacy » est désactivée, et
    // retirés de Jellyfin 12. La clé admin ne passe ainsi plus dans les URL (ni dans les logs).
    const res = await fetchWithTimeout(url, {
        headers: { Authorization: `MediaBrowser Token="${apiKey}"` },
    }, JELLYFIN_TIMEOUT_MS);

    if (!res.ok) {
        throw new Error(`Requête Jellyfin échouée (${res.status}) sur ${pathname}`);
    }

    return res.json();
}

/**
 * Recherche des films/séries/épisodes correspondant au terme donné.
 * @param {string} searchTerm
 * @param {number} limit
 * @returns {Promise<Array<object>>}
 */
async function searchHints(searchTerm, limit = 10) {
    const data = await jellyfinGet('/Search/Hints', {
        searchTerm,
        limit,
        IncludeItemTypes: 'Movie,Series,Episode',
    });
    return data.SearchHints || [];
}

/**
 * Récupère les saisons d'une série.
 * @param {string} seriesId
 * @returns {Promise<Array<object>>}
 */
async function getSeasons(seriesId) {
    const data = await jellyfinGet(`/Shows/${encodeURIComponent(seriesId)}/Seasons`, {});
    return data.Items || [];
}

/**
 * Récupère les épisodes d'une saison précise (jamais toute la série d'un coup).
 * @param {string} seriesId
 * @param {string} seasonId
 * @returns {Promise<Array<object>>}
 */
async function getEpisodes(seriesId, seasonId) {
    const data = await jellyfinGet(`/Shows/${encodeURIComponent(seriesId)}/Episodes`, { seasonId });
    return data.Items || [];
}

/**
 * Indique si le token dédié aux liens partagés est configuré.
 * @returns {boolean}
 */
function isStreamTokenConfigured() {
    return Boolean(process.env.JELLYFIN_STREAM_TOKEN);
}

/**
 * Construit l'URL de streaming MP4 transcodé (H.264/AAC), compatible VRChat/AVPro.
 * Ce lien est partagé (collé dans VRChat, visible par toute l'instance) : il utilise
 * JELLYFIN_STREAM_TOKEN, le token d'un utilisateur Jellyfin dédié aux droits restreints.
 * Sans ce token, aucun lien n'est généré : la clé API admin ne doit jamais être partagée.
 * Le lecteur VRChat ne peut pas envoyer d'en-tête, d'où le paramètre ApiKey (la variante
 * non dépréciée de api_key).
 * @param {string} itemId
 * @returns {string}
 */
function buildStreamUrl(itemId) {
    const { baseUrl } = getConfig();
    const streamToken = process.env.JELLYFIN_STREAM_TOKEN;

    if (!streamToken) {
        throw new Error('JELLYFIN_STREAM_TOKEN non défini : lien non généré pour ne pas exposer la clé API admin.');
    }

    const url = new URL(`/Videos/${encodeURIComponent(itemId)}/stream.mp4`, baseUrl);

    url.searchParams.set('VideoCodec', 'h264');
    url.searchParams.set('AudioCodec', 'aac');
    url.searchParams.set('AudioBitrate', '192000');
    url.searchParams.set('MaxAudioChannels', '2');
    url.searchParams.set('VideoBitrate', '8000000');
    url.searchParams.set('MaxWidth', '1920');
    url.searchParams.set('MaxHeight', '1080');
    url.searchParams.set('ApiKey', streamToken);

    return url.toString();
}

module.exports = { searchHints, getSeasons, getEpisodes, buildStreamUrl, isStreamTokenConfigured };
