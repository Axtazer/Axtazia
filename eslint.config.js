'use strict';

const js = require('@eslint/js');
const globals = require('globals');

module.exports = [
    js.configs.recommended,
    {
        files: ['**/*.js'],
        languageOptions: {
            ecmaVersion: 2024,
            sourceType: 'commonjs',
            globals: { ...globals.node },
        },
        rules: {
            // Les types importés pour la JSDoc (ChatInputCommandInteraction…) restent tolérés
            'no-unused-vars': ['error', { varsIgnorePattern: 'Interaction$', args: 'after-used', caughtErrors: 'none' }],
        },
    },
];
