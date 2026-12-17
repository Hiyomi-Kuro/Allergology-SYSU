#!/usr/bin/env node
/*
 * Local reproduction of the hoshealth front end.
 *
 * Serves the mirrored static files and page snapshots unchanged, and replaces
 * the original Java API with a small JSON backend backed by the crawl output.
 * No third-party dependencies.
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { URL } = require('url');

const ROOT = __dirname;
const MIRROR = path.join(ROOT, 'mirror');
const DATA = path.join(ROOT, 'data');
const PAGES = path.join(MIRROR, 'pages');
const STATE_DIR = path.join(ROOT, 'state');
const STATE_FILE = path.join(STATE_DIR, 'state.json');
const HOST = process.env.HOST || '127.0.0.1';
const PORT = Number(process.env.PORT || 8090);

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
    '.pdf': 'application/pdf',
    '.mp4': 'video/mp4',
    '.mp3': 'audio/mpeg'
};

function readJson(file, fallback) {
    try {
        return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (error) {
        return fallback;
    }
}

function writeJson(file, value) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(value, null, 2));
}

// ---------------------------------------------------------------------------
// Captured site data
// ---------------------------------------------------------------------------

const categoriesByLang = {
    'zh-CN': (readJson(path.join(DATA, 'categories.zh-CN.json'), { data: [] }).data) || [],
    'en-US': (readJson(path.join(DATA, 'categories.en-US.json'), { data: [] }).data) || []
};

const contentsByLang = {
    'zh-CN': (readJson(path.join(DATA, 'contents.zh-CN.json'), { data: { rows: [] } }).data.rows) || [],
    'en-US': (readJson(path.join(DATA, 'contents.en-US.json'), { data: { rows: [] } }).data.rows) || []
};

const contentDetails = new Map();
for (const lang of ['zh-CN', 'en-US']) {
    const dir = path.join(DATA, 'content');
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir)) {
        if (!file.endsWith(`.${lang}.json`)) continue;
        const id = file.slice(0, file.length - `.${lang}.json`.length);
        const payload = readJson(path.join(dir, file), null);
        if (payload && payload.data) {
            if (!contentDetails.has(id)) contentDetails.set(id, {});
            contentDetails.get(id)[lang] = payload.data;
        }
    }
}

const baseComments = new Map();
{
    const dir = path.join(DATA, 'comments');
    if (fs.existsSync(dir)) {
        for (const file of fs.readdirSync(dir)) {
            const payload = readJson(path.join(dir, file), null);
            if (payload && Array.isArray(payload.data)) {
                baseComments.set(file.replace(/\.json$/, ''), payload.data);
            }
        }
    }
}

function homeSection(name, lang) {
    return readJson(path.join(DATA, 'api', `${name}.${lang}.json`), { msg: '操作成功', code: 0, data: [] });
}

// Authenticated API snapshots captured from the user's own browser session.
// Only successful JSON payloads are retained; headers and tokens are never stored.
function loadAuthCaptures() {
    const captures = new Map();
    const dir = path.join(DATA, 'auth');
    if (!fs.existsSync(dir)) return captures;
    for (const file of fs.readdirSync(dir)) {
        if (!file.startsWith('auth-') || !file.endsWith('.json')) continue;
        const bundle = readJson(path.join(dir, file), null);
        if (!bundle || !bundle.apis) continue;
        for (const [apiPath, entry] of Object.entries(bundle.apis)) {
            if (!entry || entry.error || !entry.body) continue;
            try {
                const payload = JSON.parse(entry.body);
                if (payload && payload.code === 0) captures.set(apiPath, payload);
            } catch (error) { /* not JSON */ }
        }
    }
    return captures;
}

const authCaptures = loadAuthCaptures();

const externalAssets = readJson(path.join(DATA, 'auth', 'external-assets.json'), {});
function rewriteExternal(value) {
    if (typeof value === 'string') return externalAssets[value] || value;
    if (Array.isArray(value)) return value.map(rewriteExternal);
    if (value && typeof value === 'object') {
        const out = {};
        for (const [key, item] of Object.entries(value)) out[key] = rewriteExternal(item);
        return out;
    }
    return value;
}
for (const [apiPath, payload] of authCaptures) {
    authCaptures.set(apiPath, rewriteExternal(payload));
}

function findAuthCapture(apiPath) {
    const normalize = (value) => String(value || '').split('?')[0].replace(/^\/api\/hoshealth/, '');
    const wanted = normalize(apiPath);
    for (const [capturedPath, payload] of authCaptures) {
        if (normalize(capturedPath) === wanted) return payload;
    }
    return null;
}

const offlineProfile = (() => {
    const captured = findAuthCapture('/api/hoshealth/user/profile');
    return captured && captured.data ? captured.data : null;
})();
const OFFLINE_USER_ID = String((offlineProfile && offlineProfile.userId) || '1');
const OFFLINE_TOKEN = 'local-offline';

// ---------------------------------------------------------------------------
// Small persistent state (local users, comments, likes, forum posts)
// ---------------------------------------------------------------------------

function nowText() {
    const d = new Date();
    const pad = (n) => (n < 10 ? `0${n}` : String(n));
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function defaultState() {
    return {
        users: {
            '1': {
                userId: 1,
                loginName: 'local_demo',
                nickname: '本地演示用户',
                realName: '本地演示用户',
                avatar: '/static/hoshealth/images/avatar3.png',
                identityType: 'TEACHER',
                identityAuditStatus: 'APPROVED',
                learnerRole: 'TEACHER',
                identityAuditPushMsg: null
            }
        },
        sessions: {},
        interactions: {},
        comments: {},
        commentOverrides: {},
        bbs: { posts: [], replies: [], votes: {}, favorites: {}, seq: { post: 1000, reply: 1000 } },
        qr: {}
    };
}

fs.mkdirSync(STATE_DIR, { recursive: true });
const state = Object.assign(defaultState(), readJson(STATE_FILE, {}));
state.users = state.users || {};
state.sessions = state.sessions || {};
state.interactions = state.interactions || {};
state.comments = state.comments || {};
state.commentOverrides = state.commentOverrides || {};
state.bbs = Object.assign(defaultState().bbs, state.bbs || {});
state.qr = state.qr || {};
if (offlineProfile) {
    state.users[OFFLINE_USER_ID] = Object.assign({}, state.users[OFFLINE_USER_ID] || {}, offlineProfile);
}

let saveTimer = null;
function saveState() {
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
        saveTimer = null;
        writeJson(STATE_FILE, state);
    }, 100);
}

function ensureUser(userId) {
    const key = String(userId);
    if (!state.users[key]) {
        state.users[key] = {
            userId: Number(userId),
            loginName: `local_${key}`,
            nickname: `本地用户${key}`,
            realName: `本地用户${key}`,
            avatar: '/static/hoshealth/images/avatar3.png',
            identityType: 'TEACHER',
            identityAuditStatus: 'APPROVED',
            learnerRole: 'TEACHER',
            identityAuditPushMsg: null
        };
        saveState();
    }
    return state.users[key];
}

