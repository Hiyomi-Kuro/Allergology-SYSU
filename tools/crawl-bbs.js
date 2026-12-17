#!/usr/bin/env node
/*
 * Capture the public forum content (posts + replies) and mirror every image
 * it references. Avatars hosted on WeChat CDNs are downloaded into
 * mirror/ext/... and the stored payloads point at the local copies.
 */
const fs = require('fs');
const path = require('path');

const BASE = process.env.HOS_BASE || 'https://gmk.zssy.com.cn';
const ROOT = path.resolve(__dirname, '..');
const MIRROR = path.join(ROOT, 'mirror');
const DATA = path.join(ROOT, 'data', 'bbs');

fs.mkdirSync(DATA, { recursive: true });

async function getJson(apiPath) {
    const response = await fetch(BASE + apiPath, { headers: { 'User-Agent': 'hoshealth-local-mirror/1.0' } });
    if (!response.ok) throw new Error(`HTTP ${response.status} for ${apiPath}`);
    return response.json();
}

const externalCache = new Map();

async function mirrorExternal(url) {
    if (!url || !/^https?:\/\//i.test(url)) return url;
    if (url.startsWith(BASE)) return url.slice(BASE.length) || '/';
    if (externalCache.has(url)) return externalCache.get(url);
    const parsed = new URL(url);
    let pathname = decodeURIComponent(parsed.pathname);
    const localUrl = `/ext/${parsed.hostname}${pathname}`;
    const target = path.join(MIRROR, localUrl.replace(/^\//, ''));
    fs.mkdirSync(path.dirname(target), { recursive: true });
    if (!fs.existsSync(target)) {
        const response = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
        if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
        fs.writeFileSync(target, Buffer.from(await response.arrayBuffer()));
    }
    externalCache.set(url, localUrl);
    return localUrl;
}

async function mirrorLocal(ref) {
    if (!ref || !ref.startsWith('/')) return ref;
    const target = path.join(MIRROR, ref.split('?')[0].replace(/^\//, ''));
    if (fs.existsSync(target)) return ref;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const response = await fetch(BASE + encodeURI(ref));
    if (!response.ok) throw new Error(`HTTP ${response.status} for ${ref}`);
    fs.writeFileSync(target, Buffer.from(await response.arrayBuffer()));
    return ref;
}

async function mirrorPostImages(post) {
    if (post.coverUrl) post.coverUrl = await mirrorLocal(post.coverUrl);
    if (Array.isArray(post.images)) {
        post.images = await Promise.all(post.images.map((image) => {
            const src = typeof image === 'string' ? image : (image && (image.url || image.src));
            return src ? mirrorLocal(src) : image;
        }));
    }
    if (post.userAvatar) post.userAvatar = await mirrorExternal(post.userAvatar);
    return post;
}

async function main() {
    const list = await getJson('/api/hoshealth/bbs/posts?tab=latest&pageNum=1&pageSize=100&reasonable=false');
    const posts = (list.rows || []).map((post) => Object.assign({}, post));
    for (const post of posts) await mirrorPostImages(post);

    const replies = {};
    for (const post of posts) {
        const detail = await getJson(`/api/hoshealth/bbs/posts/${post.postId}`);
        if (detail && detail.data) Object.assign(post, await mirrorPostImages(detail.data));
        const page = await getJson(`/api/hoshealth/bbs/posts/${post.postId}/replies?pageNum=1&pageSize=100`);
        const rows = (page && page.data) || [];
        for (const reply of rows) {
            if (reply.userAvatar) reply.userAvatar = await mirrorExternal(reply.userAvatar);
        }
        replies[String(post.postId)] = rows;
        console.log(`post ${post.postId}: ${rows.length} replies`);
    }

    fs.writeFileSync(path.join(DATA, 'posts.json'), JSON.stringify(posts, null, 2));
    fs.writeFileSync(path.join(DATA, 'replies.json'), JSON.stringify(replies, null, 2));
    fs.writeFileSync(path.join(DATA, 'summary.json'), JSON.stringify({
        crawledAt: new Date().toISOString(),
        postCount: posts.length,
        replyCount: Object.values(replies).reduce((sum, rows) => sum + rows.length, 0)
    }, null, 2));
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
