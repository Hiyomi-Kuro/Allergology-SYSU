#!/usr/bin/env node
/*
 * Remove personal identifiers from previously captured authenticated data.
 * Run after capture or whenever the privacy rules in tools/privacy.js change.
 */
const fs = require('fs');
const path = require('path');
const privacy = require('./privacy');

const ROOT = path.resolve(__dirname, '..');
const AUTH = path.join(ROOT, 'data', 'auth');
const MIRROR = path.join(ROOT, 'mirror');

function readJson(file, fallback) {
    try {
        return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (error) {
        return fallback;
    }
}

function profileFromBundle(file) {
    const bundle = readJson(file, null);
    if (!bundle || !bundle.apis) return null;
    const entry = bundle.apis['/api/hoshealth/user/profile'];
    if (!entry || !entry.body) return null;
    try {
        const payload = JSON.parse(entry.body);
        return payload && payload.data ? payload.data : null;
    } catch (error) {
        return null;
    }
}

const baseFile = path.join(AUTH, 'auth-base.json');
const profile = profileFromBundle(baseFile);
const sensitive = privacy.collectSensitive(profile);

let changed = 0;
for (const file of fs.readdirSync(AUTH)) {
    if (!/^auth-.*\.json$/.test(file)) continue;
    const full = path.join(AUTH, file);
    const bundle = readJson(full, null);
    if (!bundle || !bundle.apis) continue;
    let touched = false;
    for (const entry of Object.values(bundle.apis)) {
        if (entry && typeof entry.body === 'string') {
            const next = privacy.sanitizeJsonText(entry.body, sensitive);
            if (next !== entry.body) {
                entry.body = next;
                touched = true;
            }
        }
    }
    if (bundle.ids) {
        bundle.ids = privacy.sanitize(bundle.ids, sensitive);
        touched = true;
    }
    if (touched) {
        fs.writeFileSync(full, JSON.stringify(bundle, null, 2));
        changed += 1;
        console.log(`sanitized ${file}`);
    }
}

// Drop avatar mappings that point at the captured person's picture and
// delete the mirrored image itself.
const assetMapFile = path.join(AUTH, 'external-assets.json');
const assetMap = readJson(assetMapFile, {});
let removedAssets = 0;
for (const [url, local] of Object.entries(assetMap)) {
    if (sensitive.has(url)) {
        const target = path.join(MIRROR, String(local).replace(/^\//, ''));
        try {
            if (fs.existsSync(target)) {
                fs.unlinkSync(target);
                removedAssets += 1;
            }
        } catch (error) {
            console.warn(`could not delete ${target}: ${error.message}`);
        }
        delete assetMap[url];
    }
}
fs.writeFileSync(assetMapFile, JSON.stringify(assetMap, null, 2));

// Scrub the runtime state as well.
const stateFile = path.join(ROOT, 'state', 'state.json');
if (fs.existsSync(stateFile)) {
    const state = readJson(stateFile, null);
    if (state && state.users) {
        state.users = privacy.sanitize(state.users, sensitive);
        fs.writeFileSync(stateFile, JSON.stringify(state, null, 2));
        console.log('sanitized state/state.json');
    }
}

console.log(`done: ${changed} bundle(s), ${removedAssets} avatar file(s) removed, ${sensitive.size} sensitive literal(s)`);
