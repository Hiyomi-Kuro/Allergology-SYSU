#!/usr/bin/env node
/*
 * Rebuild the course files captured as base64 chunks by capture-in-page.js.
 * Chunks live in data/auth/chunk-<id>-<offset>.b64; manifests in
 * data/auth/file-<id>.json. Output goes to mirror/filestore/<id>/<name>.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const AUTH = path.join(ROOT, 'data', 'auth');
const MIRROR = path.join(ROOT, 'mirror');
const OUT = path.join(MIRROR, 'filestore');

if (!fs.existsSync(AUTH)) {
    console.error('no capture data in data/auth');
    process.exit(1);
}

const mapping = {};
let failures = 0;

for (const manifestName of fs.readdirSync(AUTH)) {
    if (!/^file-\d+\.json$/.test(manifestName)) continue;
    const info = JSON.parse(fs.readFileSync(path.join(AUTH, manifestName), 'utf8'));
    if (info.error) {
        console.warn(`skip ${info.id}: ${info.error}`);
        failures += 1;
        continue;
    }
    const prefix = `chunk-${info.id}-`;
    const chunks = fs.readdirSync(AUTH)
        .filter((name) => name.startsWith(prefix) && name.endsWith('.b64'))
        .sort((a, b) => Number(a.slice(prefix.length, -4)) - Number(b.slice(prefix.length, -4)));
    if (!chunks.length) {
        console.warn(`skip ${info.id}: no chunks`);
        failures += 1;
        continue;
    }
    const target = path.join(OUT, String(info.id), info.name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const fd = fs.openSync(target, 'w');
    let written = 0;
    try {
        for (const chunk of chunks) {
            const buffer = Buffer.from(fs.readFileSync(path.join(AUTH, chunk), 'utf8'), 'base64');
            fs.writeSync(fd, buffer);
            written += buffer.length;
        }
    } finally {
        fs.closeSync(fd);
    }
    const expected = Number(info.size) || 0;
    const verified = !expected || written === expected;
    if (!verified) failures += 1;
    console.log(`${verified ? 'OK  ' : 'BAD '} ${info.id} ${info.name}: ${written}${expected ? `/${expected}` : ''} bytes`);
    mapping[info.id] = {
        id: info.id,
        name: info.name,
        ext: info.ext,
        mime: info.mime,
        size: written,
        localPath: path.relative(MIRROR, target).split(path.sep).join('/')
    };
}

fs.writeFileSync(path.join(AUTH, 'files-map.json'), JSON.stringify(mapping, null, 2));
console.log(`wrote ${Object.keys(mapping).length} file(s) to mirror/filestore; failures=${failures}`);
process.exitCode = failures ? 1 : 0;
