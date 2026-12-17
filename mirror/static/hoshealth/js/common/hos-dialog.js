/**
 * C 端统一弹框：提示、确认、自定义内容、表单输入（如拒绝原因）。
 */
(function (window, document) {
    'use strict';

    var STYLE_ID = 'hosDialogStyle';
    var MASK_ID = 'hosDialogMask';
    var activeResolver = null;

    var DIALOG_CSS = [
        '.hos-dialog-mask{position:fixed;inset:0;z-index:10050;background:rgba(15,23,42,.45);display:none;align-items:center;justify-content:center;padding:.4rem;box-sizing:border-box}',
        '.hos-dialog-mask.is-open{display:flex}',
        '.hos-dialog-panel{width:100%;max-width:6.4rem;background:#fff;border-radius:.2rem;overflow:hidden;box-shadow:0 .12rem .4rem rgba(0,0,0,.15);box-sizing:border-box;max-height:88vh;display:flex;flex-direction:column}',
        '.hos-dialog-panel--wide{max-width:6.8rem}',
        '.hos-dialog-title{margin:0;padding:.36rem .36rem 0;font-size:.32rem;font-weight:700;line-height:1.35;color:#111827;text-align:center;flex-shrink:0}',
        '.hos-dialog-body{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch}',
        '.hos-dialog-message{padding:.36rem;font-size:.3rem;line-height:1.55;color:#1f2d3d;text-align:center;white-space:pre-wrap;word-break:break-word}',
        '.hos-dialog-panel.has-title .hos-dialog-message{padding-top:.16rem}',
        '.hos-dialog-content{padding:0 .36rem .28rem;font-size:.26rem;line-height:1.55;color:#374151;text-align:left}',
        '.hos-dialog-panel.has-title .hos-dialog-content{padding-top:.12rem}',
        '.hos-dialog-tip{margin:0 0 .16rem;font-size:.22rem;color:#6b7280;line-height:1.45}',
        '.hos-dialog-textarea{width:100%;box-sizing:border-box;font-size:.24rem;padding:.12rem;border:.02rem solid #e5e7eb;border-radius:.08rem;resize:vertical;min-height:1.6rem;line-height:1.45;color:#111827;outline:none}',
        '.hos-dialog-scroll{max-height:4.2rem;overflow-y:auto;-webkit-overflow-scrolling:touch}',
        '.hos-dialog-scroll p{margin:0 0 .12rem}',
        '.hos-dialog-actions{display:flex;border-top:1px solid #e6ebf2;flex-shrink:0}',
        '.hos-dialog-btn{flex:1;border:none;background:#fff;font-size:.3rem;line-height:1.2;padding:.28rem .16rem;cursor:pointer;-webkit-appearance:none;appearance:none;color:#0e8f53}',
        '.hos-dialog-btn+.hos-dialog-btn{border-left:1px solid #e6ebf2}',
        '.hos-dialog-btn--primary{font-weight:600;color:#0b6b45}',
        '.hos-dialog-btn--single{font-weight:600;color:#0b6b45}',
        '.hos-dialog-textarea:focus{border-color:#0e8f53}'
    ].join('');

    function escapeHtml(text) {
        return String(text == null ? '' : text)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/"/g, '&quot;');
    }

    function ensureStyle() {
        if (document.getElementById(STYLE_ID)) {
            return;
        }
        var style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = DIALOG_CSS;
        document.head.appendChild(style);
    }

    function ensureMask() {
        var mask = document.getElementById(MASK_ID);
        if (mask) {
            return mask;
        }
        mask = document.createElement('div');
        mask.id = MASK_ID;
        mask.className = 'hos-dialog-mask';
        mask.setAttribute('role', 'dialog');
        mask.setAttribute('aria-modal', 'true');
        mask.innerHTML = ''
            + '<div class="hos-dialog-panel" data-role="panel">'
            + '<p class="hos-dialog-title" data-role="title" style="display:none;"></p>'
            + '<div class="hos-dialog-body">'
            + '<div class="hos-dialog-message" data-role="message"></div>'
            + '<div class="hos-dialog-content" data-role="content" style="display:none;"></div>'
            + '</div>'
            + '<div class="hos-dialog-actions" data-role="actions"></div>'
            + '</div>';
        document.body.appendChild(mask);
        mask.addEventListener('click', function (event) {
            if (event.target !== mask) {
                return;
            }
            if (activeResolver && activeResolver.dismissOnBackdrop) {
                finish(null);
            }
        });
        return mask;
    }

    function finish(value) {
        var mask = document.getElementById(MASK_ID);
        if (mask) {
            mask.classList.remove('is-open');
            mask.setAttribute('aria-hidden', 'true');
            var contentEl = mask.querySelector('[data-role="content"]');
            if (contentEl) {
                contentEl.innerHTML = '';
            }
        }
        var resolver = activeResolver;
        activeResolver = null;
        if (resolver && typeof resolver.resolve === 'function') {
            resolver.resolve(value);
        }
    }

    function normalizeMessage(message) {
        if (message === null || message === undefined) {
            return '';
        }
        return String(message);
    }

    /**
     * @param {Object} config
     * @param {string} [config.message]
     * @param {string} [config.contentHtml]
     * @param {string} [config.title]
     * @param {boolean} [config.wide]
     * @param {Array<{text:string,value:*,primary?:boolean,onClick?:function}>} config.buttons
     * @param {boolean} [config.dismissOnBackdrop=false]
     * @param {string} [config.focusSelector]
     * @returns {Promise<*>}
     */
    function open(config) {
        config = config || {};
        ensureStyle();
        var mask = ensureMask();
        var panel = mask.querySelector('[data-role="panel"]');
        var titleEl = mask.querySelector('[data-role="title"]');
        var messageEl = mask.querySelector('[data-role="message"]');
        var contentEl = mask.querySelector('[data-role="content"]');
        var actionsEl = mask.querySelector('[data-role="actions"]');
        var buttons = config.buttons || [];
        var title = (config.title || '').trim();
        var contentHtml = config.contentHtml || '';
        var hasContent = !!String(contentHtml).trim();

        if (activeResolver) {
            activeResolver.resolve(null);
            activeResolver = null;
        }

        panel.classList.toggle('hos-dialog-panel--wide', config.wide === true);

        if (hasContent) {
            messageEl.style.display = 'none';
            messageEl.textContent = '';
            contentEl.style.display = 'block';
            contentEl.innerHTML = contentHtml;
        } else {
            contentEl.style.display = 'none';
            contentEl.innerHTML = '';
            messageEl.style.display = 'block';
            messageEl.textContent = normalizeMessage(config.message);
        }

        if (title) {
            titleEl.textContent = title;
            titleEl.style.display = 'block';
            panel.classList.add('has-title');
            mask.setAttribute('aria-labelledby', 'hosDialogTitle');
        } else {
            titleEl.textContent = '';
            titleEl.style.display = 'none';
            panel.classList.remove('has-title');
            mask.removeAttribute('aria-labelledby');
        }
        mask.setAttribute('aria-describedby', hasContent ? 'hosDialogContent' : 'hosDialogMessage');
        messageEl.id = 'hosDialogMessage';
        contentEl.id = 'hosDialogContent';
        titleEl.id = 'hosDialogTitle';

        actionsEl.innerHTML = '';
        var singleButton = buttons.length === 1;
        buttons.forEach(function (btn) {
            var button = document.createElement('button');
            button.type = 'button';
            button.className = 'hos-dialog-btn';
            if (btn.primary) {
                button.className += ' hos-dialog-btn--primary';
            }
            if (singleButton) {
                button.className += ' hos-dialog-btn--single';
            }
            button.textContent = btn.text || (window.HosI18n ? window.HosI18n.t('btn.ok') : '确定');
            button.addEventListener('click', function () {
                var value = btn.value;
                if (typeof btn.onClick === 'function') {
                    var custom = btn.onClick();
                    if (custom === undefined) {
                        return;
                    }
                    value = custom;
                }
                finish(value);
            });
            actionsEl.appendChild(button);
        });

        return new Promise(function (resolve) {
            activeResolver = {
                resolve: resolve,
                dismissOnBackdrop: config.dismissOnBackdrop === true
            };
            mask.classList.add('is-open');
            mask.setAttribute('aria-hidden', 'false');
            var focusEl = null;
            if (config.focusSelector) {
                focusEl = mask.querySelector(config.focusSelector);
            }
            if (!focusEl) {
                focusEl = actionsEl.querySelector('button');
            }
            if (focusEl && typeof focusEl.focus === 'function') {
                setTimeout(function () {
                    focusEl.focus();
                }, 0);
            }
        });
    }

    function alert(message, options) {
        options = options || {};
        return open({
            title: options.title,
            message: message,
            dismissOnBackdrop: false,
            buttons: [{ text: options.confirmText || i18nText('btn.ok', '确定'), value: true, primary: true }]
        });
    }

    function i18nText(key, fallback) {
        return window.HosI18n ? window.HosI18n.t(key) : fallback;
    }

    function confirm(message, options) {
        options = options || {};
        return open({
            title: options.title,
            message: message,
            dismissOnBackdrop: options.dismissOnBackdrop === true,
            buttons: [
                { text: options.cancelText || i18nText('btn.cancel', '取消'), value: false },
                { text: options.confirmText || i18nText('btn.ok', '确定'), value: true, primary: true }
            ]
        }).then(function (value) {
            return value === true;
        });
    }

    /** 双按钮选择，返回 false / true；点击遮罩且允许关闭时返回 null。 */
    function choose(message, options) {
        options = options || {};
        return open({
            title: options.title,
            message: message,
            wide: options.wide,
            dismissOnBackdrop: options.dismissOnBackdrop !== false,
            buttons: [
                { text: options.cancelText || i18nText('btn.cancel', '取消'), value: false },
                { text: options.confirmText || i18nText('btn.ok', '确定'), value: true, primary: true }
            ]
        });
    }

    /**
     * 带输入框的弹框，确认返回 trim 后的字符串，取消或点遮罩返回 null。
     */
    function prompt(options) {
        options = options || {};
        var fieldId = 'hosDialogPromptField';
        var html = '';
        if (options.tip) {
            html += '<p class="hos-dialog-tip">' + escapeHtml(options.tip) + '</p>';
        }
        html += '<textarea id="' + fieldId + '" class="hos-dialog-textarea" rows="' + (options.rows || 4) + '"'
            + ' maxlength="' + (options.maxLength || 500) + '"'
            + ' placeholder="' + escapeHtml(options.placeholder || '') + '"></textarea>';
        return open({
            title: options.title,
            contentHtml: html,
            focusSelector: '#' + fieldId,
            dismissOnBackdrop: options.dismissOnBackdrop !== false,
            buttons: [
                { text: options.cancelText || i18nText('btn.cancel', '取消'), value: null },
                { text: options.confirmText || i18nText('btn.ok', '确定'), value: true, primary: true }
            ]
        }).then(function (confirmed) {
            if (confirmed !== true) {
                return null;
            }
            var el = document.getElementById(fieldId);
            return el ? String(el.value || '').trim() : '';
        });
    }

    /** 可滚动正文 + 双按钮（如隐私协议）。 */
    function scrollChoose(options) {
        options = options || {};
        var html = '<div class="hos-dialog-scroll">' + (options.contentHtml || '') + '</div>';
        return open({
            title: options.title,
            contentHtml: html,
            wide: true,
            dismissOnBackdrop: options.dismissOnBackdrop === true,
            buttons: [
                { text: options.cancelText || i18nText('btn.cancel', '取消'), value: false },
                { text: options.confirmText || i18nText('btn.ok', '确定'), value: true, primary: true }
            ]
        });
    }

    var TOAST_STYLE_ID = 'hosToastStyle';
    var TOAST_ID = 'hosDialogToast';
    var toastHideTimer = null;
    var TOAST_CSS = [
        '.hos-toast{position:fixed;left:50%;bottom:1.35rem;transform:translateX(-50%) translateY(.2rem);',
        'max-width:5.8rem;padding:.22rem .36rem;border-radius:.12rem;font-size:.26rem;line-height:1.45;',
        'text-align:center;color:#fff;background:rgba(17,24,39,.88);box-shadow:0 .08rem .24rem rgba(0,0,0,.18);',
        'z-index:10060;pointer-events:none;opacity:0;transition:opacity .2s ease,transform .2s ease;',
        'box-sizing:border-box;word-break:break-word}',
        '.hos-toast.is-show{opacity:1;transform:translateX(-50%) translateY(0)}',
        '.hos-toast--err{background:rgba(185,28,28,.92)}',
        '.hos-toast--ok{background:rgba(22,101,52,.92)}',
        '.hos-toast--info{background:rgba(71,85,105,.92)}'
    ].join('');

    function ensureToastStyle() {
        if (document.getElementById(TOAST_STYLE_ID)) {
            return;
        }
        var style = document.createElement('style');
        style.id = TOAST_STYLE_ID;
        style.textContent = TOAST_CSS;
        document.head.appendChild(style);
    }

    /**
     * 轻提示（对齐「我的资料」profile-toast 样式）。
     * @param {string} message
     * @param {{type?: 'ok'|'err'|'info', duration?: number}} [options]
     */
    function toast(message, options) {
        options = options || {};
        var text = normalizeMessage(message);
        if (!text) {
            return;
        }
        ensureToastStyle();
        var el = document.getElementById(TOAST_ID);
        if (!el) {
            el = document.createElement('div');
            el.id = TOAST_ID;
            el.className = 'hos-toast';
            el.setAttribute('role', 'status');
            el.setAttribute('aria-live', 'polite');
            document.body.appendChild(el);
        }
        var type = options.type || '';
        el.className = 'hos-toast' + (type === 'err' ? ' hos-toast--err' : (type === 'ok' ? ' hos-toast--ok' : (type === 'info' ? ' hos-toast--info' : '')));
        el.textContent = text;
        // 强制重绘以便连续触发动画
        void el.offsetWidth;
        el.classList.add('is-show');
        if (toastHideTimer) {
            clearTimeout(toastHideTimer);
        }
        var duration = typeof options.duration === 'number' ? options.duration : Math.min(3200, Math.max(1600, 1200 + text.length * 40));
        toastHideTimer = setTimeout(function () {
            el.classList.remove('is-show');
        }, duration);
    }

    window.HosDialog = {
        open: open,
        alert: alert,
        confirm: confirm,
        choose: choose,
        prompt: prompt,
        scrollChoose: scrollChoose,
        toast: toast
    };
})(window, document);
