/**
 * C 端学习间歇提醒：站点前台累计使用满 45 分钟弹出主面板。
 * 音乐舒缓 → 粤心琴小程序；稍后提醒 → 15 分钟后再弹；继续学习 → 再计 45 分钟。
 */
(function (window, document) {
    'use strict';

    var STORAGE_KEY = 'hos.restBreak.v1';
    var PLACE_KEY = 'hos.restBreak.place.v1';
    var ROOT_ID = 'hosRestBreakRoot';
    var STUDY_MS = 45 * 60 * 1000;
    var SNOOZE_MS = 15 * 60 * 1000;
    var NAV_GAP_MAX_MS = 30 * 1000;
    var TICK_MS = 1000;
    var PLACE_MAX_AGE_MS = 6 * 60 * 60 * 1000;

    var state = null;
    var timer = null;
    var frozenThisLoad = false;
    var restoreTimer = null;

    function isDebugNow() {
        return /(?:\?|&)hosRestDebug=now(?:&|$)/.test(window.location.search || '');
    }

    function isDebugFast() {
        return /(?:\?|&)hosRestDebug=1(?:&|$)/.test(window.location.search || '');
    }

    function studyMs() {
        return isDebugFast() ? 8 * 1000 : STUDY_MS;
    }

    function snoozeMs() {
        return isDebugFast() ? 5 * 1000 : SNOOZE_MS;
    }

    function shouldSkipPage() {
        var path = window.location.pathname || '';
        return /\/wechat-callback\/?$/.test(path);
    }

    function defaultState() {
        return {
            elapsedMs: 0,
            tickingSince: null,
            dueMs: studyMs()
        };
    }

    function loadState() {
        try {
            var raw = window.sessionStorage.getItem(STORAGE_KEY);
            if (!raw) {
                return defaultState();
            }
            var parsed = JSON.parse(raw);
            if (!parsed || typeof parsed !== 'object') {
                return defaultState();
            }
            return {
                elapsedMs: Number(parsed.elapsedMs) || 0,
                tickingSince: parsed.tickingSince ? Number(parsed.tickingSince) : null,
                dueMs: Number(parsed.dueMs) || studyMs()
            };
        } catch (e) {
            return defaultState();
        }
    }

    function saveState() {
        try {
            window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({
                elapsedMs: state.elapsedMs,
                tickingSince: state.tickingSince,
                dueMs: state.dueMs
            }));
        } catch (e) {
            /* ignore quota */
        }
    }

    function currentElapsed(now) {
        var elapsed = state.elapsedMs;
        if (state.tickingSince && !document.hidden) {
            elapsed += Math.max(0, now - state.tickingSince);
        }
        return elapsed;
    }

    function adoptState() {
        var now = Date.now();
        state = loadState();
        if (isDebugFast() && state.dueMs > snoozeMs()) {
            state.dueMs = studyMs();
        }
        if (state.tickingSince) {
            var gap = now - state.tickingSince;
            if (gap > 0 && gap < NAV_GAP_MAX_MS) {
                state.elapsedMs += gap;
            }
        }
        state.tickingSince = document.hidden ? null : now;
        saveState();
    }

    function pauseTick() {
        if (!state || !state.tickingSince) {
            return;
        }
        var now = Date.now();
        state.elapsedMs += Math.max(0, now - state.tickingSince);
        state.tickingSince = null;
        saveState();
    }

    function resumeTick() {
        if (!state || state.tickingSince || document.hidden) {
            return;
        }
        state.tickingSince = Date.now();
        saveState();
    }

    function resetDue(nextDueMs) {
        state.elapsedMs = 0;
        state.tickingSince = document.hidden ? null : Date.now();
        state.dueMs = nextDueMs;
        saveState();
    }

    function pageKey() {
        var path = window.location.pathname || '';
        var search = window.location.search || '';
        search = search.replace(/[?&]hosRestDebug=[^&]*/g, '');
        if (search.charAt(0) === '&') {
            search = '?' + search.slice(1);
        }
        if (search === '?') {
            search = '';
        }
        return path + search;
    }

    function scrollerKey(el) {
        if (!el || el === window) {
            return 'window';
        }
        if (el === document.scrollingElement || el === document.documentElement) {
            return 'se';
        }
        if (el.id) {
            return '#' + el.id;
        }
        if (el.className && typeof el.className === 'string') {
            return el.tagName + '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.');
        }
        return el.tagName || 'node';
    }

    function addScrollItem(list, seen, el) {
        var key;
        var x;
        var y;
        if (!el || seen.indexOf(el) >= 0) {
            return;
        }
        seen.push(el);
        if (el === window) {
            key = 'window';
            x = window.pageXOffset || 0;
            y = window.pageYOffset || 0;
        } else {
            key = scrollerKey(el);
            x = el.scrollLeft || 0;
            y = el.scrollTop || 0;
        }
        list.push({ key: key, x: x, y: y });
    }

    function readScroll() {
        var list = [];
        var seen = [];
        var se = document.scrollingElement || document.documentElement;
        var i;
        var el;
        var named = [
            window,
            se,
            document.body,
            document.getElementById('container'),
            document.querySelector('.index_content'),
            document.querySelector('.teaching_plan_detail')
        ];
        for (i = 0; i < named.length; i++) {
            addScrollItem(list, seen, named[i]);
        }
        el = document.elementFromPoint(Math.floor(window.innerWidth / 2), Math.floor(window.innerHeight / 2));
        while (el && el !== document.body && el !== document.documentElement) {
            if (el.scrollHeight - el.clientHeight > 4 || el.scrollWidth - el.clientWidth > 4) {
                addScrollItem(list, seen, el);
            }
            el = el.parentElement;
        }
        return {
            x: window.pageXOffset || 0,
            y: window.pageYOffset || (se && se.scrollTop) || 0,
            containerY: (document.getElementById('container') || {}).scrollTop || 0,
            items: list
        };
    }

    function applyOneScroll(item) {
        var el;
        if (!item) {
            return;
        }
        if (item.key === 'window') {
            window.scrollTo(item.x || 0, item.y || 0);
            return;
        }
        if (item.key === 'se') {
            el = document.scrollingElement || document.documentElement;
            if (el) {
                el.scrollLeft = item.x || 0;
                el.scrollTop = item.y || 0;
            }
            return;
        }
        if (item.key && item.key.charAt(0) === '#') {
            el = document.getElementById(item.key.slice(1));
        } else if (item.key) {
            try {
                el = document.querySelector(item.key);
            } catch (err) {
                el = null;
            }
        }
        if (el) {
            el.scrollLeft = item.x || 0;
            el.scrollTop = item.y || 0;
        }
    }

    function writeScroll(scroll) {
        var i;
        if (!scroll) {
            return;
        }
        window.scrollTo(scroll.x || 0, scroll.y || 0);
        var container = document.getElementById('container');
        if (container && scroll.containerY) {
            container.scrollTop = scroll.containerY;
        }
        if (scroll.items && scroll.items.length) {
            for (i = 0; i < scroll.items.length; i++) {
                applyOneScroll(scroll.items[i]);
            }
        }
    }

    function snapshotVideos() {
        var nodes = document.querySelectorAll('video');
        var list = [];
        var i;
        var video;
        var playing;
        for (i = 0; i < nodes.length; i++) {
            video = nodes[i];
            playing = !video.paused && !video.ended;
            if (playing) {
                try {
                    video.pause();
                } catch (e) {
                    /* ignore */
                }
            }
            list.push({
                time: video.currentTime || 0,
                playing: playing,
                src: video.currentSrc || video.src || ''
            });
        }
        return list;
    }

    function loadPlace() {
        try {
            var raw = window.sessionStorage.getItem(PLACE_KEY);
            if (!raw) {
                return null;
            }
            var parsed = JSON.parse(raw);
            if (!parsed || typeof parsed !== 'object') {
                return null;
            }
            if (parsed.at && (Date.now() - Number(parsed.at) > PLACE_MAX_AGE_MS)) {
                window.sessionStorage.removeItem(PLACE_KEY);
                return null;
            }
            return parsed;
        } catch (e) {
            return null;
        }
    }

    function savePlace(place) {
        try {
            window.sessionStorage.setItem(PLACE_KEY, JSON.stringify(place));
        } catch (e) {
            /* ignore quota */
        }
    }

    function clearPlace() {
        try {
            window.sessionStorage.removeItem(PLACE_KEY);
        } catch (e) {
            /* ignore */
        }
    }

    function freezeMediaAndPlace() {
        if (frozenThisLoad) {
            snapshotVideos();
            return;
        }
        var place = {
            awaiting: true,
            left: false,
            href: pageKey(),
            scroll: readScroll(),
            videos: snapshotVideos(),
            at: Date.now()
        };
        frozenThisLoad = true;
        savePlace(place);
    }

    function markPlaceLeft() {
        var place = loadPlace();
        if (!place || !place.awaiting) {
            return;
        }
        place.left = true;
        savePlace(place);
    }

    function matchVideo(video, spec) {
        if (!spec) {
            return false;
        }
        if (!spec.src) {
            return true;
        }
        var src = video.currentSrc || video.src || '';
        return !src || src === spec.src || src.indexOf(spec.src) >= 0 || spec.src.indexOf(src) >= 0;
    }

    function applyVideoSpec(video, spec) {
        if (!video || !spec) {
            return;
        }
        var apply = function () {
            if (spec.time > 0.2 && Math.abs((video.currentTime || 0) - spec.time) > 0.35) {
                try {
                    video.currentTime = spec.time;
                } catch (e) {
                    /* ignore */
                }
            }
            if (spec.playing) {
                var playResult = video.play();
                if (playResult && typeof playResult.catch === 'function') {
                    playResult.catch(function () { /* 浏览器拦截自动播放则停在原进度 */ });
                }
            }
        };
        if (video.readyState >= 1) {
            apply();
            return;
        }
        video.addEventListener('loadedmetadata', apply, { once: true });
    }

    function restoreVideos(specs) {
        var nodes = document.querySelectorAll('video');
        var i;
        var spec;
        if (!specs || !specs.length) {
            return true;
        }
        if (!nodes.length) {
            return false;
        }
        for (i = 0; i < nodes.length; i++) {
            spec = specs[i];
            if (!spec) {
                continue;
            }
            if (!matchVideo(nodes[i], spec) && specs.length === 1) {
                spec = specs[0];
            }
            applyVideoSpec(nodes[i], spec);
        }
        return true;
    }

    function shouldRestorePlace() {
        var place = loadPlace();
        if (!place || !place.awaiting) {
            return false;
        }
        if (place.href !== pageKey()) {
            return false;
        }
        if (frozenThisLoad && !place.left && !document.hidden) {
            return false;
        }
        return true;
    }

    function startRestoreLoop() {
        var place = loadPlace();
        var n = 0;
        var videoReady;
        if (!shouldRestorePlace()) {
            return;
        }
        if (restoreTimer) {
            return;
        }
        videoReady = !(place.videos && place.videos.length);
        restoreTimer = window.setInterval(function () {
            try {
                n += 1;
                writeScroll(place.scroll);
                if (!videoReady && restoreVideos(place.videos)) {
                    videoReady = true;
                }
                if ((videoReady && n >= 8) || n >= 25) {
                    window.clearInterval(restoreTimer);
                    restoreTimer = null;
                    clearPlace();
                }
            } catch (err) {
                window.clearInterval(restoreTimer);
                restoreTimer = null;
                clearPlace();
            }
        }, 120);
    }

    function t(key, fb) {
        return window.HosI18n ? window.HosI18n.t(key) : fb;
    }

    function iconHtml() {
        return ''
            + '<svg viewBox="0 0 64 64" aria-hidden="true">'
            + '<circle cx="32" cy="32" r="32" fill="#d8f3e3"/>'
            + '<circle cx="30" cy="30" r="20" fill="#fff" stroke="#0b7a45" stroke-width="2.4"/>'
            + '<circle cx="30" cy="30" r="2.2" fill="#014A24"/>'
            + '<g fill="none" stroke="#0b7a45" stroke-width="2" stroke-linecap="round">'
            + '<path d="M30 14.5v4.2M30 41.3v4.2M14.5 30h4.2M41.3 30h4.2"/>'
            + '<path d="M30 30l-7.2 1.6" stroke-width="2.6"/>'
            + '<path d="M30 30l8.8-9.2" stroke-width="2.6"/>'
            + '</g>'
            + '<path d="M42 38c6 1 10 7 8.6 13.2-4.2-1.2-7.8-4.4-8.6-9.2-2.8 4.6-3.2 9.6-1.2 13.6-7.2-2.4-10.6-10-7.4-16.4 2.4-4.6 8.2-5.8 8.6-1.2z" fill="#1a9b5c"/>'
            + '</svg>';
    }

    function sheetHtml() {
        return ''
            + '<div class="hos-rest-break-mask" data-rest-role="mask"></div>'
            + '<div class="hos-rest-break-sheet" role="dialog" aria-modal="true" aria-labelledby="hosRestBreakTitle">'
            + '<div class="hos-rest-break-handle" aria-hidden="true"></div>'
            + '<div class="hos-rest-break-head">'
            + '<div class="hos-rest-break-icon">' + iconHtml() + '</div>'
            + '<div class="hos-rest-break-copy">'
            + '<h2 class="hos-rest-break-title" id="hosRestBreakTitle">' + t('rest.title', '该休息一下了') + '</h2>'
            + '<p class="hos-rest-break-lead">' + t('rest.lead', '您已连续学习45分钟，要不要伸个懒腰休息一下？') + '</p>'
            + '<p class="hos-rest-break-hint">' + t('rest.hint', '课程不会中断，可随时返回') + '</p>'
            + '</div></div>'
            + '<div class="hos-rest-break-actions">'
            + '<span class="hos-rest-break-weapp-slot hos-nav-weapp-slot">'
            + '<button type="button" class="hos-rest-break-btn hos-rest-break-btn--music hos-nav-weapp-tab"'
            + ' data-nav-role="music-weapp" data-rest-action="music" aria-label="' + t('nav.musicRelax', '音乐舒缓') + '">' + t('rest.btn.music', '♪ 音乐舒缓') + '</button>'
            + '</span>'
            + '<button type="button" class="hos-rest-break-btn hos-rest-break-btn--later" data-rest-action="later">' + t('rest.btn.later', '稍后提醒') + '</button>'
            + '<button type="button" class="hos-rest-break-btn hos-rest-break-btn--continue" data-rest-action="continue">' + t('rest.btn.continue', '继续学习') + '</button>'
            + '</div></div>';
    }

    function applySheetLocale() {
        var root = document.getElementById(ROOT_ID);
        if (!root) {
            return;
        }
        var title = root.querySelector('#hosRestBreakTitle');
        var lead = root.querySelector('.hos-rest-break-lead');
        var hint = root.querySelector('.hos-rest-break-hint');
        var music = root.querySelector('[data-rest-action="music"]');
        var later = root.querySelector('[data-rest-action="later"]');
        var cont = root.querySelector('[data-rest-action="continue"]');
        if (title) {
            title.textContent = t('rest.title', '该休息一下了');
        }
        if (lead) {
            lead.textContent = t('rest.lead', '您已连续学习45分钟，要不要伸个懒腰休息一下？');
        }
        if (hint) {
            hint.textContent = t('rest.hint', '课程不会中断，可随时返回');
        }
        if (music) {
            music.textContent = t('rest.btn.music', '♪ 音乐舒缓');
            music.setAttribute('aria-label', t('nav.musicRelax', '音乐舒缓'));
        }
        if (later) {
            later.textContent = t('rest.btn.later', '稍后提醒');
        }
        if (cont) {
            cont.textContent = t('rest.btn.continue', '继续学习');
        }
    }

    function ensureRoot() {
        var root = document.getElementById(ROOT_ID);
        if (root) {
            return root;
        }
        root = document.createElement('div');
        root.id = ROOT_ID;
        root.className = 'hos-rest-break';
        root.setAttribute('hidden', 'hidden');
        root.innerHTML = sheetHtml();
        document.body.appendChild(root);
        root.addEventListener('click', onRootClick);
        root.addEventListener('pointerdown', onMusicPointerDown, true);
        root.addEventListener('touchstart', onMusicPointerDown, { capture: true, passive: true });
        return root;
    }

    function isOpen() {
        var root = document.getElementById(ROOT_ID);
        return !!(root && root.classList.contains('is-open'));
    }

    function bindWeappLaunch() {
        var root = document.getElementById(ROOT_ID);
        if (!root) {
            return;
        }
        var launch = root.querySelector('wx-open-launch-weapp.hos-nav-weapp-launch');
        if (!launch || launch.dataset.hosRestBound === '1') {
            return;
        }
        launch.dataset.hosRestBound = '1';
        launch.addEventListener('launch', function () {
            freezeMediaAndPlace();
            hideSheet();
            resetDue(studyMs());
        });
    }

    function prepareWeapp() {
        if (!window.HosContact || typeof window.HosContact.initWechatOpenTags !== 'function') {
            return;
        }
        window.HosContact.initWechatOpenTags();
        bindWeappLaunch();
        window.setTimeout(bindWeappLaunch, 400);
    }

    function showSheet() {
        var root = ensureRoot();
        applySheetLocale();
        root.removeAttribute('hidden');
        root.classList.add('is-open');
        pauseTick();
        saveState();
        prepareWeapp();
    }

    function hideSheet() {
        var root = document.getElementById(ROOT_ID);
        if (!root) {
            return;
        }
        root.classList.remove('is-open');
        root.setAttribute('hidden', 'hidden');
    }

    function isMusicTarget(target) {
        if (!target || !target.closest) {
            return false;
        }
        return !!(target.closest('#hosRestBreakRoot [data-rest-action="music"]')
            || target.closest('#hosRestBreakRoot [data-nav-role="weapp-fallback"]')
            || target.closest('#hosRestBreakRoot wx-open-launch-weapp'));
    }

    function onMusicPointerDown(event) {
        if (isMusicTarget(event.target)) {
            freezeMediaAndPlace();
        }
    }

    function onMusicChosen() {
        freezeMediaAndPlace();
        hideSheet();
        resetDue(studyMs());
        if (!/MicroMessenger/i.test(navigator.userAgent || '')) {
            clearPlace();
        }
    }

    function onRootClick(event) {
        var target = event.target;
        if (!target || !target.closest) {
            return;
        }
        var actionEl = target.closest('[data-rest-action]');
        var fallback = target.closest('#hosRestBreakRoot [data-nav-role="weapp-fallback"]');
        if (fallback) {
            onMusicChosen();
            return;
        }
        if (!actionEl) {
            return;
        }
        var action = actionEl.getAttribute('data-rest-action');
        if (action === 'music') {
            if (document.querySelector('#hosRestBreakRoot wx-open-launch-weapp.is-visible')) {
                return;
            }
            onMusicChosen();
            return;
        }
        if (action === 'later') {
            hideSheet();
            resetDue(snoozeMs());
            resumeTick();
            return;
        }
        if (action === 'continue') {
            hideSheet();
            resetDue(studyMs());
            resumeTick();
        }
    }

    function tick() {
        if (!state || document.hidden || isOpen()) {
            return;
        }
        var now = Date.now();
        if (currentElapsed(now) < state.dueMs) {
            return;
        }
        state.elapsedMs = currentElapsed(now);
        state.tickingSince = null;
        saveState();
        showSheet();
    }

    function onVisibility() {
        if (document.hidden) {
            markPlaceLeft();
            pauseTick();
            return;
        }
        startRestoreLoop();
        if (!isOpen()) {
            resumeTick();
            tick();
        }
    }

    function start() {
        if (shouldSkipPage()) {
            return;
        }
        adoptState();
        if (isDebugNow()) {
            showSheet();
        } else if (!document.hidden && currentElapsed(Date.now()) >= state.dueMs) {
            showSheet();
        } else {
            resumeTick();
        }
        startRestoreLoop();
        if (!timer) {
            timer = window.setInterval(tick, TICK_MS);
        }
        document.addEventListener('visibilitychange', onVisibility);
        window.addEventListener('pagehide', function () {
            markPlaceLeft();
            pauseTick();
        });
        window.addEventListener('pageshow', function () {
            startRestoreLoop();
            if (!isOpen()) {
                resumeTick();
            }
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', start);
    } else {
        start();
    }

    document.addEventListener('hos:localechange', applySheetLocale);

    window.HosRestBreak = {
        show: showSheet,
        hide: hideSheet
    };
})(window, document);
