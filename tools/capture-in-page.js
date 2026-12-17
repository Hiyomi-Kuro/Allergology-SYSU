/*
 * Runs inside the logged-in hoshealth page in the user's Edge browser.
 * It uses the page's own session to read authenticated JSON endpoints and
 * posts the result to the local reproduction server (127.0.0.1:8090).
 *
 * It never reads cookies, localStorage tokens or other credentials.
 */
(async () => {
    const scriptEl = document.currentScript
        || Array.from(document.scripts).reverse().find((s) => /\/__capture\.js/.test(s.src || ''));
    const params = new URLSearchParams((scriptEl && scriptEl.src || '').split('?')[1] || '');
    const mode = params.get('mode') || 'base';
    const label = params.get('label') || mode;

    const ingest = (name, value, ext) => fetch(
        `http://127.0.0.1:8090/__ingest?name=${encodeURIComponent(name)}&ext=${ext || 'json'}`,
        {
            method: 'POST',
            mode: 'no-cors',
            body: (typeof value === 'string' || value instanceof ArrayBuffer || ArrayBuffer.isView(value))
                ? value
                : JSON.stringify(value)
        }
    );

    const bundle = {
        mode,
        origin: location.origin,
        href: location.href,
        capturedAt: new Date().toISOString(),
        apis: {},
        errors: []
    };

    // The site keeps its session in a bearer token managed by its own
    // HosAuth helper. Reuse the page's headers in memory for same-origin
    // requests only; never copy them into the capture bundle.
    const pageAuthHeaders = (window.HosAuth && typeof window.HosAuth.getAuthHeaders === 'function')
        ? window.HosAuth.getAuthHeaders()
        : {};

    function toArray(value) {
        if (value == null) return [];
        if (Array.isArray(value)) return value;
        for (const key of ['rows', 'list', 'items', 'records', 'courses']) {
            if (Array.isArray(value[key])) return value[key];
        }
        if (typeof value === 'object') return Object.values(value);
        return [];
    }

    function toBase64(buffer) {
        const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
        let binary = '';
        const step = 0x8000;
        for (let i = 0; i < bytes.length; i += step) {
            binary += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
        }
        return btoa(binary);
    }

    async function safe(label, fn) {
        try {
            await fn();
        } catch (error) {
            bundle.errors.push(`${label}: ${String(error && error.message || error)}`);
        }
    }

    async function get(apiPath) {
        if (Object.prototype.hasOwnProperty.call(bundle.apis, apiPath)) {
            return bundle.apis[apiPath];
        }
        try {
            const response = await fetch(apiPath, {
                credentials: 'same-origin',
                headers: Object.assign(
                    { 'Accept-Language': 'zh-CN', 'X-Requested-With': 'XMLHttpRequest' },
                    pageAuthHeaders
                )
            });
            const body = await response.text();
            bundle.apis[apiPath] = {
                status: response.status,
                contentType: response.headers.get('content-type'),
                body
            };
        } catch (error) {
            bundle.apis[apiPath] = { error: String(error && error.message || error) };
        }
        return bundle.apis[apiPath];
    }

    function json(apiPath) {
        const entry = bundle.apis[apiPath];
        if (!entry || !entry.body) return null;
        try {
            return JSON.parse(entry.body);
        } catch (error) {
            return null;
        }
    }

    function dataOf(apiPath) {
        const payload = json(apiPath);
        return payload && payload.data !== undefined ? payload.data : payload;
    }

    const pad = (n) => (n < 10 ? `0${n}` : String(n));
    const ymd = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    const today = new Date();
    const from = new Date(today.getTime() - 365 * 86400000);
    const to = new Date(today.getTime() + 180 * 86400000);

    const basePaths = [
        '/api/hoshealth/user/profile',
        '/api/hoshealth/smart/bootstrap',
        '/api/hoshealth/smart/courses',
        '/api/hoshealth/smart/todos',
        `/api/hoshealth/smart/calendar?from=${ymd(from)}&to=${ymd(to)}`,
        '/api/hoshealth/smart/insights/overview?days=30',
        '/api/hoshealth/smart/insights/warns?limit=20',
        '/api/hoshealth/smart/messages/overview',
        '/api/hoshealth/smart/messages/rooms',
        '/api/hoshealth/smart/messages/notices?limit=100&months=12',
        '/api/hoshealth/bbs/me/capability',
        '/api/hoshealth/bbs/my/posts',
        '/api/hoshealth/bbs/my/replies',
        '/api/hoshealth/bbs/my/likes',
        '/api/hoshealth/bbs/my/favorites',
        '/api/hoshealth/my/favorites?pageNum=1&pageSize=100',
        '/api/hoshealth/my/comments?pageNum=1&pageSize=100',
        '/api/hoshealth/user/identity-audit-logs',
        '/api/hoshealth/user/delegations/pending',
        '/api/hoshealth/user/delegations/active',
        '/api/hoshealth/user/delegations/history',
        '/api/hoshealth/user/comment-delegations/pending',
        '/api/hoshealth/user/comment-delegations/active',
        '/api/hoshealth/user/comment-delegations/history',
        '/api/hoshealth/learner/course-evaluations'
    ];

    for (const apiPath of basePaths) {
        await get(apiPath);
    }

    if (mode === 'base') {
        const courseIds = new Set();
        const homeworkIds = new Set();
        const examIds = new Set();
        const roomIds = new Set();
        const contentIds = new Set();

        await safe('collect ids', async () => {
            const courses = dataOf('/api/hoshealth/smart/courses');
            for (const course of toArray(courses && courses.courses)) {
                if (course && course.courseId != null) courseIds.add(String(course.courseId));
            }
            const bootstrap = dataOf('/api/hoshealth/smart/bootstrap');
            for (const course of toArray(bootstrap && bootstrap.courses)) {
                if (course && course.courseId != null) courseIds.add(String(course.courseId));
            }
            const todos = dataOf('/api/hoshealth/smart/todos');
            for (const todo of toArray(todos)) {
                if (!todo || todo.id == null) continue;
                if (String(todo.kind).toUpperCase() === 'EXAM') examIds.add(String(todo.id));
                else homeworkIds.add(String(todo.id));
            }
            const rooms = dataOf('/api/hoshealth/smart/messages/rooms');
            for (const room of toArray(rooms)) {
                if (room && room.classId != null) roomIds.add(String(room.classId));
            }
            const favorites = dataOf('/api/hoshealth/my/favorites?pageNum=1&pageSize=100');
            for (const row of toArray(favorites)) {
                if (row && row.contentId != null) contentIds.add(String(row.contentId));
            }
            const myComments = dataOf('/api/hoshealth/my/comments?pageNum=1&pageSize=100');
            for (const row of toArray(myComments)) {
                if (row && row.resourceId != null) contentIds.add(String(row.resourceId));
            }
        });

        bundle.ids = {
            courseIds: [...courseIds],
            homeworkIds: [...homeworkIds],
            examIds: [...examIds],
            roomIds: [...roomIds],
            contentIds: [...contentIds]
        };
    }

    if (mode === 'course') {
        const ids = (params.get('ids') || '').split(',').filter(Boolean);
        for (const id of ids) {
            for (const apiPath of [
                `/api/hoshealth/smart/teacher/courses/${id}`,
                `/api/hoshealth/smart/teacher/courses/${id}/pending`,
                `/api/hoshealth/smart/student/courses/${id}`,
                `/api/hoshealth/smart/student/courses/${id}/groups`,
                `/api/hoshealth/smart/student/courses/${id}/files`,
                `/api/hoshealth/smart/teacher/courses/${id}/topics?tab=ALL`,
                `/api/hoshealth/smart/student/courses/${id}/topics?tab=ALL`
            ]) {
                await get(apiPath);
            }
        }
    }

    if (mode === 'work') {
        const homeworkIds = (params.get('homework') || '').split(',').filter(Boolean);
        const examIds = (params.get('exam') || '').split(',').filter(Boolean);
        for (const id of homeworkIds) {
            for (const apiPath of [
                `/api/hoshealth/smart/student/homework/${id}`,
                `/api/hoshealth/smart/student/homework/${id}/result`
            ]) {
                await get(apiPath);
            }
        }
        for (const id of examIds) {
            for (const apiPath of [
                `/api/hoshealth/smart/student/exam/${id}/brief`,
                `/api/hoshealth/smart/student/exam/${id}/result`
            ]) {
                await get(apiPath);
            }
        }
    }

    if (mode === 'messages') {
        const ids = (params.get('ids') || '').split(',').filter(Boolean);
        for (const id of ids) {
            for (const apiPath of [
                `/api/hoshealth/smart/messages/rooms/${id}/feed?pageNum=1&pageSize=50`,
                `/api/hoshealth/smart/messages/rooms/${id}/members`
            ]) {
                await get(apiPath);
            }
        }
    }

    if (mode === 'content') {
        const ids = (params.get('ids') || '').split(',').filter(Boolean);
        for (const id of ids) {
            for (const apiPath of [
                `/api/hoshealth/content/${id}`,
                `/api/hoshealth/content/${id}/interaction/status`,
                `/api/hoshealth/content/${id}/comments`
            ]) {
                await get(apiPath);
            }
        }
    }

    if (mode === 'fileinfo') {
        const ids = (params.get('ids') || '').split(',').filter(Boolean);
        for (const id of ids) {
            const apiPath = `/api/hoshealth/smart/student/files/${id}/content?inline=true`;
            try {
                const response = await fetch(apiPath, {
                    credentials: 'same-origin',
                    headers: Object.assign({ Range: 'bytes=0-0' }, pageAuthHeaders)
                });
                bundle.apis[apiPath] = {
                    status: response.status,
                    contentType: response.headers.get('content-type'),
                    headers: {
                        contentLength: response.headers.get('content-length'),
                        contentRange: response.headers.get('content-range'),
                        contentDisposition: response.headers.get('content-disposition')
                    },
                    body: ''
                };
                if (response.body) await response.body.cancel();
            } catch (error) {
                bundle.apis[apiPath] = { error: String(error && error.message || error) };
            }
        }
    }

    if (mode === 'files') {
        const ids = (params.get('ids') || '').split(',').filter(Boolean);
        const chunkSize = Number(params.get('chunk')) || 8 * 1024 * 1024;
        const listPath = params.get('list') || '/api/hoshealth/smart/student/courses/13/files';
        await ingest('auth-files-kick', { ids, startedAt: new Date().toISOString(), chunkSize });
        await get(listPath);
        const rows = toArray(dataOf(listPath));
        const byId = new Map(rows.map((row) => [String(row.fileId), row]));
        for (const id of ids) {
            const meta = byId.get(id) || {};
            const fileUrl = `/api/hoshealth/smart/student/files/${id}/content?inline=true`;
            const info = {
                id: Number(id),
                name: meta.fileName || `file-${id}`,
                ext: meta.fileExt || 'bin',
                mime: meta.mimeType || null,
                size: 0,
                chunks: 0,
                error: null
            };
            try {
                const head = await fetch(fileUrl, {
                    credentials: 'same-origin',
                    headers: Object.assign({ Range: 'bytes=0-0' }, pageAuthHeaders)
                });
                const contentRange = head.headers.get('content-range') || '';
                info.size = Number((contentRange.match(/\/(\d+)$/) || [])[1]
                    || head.headers.get('content-length') || 0);
                if (head.body) await head.body.cancel();
                if (!info.size) {
                    // Some files are streamed without Content-Length or Range
                    // support; read the body stream and post it in pieces.
                    const response = await fetch(fileUrl, { credentials: 'same-origin', headers: pageAuthHeaders });
                    if (!response.ok) throw new Error(`HTTP ${response.status}`);
                    const reader = response.body.getReader();
                    let offset = 0;
                    for (;;) {
                        const { done, value } = await reader.read();
                        if (done) break;
                        await ingest(`chunk-${id}-${offset}`, toBase64(value), 'b64');
                        offset += value.byteLength;
                        info.chunks += 1;
                        document.title = `FILES ${id} ${Math.round(offset / 1024 / 1024)}MB`;
                    }
                    info.size = offset;
                } else {
                    for (let start = 0; start < info.size; start += chunkSize) {
                        const end = Math.min(start + chunkSize - 1, info.size - 1);
                        const response = await fetch(fileUrl, {
                            credentials: 'same-origin',
                            headers: Object.assign({ Range: `bytes=${start}-${end}` }, pageAuthHeaders)
                        });
                        if (response.status !== 206 && response.status !== 200) {
                            throw new Error(`HTTP ${response.status} at ${start}`);
                        }
                        const buffer = await response.arrayBuffer();
                        await ingest(`chunk-${id}-${start}`, toBase64(buffer), 'b64');
                        info.chunks += 1;
                        document.title = `FILES ${id} ${Math.round((start + buffer.byteLength) / info.size * 100)}%`;
                    }
                }
            } catch (error) {
                info.error = String(error && error.message || error);
            }
            await ingest(`file-${id}`, info);
        }
        await ingest('auth-files-done', { finishedAt: new Date().toISOString() });
        document.title = 'FILES DONE';
        return;
    }

    if (mode === 'binary') {
        const target = params.get('url');
        const name = params.get('name') || 'binary';
        if (!target) throw new Error('binary mode requires url');
        const response = await fetch(target, { credentials: 'same-origin', headers: pageAuthHeaders });
        if (!response.ok) throw new Error(`HTTP ${response.status} for ${target}`);
        const type = response.headers.get('content-type') || '';
        const ext = (type.split('/')[1] || 'bin').split(';')[0].trim().replace('jpeg', 'jpg') || 'bin';
        const buffer = await response.arrayBuffer();
        await ingest(name, buffer, ext);
        await ingest(`auth-${label}`, { name, ext, size: buffer.byteLength });
        document.title = `BINARY ${name} ${buffer.byteLength}`;
        return;
    }

    if (window.HosPrivacy) {
        const profilePayload = json('/api/hoshealth/user/profile');
        const sensitive = window.HosPrivacy.collectSensitive(profilePayload && profilePayload.data);
        for (const entry of Object.values(bundle.apis)) {
            if (entry && typeof entry.body === 'string') {
                entry.body = window.HosPrivacy.sanitizeJsonText(entry.body, sensitive);
            }
        }
        bundle.ids = window.HosPrivacy.sanitize(bundle.ids, sensitive);
    }
    await ingest(`auth-${label}`, bundle);
    document.title = `CAPTURED ${label} ${Object.keys(bundle.apis).length}api ${bundle.errors.length}err`;
})().catch((error) => {
    document.title = `CAPTURE FAILED ${String(error && error.message || error).slice(0, 60)}`;
});