function createSession(user) {
    const token = `local-${crypto.randomBytes(18).toString('hex')}`;
    state.sessions[token] = { userId: user.userId, createdAt: new Date().toISOString() };
    saveState();
    return token;
}

function currentUser(req) {
    const auth = String(req.headers.authorization || '');
    const token = auth.replace(/^Bearer\s+/i, '').trim();
    if (token === OFFLINE_TOKEN) {
        return state.users[OFFLINE_USER_ID] || offlineProfile;
    }
    if (token && state.sessions[token]) {
        return state.users[String(state.sessions[token].userId)] || null;
    }
    const headerId = req.headers['x-hos-user-id'] || req.headers['x-user-id'];
    if (headerId && state.users[String(headerId)]) {
        return state.users[String(headerId)];
    }
    return null;
}

function interactionKey(user, contentId) {
    return `${user ? user.userId : 'anon'}:${contentId}`;
}

function interactionFor(user, contentId) {
    if (!user) return { liked: false, favorited: false };
    return state.interactions[interactionKey(user, contentId)] || { liked: false, favorited: false };
}

function localCommentList(contentId) {
    return state.comments[String(contentId)] || [];
}

function countLocalComments(contentId) {
    let count = 0;
    const walk = (list) => {
        for (const item of list || []) {
            count += 1;
            walk(item.children);
        }
    };
    walk(localCommentList(contentId));
    return count;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function normalizeLocale(value) {
    return String(value || '').toLowerCase().startsWith('en') ? 'en-US' : 'zh-CN';
}

function requestLocale(req, url) {
    const queryLang = url.searchParams.get('lang');
    if (queryLang) return normalizeLocale(queryLang);
    const accept = String(req.headers['accept-language'] || '');
    if (/(^|[,;\s])en(-|[,;\s]|$)/i.test(accept)) return 'en-US';
    return 'zh-CN';
}

function ok(res, data, msg) {
    sendJson(res, 200, { msg: msg || '操作成功', code: 0, data });
}

function fail(res, msg, code) {
    sendJson(res, 200, { msg: msg || '操作失败', code: code == null ? 500 : code });
}

function sendJson(res, status, payload) {
    const body = Buffer.from(JSON.stringify(payload));
    res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': body.length,
        'Cache-Control': 'no-store'
    });
    res.end(body);
}

function readBody(req) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let size = 0;
        req.on('data', (chunk) => {
            size += chunk.length;
            if (size > 30 * 1024 * 1024) {
                reject(new Error('request body too large'));
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });
        req.on('end', () => resolve(Buffer.concat(chunks)));
        req.on('error', reject);
    });
}

async function readJsonBody(req) {
    const raw = await readBody(req);
    if (!raw.length) return {};
    try {
        return JSON.parse(raw.toString('utf8'));
    } catch (error) {
        return {};
    }
}

function parseMultipart(buffer, contentType) {
    const match = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(String(contentType || ''));
    if (!match) return [];
    const boundary = `--${(match[1] || match[2]).trim()}`;
    const parts = [];
    let start = buffer.indexOf(boundary);
    while (start >= 0) {
        start += boundary.length;
        if (buffer.slice(start, start + 2).toString() === '--') break;
        if (buffer.slice(start, start + 2).toString() === '\r\n') start += 2;
        const headerEnd = buffer.indexOf('\r\n\r\n', start);
        if (headerEnd < 0) break;
        const headers = buffer.slice(start, headerEnd).toString('utf8');
        const next = buffer.indexOf(boundary, headerEnd + 4);
        if (next < 0) break;
        let dataEnd = next;
        if (buffer[dataEnd - 2] === 13 && buffer[dataEnd - 1] === 10) dataEnd -= 2;
        const name = (/name="([^"]+)"/i.exec(headers) || [])[1];
        const filename = (/filename="([^"]*)"/i.exec(headers) || [])[1];
        const type = (/Content-Type:\s*([^\r\n]+)/i.exec(headers) || [])[1];
        parts.push({
            name,
            filename,
            contentType: type ? type.trim() : null,
            data: buffer.slice(headerEnd + 4, dataEnd)
        });
        start = next;
    }
    return parts;
}

