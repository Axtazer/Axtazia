'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const { formatUptime } = require('../src/discord/profileWidget');

test('formatUptime', () => {
    assert.strictEqual(formatUptime(0), '0m');
    assert.strictEqual(formatUptime(59 * 60), '59m');
    assert.strictEqual(formatUptime(3 * 3600 + 5 * 60), '3h 5m');
    assert.strictEqual(formatUptime(93132), '1d 1h 52m');
    assert.strictEqual(formatUptime(-10), '0m');
});
