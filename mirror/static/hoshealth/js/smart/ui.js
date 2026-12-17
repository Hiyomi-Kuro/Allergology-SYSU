/**
 * 智慧课堂 UI 小组件（无框架）。
 */
(function (window) {
    function el(html) {
        var wrap = document.createElement('div');
        wrap.innerHTML = String(html || '').trim();
        return wrap.firstChild;
    }

    function escapeHtml(text) {
        return String(text == null ? '' : text)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function empty(title, desc) {
        return '<div class="smart-empty"><strong>' + escapeHtml(title) + '</strong>'
            + (desc ? escapeHtml(desc) : '') + '</div>';
    }

    /**
     * 权限/登录类错误：标题走 i18n；匹配兼顾中英接口文案（业务 msg 本身仍原样展示）。
     */
    function isAccessDeniedMessage(msg) {
        var s = String(msg || '');
        return /仅教师|仅学生|请先登录|没有.*权限|未入班|无权|不可访问|未开通|NEED_ONBOARD|teacher only|student only|please\s*login|not\s*authorized|forbidden|no\s*permission|access\s*denied/i.test(s);
    }

    function emptyError(err, loadFailTitle) {
        var msg = (err && err.message) ? String(err.message) : '';
        if (isAccessDeniedMessage(msg)) {
            return empty(t('smart.accessDenied', '无法访问'), msg);
        }
        return empty(loadFailTitle || t('smart.loadFail', '加载失败'), msg);
    }

    /** API 时间（含 ISO `T`）→ `YYYY-MM-DD HH:mm`，避免列表露出字母 T。 */
    function formatDateTime(v) {
        if (v == null || v === '') {
            return '';
        }
        var s = String(v).trim().replace('T', ' ');
        if (s.length >= 16) {
            return s.slice(0, 16);
        }
        return s;
    }

    /** 小组方案状态：文案在 locales，fallback 为中文（与现有 Ui.t 约定一致）。 */
    function groupSchemeStatus(code) {
        if (code == null || code === '') {
            return '';
        }
        var key = String(code).toUpperCase();
        var fallbacks = {
            DRAFT: '草稿',
            READY: '待开始',
            OPEN: '可加入',
            STARTED: '进行中',
            CLOSED: '已结束',
            ENDED: '已结束'
        };
        if (!fallbacks[key]) {
            return String(code);
        }
        return t('smart.group.status.' + key, fallbacks[key]);
    }

    function groupSchemeMethod(code) {
        if (code == null || code === '') {
            return '';
        }
        var key = String(code).toUpperCase();
        var fallbacks = {
            FREE: '自由分组',
            RANDOM: '随机分组',
            ASSIGN: '指定分组',
            FIXED: '固定分组'
        };
        if (!fallbacks[key]) {
            return String(code);
        }
        return t('smart.group.method.' + key, fallbacks[key]);
    }

    function cardLink(href, title, meta, chip) {
        var tone = '';
        if (chip) {
            if (chip.tone) {
                tone = ' is-' + String(chip.tone).replace(/[^\w-]/g, '');
            } else if (chip.warn) {
                tone = ' is-warn';
            }
        }
        return '<a class="smart-card smart-card-row" href="' + escapeHtml(href) + '">'
            + '<div class="smart-card-main">'
            + '<div class="smart-card-title">' + escapeHtml(title) + '</div>'
            + (meta ? '<div class="smart-card-meta">' + escapeHtml(meta) + '</div>' : '')
            + '</div>'
            + (chip ? '<span class="smart-chip' + tone + '">'
                + escapeHtml(chip.text) + '</span>' : '')
            + '</a>';
    }

    function formatDay(iso) {
        if (!iso) {
            return '';
        }
        var d = String(iso).slice(0, 10);
        var parts = d.split('-');
        if (parts.length !== 3) {
            return d;
        }
        var m = Number(parts[1]);
        var day = Number(parts[2]);
        if (isEn()) {
            return m + '/' + day;
        }
        return m + '月' + day + '日';
    }

    function pad(n) {
        return n < 10 ? '0' + n : String(n);
    }

    function ymd(date) {
        return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
    }

    function startOfWeek(date) {
        var d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
        var day = d.getDay();
        var diff = day === 0 ? -6 : 1 - day;
        d.setDate(d.getDate() + diff);
        return d;
    }

    function addDays(date, n) {
        var d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
        d.setDate(d.getDate() + n);
        return d;
    }

    function t(key, fallback, params) {
        if (window.HosI18n) {
            var text = window.HosI18n.t(key, params);
            if (text && text !== key) {
                return text;
            }
        }
        if (fallback != null) {
            if (params && typeof fallback === 'string') {
                return String(fallback).replace(/\{(\w+)\}/g, function (_, name) {
                    return params[name] != null ? String(params[name]) : '{' + name + '}';
                });
            }
            return fallback;
        }
        return key || '';
    }

    function isEn() {
        return window.HosI18n && window.HosI18n.getLocale && window.HosI18n.getLocale() === 'en-US';
    }

    /**
     * 带鉴权加载 [data-cover] 节点背景图。coverUrl 必须是 /api/hoshealth/.../cover，不能是库内相对路径。
     */
    function dialogApi() {
        return window.HosDialog || null;
    }

    /** 确认框：返回 Promise，确定为 true、取消为 false */
    function confirm(message, options) {
        var api = dialogApi();
        if (api && typeof api.confirm === 'function') {
            return api.confirm(message, options);
        }
        return Promise.resolve(window.confirm(String(message == null ? '' : message)));
    }

    /** 提示框：Promise，确定后 resolve */
    function alert(message, options) {
        var api = dialogApi();
        if (api && typeof api.alert === 'function') {
            return api.alert(message, options);
        }
        window.alert(String(message == null ? '' : message));
        return Promise.resolve(true);
    }

    /**
     * 输入框：确认返回 trim 字符串，取消返回 null。
     * @param {string|Object} options 字符串视为 title；或 {title, tip, placeholder, ...}
     */
    function prompt(options) {
        var opts = options;
        if (typeof options === 'string') {
            opts = { title: options };
        }
        opts = opts || {};
        var api = dialogApi();
        if (api && typeof api.prompt === 'function') {
            return api.prompt(opts);
        }
        var raw = window.prompt(opts.title || opts.message || '', opts.defaultValue || '');
        return Promise.resolve(raw === null ? null : String(raw));
    }

    /** 轻提示；无 HosDialog 时错误回退 alert，成功忽略 */
    function toast(message, options) {
        var api = dialogApi();
        if (api && typeof api.toast === 'function') {
            api.toast(message, options);
            return;
        }
        if (options && options.type === 'err') {
            window.alert(String(message == null ? '' : message));
        }
    }

    function loadCovers(root) {
        if (!root || !window.HosAuth) {
            return;
        }
        var headers = window.HosAuth.getAuthHeaders
            ? Object.assign({}, window.HosAuth.getAuthHeaders(), { 'X-Requested-With': 'XMLHttpRequest' })
            : {};
        var nodes = root.querySelectorAll('[data-cover]');
        for (var i = 0; i < nodes.length; i++) {
            (function (node) {
                var url = node.getAttribute('data-cover');
                if (!url || url.indexOf('/api/') !== 0) {
                    return;
                }
                fetch(url, { headers: headers, cache: 'no-store' }).then(function (res) {
                    var type = res.headers.get('Content-Type') || '';
                    if (!res.ok || type.indexOf('image/') !== 0) {
                        throw new Error('cover');
                    }
                    return res.blob();
                }).then(function (blob) {
                    var objectUrl = URL.createObjectURL(blob);
                    node.style.backgroundImage = "url('" + objectUrl + "')";
                    node.classList.add('has-cover');
                }).catch(function () {
                    node.classList.remove('has-cover');
                });
            })(nodes[i]);
        }
    }

    /**
     * 未登录：跳「我的」统一登录入口，不直接打开 /hoshealth/login，避免与个人中心重复登录。
     */
    function goMyLogin(returnPath) {
        var ret = returnPath;
        if (ret == null || ret === '') {
            ret = location.pathname + (location.search || '') + (location.hash || '');
        }
        location.replace('/hoshealth/my?return=' + encodeURIComponent(ret));
    }

    window.SmartUi = {
        el: el,
        escapeHtml: escapeHtml,
        empty: empty,
        emptyError: emptyError,
        isAccessDeniedMessage: isAccessDeniedMessage,
        cardLink: cardLink,
        formatDay: formatDay,
        formatDateTime: formatDateTime,
        groupSchemeStatus: groupSchemeStatus,
        groupSchemeMethod: groupSchemeMethod,
        ymd: ymd,
        startOfWeek: startOfWeek,
        addDays: addDays,
        t: t,
        isEn: isEn,
        loadCovers: loadCovers,
        confirm: confirm,
        alert: alert,
        prompt: prompt,
        toast: toast,
        goMyLogin: goMyLogin
    };
})(window);