function saveUpload(part) {
    const safeName = String(part.filename || 'upload.bin').replace(/[^\w.\-\u4e00-\u9fa5]+/g, '_');
    const relative = `/upload/${Date.now()}-${safeName}`;
    const target = path.join(MIRROR, relative.replace(/^\//, ''));
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, part.data);
    return relative;
}

function paginate(rows, pageNum, pageSize) {
    const total = rows.length;
    const size = Math.max(1, Number(pageSize) || 10);
    const requested = Math.max(1, Number(pageNum) || 1);
    if (!total) return { total, rows: [], pageNum: requested, pageSize: size };
    const lastPage = Math.ceil(total / size);
    const page = Math.min(requested, lastPage);
    const start = (page - 1) * size;
    return { total, rows: rows.slice(start, start + size), pageNum: page, pageSize: size };
}

const categoryIdToCode = new Map();
const codeToIds = new Map();
for (const lang of Object.keys(categoriesByLang)) {
    for (const category of categoriesByLang[lang]) {
        const id = String(category.categoryId);
        const code = String(category.categoryCode || '').toUpperCase();
        if (code) {
            categoryIdToCode.set(id, code);
            if (!codeToIds.has(code)) codeToIds.set(code, new Set());
            codeToIds.get(code).add(id);
        }
    }
}

function idsForCategory(categoryId) {
    const code = categoryIdToCode.get(String(categoryId));
    if (code && codeToIds.has(code)) return codeToIds.get(code);
    return new Set([String(categoryId)]);
}

function idsForCode(code) {
    return codeToIds.get(String(code || '').toUpperCase()) || new Set();
}

function findCategoryById(id) {
    for (const lang of Object.keys(categoriesByLang)) {
        const found = categoriesByLang[lang].find((c) => String(c.categoryId) === String(id));
        if (found) return found;
    }
    return null;
}

function findCategoryByCode(code, lang) {
    const upper = String(code || '').toUpperCase();
    return (categoriesByLang[lang] || []).find((c) => String(c.categoryCode || '').toUpperCase() === upper) || null;
}

function plainText(html) {
    return String(html || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ').trim();
}

function matchesKeyword(item, keyword) {
    const needle = String(keyword || '').trim().toLowerCase();
    if (!needle) return true;
    const haystack = `${item.title || ''} ${plainText(item.contentDesc)} ${item.author || ''} ${item.authorUnit || ''}`.toLowerCase();
    return haystack.includes(needle);
}

function queryContents(params, locale) {
    let rows = (contentsByLang[locale] || []).slice();
    const businessType = params.get('businessType');
    if (businessType) {
        rows = rows.filter((row) => String(row.businessType || '').toUpperCase() === String(businessType).toUpperCase());
    }
    const categoryId = params.get('categoryId');
    if (categoryId) {
        const ids = idsForCategory(categoryId);
        rows = rows.filter((row) => ids.has(String(row.categoryId)));
    }
    const excludeCode = params.get('excludeChannelCode');
    if (excludeCode) {
        const ids = idsForCode(excludeCode);
        rows = rows.filter((row) => !ids.has(String(row.categoryId)));
    }
    const keyword = params.get('keyword');
    if (keyword) {
        rows = rows.filter((row) => matchesKeyword(row, keyword));
    }
    return rows;
}

function decorateContent(item, user) {
    const copy = Object.assign({}, item);
    const stateForUser = interactionFor(user, item.contentId);
    if (stateForUser.liked) copy.likeCount = Number(copy.likeCount || 0) + 1;
    if (stateForUser.favorited) copy.favoriteCount = Number(copy.favoriteCount || 0) + 1;
    copy.commentCount = Number(copy.commentCount || 0) + countLocalComments(item.contentId);
    return copy;
}

function contentDetail(contentId, locale, user) {
    const entry = contentDetails.get(String(contentId));
    const base = (entry && (entry[locale] || entry['zh-CN'] || entry['en-US']))
        || (contentsByLang[locale] || []).find((row) => String(row.contentId) === String(contentId))
        || (contentsByLang['zh-CN'] || []).find((row) => String(row.contentId) === String(contentId));
    if (!base) return null;
    return decorateContent(base, user);
}

function resolveCourseFile(contentId) {
    const map = readJson(path.join(DATA, 'auth', 'files-map.json'), {});
    const entry = map[String(contentId)];
    if (entry && entry.localPath) return entry;
    const dir = path.join(MIRROR, 'filestore', String(contentId));
    if (!fs.existsSync(dir)) return null;
    const file = fs.readdirSync(dir).find((name) => /\.(mp4|pdf|pptx?|docx?|xlsx?)$/i.test(name));
    if (!file) return null;
    const full = path.join(dir, file);
    return {
        id: Number(contentId),
        name: file,
        localPath: path.relative(MIRROR, full).split(path.sep).join('/'),
        mime: MIME[path.extname(file).toLowerCase()] || 'application/octet-stream'
    };
}

// ---------------------------------------------------------------------------
// Comments
// ---------------------------------------------------------------------------

function decorateComment(comment, user, depth) {
    const copy = Object.assign({}, comment);
    copy.children = (comment.children || []).map((child) => decorateComment(child, user, (depth || 0) + 1));
    copy.liked = false;
    if (user) {
        copy.canDelete = String(comment.userId) === String(user.userId);
        copy.canPin = user.identityType === 'TEACHER' && !copy.canPin ? true : !!copy.canPin;
        copy.canHide = user.identityType === 'TEACHER' ? true : !!copy.canHide;
    }
    return copy;
}

function allComments(contentId, user) {
    const base = (baseComments.get(String(contentId)) || []).map((item) => decorateComment(item, user));
    const local = localCommentList(contentId).map((item) => decorateComment(item, user));
    return base.concat(local);
}

function findComment(list, commentId) {
    for (const item of list) {
        if (String(item.commentId) === String(commentId)) return item;
        const found = findComment(item.children || [], commentId);
        if (found) return found;
    }
    return null;
}

function nextCommentId() {
    let max = 1000;
    const walk = (list) => {
        for (const item of list || []) {
            max = Math.max(max, Number(item.commentId) || 0);
            walk(item.children);
        }
    };
    for (const list of baseComments.values()) walk(list);
    Object.values(state.comments).forEach(walk);
    return max + 1;
}

// ---------------------------------------------------------------------------
// Forum data
// ---------------------------------------------------------------------------

const bbsSeedPosts = readJson(path.join(DATA, 'bbs', 'posts.json'), []);
const bbsSeedReplies = readJson(path.join(DATA, 'bbs', 'replies.json'), {});

function bbsAllPosts() {
    return bbsSeedPosts.concat(state.bbs.posts || []);
}

function bbsReplies(postId) {
    const seed = bbsSeedReplies[String(postId)] || [];
    const local = (state.bbs.replies || []).filter((reply) => String(reply.postId) === String(postId));
    return seed.concat(local);
}

function bbsVoteKey(kind, id, user) {
    return `${kind}:${id}:${user ? user.userId : 'anon'}`;
}

function decoratePost(post, user) {
    const copy = Object.assign({}, post);
    const vote = user ? state.bbs.votes[bbsVoteKey('post', post.postId, user)] : null;
    copy.myVote = vote || null;
    copy.favorited = user ? !!state.bbs.favorites[bbsVoteKey('post', post.postId, user)] : false;
    copy.likeCount = Number(copy.likeCount || 0) + (vote === 'LIKE' ? 1 : 0);
    copy.favoriteCount = Number(copy.favoriteCount || 0) + (copy.favorited ? 1 : 0);
    copy.canEdit = user && String(post.userId) === String(user.userId);
    copy.canReply = !!user;
    return copy;
}

// ---------------------------------------------------------------------------
// API routing
// ---------------------------------------------------------------------------

async function handleApi(req, res, url) {
    const p = url.pathname.replace(/^\/api\/hoshealth/, '') || '/';
    const locale = requestLocale(req, url);
    const user = currentUser(req);
    const method = req.method.toUpperCase();

    const fileMatch = p.match(/^\/smart\/student\/files\/(\d+)\/content$/);
    if (fileMatch && method === 'GET') {
        const entry = resolveCourseFile(fileMatch[1]);
        if (!entry || !entry.localPath) return fail(res, '文件尚未本地化', 404);
        if (sendStatic(req, res, `/${entry.localPath}`)) return;
        return fail(res, '文件不存在', 404);
    }

    const coverMatch = p.match(/^\/smart\/courses\/(\d+)\/cover$/);
    if (coverMatch && method === 'GET') {
        const prefix = `course-cover-${coverMatch[1]}.`;
        const dirs = [path.join(MIRROR, 'hoshealth', 'images'), path.join(DATA, 'auth')];
        let file = null;
        let dir = null;
        for (const candidate of dirs) {
            if (!fs.existsSync(candidate)) continue;
            const found = fs.readdirSync(candidate).find((name) => name.startsWith(prefix));
            if (found) {
                file = found;
                dir = candidate;
                break;
            }
        }
        if (!file) return fail(res, '封面尚未本地化', 404);
        return serveFileRange(req, res, path.join(dir, file), MIME[path.extname(file).toLowerCase()] || 'application/octet-stream');
    }

    // Replay the authenticated snapshots for the smart classroom, the user
    // profile and forum capability so the local site needs no login.
    if (method === 'GET' && (p.startsWith('/smart') || p === '/user/profile' || p === '/bbs/me/capability')) {
        const captured = findAuthCapture(p);
        if (captured) {
            if (p === '/smart/calendar' && Array.isArray(captured.data)) {
                const from = url.searchParams.get('from');
                const to = url.searchParams.get('to');
                const rows = captured.data.filter((event) => {
                    const day = String(event && event.date || '').slice(0, 10);
                    return (!from || day >= from) && (!to || day <= to);
                });
                return ok(res, rows);
            }
            return sendJson(res, 200, captured);
        }
    }

    // ---- categories -------------------------------------------------------
    if (p === '/categories' && method === 'GET') {
        let list = categoriesByLang[locale] || categoriesByLang['zh-CN'];
        const businessType = url.searchParams.get('businessType');
        if (businessType) {
            list = list.filter((category) => String(category.businessType || '').toUpperCase() === businessType.toUpperCase());
        }
        return ok(res, list);
    }
    let match = p.match(/^\/categories\/code\/([^/]+)$/);
    if (match && method === 'GET') {
        const category = findCategoryByCode(decodeURIComponent(match[1]), locale);
        if (!category) return fail(res, `分类不存在: ${decodeURIComponent(match[1])}`);
        return ok(res, category);
    }
    match = p.match(/^\/categories\/([^/]+)$/);
    if (match && method === 'GET') {
        const category = findCategoryById(decodeURIComponent(match[1]));
        if (!category) return fail(res, '分类不存在');
        return ok(res, category);
    }

    // ---- contents / search ------------------------------------------------
    if ((p === '/contents' || p === '/search') && method === 'GET') {
        const rows = queryContents(url.searchParams, locale).map((row) => decorateContent(row, user));
        const page = paginate(rows, url.searchParams.get('pageNum'), url.searchParams.get('pageSize'));
        return sendJson(res, 200, {
            msg: '操作成功',
            code: 0,
            data: { total: page.total, rows: page.rows, code: 0, msg: null }
        });
    }

    // ---- content detail and interactions -----------------------------------
    match = p.match(/^\/content\/(\d+)$/);
    if (match && method === 'GET') {
        const detail = contentDetail(match[1], locale, user);
        if (!detail) return fail(res, '内容不存在或未发布');
        return ok(res, detail);
    }
    match = p.match(/^\/content\/(\d+)\/interaction\/status$/);
    if (match && method === 'GET') {
        return ok(res, interactionFor(user, match[1]));
    }
    match = p.match(/^\/content\/(\d+)\/(like|favorite)$/);
    if (match && (method === 'POST' || method === 'DELETE')) {
        if (!user) return fail(res, '请先登录');
        const key = interactionKey(user, match[1]);
        const entry = state.interactions[key] || { liked: false, favorited: false };
        const field = match[2] === 'like' ? 'liked' : 'favorited';
        entry[field] = method === 'POST';
        state.interactions[key] = entry;
        saveState();
        return ok(res, entry);
    }
    match = p.match(/^\/content\/(\d+)\/(download|play)$/);
    if (match && method === 'POST') {
        return ok(res, true);
    }
    match = p.match(/^\/content\/(\d+)\/comments$/);
    if (match && method === 'GET') {
        return ok(res, allComments(match[1], user));
    }
    match = p.match(/^\/content\/(\d+)\/comment$/);
    if (match && method === 'POST') {
        if (!user) return fail(res, '请先登录');
        const body = await readJsonBody(req);
        const contentId = match[1];
        const text = String(body.content || '').trim();
        if (!text) return fail(res, '评论内容不能为空');
        const comment = {
            createBy: null,
            createTime: nowText(),
            updateBy: null,
            updateTime: null,
            remark: null,
            commentId: nextCommentId(),
            resourceType: 'CONTENT',
            resourceId: Number(contentId),
            userId: user.userId,
            parentId: Number(body.parentId || 0),
            commentText: text,
            status: '0',
            hiddenByHosUserId: null,
            delFlag: '0',
            userNickname: user.nickname,
            userAvatar: user.avatar,
            userOpenid: null,
            contentTitle: null,
            children: [],
            canDelete: true,
            canHide: user.identityType === 'TEACHER',
            canUnhide: false,
            hasChildComments: false,
            canCascadeHideChildren: false,
            canCascadeUnhideChildren: false,
            authorComment: false,
            likeCount: 0,
            pinned: '0',
            pinTime: null,
            liked: false,
            canPin: user.identityType === 'TEACHER'
        };
        if (!state.comments[contentId]) state.comments[contentId] = [];
        const parent = body.parentId ? findComment(state.comments[contentId], body.parentId) : null;
        if (parent) {
            parent.children = parent.children || [];
            parent.children.push(comment);
            parent.hasChildComments = true;
        } else {
            state.comments[contentId].push(comment);
        }
        saveState();
        return ok(res, comment);
    }
    match = p.match(/^\/content\/(\d+)\/comment\/(\d+)(?:\/(like|pin|unpin|hide|unhide))?$/);
    if (match) {
        const [, contentId, commentId, action] = match;
        if (!user && action) return fail(res, '请先登录');
        const target = findComment(localCommentList(contentId), commentId);
        if (target && action) {
            if (action === 'like') target.likeCount = Number(target.likeCount || 0) + (method === 'DELETE' ? -1 : 1);
            if (action === 'pin') target.pinned = '1';
            if (action === 'unpin') target.pinned = '0';
            if (action === 'hide') target.status = '1';
            if (action === 'unhide') target.status = '0';
            saveState();
        }
        if (target && !action && method === 'DELETE') {
            state.comments[contentId] = localCommentList(contentId).filter((c) => String(c.commentId) !== String(commentId));
            saveState();
        }
        return ok(res, true);
    }

    // ---- home floors and banners ------------------------------------------
    if (p === '/banners' && method === 'GET') return sendJson(res, 200, homeSection('banners', locale));
    const homeNames = {
        '/home/sciences': 'home_sciences',
        '/home/videos/hot': 'home_videos_hot',
        '/home/cases/hot': 'home_cases_hot',
        '/home/lessons/hot': 'home_lessons_hot'
    };
    if (homeNames[p] && method === 'GET') return sendJson(res, 200, homeSection(homeNames[p], locale));

    // ---- auth -------------------------------------------------------------
    if (p === '/wechat/jssdk-config' && method === 'GET') {
        return ok(res, {
            appId: 'wx42fd0eacd22dc537',
            timestamp: Math.floor(Date.now() / 1000),
            nonceStr: 'local-reproduction',
            signature: 'local-reproduction',
            jsApiList: []
        });
    }
    if (p === '/auth/wechat/url' && method === 'GET') {
        return sendJson(res, 200, { msg: '操作成功', code: 0, mockLoginEnabled: true, authorizeUrl: null });
    }
    if (p === '/auth/wechat/mock-login' && method === 'POST') {
        const body = await readJsonBody(req);
        const userId = Number(body.userId);
        if (!Number.isFinite(userId) || userId < 1 || Math.floor(userId) !== userId) {
            return fail(res, '请输入有效的用户ID');
        }
        const mockUser = ensureUser(userId);
        const token = createSession(mockUser);
        return ok(res, { token, userId: mockUser.userId }, '登录成功');
    }
    if (p === '/auth/wechat/qr/create' && method === 'POST') {
        const ticket = crypto.randomBytes(12).toString('hex');
        state.qr[ticket] = { status: 'PENDING', createdAt: Date.now(), token: null, userId: null };
        saveState();
        return ok(res, { ticket, scanUrl: `/mock-wechat/scan?ticket=${ticket}`, expireSeconds: 120 });
    }
    if (p === '/auth/wechat/qr/status' && method === 'GET') {
        const ticket = url.searchParams.get('ticket') || '';
        const entry = state.qr[ticket];
        if (!entry) return ok(res, { status: 'EXPIRED' });
        const payload = { status: entry.status };
        if (entry.status === 'CONFIRMED' && entry.token) payload.token = entry.token;
        if (entry.status === 'CONFIRMED' && entry.userId) payload.userId = entry.userId;
        return ok(res, payload);
    }
    if (p === '/auth/logout' && method === 'POST') {
        const auth = String(req.headers.authorization || '');
        const token = auth.replace(/^Bearer\s+/i, '').trim();
        if (token && state.sessions[token]) {
            delete state.sessions[token];
            saveState();
        }
        return ok(res, true);
    }
    if (p === '/user/profile' && method === 'GET') {
        if (!user) return fail(res, '请先登录');
        return ok(res, user);
    }
    if (p === '/user/profile-submit' && method === 'POST') {
        if (!user) return fail(res, '请先登录');
        const body = await readJsonBody(req);
        for (const field of ['nickname', 'phone', 'realName', 'school', 'college', 'grade', 'major', 'studentNo', 'teacherNo', 'identityType']) {
            if (Object.prototype.hasOwnProperty.call(body, field)) user[field] = body[field];
        }
        saveState();
        return ok(res, user);
    }
    if (p === '/user/avatar/upload' && method === 'POST') {
        if (!user) return fail(res, '请先登录');
        const raw = await readBody(req);
        const parts = parseMultipart(raw, req.headers['content-type']);
        const filePart = parts.find((part) => part.filename) || parts[0];
        if (!filePart || !filePart.data.length) return fail(res, '未收到图片文件');
        const url = saveUpload(filePart);
        user.avatar = url;
        saveState();
        return ok(res, { url });
    }
    if (p === '/user/identity-audit-logs' && method === 'GET') {
        if (!user) return fail(res, '请先登录');
        return ok(res, []);
    }
    if (/^\/user\/(comment-)?delegations(\/.*)?$/.test(p)) {
        if (!user) return fail(res, '请先登录');
        if (method === 'GET') return ok(res, []);
        return ok(res, true);
    }
    if (p === '/user/identity-audit-push/ack' && method === 'POST') return ok(res, true);
    if (p === '/user/sso/ticket' && method === 'GET') return ok(res, { ticket: 'local-ticket' });
    if (p === '/my/favorites' && method === 'GET') {
        if (!user) return fail(res, '请先登录');
        const rows = [];
        for (const [key, entry] of Object.entries(state.interactions)) {
            if (!entry.favorited) continue;
            const [uid, contentId] = key.split(':');
            if (String(uid) !== String(user.userId)) continue;
            const detail = contentDetail(contentId, locale, user);
            if (detail) rows.push(detail);
        }
        return sendJson(res, 200, { msg: '操作成功', code: 0, total: rows.length, rows, data: { total: rows.length, rows } });
    }
    if (p === '/my/comments' && method === 'GET') {
        if (!user) return fail(res, '请先登录');
        const rows = [];
        for (const [contentId, list] of Object.entries(state.comments)) {
            const walk = (items) => {
                for (const item of items || []) {
                    if (String(item.userId) === String(user.userId)) {
                        const detail = contentDetail(contentId, locale, null);
                        rows.push({
                            commentId: item.commentId,
                            resourceId: Number(contentId),
                            contentTitle: detail ? detail.title : '',
                            commentText: item.commentText,
                            createTime: item.createTime
                        });
                    }
                    walk(item.children);
                }
            };
            walk(list);
        }
        return sendJson(res, 200, { msg: '操作成功', code: 0, total: rows.length, rows, data: { total: rows.length, rows } });
    }
    if (p === '/learner/course-evaluations' && method === 'GET') return ok(res, []);

    // ---- AI chat ----------------------------------------------------------
    if (p === '/ai/status' && method === 'GET') return ok(res, { enabled: false });
    if (p === '/ai/chat' && method === 'POST') {
        return ok(res, { answer: '这是本地复现环境，AI 助手未接入真实模型。' });
    }

    // ---- learner ----------------------------------------------------------
    if (p.startsWith('/learner/')) {
        if (p.endsWith('/watch-progress') && method === 'POST') return ok(res, true);
        if (p.endsWith('/eval-prompt') && method === 'GET') return ok(res, null);
        if (/\/evaluation$/.test(p) && method === 'GET') return ok(res, null);
        return ok(res, null);
    }

    // ---- teacher profile --------------------------------------------------
    if (p === '/teacher-profile/by-user' && method === 'GET') {
        const userId = url.searchParams.get('userId');
        const teacher = (contentsByLang['zh-CN'] || []).find((row) => String(row.publisherHosUserId) === String(userId));
        return ok(res, teacher ? { contentId: teacher.contentId, title: teacher.title, coverImage: teacher.coverImage, extendData: teacher.extendData } : null);
    }

    // ---- forum ------------------------------------------------------------
    if (p.startsWith('/bbs')) return handleBbs(req, res, url, p, user);

    // ---- smart classroom --------------------------------------------------
    if (p.startsWith('/smart')) return handleSmart(req, res, url, p, user);

    return sendJson(res, 404, { msg: `未知接口: ${p}`, code: 404 });
}

async function handleBbs(req, res, url, p, user) {
    const method = req.method.toUpperCase();

    if (p === '/bbs/me/capability' && method === 'GET') {
        return ok(res, {
            identityType: user ? user.identityType : null,
            loggedIn: !!user,
            canPost: !!user
        });
    }
    if (p === '/bbs/posts' && method === 'GET') {
        let rows = bbsAllPosts().map((post) => decoratePost(post, user));
        rows.sort((a, b) => String(b.createTime || '').localeCompare(String(a.createTime || '')));
        const tab = url.searchParams.get('tab');
        if (tab === 'essence') rows = rows.filter((post) => post.isEssence === '1');
        const keyword = url.searchParams.get('keyword');
        if (keyword) {
            rows = rows.filter((post) => `${post.title || ''} ${post.content || ''}`.toLowerCase().includes(String(keyword).toLowerCase()));
        }
        const page = paginate(rows, url.searchParams.get('pageNum'), url.searchParams.get('pageSize'));
        return sendJson(res, 200, { msg: '操作成功', code: 0, total: page.total, rows: page.rows });
    }
    if (p === '/bbs/posts' && method === 'POST') {
        if (!user) return fail(res, '请先登录');
        const body = await readJsonBody(req);
        state.bbs.seq.post += 1;
        const post = {
            postId: state.bbs.seq.post,
            userId: user.userId,
            title: String(body.title || '未命名帖子'),
            content: String(body.content || ''),
            replyScope: body.replyScope || 'ALL',
            isEssence: '0',
            isTop: '0',
            isClosed: '0',
            status: '0',
            viewCount: 0,
            likeCount: 0,
            dislikeCount: 0,
            replyCount: 0,
            favoriteCount: 0,
            createTime: nowText(),
            lastReplyTime: nowText(),
            delFlag: '0',
            userNickname: user.nickname,
            userRealName: user.realName,
            userSchool: '',
            userCollege: '',
            userAvatar: user.avatar,
            userIdentityType: user.identityType,
            coverUrl: body.coverUrl || '',
            images: body.images || []
        };
        state.bbs.posts.push(post);
        saveState();
        return ok(res, decoratePost(post, user));
    }
    let match = p.match(/^\/bbs\/posts\/(\d+)$/);
    if (match && method === 'GET') {
        const post = bbsAllPosts().find((item) => String(item.postId) === match[1]);
        if (!post) return fail(res, '帖子不存在');
        return ok(res, decoratePost(post, user));
    }
    if (match && method === 'DELETE') {
        if (!user) return fail(res, '请先登录');
        state.bbs.posts = state.bbs.posts.filter((post) => String(post.postId) !== match[1] || String(post.userId) !== String(user.userId));
        saveState();
        return ok(res, true);
    }
    if (match && method === 'PUT') {
        if (!user) return fail(res, '请先登录');
        const body = await readJsonBody(req);
        const post = state.bbs.posts.find((item) => String(item.postId) === match[1] && String(item.userId) === String(user.userId));
        if (!post) return fail(res, '帖子不存在或无权编辑');
        if (body.title != null) post.title = String(body.title);
        if (body.content != null) post.content = String(body.content);
        if (body.replyScope != null) post.replyScope = body.replyScope;
        saveState();
        return ok(res, decoratePost(post, user));
    }
    match = p.match(/^\/bbs\/posts\/(\d+)\/replies$/);
    if (match && method === 'GET') {
        return ok(res, bbsReplies(match[1]));
    }
    if (match && method === 'POST') {
        if (!user) return fail(res, '请先登录');
        const body = await readJsonBody(req);
        state.bbs.seq.reply += 1;
        const reply = {
            replyId: state.bbs.seq.reply,
            postId: Number(match[1]),
            userId: user.userId,
            parentId: Number(body.parentId || 0),
            replyToUserId: null,
            floorNo: bbsReplies(match[1]).length + 1,
            content: String(body.content || ''),
            likeCount: 0,
            dislikeCount: 0,
            status: '0',
            delFlag: '0',
            createTime: nowText(),
            updateTime: nowText(),
            userNickname: user.nickname,
            userRealName: user.realName,
            userSchool: '',
            userCollege: '',
            userAvatar: user.avatar
        };
        state.bbs.replies.push(reply);
        saveState();
        return ok(res, reply);
    }
    match = p.match(/^\/bbs\/posts\/(\d+)\/(vote|favorite|close)$/);
    if (match) {
        if (!user) return fail(res, '请先登录');
        const [, postId, action] = match;
        if (action === 'vote') {
            const key = bbsVoteKey('post', postId, user);
            state.bbs.votes[key] = state.bbs.votes[key] === 'LIKE' ? null : 'LIKE';
            saveState();
            const post = bbsAllPosts().find((item) => String(item.postId) === String(postId));
            const likeCount = Number((post && post.likeCount) || 0) + (state.bbs.votes[key] === 'LIKE' ? 1 : 0);
            return ok(res, { myVote: state.bbs.votes[key], likeCount });
        }
        if (action === 'favorite') {
            const key = bbsVoteKey('post', postId, user);
            if (method === 'DELETE') delete state.bbs.favorites[key];
            else state.bbs.favorites[key] = true;
            saveState();
            return ok(res, { favorited: !!state.bbs.favorites[key] });
        }
        return ok(res, true);
    }
    match = p.match(/^\/bbs\/replies\/(\d+)(\/vote)?$/);
    if (match) {
        if (method !== 'GET' && !user) return fail(res, '请先登录');
        if (match[2] === '/vote') return ok(res, { myVote: 'LIKE' });
        if (method === 'DELETE') {
            state.bbs.replies = state.bbs.replies.filter((reply) => String(reply.replyId) !== match[1]);
            saveState();
        }
        return ok(res, true);
    }
    if (p === '/bbs/upload/image' && method === 'POST') {
        if (!user) return fail(res, '请先登录');
        const raw = await readBody(req);
        const parts = parseMultipart(raw, req.headers['content-type']);
        const filePart = parts.find((part) => part.filename) || parts[0];
        if (!filePart || !filePart.data.length) return fail(res, '未收到图片文件');
        return ok(res, { url: saveUpload(filePart) });
    }
    match = p.match(/^\/bbs\/(?:me|my)\/(posts|replies|likes|favorites)$/);
    if (match && method === 'GET') {
        const kind = match[1];
        let rows = [];
        if (user) {
            if (kind === 'posts') {
                rows = state.bbs.posts.filter((post) => String(post.userId) === String(user.userId)).map((post) => decoratePost(post, user));
            } else if (kind === 'replies') {
                rows = state.bbs.replies.filter((reply) => String(reply.userId) === String(user.userId));
            } else {
                rows = bbsAllPosts().filter((post) => {
                    const key = bbsVoteKey('post', post.postId, user);
                    return kind === 'likes'
                        ? state.bbs.votes[key] === 'LIKE'
                        : !!state.bbs.favorites[key];
                }).map((post) => decoratePost(post, user));
            }
        }
        return sendJson(res, 200, { msg: '操作成功', code: 0, total: rows.length, rows });
    }
    return sendJson(res, 404, { msg: `未知论坛接口: ${p}`, code: 404 });
}

async function handleSmart(req, res, url, p, user) {
    const method = req.method.toUpperCase();
    if (!user) return fail(res, '请先登录');

    if (p === '/smart/bootstrap' && method === 'GET') {
        return ok(res, {
            role: user.identityType === 'TEACHER' ? 'TEACHER' : 'STUDENT',
            displayName: user.realName || user.nickname,
            teacherNo: '',
            badges: {},
            modules: []
        });
    }
    const emptyCollections = {
        '/smart/courses': { courses: [], terms: [] },
        '/smart/todos': [],
        '/smart/calendar': [],
        '/smart/insights/overview': { rangeDays: 14, aggregate: {}, trends: [], homeworkBoard: {}, examBoard: {} },
        '/smart/insights/warns': [],
        '/smart/messages/overview': { unreadNotices: 0, unreadRooms: 0 },
        '/smart/messages/rooms': [],
        '/smart/messages/notices': []
    };
    if (emptyCollections[p] && method === 'GET') {
        return ok(res, emptyCollections[p]);
    }
    if (method === 'GET') {
        return ok(res, { rows: [], total: 0, list: [], items: [] });
    }
    return ok(res, true);
}

// ---------------------------------------------------------------------------
// Pages
// ---------------------------------------------------------------------------

function pageFile(name) {
    const file = path.join(PAGES, `${name}.html`);
    return fs.existsSync(file) ? file : null;
}

function resolvePage(pathname) {
    const pathOnly = pathname.replace(/\/+$/, '') || '/';
    if (pathOnly === '/' ) return { redirect: '/hoshealth' };
    if (pathOnly === '/hoshealth') return { page: 'home' };
    if (pathOnly === '/hoshealth/category') return { page: 'category' };
    if (pathOnly === '/hoshealth/search') return { page: 'search' };
    if (pathOnly === '/hoshealth/smart' || pathOnly === '/hoshealth/workbench') return { page: 'smart' };
    if (pathOnly === '/hoshealth/bbs') return { page: 'bbs' };
    if (pathOnly === '/hoshealth/my') return { page: 'my' };
    if (pathOnly === '/hoshealth/care') return { page: 'care' };
    if (pathOnly === '/hoshealth/about') return { page: 'about' };
    if (pathOnly === '/hoshealth/login') return { page: 'loginFront' };
    if (pathOnly === '/hoshealth/workbench/onboard') return { page: 'workbenchOnboard' };
    if (pathOnly === '/login') return { page: 'login' };
    if (/^\/hoshealth\/content\/\d+$/.test(pathOnly)) return { page: 'content' };
    if (/^\/hoshealth\/teacher\/\d+$/.test(pathOnly)) return { page: 'teacher' };
    if (pathOnly === '/hoshealth/bbs/post/create') return { page: 'bbsPostCreate' };
    if (/^\/hoshealth\/bbs\/post\/\d+\/edit$/.test(pathOnly)) return { page: 'bbsPostCreate' };
    if (/^\/hoshealth\/bbs\/post\/\d+$/.test(pathOnly)) return { page: 'bbsPost', fallback: 'bbs' };
    if (pathOnly === '/hoshealth/bbs/my/posts') return { page: 'bbsMyPosts' };
    if (pathOnly === '/hoshealth/bbs/my/replies') return { page: 'bbsMyReplies' };
    if (pathOnly === '/hoshealth/bbs/my/likes') return { page: 'bbsMyLikes' };
    if (pathOnly === '/hoshealth/bbs/my/favorites') return { page: 'bbsMyFavorites' };
    if (pathOnly === '/hoshealth/my/profile') return { page: 'myProfile' };
    if (pathOnly === '/hoshealth/my/avatar') return { page: 'myAvatar' };
    if (pathOnly === '/hoshealth/my/identity') return { page: 'myIdentity' };
    if (pathOnly === '/hoshealth/my/favorites') return { page: 'myFavorites' };
    if (pathOnly === '/hoshealth/my/comments') return { page: 'myComments' };
    if (pathOnly === '/hoshealth/my/course-reviews') return { page: 'myCourseReviews' };
    if (pathOnly === '/hoshealth/my/delegation') return { page: 'myDelegation' };
    if (pathOnly === '/hoshealth/my/comment-delegation') return { page: 'myCommentDelegation' };
    if (/^\/hoshealth\/smart\/course\/\d+$/.test(pathOnly)) return { page: 'smartCourse' };
    let smartMatch = pathOnly.match(/^\/hoshealth\/smart\/course\/(\d+)\/files$/);
    if (smartMatch) return { page: 'smartFiles', courseId: smartMatch[1] };
    smartMatch = pathOnly.match(/^\/hoshealth\/smart\/course\/(\d+)\/groups$/);
    if (smartMatch) return { page: 'smartGroups', courseId: smartMatch[1] };
    smartMatch = pathOnly.match(/^\/hoshealth\/smart\/course\/(\d+)\/pending$/);
    if (smartMatch) return { page: 'smartPending', courseId: smartMatch[1] };
    if (/^\/hoshealth\/smart\/exam\/\d+$/.test(pathOnly)) return { page: 'smartExam' };
    if (/^\/hoshealth\/smart\/homework\/\d+$/.test(pathOnly)) return { page: 'smartHomework' };
    if (/^\/hoshealth\/my\/[^/]+$/.test(pathOnly)) return { page: 'my' };
    if (/^\/hoshealth\/bbs\/[^/]+$/.test(pathOnly)) return { page: 'bbs' };
    return null;
}

function sendPage(res, name, fallback, courseId) {
    const file = pageFile(name) || (fallback ? pageFile(fallback) : null);
    if (!file) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Page snapshot not found');
        return;
    }
    let html = fs.readFileSync(file, 'utf8');
    html = html.replace('https://res.wx.qq.com/open/js/jweixin-1.6.0.js', '/static/vendor/jweixin-1.6.0.js');
    if (courseId) {
        html = html.replace(/data-course-id="\d+"/, `data-course-id="${escapeHtml(courseId)}"`);
    }
    const autoLogin = '<style>#userIdentity{display:none !important;}</style>'
        + '<script>try{localStorage.setItem("hosToken","'
        + OFFLINE_TOKEN + '");localStorage.setItem("hosUserId","' + OFFLINE_USER_ID + '");}catch(e){}</script>';
    if (html.includes('</head>')) {
        html = html.replace('</head>', autoLogin + '</head>');
    } else {
        html = autoLogin + html;
    }
    const body = Buffer.from(html);
    res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Length': body.length,
        'Cache-Control': 'no-cache'
    });
    res.end(body);
}

