/**
 * C 端 H5 纯前端 i18n：localStorage + 文案包 + data-i18n / HosI18n.t
 */
(function (window, document) {
    'use strict';

    var STORAGE_KEY = 'hos.locale';
    var DEFAULT_LOCALE = 'zh-CN';
    var SUPPORTED = { 'zh-CN': true, 'en-US': true };
    var EVENT = 'hos:localechange';

    var messages = window.HosI18nMessages || (window.HosI18nMessages = {});
    var current = DEFAULT_LOCALE;

    function normalize(locale) {
        if (!locale) {
            return DEFAULT_LOCALE;
        }
        var raw = String(locale).trim();
        if (SUPPORTED[raw]) {
            return raw;
        }
        var lower = raw.toLowerCase();
        if (lower.indexOf('en') === 0) {
            return 'en-US';
        }
        return DEFAULT_LOCALE;
    }

    function readStored() {
        try {
            return normalize(localStorage.getItem(STORAGE_KEY));
        } catch (e) {
            return DEFAULT_LOCALE;
        }
    }

    function writeStored(locale) {
        try {
            localStorage.setItem(STORAGE_KEY, locale);
        } catch (e) { /* ignore */ }
    }

    function pack(locale) {
        return messages[locale] || messages[DEFAULT_LOCALE] || {};
    }

    /**
     * @param {string} key
     * @param {Object=} params  支持 {n} / {name} 占位
     * @returns {string}
     */
    function t(key, params) {
        if (!key) {
            return '';
        }
        var dict = pack(current);
        var fallback = pack(DEFAULT_LOCALE);
        var text = dict[key];
        if (text == null || text === '') {
            text = fallback[key];
        }
        if (text == null || text === '') {
            text = key;
        }
        text = String(text);
        if (params && typeof params === 'object') {
            text = text.replace(/\{(\w+)\}/g, function (_, name) {
                return params[name] != null ? String(params[name]) : '{' + name + '}';
            });
        }
        return text;
    }

    function setAttrText(el, attr, value) {
        if (attr === 'text' || attr === 'html') {
            return;
        }
        if (attr === 'title' || attr === 'placeholder' || attr === 'alt' || attr === 'aria-label') {
            el.setAttribute(attr, value);
            return;
        }
        el.setAttribute(attr, value);
    }

    function applyElement(el) {
        var key = el.getAttribute('data-i18n');
        if (key) {
            var mode = el.getAttribute('data-i18n-mode');
            var val = t(key);
            if (mode === 'html') {
                el.innerHTML = val;
            } else {
                el.textContent = val;
            }
        }
        var attrSpec = el.getAttribute('data-i18n-attr');
        if (!attrSpec) {
            return;
        }
        attrSpec.split(';').forEach(function (part) {
            var pair = part.split(':');
            if (pair.length < 2) {
                return;
            }
            var attr = pair[0].trim();
            var attrKey = pair.slice(1).join(':').trim();
            if (attr && attrKey) {
                setAttrText(el, attr, t(attrKey));
            }
        });
    }

    function apply(root) {
        var scope = root && root.querySelectorAll ? root : document;
        var nodes = scope.querySelectorAll('[data-i18n], [data-i18n-attr]');
        for (var i = 0; i < nodes.length; i++) {
            applyElement(nodes[i]);
        }
        if (scope === document || scope === document.documentElement || scope === document.body) {
            syncSwitcher();
            syncHtmlLang();
        }
    }

    function syncHtmlLang() {
        document.documentElement.setAttribute('lang', current === 'en-US' ? 'en' : 'zh-CN');
    }

    function syncSwitcher() {
        var switches = document.querySelectorAll('.hos-lang-switch [data-locale]');
        for (var i = 0; i < switches.length; i++) {
            var btn = switches[i];
            var loc = btn.getAttribute('data-locale');
            if (loc === current) {
                btn.classList.add('is-active');
                btn.setAttribute('aria-pressed', 'true');
            } else {
                btn.classList.remove('is-active');
                btn.setAttribute('aria-pressed', 'false');
            }
        }
    }

    function setLocale(locale, opts) {
        var next = normalize(locale);
        var silent = opts && opts.silent;
        var prev = current;
        current = next;
        writeStored(next);
        apply(document);
        if (!silent && prev !== next) {
            try {
                document.dispatchEvent(new CustomEvent(EVENT, { detail: { locale: next, prev: prev } }));
            } catch (e) {
                // IE 兜底：不派发也已 apply DOM
            }
        }
        return next;
    }

    function getLocale() {
        return current;
    }

    function onChange(handler) {
        if (typeof handler !== 'function') {
            return function () {};
        }
        var wrapped = function (ev) {
            handler((ev && ev.detail && ev.detail.locale) || current, ev);
        };
        document.addEventListener(EVENT, wrapped);
        return function () {
            document.removeEventListener(EVENT, wrapped);
        };
    }

    function bindSwitcher(root) {
        var scope = root || document;
        scope.addEventListener('click', function (ev) {
            var btn = ev.target && ev.target.closest ? ev.target.closest('.hos-lang-switch [data-locale]') : null;
            if (!btn) {
                return;
            }
            ev.preventDefault();
            setLocale(btn.getAttribute('data-locale'));
        });
    }

    current = readStored();

    var HosI18n = {
        STORAGE_KEY: STORAGE_KEY,
        EVENT: EVENT,
        t: t,
        apply: apply,
        applyElement: applyElement,
        getLocale: getLocale,
        setLocale: setLocale,
        onChange: onChange,
        bindSwitcher: bindSwitcher,
        normalize: normalize
    };

    window.HosI18n = HosI18n;

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function () {
            bindSwitcher(document);
            apply(document);
        });
    } else {
        bindSwitcher(document);
        apply(document);
    }
})(window, document);
