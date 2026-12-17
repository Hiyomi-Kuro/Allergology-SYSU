/**
 * HosHealth 首页 AI 助手：悬浮球 + 抽屉对话（无登录、无会话历史，资料查询）。
 */
(function (window, document) {
    'use strict';

    var STATUS_URL = '/api/hoshealth/ai/status';
    var CHAT_URL = '/api/hoshealth/ai/chat';
    var ROOT_ID = 'hosAiChatRoot';
    var AVATAR_URL = '/static/hoshealth/img/ai/assistant-avatar.png';

    var state = {
        ready: false,
        open: false,
        streaming: false,
        abortController: null
    };

    function t(key, fb, params) {
        if (window.HosI18n) {
            return window.HosI18n.t(key, params);
        }
        return fb;
    }

    /** 欢迎区示例：覆盖教师 / 教案 / 案例 / 视频等板块 */
    function getSuggestions() {
        return [
            { type: t('ai.sample.type.teacher', '教师'), q: t('ai.sample.q1', '教研室有哪些老师？') },
            { type: t('ai.sample.type.lesson', '教案'), q: t('ai.sample.q2', '有没有过敏性鼻炎相关教案？') },
            { type: t('ai.sample.type.case', '案例'), q: t('ai.sample.q3', '推荐几个典型病例') },
            { type: t('ai.sample.type.video', '视频'), q: t('ai.sample.q4', '皮肤点刺试验怎么做？') },
            { type: t('ai.sample.type.science', '科普'), q: t('ai.sample.q5', '过敏原科普有哪些？') }
        ];
    }

    function escapeHtml(text) {
        return String(text == null ? '' : text)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function welcomeHtml() {
        var items = getSuggestions().map(function (item) {
            var q = typeof item === 'string' ? item : (item.q || '');
            var type = typeof item === 'string' ? '' : (item.type || '');
            return '<button type="button" class="hos-ai-suggest-item" data-q="' + escapeHtml(q) + '">' +
                (type ? '<span class="hos-ai-suggest-tag">' + escapeHtml(type) + '</span>' : '') +
                '<span class="hos-ai-suggest-q">' + escapeHtml(q) + '</span>' +
                '</button>';
        }).join('');
        return '<div class="hos-ai-welcome">' +
            '<div class="hos-ai-welcome-tip">' + escapeHtml(t('ai.welcome.tip', '试试下面的示例，或直接输入你的问题')) + '</div>' +
            '<div class="hos-ai-ask-label">' + escapeHtml(t('ai.askLabel', '你可以这样问我：')) + '</div>' +
            '<div class="hos-ai-suggest">' + items + '</div>' +
            '</div>';
    }

    function bindSuggestClicks(container) {
        if (!container) {
            return;
        }
        var nodes = container.querySelectorAll('.hos-ai-suggest-item');
        for (var i = 0; i < nodes.length; i++) {
            nodes[i].addEventListener('click', function () {
                if (state.streaming) {
                    return;
                }
                var q = this.getAttribute('data-q') || this.textContent || '';
                var input = document.getElementById('hosAiInput');
                if (input) {
                    input.value = q;
                }
                sendMessage();
            });
        }
    }

    function mountRootOnBody(root) {
        if (!root) {
            return;
        }
        /* 占位节点若写在底栏「首页」<a> 内，点击会跳转首页；始终挂到 body */
        if (root.parentNode !== document.body) {
            document.body.appendChild(root);
        }
    }

    function bindPanelEvents() {
        var fab = document.getElementById('hosAiFab');
        var mask = document.getElementById('hosAiMask');
        var closeBtn = document.getElementById('hosAiClose');
        var sendBtn = document.getElementById('hosAiSend');
        var input = document.getElementById('hosAiInput');
        if (fab && !fab.getAttribute('data-hos-ai-bound')) {
            fab.setAttribute('data-hos-ai-bound', '1');
            fab.addEventListener('click', function (e) {
                e.preventDefault();
                e.stopPropagation();
                if (state.open) {
                    closePanel();
                } else {
                    openPanel();
                }
            });
        }
        if (mask && !mask.getAttribute('data-hos-ai-bound')) {
            mask.setAttribute('data-hos-ai-bound', '1');
            mask.addEventListener('click', closePanel);
        }
        if (closeBtn && !closeBtn.getAttribute('data-hos-ai-bound')) {
            closeBtn.setAttribute('data-hos-ai-bound', '1');
            closeBtn.addEventListener('click', closePanel);
        }
        if (sendBtn && !sendBtn.getAttribute('data-hos-ai-bound')) {
            sendBtn.setAttribute('data-hos-ai-bound', '1');
            sendBtn.addEventListener('click', sendMessage);
        }
        if (input && !input.getAttribute('data-hos-ai-bound')) {
            input.setAttribute('data-hos-ai-bound', '1');
            input.addEventListener('keydown', function (e) {
                if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                }
            });
        }
        bindSuggestClicks(document.getElementById('hosAiMessages'));
    }

    function applyChromeLocale() {
        var fab = document.getElementById('hosAiFab');
        var closeBtn = document.getElementById('hosAiClose');
        var title = document.getElementById('hosAiTitle');
        var badge = document.querySelector('#hosAiPanel .hos-ai-badge');
        var intro = document.querySelector('#hosAiPanel .hos-ai-intro');
        var avatar = document.querySelector('#hosAiPanel .hos-ai-avatar');
        var input = document.getElementById('hosAiInput');
        var sendBtn = document.getElementById('hosAiSend');
        if (fab) {
            fab.setAttribute('aria-label', t('ai.fab', 'AI助手'));
        }
        if (closeBtn) {
            closeBtn.setAttribute('aria-label', t('btn.close', '关闭'));
        }
        if (title) {
            title.textContent = t('ai.title', '中山大学附属第三医院AI助手');
        }
        if (badge) {
            badge.textContent = t('ai.badge', '专享版');
        }
        if (intro) {
            intro.textContent = t('ai.intro', '您好，我是教研室智能助手！我可以帮您查找教师、教案、案例、视频与科普资料。');
        }
        if (avatar) {
            avatar.setAttribute('alt', t('ai.alt', 'AI助手'));
        }
        if (input) {
            input.setAttribute('placeholder', t('ai.placeholder', '请输入问题'));
        }
        if (sendBtn) {
            sendBtn.setAttribute('aria-label', t('aria.send', '发送'));
        }
        var messages = document.getElementById('hosAiMessages');
        if (messages && messages.querySelector('.hos-ai-welcome') && !state.streaming) {
            messages.innerHTML = welcomeHtml();
            bindSuggestClicks(messages);
        }
        var userAvatars = document.querySelectorAll('.hos-ai-row-avatar--user');
        for (var i = 0; i < userAvatars.length; i++) {
            userAvatars[i].textContent = t('ai.userLabel', '我');
        }
        var refsLabels = document.querySelectorAll('.hos-ai-refs-label');
        for (var j = 0; j < refsLabels.length; j++) {
            refsLabels[j].textContent = t('ai.refsLabel', '相关资料');
        }
        var thinking = document.querySelectorAll('.hos-ai-thinking-label');
        for (var k = 0; k < thinking.length; k++) {
            thinking[k].textContent = t('ai.thinking', '正在思考');
        }
    }

    function ensureDom() {
        var root = document.getElementById(ROOT_ID);
        if (!root) {
            root = document.createElement('div');
            root.id = ROOT_ID;
            document.body.appendChild(root);
        }
        mountRootOnBody(root);

        if (!document.getElementById('hosAiFab')) {
            root.innerHTML =
                '<button type="button" class="hos-ai-fab" id="hosAiFab" aria-label="' + escapeHtml(t('ai.fab', 'AI助手')) + '" hidden>' +
                '<img src="' + AVATAR_URL + '" alt="" />' +
                '</button>' +
                '<div class="hos-ai-mask" id="hosAiMask" aria-hidden="true"></div>' +
                '<div class="hos-ai-panel" id="hosAiPanel" role="dialog" aria-modal="true" aria-labelledby="hosAiTitle">' +
                '<div class="hos-ai-hero">' +
                '<button type="button" class="hos-ai-close" id="hosAiClose" aria-label="' + escapeHtml(t('btn.close', '关闭')) + '">×</button>' +
                '<div class="hos-ai-brand">' +
                '<img class="hos-ai-avatar" src="' + AVATAR_URL + '" alt="' + escapeHtml(t('ai.alt', 'AI助手')) + '" />' +
                '<div class="hos-ai-brand-text">' +
                '<div class="hos-ai-title-row">' +
                '<h3 class="hos-ai-title" id="hosAiTitle">' + escapeHtml(t('ai.title', '中山大学附属第三医院AI助手')) + '</h3>' +
                '<span class="hos-ai-badge">' + escapeHtml(t('ai.badge', '专享版')) + '</span>' +
                '</div>' +
                '<p class="hos-ai-intro">' + escapeHtml(t('ai.intro', '您好，我是教研室智能助手！我可以帮您查找教师、教案、案例、视频与科普资料。')) + '</p>' +
                '</div></div></div>' +
                '<div class="hos-ai-body">' +
                '<div class="hos-ai-messages" id="hosAiMessages">' + welcomeHtml() + '</div>' +
                '<div class="hos-ai-footer">' +
                '<div class="hos-ai-input-wrap">' +
                '<textarea class="hos-ai-input" id="hosAiInput" rows="1" placeholder="' + escapeHtml(t('ai.placeholder', '请输入问题')) + '" maxlength="2000"></textarea>' +
                '</div>' +
                '<button type="button" class="hos-ai-send" id="hosAiSend" aria-label="' + escapeHtml(t('aria.send', '发送')) + '">' +
                '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
                '<path d="M4.5 11.2 19.2 4.6c.7-.3 1.4.4 1.1 1.1L13.7 20.4c-.3.7-1.3.6-1.5-.2l-1.7-5.4a1 1 0 0 0-.6-.6l-5.4-1.7c-.8-.2-.9-1.2-.2-1.5Z" fill="currentColor"/>' +
                '</svg></button>' +
                '</div></div></div>';
        }
        bindPanelEvents();
        applyChromeLocale();
    }

    function openPanel() {
        state.open = true;
        if (state.abortController) {
            try { state.abortController.abort(); } catch (e) { /* ignore */ }
            state.abortController = null;
        }
        state.streaming = false;
        applyChromeLocale();
        var messages = document.getElementById('hosAiMessages');
        messages.innerHTML = welcomeHtml();
        bindSuggestClicks(messages);
        document.getElementById('hosAiInput').value = '';
        document.getElementById('hosAiFab').classList.add('is-open');
        document.getElementById('hosAiMask').classList.add('is-open');
        document.getElementById('hosAiMask').setAttribute('aria-hidden', 'false');
        document.getElementById('hosAiPanel').classList.add('is-open');
        setTimeout(function () {
            document.getElementById('hosAiInput').focus();
        }, 280);
    }

    function closePanel() {
        state.open = false;
        if (state.abortController) {
            try { state.abortController.abort(); } catch (e) { /* ignore */ }
            state.abortController = null;
        }
        state.streaming = false;
        document.getElementById('hosAiFab').classList.remove('is-open');
        document.getElementById('hosAiMask').classList.remove('is-open');
        document.getElementById('hosAiMask').setAttribute('aria-hidden', 'true');
        document.getElementById('hosAiPanel').classList.remove('is-open');
        setSendEnabled(true);
    }

    function setSendEnabled(enabled) {
        var btn = document.getElementById('hosAiSend');
        var input = document.getElementById('hosAiInput');
        if (btn) {
            btn.disabled = !enabled;
        }
        if (input) {
            input.disabled = !enabled;
        }
    }

    function appendBubble(role, text, extraClass) {
        var messages = document.getElementById('hosAiMessages');
        var welcome = messages.querySelector('.hos-ai-welcome');
        if (welcome && role === 'user') {
            welcome.parentNode.removeChild(welcome);
        }
        var row = document.createElement('div');
        row.className = 'hos-ai-row hos-ai-row--' + role;
        if (role === 'assistant') {
            var avatar = document.createElement('img');
            avatar.className = 'hos-ai-row-avatar';
            avatar.src = AVATAR_URL;
            avatar.alt = '';
            row.appendChild(avatar);
        } else {
            var userAvatar = document.createElement('div');
            userAvatar.className = 'hos-ai-row-avatar hos-ai-row-avatar--user';
            userAvatar.textContent = t('ai.userLabel', '我');
            row.appendChild(userAvatar);
        }
        var bubble = document.createElement('div');
        bubble.className = 'hos-ai-bubble hos-ai-bubble--' + role + (extraClass ? ' ' + extraClass : '');
        if (role === 'assistant') {
            bubble.innerHTML = '<div class="hos-ai-bubble-text"></div>';
            if (text) {
                bubble.querySelector('.hos-ai-bubble-text').textContent = text;
            }
        } else {
            bubble.textContent = text == null ? '' : text;
        }
        row.appendChild(bubble);
        messages.appendChild(row);
        messages.scrollTop = messages.scrollHeight;
        return bubble;
    }

    /** 流式过程中临时去掉路径与引用行，避免露出原始 KB 路径 */
    function sanitizeStreamText(text) {
        if (!text) {
            return '';
        }
        return String(text)
            .replace(/[（(]\s*\/hoshealth\/(?:content|teacher)\/\d+\s*[）)]/g, '')
            .replace(/\/hoshealth\/(?:content|teacher)\/\d+/g, '')
            .replace(/\n*【引用】[^\n]*/g, '')
            .replace(/\n*相关资料[:：][\s\S]*$/g, '')
            .replace(/[（(]\s*[）)]/g, '');
    }

    function setBubbleText(bubble, text) {
        if (!bubble) {
            return;
        }
        var textEl = bubble.querySelector('.hos-ai-bubble-text');
        if (textEl) {
            textEl.textContent = text == null ? '' : text;
        } else {
            bubble.textContent = text == null ? '' : text;
        }
    }

    function defaultCover(businessType) {
        if (businessType === 'TEACHER') {
            return '/static/hoshealth/images/logo_1.png';
        }
        return '/static/hoshealth/images/logo_1.png';
    }

    function renderRefCard(ref) {
        if (!ref || !ref.contentId) {
            return '';
        }
        var type = String(ref.businessType || '').toUpperCase();
        var title = escapeHtml(ref.title || t('ai.ref.fallback', '未命名'));
        var subtitle = escapeHtml(ref.subtitle || '');
        var typeLabel = escapeHtml(ref.typeLabel || t('ai.ref.fallbackMaterial', '资料'));
        var url = escapeHtml(ref.detailUrl || ('/hoshealth/content/' + ref.contentId));
        var cover = escapeHtml(ref.coverImage || defaultCover(type));
        var summary = escapeHtml(ref.summary || '');

        if (type === 'TEACHER') {
            return '<a class="hos-ai-ref hos-ai-ref--teacher" href="' + url + '">' +
                '<div class="hos-ai-ref-photo">' +
                '<img src="' + cover + '" alt="' + title + '" loading="lazy" onerror="this.style.display=\'none\'">' +
                '</div>' +
                '<div class="hos-ai-ref-body">' +
                '<div class="hos-ai-ref-type">' + typeLabel + '</div>' +
                '<div class="hos-ai-ref-title">' + title + '</div>' +
                (subtitle ? '<div class="hos-ai-ref-sub">' + subtitle + '</div>' : '') +
                (summary ? '<div class="hos-ai-ref-desc">' + summary + '</div>' : '') +
                '</div></a>';
        }

        if (type === 'VIDEO') {
            return '<a class="hos-ai-ref hos-ai-ref--video" href="' + url + '">' +
                '<div class="hos-ai-ref-cover">' +
                '<img src="' + cover + '" alt="' + title + '" loading="lazy" onerror="this.src=\'' + defaultCover(type) + '\'">' +
                '<span class="hos-ai-ref-play" aria-hidden="true"></span>' +
                '</div>' +
                '<div class="hos-ai-ref-body">' +
                '<div class="hos-ai-ref-type">' + typeLabel + '</div>' +
                '<div class="hos-ai-ref-title">' + title + '</div>' +
                (subtitle ? '<div class="hos-ai-ref-sub">' + subtitle + '</div>' : '') +
                '</div></a>';
        }

        // LESSON / CASE / SCIENCE / 其他：横向封面卡片
        var mod = 'hos-ai-ref--' + (type === 'LESSON' ? 'lesson'
            : type === 'CASE' ? 'case'
                : type === 'SCIENCE' ? 'science' : 'generic');
        return '<a class="hos-ai-ref ' + mod + '" href="' + url + '">' +
            '<div class="hos-ai-ref-cover hos-ai-ref-cover--sm">' +
            '<img src="' + cover + '" alt="' + title + '" loading="lazy" onerror="this.src=\'' + defaultCover(type) + '\'">' +
            '</div>' +
            '<div class="hos-ai-ref-body">' +
            '<div class="hos-ai-ref-type">' + typeLabel + '</div>' +
            '<div class="hos-ai-ref-title">' + title + '</div>' +
            (subtitle ? '<div class="hos-ai-ref-sub">' + subtitle + '</div>' : '') +
            (summary ? '<div class="hos-ai-ref-desc">' + summary + '</div>' : '') +
            '</div></a>';
    }

    function renderAssistantFinal(bubble, text, refs) {
        if (!bubble) {
            return;
        }
        bubble.classList.remove('hos-ai-cursor');
        bubble.classList.remove('hos-ai-bubble--thinking');
        var html = '<div class="hos-ai-bubble-text">' + escapeHtml(text || '').replace(/\n/g, '<br>') + '</div>';
        if (refs && refs.length) {
            html += '<div class="hos-ai-refs" role="list">';
            html += '<div class="hos-ai-refs-label">' + escapeHtml(t('ai.refsLabel', '相关资料')) + '</div>';
            for (var i = 0; i < refs.length; i++) {
                html += renderRefCard(refs[i]);
            }
            html += '</div>';
        }
        bubble.innerHTML = html;
    }

    function parseSseChunk(buffer, onEvent) {
        var parts = buffer.split('\n');
        var rest = parts.pop();
        var eventType = 'text';
        for (var i = 0; i < parts.length; i++) {
            var line = parts[i];
            if (!line) {
                eventType = 'text';
                continue;
            }
            if (line.indexOf('event:') === 0) {
                eventType = line.slice(6).trim() || 'text';
            } else if (line.indexOf('data:') === 0) {
                var data = line.slice(5);
                if (data.charAt(0) === ' ') {
                    data = data.slice(1);
                }
                onEvent(eventType, data);
            }
        }
        return rest || '';
    }

    function sendMessage() {
        if (state.streaming || !state.open) {
            return;
        }
        var input = document.getElementById('hosAiInput');
        var content = (input.value || '').trim();
        if (!content) {
            return;
        }

        appendBubble('user', content);
        input.value = '';
        var assistantBubble = appendBubble('assistant', '');
        setThinking(assistantBubble, true);

        state.streaming = true;
        setSendEnabled(false);
        var controller = window.AbortController ? new AbortController() : null;
        state.abortController = controller;

        fetch(CHAT_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'text/event-stream'
            },
            body: JSON.stringify({
                content: content
            }),
            signal: controller ? controller.signal : undefined
        }).then(function (res) {
            if (!res.ok) {
                throw new Error(t('ai.err.unavailable', '服务暂不可用'));
            }
            if (!res.body || !res.body.getReader) {
                return res.text().then(function (text) {
                    handleFallbackText(text, assistantBubble);
                });
            }
            var reader = res.body.getReader();
            var decoder = new TextDecoder('utf-8');
            var buf = '';
            var full = '';
            var finalRefs = null;

            function pump() {
                return reader.read().then(function (result) {
                    if (result.done) {
                        finishStream(assistantBubble, full, null, finalRefs);
                        return;
                    }
                    buf += decoder.decode(result.value, { stream: true });
                    buf = parseSseChunk(buf, function (eventType, data) {
                        if (eventType === 'text') {
                            if (!full) {
                                setThinking(assistantBubble, false);
                            }
                            full += data;
                            setBubbleText(assistantBubble, sanitizeStreamText(full));
                            var messages = document.getElementById('hosAiMessages');
                            messages.scrollTop = messages.scrollHeight;
                        } else if (eventType === 'done') {
                            try {
                                var doneObj = JSON.parse(data);
                                if (doneObj) {
                                    setThinking(assistantBubble, false);
                                    if (doneObj.fullText != null) {
                                        full = doneObj.fullText;
                                    }
                                    finalRefs = doneObj.refs || [];
                                    renderAssistantFinal(assistantBubble, full, finalRefs);
                                }
                            } catch (e) { /* ignore */ }
                        } else if (eventType === 'error') {
                            var msg = t('ai.err.chatFail', '对话失败');
                            try {
                                var errObj = JSON.parse(data);
                                if (errObj && errObj.message) {
                                    msg = errObj.message;
                                }
                            } catch (e2) {
                                if (data) {
                                    msg = data;
                                }
                            }
                            finishStream(assistantBubble, full, msg, null);
                        }
                    });
                    return pump();
                });
            }
            return pump();
        }).catch(function (err) {
            if (err && err.name === 'AbortError') {
                finishStream(assistantBubble, assistantBubble.classList.contains('hos-ai-bubble--thinking')
                    ? '' : sanitizeStreamText(fullFromBubble(assistantBubble)), null, null);
                return;
            }
            finishStream(assistantBubble, '', (err && err.message) ? err.message : t('ai.err.network', '网络异常'), null);
        });
    }

    function fullFromBubble(bubble) {
        if (!bubble) {
            return '';
        }
        var textEl = bubble.querySelector('.hos-ai-bubble-text');
        return textEl ? (textEl.textContent || '') : (bubble.textContent || '');
    }

    function setThinking(bubble, on) {
        if (!bubble) {
            return;
        }
        if (on) {
            bubble.classList.add('hos-ai-bubble--thinking');
            bubble.classList.remove('hos-ai-cursor');
            bubble.innerHTML =
                '<span class="hos-ai-thinking-label">' + escapeHtml(t('ai.thinking', '正在思考')) + '</span>' +
                '<span class="hos-ai-thinking-dots" aria-hidden="true">' +
                '<i></i><i></i><i></i></span>';
        } else {
            bubble.classList.remove('hos-ai-bubble--thinking');
            bubble.classList.add('hos-ai-cursor');
            bubble.innerHTML = '<div class="hos-ai-bubble-text"></div>';
        }
    }

    function handleFallbackText(text, assistantBubble) {
        var full = '';
        var refs = null;
        parseSseChunk((text || '') + '\n', function (eventType, data) {
            if (eventType === 'text') {
                full += data;
            } else if (eventType === 'done') {
                try {
                    var doneObj = JSON.parse(data);
                    if (doneObj) {
                        if (doneObj.fullText != null) {
                            full = doneObj.fullText;
                        }
                        refs = doneObj.refs || [];
                    }
                } catch (e) { /* ignore */ }
            } else if (eventType === 'error') {
                try {
                    var errObj = JSON.parse(data);
                    finishStream(assistantBubble, '', errObj.message || t('ai.err.chatFail', '对话失败'), null);
                } catch (e) {
                    finishStream(assistantBubble, '', data || t('ai.err.chatFail', '对话失败'), null);
                }
                return;
            }
        });
        finishStream(assistantBubble, full, full ? null : t('ai.err.noReply', '暂无回复'), refs);
    }

    function finishStream(assistantBubble, text, errorMsg, refs) {
        state.streaming = false;
        state.abortController = null;
        setSendEnabled(true);
        assistantBubble.classList.remove('hos-ai-cursor');
        assistantBubble.classList.remove('hos-ai-bubble--thinking');
        if (errorMsg) {
            assistantBubble.classList.add('hos-ai-bubble--error');
            assistantBubble.textContent = errorMsg;
        } else if (!text && !(refs && refs.length)) {
            assistantBubble.textContent = t('ai.err.noReply', '暂无回复');
        } else {
            var clean = refs && refs.length ? (text || '') : sanitizeStreamText(text || '');
            renderAssistantFinal(assistantBubble, clean, refs || []);
        }
        var messages = document.getElementById('hosAiMessages');
        if (messages) {
            messages.scrollTop = messages.scrollHeight;
        }
    }

    function setFabVisible(show) {
        var fab = document.getElementById('hosAiFab');
        if (fab) {
            fab.hidden = !show;
        }
    }

    function init() {
        ensureDom();
        fetch(STATUS_URL, { method: 'GET' })
            .then(function (res) { return res.json(); })
            .then(function (json) {
                var data = json && (json.data || json);
                // 仅当 enabled 且配置完整（ready）时展示入口
                if (data && data.enabled === true && data.ready === true) {
                    state.ready = true;
                    setFabVisible(true);
                } else if (data && data.enabled === true && data.ready === false) {
                    // 已开开关但未配密钥：开发期仍可显示，点击会报错提示
                    state.ready = false;
                    setFabVisible(true);
                } else {
                    setFabVisible(false);
                }
            })
            .catch(function () {
                setFabVisible(false);
            });
    }

    window.HosAiChat = {
        init: init,
        open: openPanel,
        close: closePanel
    };

    document.addEventListener('hos:localechange', applyChromeLocale);

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})(window, document);
