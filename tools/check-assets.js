#!/usr/bin/env node
// Verify that every local reference in mirrored HTML/CSS/JS resolves to a file.
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..', 'mirror');
const missing = new Map();

function collectRefs(text) {
    const refs = [];
    const patterns = [
        /(?:src|href)\s*=\s*["'](\/[^"']+)["']/g,
        /url\(\s*['"]?(\/[^)'"]+)/g,
        /['"`](\/(?:static|profile|hoshealth|ruoyi|css|js|img|ajax)\/[^'"`\s]+)['"`]/g
    ];
    for (const re of patterns) {
        let match;
        while ((match = re.exec(text))) refs.push(match[1]);
    }
    return refs;
}

function checkFile(file) {
    const ext = path.extname(file).toLowerCase();
    if (!['.html', '.css', '.js'].includes(ext)) return;
    const text = fs.readFileSync(file, 'utf8');
    for (let ref of collectRefs(text)) {
        ref = ref.replace(/&amp;/g, '&').split(/[?#]/)[0];
        if (!ref || ref.endsWith('.html')) continue;
        if (!/\.[a-z0-9]{2,5}$/i.test(ref) && ref !== '/captcha/captchaImage') continue;
        if (ref === '/captcha/captchaImage') continue; // served by server.js
        let decoded = ref;
        try { decoded = decodeURIComponent(ref); } catch (e) { /* keep raw */ }
        if (!fs.existsSync(path.join(root, decoded))) {
            if (!missing.has(ref)) missing.set(ref, []);
            missing.get(ref).push(path.relative(root, file));
        }
    }
}

function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else checkFile(full);
    }
}

walk(root);
for (const [ref, files] of missing) {
    console.log(`${ref}  <-  ${[...new Set(files)].slice(0, 3).join(', ')}`);
}
console.log(`missing total: ${missing.size}`);
process.exitCode = missing.size ? 1 : 0;
