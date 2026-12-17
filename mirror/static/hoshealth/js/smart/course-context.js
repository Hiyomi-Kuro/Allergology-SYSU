/**
 * 智慧课堂「当前课程」上下文：持久化 + 选课 Sheet。
 * 职责仅限 courseId 记忆与选课 UI，不承载业务列表逻辑。
 */
(function (window) {
    var STORAGE_PREFIX = 'smart.currentCourse.';
    var listeners = [];

    function userKey() {
        var uid = '';
        try {
            uid = localStorage.getItem('hosUserId') || '';
        } catch (e) { /* ignore */ }
        return STORAGE_PREFIX + (uid || 'anon');
    }

    function normalize(course) {
        if (!course || course.courseId == null || course.courseId === '') {
            return null;
        }
        return {
            courseId: String(course.courseId),
            courseName: course.courseName || course.name || '',
            className: course.className || '',
            termName: course.termName || '',
            leaderUserId: course.leaderUserId || null,
            leaderName: course.leaderName || '',
            teachers: course.leaderName || course.teachers || course.ownerName || '',
            coverUrl: course.coverUrl || '',
            roleLabel: course.roleLabel || '',
            subtitle: course.subtitle || course.kicker || ''
        };
    }

    function get() {
        try {
            var raw = localStorage.getItem(userKey());
            if (!raw) {
                return null;
            }
            return normalize(JSON.parse(raw));
        } catch (e) {
            return null;
        }
    }

    function set(course) {
        var next = normalize(course);
        if (!next) {
            return null;
        }
        try {
            localStorage.setItem(userKey(), JSON.stringify(next));
        } catch (e) { /* ignore */ }
        notify(next);
        return next;
    }

    function clear() {
        try {
            localStorage.removeItem(userKey());
        } catch (e) { /* ignore */ }
        notify(null);
    }

    function id() {
        var c = get();
        return c ? c.courseId : '';
    }

    /**
     * 用课程列表校正上下文：一门课自动选中；缓存不在列表中则清除。
     * @returns {{ course: object|null, needPick: boolean, list: array }}
     */
    function syncWithList(list) {
        list = list || [];
        if (!list.length) {
            clear();
            return { course: null, needPick: false, list: list };
        }
        if (list.length === 1) {
            return { course: set(list[0]), needPick: false, list: list };
        }
        var cur = get();
        if (!cur) {
            return { course: null, needPick: true, list: list };
        }
        for (var i = 0; i < list.length; i++) {
            if (String(list[i].courseId) === String(cur.courseId)) {
                return { course: set(Object.assign({}, cur, list[i])), needPick: false, list: list };
            }
        }
        clear();
        return { course: null, needPick: true, list: list };
    }

    function onChange(fn) {
        if (typeof fn === 'function') {
            listeners.push(fn);
        }
        return function () {
            listeners = listeners.filter(function (x) { return x !== fn; });
        };
    }

    function notify(course) {
        listeners.slice().forEach(function (fn) {
            try {
                fn(course);
            } catch (e) { /* ignore */ }
        });
    }

    function metaLine(course) {
        if (!course) {
            return '';
        }
        return [course.termName, course.className, course.teachers || course.roleLabel || course.subtitle]
            .filter(Boolean).join(' · ');
    }

    function href(path) {
        var cid = id();
        if (!cid) {
            return '#/home';
        }
        return '/hoshealth/smart/course/' + encodeURIComponent(cid) + (path || '');
    }

    /**
     * 底部选课 Sheet。
     * @param {{ list: array, title?: string, onPick?: function, allowClear?: boolean }} opts
     */
    function openPicker(opts) {
        opts = opts || {};
        var Ui = window.SmartUi;
        var list = opts.list || [];
        var title = opts.title || (Ui ? Ui.t('smart.ctx.pickTitle', '选择课程') : '选择课程');
        closePicker();

        var mask = document.createElement('div');
        mask.className = 'smart-sheet-mask';
        mask.id = 'smartCoursePickerMask';

        var sheet = document.createElement('div');
        sheet.className = 'smart-sheet smart-course-picker';
        sheet.id = 'smartCoursePicker';
        sheet.setAttribute('role', 'dialog');
        sheet.setAttribute('aria-modal', 'true');

        var curId = id();
        var bodyHtml = '';
        if (!list.length) {
            bodyHtml = Ui
                ? Ui.empty(Ui.t('smart.empty.coursesS', '暂无课程'), Ui.t('smart.ctx.emptyHint', '入班或建课后再来'))
                : '<div class="smart-empty">暂无课程</div>';
        } else {
            bodyHtml = '<div class="smart-course-pick-list">';
            list.forEach(function (c) {
                var item = normalize(c);
                var on = curId && String(item.courseId) === String(curId);
                var meta = metaLine(item);
                bodyHtml += '<button type="button" class="smart-course-pick-item'
                    + (on ? ' is-on' : '') + '" data-course-id="'
                    + (Ui ? Ui.escapeHtml(item.courseId) : item.courseId) + '">'
                    + '<div class="smart-course-pick-cover"'
                    + (item.coverUrl ? (' data-cover="' + (Ui ? Ui.escapeHtml(item.coverUrl) : item.coverUrl) + '"') : '')
                    + '></div>'
                    + '<div class="smart-course-pick-main">'
                    + '<div class="smart-course-pick-title">'
                    + (Ui ? Ui.escapeHtml(item.courseName || '未命名课程') : (item.courseName || '未命名课程'))
                    + '</div>'
                    + (meta ? '<div class="smart-course-pick-meta">'
                        + (Ui ? Ui.escapeHtml(meta) : meta) + '</div>' : '')
                    + '</div>'
                    + (on ? '<span class="smart-course-pick-check" aria-hidden="true">✓</span>' : '')
                    + '</button>';
            });
            bodyHtml += '</div>';
        }

        sheet.innerHTML = ''
            + '<div class="smart-sheet-handle" aria-hidden="true"></div>'
            + '<div class="smart-sheet-head">'
            + '<h3>' + (Ui ? Ui.escapeHtml(title) : title) + '</h3>'
            + '<button type="button" class="smart-sheet-close" data-act="close" aria-label="关闭">×</button>'
            + '</div>'
            + '<div class="smart-sheet-body">' + bodyHtml + '</div>';

        function dismiss() {
            closePicker();
            if (typeof opts.onCancel === 'function') {
                opts.onCancel();
            }
        }

        mask.addEventListener('click', dismiss);
        sheet.addEventListener('click', function (e) {
            var closeBtn = e.target.closest('[data-act="close"]');
            if (closeBtn) {
                dismiss();
                return;
            }
            var item = e.target.closest('[data-course-id]');
            if (!item) {
                return;
            }
            var cid = item.getAttribute('data-course-id');
            var found = null;
            for (var i = 0; i < list.length; i++) {
                if (String(list[i].courseId) === String(cid)) {
                    found = list[i];
                    break;
                }
            }
            if (!found) {
                return;
            }
            var saved = set(found);
            closePicker();
            if (typeof opts.onPick === 'function') {
                opts.onPick(saved);
            }
        });

        document.body.appendChild(mask);
        document.body.appendChild(sheet);
        document.body.classList.add('smart-sheet-open');
        if (Ui && Ui.loadCovers) {
            Ui.loadCovers(sheet);
        }
    }

    function closePicker() {
        var mask = document.getElementById('smartCoursePickerMask');
        var sheet = document.getElementById('smartCoursePicker');
        if (mask && mask.parentNode) {
            mask.parentNode.removeChild(mask);
        }
        if (sheet && sheet.parentNode) {
            sheet.parentNode.removeChild(sheet);
        }
        document.body.classList.remove('smart-sheet-open');
    }

    /** 首页当前课程条 HTML（不含事件，由调用方绑定）。opts.infoHref 时课名可点进课程信息。 */
    function barHtml(course, opts) {
        opts = opts || {};
        var Ui = window.SmartUi;
        var esc = Ui ? Ui.escapeHtml : function (s) { return String(s || ''); };
        if (!course) {
            return ''
                + '<button type="button" class="smart-ctx-bar is-empty" data-smart-ctx="pick">'
                + '<div class="smart-ctx-bar-text">'
                + '<b>' + esc(opts.emptyTitle || (Ui ? Ui.t('smart.ctx.pick', '请选择课程') : '请选择课程')) + '</b>'
                + '<span>' + esc(opts.emptyHint || (Ui ? Ui.t('smart.ctx.pickHint', '选课后资源、小组、课表将跟这门课') : '选课后资源、小组、课表将跟这门课')) + '</span>'
                + '</div>'
                + '<em>' + esc(Ui ? Ui.t('smart.ctx.choose', '选择') : '选择') + '</em>'
                + '</button>';
        }
        var meta = metaLine(course);
        var title = esc(course.courseName || (Ui ? Ui.t('smart.courses.unnamed', '未命名课程') : '未命名课程'));
        var textInner = opts.infoHref
            ? ('<a class="smart-ctx-bar-link" href="' + esc(opts.infoHref) + '">'
                + '<b>' + title + '</b>'
                + (meta ? '<span>' + esc(meta) + '</span>' : '')
                + '</a>')
            : ('<b>' + title + '</b>' + (meta ? '<span>' + esc(meta) + '</span>' : ''));
        return ''
            + '<div class="smart-ctx-bar">'
            + '<div class="smart-ctx-bar-cover"'
            + (course.coverUrl ? (' data-cover="' + esc(course.coverUrl) + '"') : '')
            + '></div>'
            + '<div class="smart-ctx-bar-text">' + textInner + '</div>'
            + '<button type="button" class="smart-ctx-switch" data-smart-ctx="pick">'
            + esc(Ui ? Ui.t('smart.ctx.switch', '切换') : '切换')
            + '</button>'
            + '</div>';
    }

    window.SmartCourseContext = {
        get: get,
        set: set,
        clear: clear,
        id: id,
        syncWithList: syncWithList,
        onChange: onChange,
        metaLine: metaLine,
        href: href,
        openPicker: openPicker,
        closePicker: closePicker,
        barHtml: barHtml
    };
})(window);
