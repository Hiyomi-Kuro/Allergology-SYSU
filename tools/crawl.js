#!/usr/bin/env node
/*
 * Crawl the public hoshealth front end and its anonymous JSON API.
 *
 * Output:
 *   mirror/  static files (same URL paths as the live site)
 *   data/    API snapshots consumed by the local server
 *
 * The crawler follows references from HTML, CSS and JavaScript recursively,
 * plus every image referenced by the captured API payloads.
 */
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');

const BASE = process.env.HOS_BASE || 'https://gmk.zssy.com.cn';
const SKIP_API = process.env.HOS_SKIP_API === '1' || process.argv.includes('--pages-only');
const ROOT = path.resolve(__dirname, '..');
const MIRROR = path.join(ROOT, 'mirror');
const DATA = path.join(ROOT, 'data');
const PAGES = path.join(MIRROR, 'pages');

const PAGE_ROUTES = {
    home: '/hoshealth',
    category: '/hoshealth/category?categoryCode=TEACHER_STYLE',
    search: '/hoshealth/search',
    smart: '/hoshealth/smart',
    bbs: '/hoshealth/bbs',
    my: '/hoshealth/my',
    care: '/hoshealth/care',
    content: '/hoshealth/content/254',
    teacher: '/hoshealth/teacher/254',
    workbench: '/hoshealth/workbench',
    about: '/hoshealth/about',
    loginFront: '/hoshealth/login',
    workbenchOnboard: '/hoshealth/workbench/onboard',
    myProfile: '/hoshealth/my/profile',
    myAvatar: '/hoshealth/my/avatar',
    myIdentity: '/hoshealth/my/identity',
    myFavorites: '/hoshealth/my/favorites',
    myCourseReviews: '/hoshealth/my/course-reviews',
    myDelegation: '/hoshealth/my/delegation',
    myCommentDelegation: '/hoshealth/my/comment-delegation',
    bbsMyPosts: '/hoshealth/bbs/my/posts',
    bbsMyReplies: '/hoshealth/bbs/my/replies',
    bbsMyLikes: '/hoshealth/bbs/my/likes',
    bbsMyFavorites: '/hoshealth/bbs/my/favorites',
    bbsPostCreate: '/hoshealth/bbs/post/create',
    smartCourse: '/hoshealth/smart/course/1',
    smartExam: '/hoshealth/smart/exam/1',
    smartHomework: '/hoshealth/smart/homework/1',
    login: '/login'
};

const seenAssets = new Set();
const assetQueue = [];
const failures = [];

function ensureDir(dir) {
    fs.mkdirSync(dir, { recursive: true });
}

function writeJson(file, value) {
    ensureDir(path.dirname(file));
    fs.writeFileSync(file, JSON.stringify(value, null, 2));
}

function normalizeRef(raw) {
    if (!raw) return null;
    let ref = String(raw).trim().replace(/&amp;/g, '&');
    if (!ref || ref.startsWith('#') || ref.startsWith('data:') || ref.startsWith('javascript:')) return null;
    if (ref.startsWith(BASE)) ref = ref.slice(BASE.length) || '/';
    if (ref.startsWith('https://res.wx.qq.com/')) return null; // mirrored explicitly below
    if (!ref.startsWith('/')) return null;
    if (ref.startsWith('//')) return null;
    ref = ref.split('#')[0];
    if (!ref) return null;
    return ref;
}

function localPathFor(ref) {
    const withoutQuery = ref.split('?')[0];
    let decoded;
    try {
        decoded = decodeURIComponent(withoutQuery);
    } catch (e) {
        decoded = withoutQuery;
    }
    return path.join(MIRROR, decoded.replace(/^\/+/, ''));
}

function enqueue(ref, type) {
    const normalized = normalizeRef(ref);
    if (!normalized) return;
    const clean = normalized.split('?')[0];
    if (seenAssets.has(clean)) return;
    if (clean.startsWith('/api/') || clean.startsWith('/captcha/')) return;
    if (/^\/(hoshealth|login)(\/|$)/.test(clean) && !/\.(css|js|png|jpe?g|gif|svg|webp|ico|woff2?|ttf|json)$/i.test(clean)) {
        return; // page routes are captured separately
    }
    seenAssets.add(clean);
    assetQueue.push({ ref: normalized, clean, type });
}