function mockWechatPage(ticket) {
    const entry = state.qr[ticket];
    const status = entry ? entry.status : 'EXPIRED';
    return `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>本地模拟微信登录</title>
<style>body{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;margin:0;background:#f6f7f9;color:#1f2937}
.box{max-width:420px;margin:12vh auto;background:#fff;border-radius:16px;padding:28px;box-shadow:0 8px 30px rgba(15,23,42,.08)}
h1{font-size:20px;margin:0 0 12px}p{line-height:1.6;color:#4b5563}
button{width:100%;padding:14px;border:0;border-radius:12px;background:#0e8f53;color:#fff;font-size:16px;cursor:pointer}
.muted{font-size:13px;color:#6b7280;word-break:break-all}.ok{color:#0e8f53}.bad{color:#b91c1c}</style></head>
<body><div class="box">
<h1>本地模拟微信登录</h1>
<p>这是本地复现环境的替代登录页，对应原站的微信扫码授权。</p>
<p class="muted">ticket: ${escapeHtml(ticket)}</p>
<p class="muted">状态：<strong class="${status === 'CONFIRMED' ? 'ok' : ''}">${escapeHtml(status)}</strong></p>
${status === 'CONFIRMED'
        ? '<p class="ok">已确认登录，可回到原页面。</p>'
        : `<button id="confirm" type="button">确认登录（演示用户）</button>`}
</div>
<script>
document.getElementById('confirm') && document.getElementById('confirm').addEventListener('click', function () {
    fetch('/mock-wechat/confirm', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ticket: ${JSON.stringify(ticket)} }) })
        .then(function (r) { return r.json(); })
        .then(function () { location.reload(); });
});
</script></body></html>`;
}

