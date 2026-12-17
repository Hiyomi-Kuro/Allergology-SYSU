/**
 * 前台顶栏扩展：联系我们弹框、粤心琴小程序（音乐调节情绪）。
 */
(function (window, document) {
    'use strict';

    /** 打包静态资源；开发时若未重新编译可回退到 profile 目录 */
    var QR_SRC_STATIC = '/static/hoshealth/images/about/contact_via_wecom.png';
    var QR_SRC_PROFILE = '/hoshealth/images/about/contact_via_wecom.png';

    /** 粤心琴微信小程序 */
    var YUE_XIN_QIN_APP_ID = 'wx703bca782ef30d9c';
    var YUE_XIN_QIN_PATH = '';

    var bound = false;
    var jssdkInited = false;
    var jssdkConfigStarted = false;
    var jssdkFailed = false;

    function t(key, fb) {
        return window.HosI18n ? window.HosI18n.t(key) : fb;
    }

    function isWechatBrowser() {
        return /MicroMessenger/i.test(navigator.userAgent || '');
    }

    if (isWechatBrowser()) {
        document.documentElement.classList.add('hos-wechat-env');
    }

    function buildContactDialogHtml() {
        return ''
            + '<div class="hos-contact-panel">'
            + '<div class="hos-contact-qr_wrap">'
            + '<img class="hos-contact-qr" src="' + QR_SRC_STATIC + '" alt="' + t('alt.wecomQr', '企业微信二维码') + '"'
            + ' onerror="if(this.dataset.fallback!==\'1\'){this.dataset.fallback=\'1\';this.src=\'' + QR_SRC_PROFILE + '\';}">'
            + '</div>'
            + '<p class="hos-contact-hint">' + t('contact.hint', '扫码添加教研室秘书企业微信，咨询课程与教研室相关事务') + '</p>'
            + '<div class="hos-contact-brand"><span class="hos-contact-brand_dot" aria-hidden="true"></span>'
            + '<span>' + t('brand.name', '中山大学变态反应学教研室') + '</span></div>'
            + '</div>';
    }

    function getContactNavLinkHtml() {
        var label = t('nav.contactTeacher', '联系老师');
        return '<a href="javascript:void(0)" data-nav-role="contact" role="button" aria-label="' + label + '">' + label + '</a>';
    }

    /** 开放标签模板内 button 须为明确 px 尺寸（百分比在 iframe 内无效）；勿写可见文字 */
    var WEAPP_HIT_FALLBACK_W = 160;
    var WEAPP_HIT_FALLBACK_H = 48;

    function buildLaunchTemplate(w, h) {
        return '<script type="text/wxtag-template">'
            + '<style>'
            + 'button{display:block;width:' + w + 'px;height:' + h + 'px;'
            + 'min-width:' + w + 'px;min-height:' + h + 'px;'
            + 'opacity:0;border:0;padding:0;margin:0;background:transparent;'
            + 'font-size:0;line-height:0;-webkit-tap-highlight-color:transparent;}'
            + '</style>'
            + '<button type="button"></button>'
            + '</script>';
    }

    function queryWeappSlots() {
        return document.querySelectorAll('.hos-nav-weapp-slot');
    }

    function ensureWeappOverlay(slot) {
        if (!slot) {
            return;
        }
        if (!slot.querySelector('wx-open-launch-weapp.hos-nav-weapp-launch')) {
            var launch = document.createElement('wx-open-launch-weapp');
            launch.className = 'hos-nav-weapp-launch';
            launch.setAttribute('appid', YUE_XIN_QIN_APP_ID);
            launch.setAttribute('path', YUE_XIN_QIN_PATH);
            launch.innerHTML = buildLaunchTemplate(WEAPP_HIT_FALLBACK_W, WEAPP_HIT_FALLBACK_H);
            slot.appendChild(launch);
        }
        if (!slot.querySelector('[data-nav-role="weapp-fallback"]')) {
            var fallback = document.createElement('a');
            fallback.href = 'javascript:void(0)';
            fallback.className = 'hos-nav-weapp-fallback';
            fallback.setAttribute('data-nav-role', 'weapp-fallback');
            fallback.setAttribute('aria-label', t('nav.musicRelax', '音乐舒缓'));
            slot.appendChild(fallback);
        }
    }

    function ensureAllWeappOverlays() {
        var slots = queryWeappSlots();
        var i;
        for (i = 0; i < slots.length; i++) {
            ensureWeappOverlay(slots[i]);
        }
    }

    function measureWeappSlot(slot) {
        var tab = slot.querySelector('.hos-nav-weapp-tab');
        if (!tab) {
            return null;
        }
        var rect = tab.getBoundingClientRect();
        var w = Math.ceil(rect.width);
        var h = Math.ceil(rect.height);
        if (w < 1 || h < 1) {
            return null;
        }
        return { w: w, h: h };
    }

    function isWeappLayoutReady() {
        var slots = queryWeappSlots();
        var i;
        var metrics;
        if (!slots.length) {
            return true;
        }
        for (i = 0; i < slots.length; i++) {
            metrics = measureWeappSlot(slots[i]);
            if (!metrics || metrics.w < 80 || metrics.h < 36) {
                return false;
            }
        }
        return true;
    }

    function whenWeappLayoutReady(callback, attempt) {
        var nextAttempt = (attempt || 0) + 1;
        if (isWeappLayoutReady()) {
            callback();
            return;
        }
        if (nextAttempt >= 30) {
            callback();
            return;
        }
        if (typeof window.requestAnimationFrame === 'function') {
            window.requestAnimationFrame(function () {
                whenWeappLayoutReady(callback, nextAttempt);
            });
        } else {
            setTimeout(function () {
                whenWeappLayoutReady(callback, nextAttempt);
            }, 50);
        }
    }

    function bindLaunchListeners(launch) {
        if (!launch || launch.dataset.hosBound === '1') {
            return;
        }
        launch.dataset.hosBound = '1';
        launch.addEventListener('ready', function () {
            if (window.console && typeof window.console.log === 'function') {
                window.console.log('wx-open-launch-weapp ready');
            }
        });
        launch.addEventListener('error', function (e) {
            if (window.console && typeof window.console.warn === 'function') {
                window.console.warn('wx-open-launch-weapp error', e && e.detail);
            }
        });
    }

    function bindAllLaunchListeners() {
        var launches = document.querySelectorAll('wx-open-launch-weapp.hos-nav-weapp-launch');
        var i;
        for (i = 0; i < launches.length; i++) {
            bindLaunchListeners(launches[i]);
        }
    }

    /**
     * 按 tab 实测尺寸写入开放标签模板；须在 wx.config 之前完成，config 之后勿改 innerHTML。
     */
    function prepareWeappLaunchHits() {
        var slots = queryWeappSlots();
        var i;
        var slot;
        var metrics;
        var launch;
        var key;
        for (i = 0; i < slots.length; i++) {
            slot = slots[i];
            metrics = measureWeappSlot(slot);
            if (!metrics) {
                continue;
            }
            launch = slot.querySelector('wx-open-launch-weapp.hos-nav-weapp-launch');
            if (!launch) {
                continue;
            }
            if (metrics.w < 80) {
                metrics.w = WEAPP_HIT_FALLBACK_W;
            }
            if (metrics.h < 36) {
                metrics.h = WEAPP_HIT_FALLBACK_H;
            }
            key = metrics.w + 'x' + metrics.h;
            launch.style.width = metrics.w + 'px';
            launch.style.height = metrics.h + 'px';
            if (launch.getAttribute('data-hos-hit') === key) {
                bindLaunchListeners(launch);
                continue;
            }
            if (jssdkInited) {
                bindLaunchListeners(launch);
                continue;
            }
            launch.setAttribute('data-hos-hit', key);
            launch.innerHTML = buildLaunchTemplate(metrics.w, metrics.h);
            delete launch.dataset.hosBound;
            bindLaunchListeners(launch);
        }
    }

    /**
     * 顶栏「音乐调节情绪」进入人文关怀页（粤心琴 + 酷狗）；小程序入口在关怀页卡片内。
     */
    function getMusicWeappNavHtml() {
        var moodLabel = t('nav.musicMood', '音乐调节情绪');
        return '<a href="/hoshealth/care" data-nav-role="music-care" aria-label="' + moodLabel + '">' + moodLabel + '</a>';
    }

    /**
     * 顶栏扩展菜单 HTML（联系我们 + 音乐调节情绪），紧跟在「所有」之后。
     * @returns {string}
     */
    function getNavLinkHtml() {
        return getContactNavLinkHtml() + getMusicWeappNavHtml();
    }

    function syncMusicNavVisibility() {
        var launches = document.querySelectorAll('wx-open-launch-weapp.hos-nav-weapp-launch');
        var fallbacks = document.querySelectorAll('[data-nav-role="weapp-fallback"]');
        var i;
        if (isWechatBrowser()) {
            var showLaunch = jssdkInited && !jssdkFailed;
            for (i = 0; i < fallbacks.length; i++) {
                if (showLaunch) {
                    fallbacks[i].classList.remove('is-visible');
                } else {
                    fallbacks[i].classList.add('is-visible');
                }
            }
            for (i = 0; i < launches.length; i++) {
                if (showLaunch) {
                    launches[i].classList.add('is-visible');
                } else {
                    launches[i].classList.remove('is-visible');
                }
            }
            return;
        }
        for (i = 0; i < launches.length; i++) {
            launches[i].classList.remove('is-visible');
        }
        for (i = 0; i < fallbacks.length; i++) {
            fallbacks[i].classList.add('is-visible');
        }
    }

    function markJssdkFailed() {
        jssdkFailed = true;
        syncMusicNavVisibility();
    }

    function startWechatJssdkConfig() {
        if (jssdkInited || jssdkConfigStarted) {
            return;
        }
        if (!isWechatBrowser() || typeof window.wx === 'undefined') {
            return;
        }
        if (!document.querySelector('wx-open-launch-weapp.hos-nav-weapp-launch')) {
            return;
        }
        jssdkConfigStarted = true;
        prepareWeappLaunchHits();
        var pageUrl = window.location.href.split('#')[0];
        var wxDebug = /(?:\?|&)wxdebug=1(?:&|$)/.test(window.location.search || '');
        fetch('/api/hoshealth/wechat/jssdk-config?url=' + encodeURIComponent(pageUrl), {
            headers: { 'X-Requested-With': 'XMLHttpRequest' }
        })
            .then(function (response) {
                return response.json();
            })
            .then(function (res) {
                if (!res || res.code !== 0 || !res.data) {
                    jssdkConfigStarted = false;
                    markJssdkFailed();
                    return;
                }
                prepareWeappLaunchHits();
                var data = res.data;
                window.wx.config({
                    debug: wxDebug,
                    appId: data.appId,
                    timestamp: data.timestamp,
                    nonceStr: data.nonceStr,
                    signature: data.signature,
                    jsApiList: [],
                    openTagList: ['wx-open-launch-weapp']
                });
                window.wx.ready(function () {
                    bindAllLaunchListeners();
                    jssdkInited = true;
                    syncMusicNavVisibility();
                });
                window.wx.error(function (err) {
                    console.warn('微信 JS-SDK 初始化失败', err);
                    jssdkConfigStarted = false;
                    markJssdkFailed();
                });
            })
            .catch(function (err) {
                console.warn('获取微信 JS-SDK 配置失败', err);
                jssdkConfigStarted = false;
                markJssdkFailed();
            });
    }

    function initWechatOpenTags() {
        ensureAllWeappOverlays();
        syncMusicNavVisibility();
        whenWeappLayoutReady(function () {
            prepareWeappLaunchHits();
            if (!isWechatBrowser() || typeof window.wx === 'undefined') {
                return;
            }
            if (!document.querySelector('wx-open-launch-weapp.hos-nav-weapp-launch')) {
                return;
            }
            if (jssdkInited || jssdkConfigStarted) {
                bindAllLaunchListeners();
                return;
            }
            startWechatJssdkConfig();
        });
    }

    function refreshOpenContactDialog() {
        var mask = document.getElementById('hosDialogMask');
        if (!mask || !mask.classList.contains('is-open')) {
            return;
        }
        var panel = mask.querySelector('.hos-dialog-panel--contact');
        if (!panel) {
            return;
        }
        var title = panel.querySelector('[data-role="title"]');
        if (title) {
            title.textContent = t('nav.contactTeacher', '联系老师');
        }
        var content = panel.querySelector('[data-role="content"]');
        if (content) {
            content.innerHTML = buildContactDialogHtml();
        }
        var btn = panel.querySelector('.hos-dialog-btn');
        if (btn) {
            btn.textContent = t('btn.close', '关闭');
        }
    }

    function applyNavLocale() {
        var contactLabel = t('nav.contactTeacher', '联系老师');
        var moodLabel = t('nav.musicMood', '音乐调节情绪');
        var relaxLabel = t('nav.musicRelax', '音乐舒缓');
        var homeMusicLabel = t('home.music.title', '人文关怀：音乐舒缓');
        var contacts = document.querySelectorAll('[data-nav-role="contact"]');
        var i;
        for (i = 0; i < contacts.length; i++) {
            contacts[i].textContent = contactLabel;
            contacts[i].setAttribute('aria-label', contactLabel);
        }
        var careNavs = document.querySelectorAll('[data-nav-role="music-care"]');
        for (i = 0; i < careNavs.length; i++) {
            careNavs[i].textContent = moodLabel;
            careNavs[i].setAttribute('aria-label', moodLabel);
        }
        var moods = document.querySelectorAll('[data-nav-role="music-weapp"]');
        for (i = 0; i < moods.length; i++) {
            var moodEl = moods[i];
            // 首页音乐卡 / 关怀页横幅是富结构，禁止 textContent 整段覆盖
            var isRichMusicCard = moodEl.classList.contains('home-music-inner')
                || moodEl.classList.contains('care-yuexinqin-hit')
                || !!moodEl.querySelector('.home-music-play, .home-music-copy, .home-music-icon');
            if (!isRichMusicCard
                && moodEl.classList.contains('hos-nav-weapp-tab')
                && moodEl.tagName === 'A') {
                moodEl.textContent = moodLabel;
            }
            if (isRichMusicCard) {
                moodEl.setAttribute('aria-label', moodEl.classList.contains('care-yuexinqin-hit')
                    ? t('care.yuexinqin.title', '粤心琴')
                    : homeMusicLabel);
            } else if (moodEl.classList.contains('hos-rest-break-btn')) {
                moodEl.setAttribute('aria-label', relaxLabel);
            } else {
                moodEl.setAttribute('aria-label', moodLabel);
            }
        }
        var fallbacks = document.querySelectorAll('[data-nav-role="weapp-fallback"]');
        for (i = 0; i < fallbacks.length; i++) {
            var inRest = fallbacks[i].closest && fallbacks[i].closest('#hosRestBreakRoot');
            var inHomeMusic = fallbacks[i].closest && fallbacks[i].closest('#homeMusicCard, .home-music-card');
            fallbacks[i].setAttribute('aria-label', inRest
                ? relaxLabel
                : (inHomeMusic ? homeMusicLabel : moodLabel));
        }
        refreshOpenContactDialog();
    }

    function openWecomDialog() {
        if (!window.HosDialog || typeof window.HosDialog.open !== 'function') {
            return Promise.resolve(null);
        }
        var promise = window.HosDialog.open({
            title: t('nav.contactTeacher', '联系老师'),
            contentHtml: buildContactDialogHtml(),
            wide: true,
            dismissOnBackdrop: true,
            buttons: [{ text: t('btn.close', '关闭'), value: true, primary: true }]
        });
        setTimeout(function () {
            var mask = document.getElementById('hosDialogMask');
            if (!mask || !mask.classList.contains('is-open')) {
                return;
            }
            var panel = mask.querySelector('.hos-dialog-panel');
            if (panel) {
                panel.classList.add('hos-dialog-panel--contact');
            }
        }, 0);
        return promise.finally(function () {
            var panel = document.querySelector('#hosDialogMask .hos-dialog-panel');
            if (panel) {
                panel.classList.remove('hos-dialog-panel--contact');
            }
        });
    }

    function onDocumentClick(event) {
        var target = event.target;
        if (!target || !target.closest) {
            return;
        }
        var contactLink = target.closest('[data-nav-role="contact"]');
        if (contactLink) {
            event.preventDefault();
            if (window.HosNavLinks && typeof window.HosNavLinks.setNavActionHighlight === 'function') {
                window.HosNavLinks.setNavActionHighlight('contact');
            }
            openWecomDialog().finally(function () {
                if (window.HosNavLinks && typeof window.HosNavLinks.restoreNavHighlightAfterAction === 'function') {
                    window.HosNavLinks.restoreNavHighlightAfterAction();
                }
            });
            return;
        }
        var weappFallback = target.closest('[data-nav-role="weapp-fallback"]');
        var weappTab = target.closest('[data-nav-role="music-weapp"]');
        if (weappFallback || weappTab) {
            if (isWechatBrowser() && jssdkInited && !jssdkFailed) {
                if (window.HosNavLinks && typeof window.HosNavLinks.setNavActionHighlight === 'function') {
                    window.HosNavLinks.setNavActionHighlight('music-weapp');
                }
                return;
            }
            event.preventDefault();
            if (window.HosNavLinks && typeof window.HosNavLinks.setNavActionHighlight === 'function') {
                window.HosNavLinks.setNavActionHighlight('music-weapp');
            }
            var alertPromise = null;
            if (window.HosDialog && typeof window.HosDialog.alert === 'function') {
                if (isWechatBrowser()) {
                    alertPromise = window.HosDialog.alert(t('toast.weappUnavailable', '小程序跳转暂不可用，请稍后重试，或在微信中搜索「粤心琴」小程序。'));
                } else {
                    alertPromise = window.HosDialog.alert(t('toast.openInWechat', '请在微信中打开本页面，点击「音乐舒缓」进入粤心琴小程序。'));
                }
            }
            if (alertPromise && typeof alertPromise.finally === 'function') {
                alertPromise.finally(function () {
                    if (window.HosNavLinks && typeof window.HosNavLinks.restoreNavHighlightAfterAction === 'function') {
                        window.HosNavLinks.restoreNavHighlightAfterAction();
                    }
                });
            }
        }
    }

    function bindNavClick() {
        if (bound) {
            return;
        }
        bound = true;
        document.addEventListener('click', onDocumentClick);
    }

    bindNavClick();
    document.addEventListener('hos:localechange', applyNavLocale);

    window.HosContact = {
        YUE_XIN_QIN_APP_ID: YUE_XIN_QIN_APP_ID,
        QR_SRC_STATIC: QR_SRC_STATIC,
        QR_SRC_PROFILE: QR_SRC_PROFILE,
        getNavLinkHtml: getNavLinkHtml,
        getContactNavLinkHtml: getContactNavLinkHtml,
        getMusicWeappNavHtml: getMusicWeappNavHtml,
        openWecomDialog: openWecomDialog,
        initWechatOpenTags: initWechatOpenTags,
        bindNavClick: bindNavClick,
        applyNavLocale: applyNavLocale
    };
})(window, document);