function extractRefs(text, kind) {
    const refs = [];
    if (!text) return refs;
    const attrRe = /(?:src|href)\s*=\s*["']([^"']+)["']/gi;
    let m;
    while ((m = attrRe.exec(text))) refs.push(m[1]);
    const urlRe = /url\(\s*(['"]?)([^)'"\s]+)\1\s*\)/gi;
    while ((m = urlRe.exec(text))) refs.push(m[2]);
    const importRe = /@import\s+(?:url\()?\s*['"]([^'"]+)['"]/gi;
    while ((m = importRe.exec(text))) refs.push(m[1]);
    if (kind === 'js') {
        const strRe = /['"`](\/(?:static|profile|hoshealth|ruoyi|css|js|img|ajax)\/[^'"`\s]+)['"`]/gi;
        while ((m = strRe.exec(text))) refs.push(m[1]);
    }
    return refs;
}

async function fetchText(url, options = {}) {
    const response = await fetch(url, {
        redirect: 'follow',
        headers: { 'User-Agent': 'hoshealth-local-mirror/1.0', ...(options.headers || {}) }
    });
    if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
    return response.text();
}

async function fetchJsonPath(apiPath, lang) {
    const headers = {};
    if (lang) headers['Accept-Language'] = lang;
    const url = BASE + apiPath;
    const response = await fetch(url, { headers: { 'User-Agent': 'hoshealth-local-mirror/1.0', ...headers } });
    if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
    return response.json();
}

async function downloadAsset(item) {
    const target = localPathFor(item.clean);
    if (fs.existsSync(target)) {
        const existing = await fsp.readFile(target, 'utf8').catch(() => '');
        if (existing) return existing;
    }
    ensureDir(path.dirname(target));
    const response = await fetch(BASE + encodeURI(item.ref), {
        headers: { 'User-Agent': 'hoshealth-local-mirror/1.0' }
    });
    if (!response.ok) throw new Error(`HTTP ${response.status} for ${item.ref}`);
    const buffer = Buffer.from(await response.arrayBuffer());
    await fsp.writeFile(target, buffer);
    return buffer;
}

async function drainAssets() {
    while (assetQueue.length) {
        const batch = assetQueue.splice(0, 8);
        await Promise.all(batch.map(async (item) => {
            try {
                const body = await downloadAsset(item);
                const ext = path.extname(item.clean).toLowerCase();
                if (ext === '.css') {
                    extractRefs(body.toString('utf8'), 'css').forEach((r) => enqueue(r, 'css'));
                } else if (ext === '.js') {
                    extractRefs(body.toString('utf8'), 'js').forEach((r) => enqueue(r, 'js'));
                }
            } catch (error) {
                failures.push({ ref: item.ref, error: String(error.message || error) });
            }
        }));
    }
}

async function crawlPages() {
    ensureDir(PAGES);
    for (const [name, route] of Object.entries(PAGE_ROUTES)) {
        try {
            const html = await fetchText(BASE + route);
            await fsp.writeFile(path.join(PAGES, `${name}.html`), html);
            extractRefs(html, 'html').forEach((ref) => enqueue(ref, 'html'));
            extractRefs(html, 'js').forEach((ref) => enqueue(ref, 'js'));
            console.log(`page ${name}: ${html.length} bytes`);
        } catch (error) {
            failures.push({ ref: route, error: String(error.message || error) });
        }
    }
}

async function crawlStaticAndPages() {
    await crawlPages();
    // Third-party WeChat SDK, served locally so the mirror needs no network.
    try {
        const sdk = await fetchText('https://res.wx.qq.com/open/js/jweixin-1.6.0.js');
        const target = path.join(MIRROR, 'static', 'vendor', 'jweixin-1.6.0.js');
        ensureDir(path.dirname(target));
        await fsp.writeFile(target, sdk);
    } catch (error) {
        failures.push({ ref: 'jweixin-1.6.0.js', error: String(error.message || error) });
    }
    await drainAssets();
}

async function crawlContents(lang) {
    const all = [];
    let pageNum = 1;
    const pageSize = 100;
    for (;;) {
        const payload = await fetchJsonPath(`/api/hoshealth/contents?pageNum=${pageNum}&pageSize=${pageSize}`, lang);
        const rows = (payload.data && payload.data.rows) || [];
        all.push(...rows);
        const total = Number((payload.data && payload.data.total) || 0);
        if (!rows.length || all.length >= total) break;
        pageNum += 1;
        if (pageNum > 50) break;
    }
    return all;
}

function imageRefsFromContent(content) {
    const refs = [];
    if (!content) return refs;
    ['coverImage', 'mindmapImage'].forEach((key) => {
        if (content[key]) refs.push(content[key]);
    });
    const html = String(content.contentDesc || '');
    const imgRe = /<img[^>]+src=["']([^"']+)["']/gi;
    let m;
    while ((m = imgRe.exec(html))) refs.push(m[1]);
    if (content.assetsJson) {
        try {
            const assets = typeof content.assetsJson === 'string' ? JSON.parse(content.assetsJson) : content.assetsJson;
            JSON.stringify(assets).replace(/"(\/(?:profile|hoshealth|static)\/[^"]+)"/g, (_, ref) => {
                refs.push(ref);
                return _;
            });
        } catch (e) { /* ignore malformed asset json */ }
    }
    return refs;
}

async function crawlApi() {
    ensureDir(DATA);
    const langs = ['zh-CN', 'en-US'];
    const categories = {};
    const contents = {};

    for (const lang of langs) {
        const cat = await fetchJsonPath('/api/hoshealth/categories', lang);
        categories[lang] = cat;
        writeJson(path.join(DATA, `categories.${lang}.json`), cat);

        const rows = await crawlContents(lang);
        contents[lang] = rows;
        writeJson(path.join(DATA, `contents.${lang}.json`), { msg: '操作成功', code: 0, data: { total: rows.length, rows } });
        console.log(`contents ${lang}: ${rows.length}`);

        for (const section of ['banners', 'home/sciences', 'home/videos/hot', 'home/cases/hot', 'home/lessons/hot']) {
            const payload = await fetchJsonPath(`/api/hoshealth/${section}`, lang);
            writeJson(path.join(DATA, `api`, `${section.replace(/\//g, '_')}.${lang}.json`), payload);
        }
    }

    const byId = new Map();
    for (const lang of langs) {
        for (const row of contents[lang]) {
            if (!byId.has(row.contentId)) byId.set(row.contentId, row);
        }
    }

    const detailDir = path.join(DATA, 'content');
    ensureDir(detailDir);
    let done = 0;
    for (const [id] of byId) {
        for (const lang of langs) {
            try {
                const detail = await fetchJsonPath(`/api/hoshealth/content/${id}`, lang);
                writeJson(path.join(detailDir, `${id}.${lang}.json`), detail);
                const data = detail.data || {};
                imageRefsFromContent(data).forEach((ref) => enqueue(ref, 'api'));
            } catch (error) {
                failures.push({ ref: `content ${id} ${lang}`, error: String(error.message || error) });
            }
        }
        try {
            const comments = await fetchJsonPath(`/api/hoshealth/content/${id}/comments?pageNum=1&pageSize=100`, 'zh-CN');
            writeJson(path.join(DATA, 'comments', `${id}.json`), comments);
        } catch (error) {
            failures.push({ ref: `comments ${id}`, error: String(error.message || error) });
        }
        done += 1;
        if (done % 10 === 0) console.log(`details ${done}/${byId.size}`);
    }

    // Images referenced from category covers and home sections.
    for (const lang of langs) {
        for (const category of (categories[lang].data || [])) {
            if (category.coverImage) enqueue(category.coverImage, 'api');
        }
    }
    for (const file of fs.readdirSync(path.join(DATA, 'api'))) {
        const payload = JSON.parse(fs.readFileSync(path.join(DATA, 'api', file), 'utf8'));
        JSON.stringify(payload).replace(/"(\/(?:profile|hoshealth|static)\/[^"]+)"/g, (_, ref) => {
            enqueue(ref, 'api');
            return _;
        });
    }
    for (const row of byId.values()) {
        imageRefsFromContent(row).forEach((ref) => enqueue(ref, 'api'));
    }

    await drainAssets();
    writeJson(path.join(DATA, 'crawl-summary.json'), {
        base: BASE,
        crawledAt: new Date().toISOString(),
        contentCount: byId.size,
        failures
    });
    if (failures.length) {
        console.log(`finished with ${failures.length} failure(s)`);
        failures.slice(0, 20).forEach((f) => console.log(` - ${f.ref}: ${f.error}`));
    } else {
        console.log('finished with no failures');
    }
}

crawlStaticAndPages()
    .then(() => (SKIP_API ? Promise.resolve() : crawlApi()))
    .catch((error) => {
        console.error(error);
        process.exitCode = 1;
    });