function escapeHtml(value) {
    return String(value == null ? '' : value)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// ---------------------------------------------------------------------------
// Static files
// ---------------------------------------------------------------------------

function serveFileRange(req, res, target, type) {
    const stat = fs.statSync(target);
    const range = req.headers.range;
    if (range) {
        const match = /bytes=(\d*)-(\d*)/.exec(range);
        if (match) {
            let start = match[1] ? Number(match[1]) : 0;
            let end = match[2] ? Number(match[2]) : stat.size - 1;
            if (!match[1] && match[2]) {
                start = Math.max(0, stat.size - Number(match[2]));
                end = stat.size - 1;
            }
            if (start <= end && start < stat.size) {
                end = Math.min(end, stat.size - 1);
                res.writeHead(206, {
                    'Content-Type': type,
                    'Content-Length': end - start + 1,
                    'Content-Range': `bytes ${start}-${end}/${stat.size}`,
                    'Accept-Ranges': 'bytes'
                });
                fs.createReadStream(target, { start, end }).pipe(res);
                return true;
            }
        }
    }
    res.writeHead(200, {
        'Content-Type': type,
        'Content-Length': stat.size,
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'no-cache'
    });
    fs.createReadStream(target).pipe(res);
    return true;
}

function sendStatic(req, res, pathname) {
    let decoded;
    try {
        decoded = decodeURIComponent(pathname);
    } catch (error) {
        decoded = pathname;
    }
    const target = path.resolve(MIRROR, `.${decoded}`);
    if (!target.startsWith(MIRROR + path.sep) && target !== MIRROR) {
        res.writeHead(403);
        res.end('Forbidden');
        return true;
    }
    if (!fs.existsSync(target) || !fs.statSync(target).isFile()) return false;
    const type = MIME[path.extname(target).toLowerCase()] || 'application/octet-stream';
    // The PDF viewer hardcodes a third-party cmap host. Point it at the
    // mirrored cmaps so the reproduction stays fully offline.
    if (type.startsWith('application/javascript') && /(pdfh5|hos-pdf-preview)\.js$/.test(target)) {
        const text = fs.readFileSync(target, 'utf8')
            .replace(/https:\/\/www\.gjtool\.cn\/cmaps\//g, '/static/hoshealth/js/pdf/cmaps/')
            .replace(/https:\/\/unpkg\.com\/pdfjs-dist@2\.0\.943\/cmaps\//g, '/static/hoshealth/js/pdf/cmaps/');
        const body = Buffer.from(text);
        res.writeHead(200, {
            'Content-Type': type,
            'Content-Length': body.length,
            'Cache-Control': 'no-cache'
        });
        res.end(body);
        return true;
    }
    return serveFileRange(req, res, target, type);
}

// ---------------------------------------------------------------------------
// HTTP server
// ---------------------------------------------------------------------------

const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || `${HOST}:${PORT}`}`);
    try {
        if (url.pathname.startsWith('/__')) {
            if (url.pathname === '/__capture.js' && req.method === 'GET') {
                const privacy = fs.readFileSync(path.join(ROOT, 'tools', 'privacy.js'));
                const capture = fs.readFileSync(path.join(ROOT, 'tools', 'capture-in-page.js'));
                const body = Buffer.concat([privacy, Buffer.from('\n', 'utf8'), capture]);
                res.writeHead(200, {
                    'Content-Type': 'application/javascript; charset=utf-8',
                    'Content-Length': body.length,
                    'Access-Control-Allow-Origin': '*',
                    'Cache-Control': 'no-store'
                });
                res.end(body);
                return;
            }
            if (url.pathname === '/__ingest') {
                res.setHeader('Access-Control-Allow-Origin', 'https://gmk.zssy.com.cn');
                res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
                res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
                if (req.method === 'OPTIONS') {
                    res.writeHead(204);
                    res.end();
                    return;
                }
                if (req.method === 'POST') {
                    const safe = (value, fallback) => String(value || fallback).replace(/[^\w.\-]+/g, '_').slice(0, 120);
                    const name = safe(url.searchParams.get('name'), 'payload');
                    const ext = safe(url.searchParams.get('ext'), 'json');
                    const target = path.join(DATA, 'auth', `${name}.${ext}`);
                    fs.mkdirSync(path.dirname(target), { recursive: true });
                    const stream = fs.createWriteStream(target);
                    let size = 0;
                    req.on('data', (chunk) => {
                        size += chunk.length;
                        if (size > 512 * 1024 * 1024) req.destroy();
                    });
                    req.pipe(stream);
                    stream.on('finish', () => {
                        console.log(`ingest ${name}.${ext}: ${size} bytes`);
                        res.writeHead(200, { 'Content-Type': 'text/plain' });
                        res.end(`ok ${size}`);
                    });
                    stream.on('error', () => {
                        res.writeHead(500);
                        res.end('write failed');
                    });
                    return;
                }
            }
            res.writeHead(404);
            res.end();
            return;
        }
        if (url.pathname.startsWith('/api/')) {
            await handleApi(req, res, url);
            return;
        }
        if (url.pathname === '/mock-wechat/scan') {
            const ticket = url.searchParams.get('ticket') || '';
            const entry = state.qr[ticket];
            if (entry && entry.status === 'PENDING') {
                entry.status = 'SCANNED';
                saveState();
            }
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(mockWechatPage(ticket));
            return;
        }
        if (url.pathname === '/mock-wechat/confirm' && req.method === 'POST') {
            const body = await readJsonBody(req);
            const entry = state.qr[String(body.ticket || '')];
            if (!entry) return sendJson(res, 200, { msg: '二维码已过期', code: 500 });
            const demo = ensureUser(1);
            entry.status = 'CONFIRMED';
            entry.token = createSession(demo);
            entry.userId = demo.userId;
            saveState();
            return sendJson(res, 200, { msg: '操作成功', code: 0, data: { userId: demo.userId } });
        }
        if (url.pathname === '/captcha/captchaImage') {
            const captcha = path.join(MIRROR, 'captcha', 'captchaImage.jpg');
            if (fs.existsSync(captcha)) {
                const body = fs.readFileSync(captcha);
                res.writeHead(200, {
                    'Content-Type': 'image/jpeg',
                    'Content-Length': body.length,
                    'Cache-Control': 'no-store'
                });
                res.end(body);
                return;
            }
            res.writeHead(404);
            res.end();
            return;
        }
        if (url.pathname === '/login' && req.method === 'POST') {
            await readBody(req);
            return sendJson(res, 200, { code: 500, msg: '本地复现版本未包含管理后台，请使用前台页面 /hoshealth' });
        }

        const page = resolvePage(url.pathname);
        if (page) {
            if (page.redirect) {
                res.writeHead(302, { Location: page.redirect });
                res.end();
                return;
            }
            sendPage(res, page.page, page.fallback, page.courseId);
            return;
        }
        if (sendStatic(req, res, url.pathname)) return;

        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
    } catch (error) {
        console.error(error);
        if (!res.headersSent) {
            res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        }
        res.end('Internal error');
    }
});

server.listen(PORT, HOST, () => {
    console.log(`hoshealth local reproduction: http://${HOST}:${PORT}/hoshealth`);
    console.log(`mirror: ${MIRROR}`);
    console.log(`data:   ${DATA}`);
});
