'use strict';

const { test, beforeEach } = require('node:test');
const assert = require('node:assert');
const { buildStreamUrl } = require('../src/jellyfin/client');

beforeEach(() => {
    process.env.JELLYFIN_BASE_URL = 'https://stream.exemple.com';
    process.env.JELLYFIN_API_KEY = 'cle-admin';
});

test('le lien partagé utilise le token dédié, jamais la clé admin', () => {
    process.env.JELLYFIN_STREAM_TOKEN = 'token-restreint';
    const url = new URL(buildStreamUrl('abc'));
    assert.strictEqual(url.pathname, '/Videos/abc/stream.mp4');
    assert.strictEqual(url.searchParams.get('ApiKey'), 'token-restreint');
    assert.ok(!url.toString().includes('cle-admin'));
});

test('sans token dédié, aucun lien n\'est généré', () => {
    delete process.env.JELLYFIN_STREAM_TOKEN;
    assert.throws(() => buildStreamUrl('abc'), /JELLYFIN_STREAM_TOKEN/);
});
