#!/usr/bin/env node
/*
 * Download every local file referenced by the captured API payloads
 * (cover images, galleries, attachments, PDFs, ...) into mirror/.
 */
const fs = require('fs');
const path = require('path');

const BASE = process.env.HOS_BASE || 'https://gmk.zssy.com.cn';
const ROOT = path.resolve(__dirname, '..');
const MIRROR = path.join(ROOT, 'mirror');
const DATA = path.join(ROOT, 'data');

const refs = new Set();

function collect(value) {
    if (typeof value === 'string') {
        if (value.startsWith('/') && !value.startsWith('/api/')) {
            const clean = value.split(/[?#]/)[0];
            if (/\.[a-z0-9]{2,5}$/i.test(clean)) refs.add(clean);
        }
        return;
    }
    if (Array.isArray(value)) {
        value.forEach(collect);
        return;
    }
    if (value && typeof value === 'object') {
        Object.values(value).forEach(collect);
    }
}

function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            walk(full);
        } else if (entry.name.endsWith('.json')) {
            try {
                collect(JSON.parse(fs.readFileSync(full, 'utf8')));
            } catch (error) {
                console.warn(`skip ${full}: ${error.message}`);
            }
        }
    }
}

async function main() {
    walk(DATA);
    let downloaded = 0;
    let skipped = 0;
    const failures = [];
    for (const ref of refs) {
        const target = path.join(MIRROR, decodeURIComponent(ref).replace(/^\//, ''));
        if (fs.existsSync(target)) {
            skipped += 1;
            continue;
        }
        fs.mkdirSync(path.dirname(target), { recursive: true });
        try {
            const response = await fetch(BASE + encodeURI(ref), { headers: { 'User-Agent': 'hoshealth-local-mirror/1.0' } });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            fs.writeFileSync(target, Buffer.from(await response.arrayBuffer()));
            downloaded += 1;
            console.log(`downloaded ${ref}`);
        } catch (error) {
            failures.push({ ref, error: error.message });
        }
    }
    console.log(`refs=${refs.size} downloaded=${downloaded} already=${skipped} failed=${failures.length}`);
    failures.forEach((failure) => console.log(` - ${failure.ref}: ${failure.error}`));
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
