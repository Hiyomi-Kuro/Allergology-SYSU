/**
 * 教师风采详情弹框（列表点击 / 深链 /hoshealth/teacher/{id}）
 */
(function (window) {
    var state = {
        open: false,
        contentId: null,
        historyManaged: false,
        lastContent: null
    };

    function t(key, fb) {
        return window.HosI18n ? window.HosI18n.t(key) : fb;
    }

    function escapeHtml(s) {
        if (s == null) {
            return '';
        }
        return String(s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function parseJobTitle(content) {
        if (window.HosTeacherList && typeof HosTeacherList.parseJobTitle === 'function') {
            return HosTeacherList.parseJobTitle(content);
        }
        if (!content || !content.extendData) {
            return '';
        }
        try {
            var ext = typeof content.extendData === 'string' ? JSON.parse(content.extendData) : content.extendData;
            return (ext.job_title || '').trim();
        } catch (e) {
            return '';
        }
    }

    function getModalEl() {
        return document.getElementById('hosTeacherModal');
    }

    function getBodyEl() {
        var modal = getModalEl();
        return modal ? modal.querySelector('.hos-teacher-modal__body') : null;
    }

    function ensureDom() {
        if (getModalEl()) {
            return;
        }
        var parts = [];
        parts.push('<div id="hosTeacherModal" class="hos-teacher-modal" aria-hidden="true" role="dialog" aria-modal="true">');
        parts.push('<div class="hos-teacher-modal__backdrop"></div>');
        parts.push('<div class="hos-teacher-modal__panel">');
        parts.push('<div class="hos-teacher-modal__handle" aria-hidden="true"></div>');
        parts.push('<button type="button" class="hos-teacher-modal__close" aria-label="' + t('btn.close', '关闭') + '">&times;</button>');
        parts.push('<div class="hos-teacher-modal__scroll">');
        parts.push('<div class="hos-teacher-modal__body"></div>');
        parts.push('</div></div></div>');
        document.body.insertAdjacentHTML('beforeend', parts.join(''));

        var modal = getModalEl();
        modal.querySelector('.hos-teacher-modal__close').addEventListener('click', function () {
            close(false);
        });
        modal.querySelector('.hos-teacher-modal__backdrop').addEventListener('click', function () {
            close(false);
        });
    }

    function applyChromeLocale() {
        var modal = getModalEl();
        if (!modal) {
            return;
        }
        var closeBtn = modal.querySelector('.hos-teacher-modal__close');
        if (closeBtn) {
            closeBtn.setAttribute('aria-label', t('btn.close', '关闭'));
        }
        if (state.open && state.lastContent) {
            renderContent(state.lastContent);
        }
    }

    function renderLoading() {
        var body = getBodyEl();
        if (body) {
            body.innerHTML = '<div class="hos-teacher-modal__loading"><span class="hos-teacher-modal__spinner"></span><p>' +
                t('empty.loadingEllipsis', '加载中…') + '</p></div>';
        }
    }

    function renderError(msg) {
        var body = getBodyEl();
        if (body) {
            body.innerHTML = '<div class="hos-teacher-modal__error">' +
                escapeHtml(msg || t('empty.loadFailedShort', '加载失败')) + '</div>';
        }
    }

    function renderContent(content) {
        var body = getBodyEl();
        if (!body || !content) {
            return;
        }
        state.lastContent = content;
        var cover = (content.coverImage || '').trim();
        // CMS 标题保留原文；仅 UI 壳文案走 i18n
        var title = escapeHtml(content.title || t('teacher.fallbackTitle', '教师简介'));
        var jobTitle = escapeHtml(parseJobTitle(content));
        var descHtml = (content.contentDesc || '').trim()
            ? content.contentDesc
            : '<p>' + t('teacher.noIntro', '暂无简介') + '</p>';

        body.innerHTML =
            '<div class="hos-teacher-modal__hero">' +
            '  <div class="hos-teacher-modal__photo">' +
            (cover ? '<img src="' + escapeHtml(cover) + '" alt="' + title + '">' : '<span class="teacher-card-placeholder">' + t('teacher.noPhoto', '暂无照片') + '</span>') +
            '  </div>' +
            '  <div class="hos-teacher-modal__meta">' +
            '    <h2 id="hosTeacherModalTitle" class="hos-teacher-modal__name">' + title + '</h2>' +
            (jobTitle ? '<p class="hos-teacher-modal__job">' + jobTitle + '</p>' : '') +
            '  </div>' +
            '</div>' +
            '<section class="hos-teacher-modal__intro">' +
            '  <h3 class="hos-teacher-modal__intro-title">' + t('teacher.introTitle', '简介') + '</h3>' +
            '  <div class="hos-teacher-modal__bio teacher-detail-bio">' + descHtml + '</div>' +
            '</section>';
    }

    function syncHistory(contentId, mode) {
        var url = '/hoshealth/teacher/' + encodeURIComponent(String(contentId));
        if (mode === 'replace') {
            history.replaceState({ hosTeacherModal: true, id: contentId }, '', url);
            state.historyManaged = true;
            return;
        }
        if (mode === 'push') {
            history.pushState({ hosTeacherModal: true, id: contentId }, '', url);
            state.historyManaged = true;
        }
    }

    function open(contentId, options) {
        options = options || {};
        contentId = String(contentId || '').trim();
        if (!contentId) {
            return;
        }
        ensureDom();
        var modal = getModalEl();
        state.open = true;
        state.contentId = contentId;
        state.lastContent = null;
        modal.classList.add('is-open');
        modal.setAttribute('aria-hidden', 'false');
        document.body.classList.add('hos-teacher-modal-open');
        renderLoading();

        var historyMode = options.historyMode || 'push';
        if (historyMode !== 'none') {
            syncHistory(contentId, historyMode);
        }

        fetch('/api/hoshealth/content/' + encodeURIComponent(contentId))
            .then(function (r) { return r.json(); })
            .then(function (res) {
                if (!state.open || state.contentId !== contentId) {
                    return;
                }
                if (res.code !== 0 || !res.data) {
                    renderError(res.msg || t('toast.contentMissing', '内容不存在或未发布'));
                    return;
                }
                renderContent(res.data);
            })
            .catch(function () {
                if (state.open && state.contentId === contentId) {
                    renderError(t('empty.loadFailed', '加载失败，请稍后重试'));
                }
            });
    }

    function close(fromPopstate) {
        var modal = getModalEl();
        if (!modal || !state.open) {
            return;
        }
        state.open = false;
        state.contentId = null;
        state.lastContent = null;
        modal.classList.remove('is-open');
        modal.setAttribute('aria-hidden', 'true');
        document.body.classList.remove('hos-teacher-modal-open');

        if (!fromPopstate && state.historyManaged) {
            state.historyManaged = false;
            history.back();
        } else {
            state.historyManaged = false;
        }
    }

    function onPopState() {
        if (state.open) {
            close(true);
        }
    }

    function bindTeacherGrid() {
        var grid = document.getElementById('teacherGrid');
        if (!grid || grid._hosTeacherModalBound) {
            return;
        }
        grid._hosTeacherModalBound = true;
        grid.addEventListener('click', function (e) {
            var card = e.target.closest('.teacher-card[data-teacher-id]');
            if (!card) {
                return;
            }
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
                return;
            }
            e.preventDefault();
            open(card.getAttribute('data-teacher-id'), { historyMode: 'push' });
        });
    }

    function tryOpenPending() {
        var id = window.__pendingOpenTeacherId;
        if (!id) {
            return;
        }
        window.__pendingOpenTeacherId = null;
        open(id, { historyMode: 'replace' });
    }

    function queueOpen(contentId) {
        window.__pendingOpenTeacherId = String(contentId || '').trim();
    }

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && state.open) {
            close(false);
        }
    });
    window.addEventListener('popstate', onPopState);
    document.addEventListener('hos:localechange', applyChromeLocale);

    window.HosTeacherModal = {
        open: open,
        close: close,
        bindTeacherGrid: bindTeacherGrid,
        tryOpenPending: tryOpenPending,
        queueOpen: queueOpen
    };
})(window);
