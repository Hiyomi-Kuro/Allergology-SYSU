(function (window) {
    var previewSeq = 0;
    var ENGINE = { SCROLL: 'scroll', FLIP: 'flip' };

    /**
     * 预览能力画像：调用方不关心引擎细节。
     * constrained = 手机 / 微信等易因多页 canvas OOM 白屏的环境。
     */
    var PROFILES = {
        desktop: {
            engine: ENGINE.SCROLL,
            dprCap: 2,
            keepRadius: 2,
            maxCssWidth: 0,
            loadTimeoutMs: 45000,
            allowExpand: true,
            staggerAdjacent: false,
            disableAutoFetch: false
        },
        constrained: {
            engine: ENGINE.FLIP,
            dprCap: 1,
            keepRadius: 1,
            maxCssWidth: 720,
            loadTimeoutMs: 20000,
            allowExpand: false,
            staggerAdjacent: true,
            disableAutoFetch: true
        }
    };

    function t(key, fb) {
        return window.HosI18n ? window.HosI18n.t(key) : fb;
    }

    function isConstrainedClient() {
        var ua = String((window.navigator && navigator.userAgent) || '').toLowerCase();
        if (/micromessenger|mobile|android|iphone|ipad|ipod|webos|blackberry|iemobile|opera mini/.test(ua)) {
            return true;
        }
        return !!(window.matchMedia && window.matchMedia('(max-width: 820px)').matches);
    }

    function currentProfile() {
        return isConstrainedClient() ? PROFILES.constrained : PROFILES.desktop;
    }

    function escapeAttr(value) {
        return String(value || '')
            .replace(/&/g, '&amp;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;')
            .replace(/</g, '&lt;');
    }

    function failMarkup(pdfUrl) {
        return '<div class="hos-pdf-preview__fail"><a href="' + escapeAttr(pdfUrl) + '" target="_blank" rel="noopener noreferrer">'
            + escapeAttr(t('pdf.loadFail', 'PDF预览加载失败，点击下载')) + '</a></div>';
    }

    function openLink(pdfUrl) {
        return '<a class="hos-pdf-preview__open" href="' + escapeAttr(pdfUrl) + '" target="_blank" rel="noopener noreferrer">'
            + t('pdf.openNew', '在新的窗口打开') + '</a>';
    }

    function bindOpenTracking(root) {
        var openBtn = root.querySelector('.hos-pdf-preview__open');
        if (!openBtn) {
            return;
        }
        openBtn.addEventListener('click', function () {
            if (typeof window.recordDownloadSafe === 'function') {
                window.recordDownloadSafe();
            }
        });
    }

    function resolveEngine(options) {
        var forced = options && options.engine;
        if (forced === ENGINE.SCROLL || forced === ENGINE.FLIP) {
            return forced;
        }
        return currentProfile().engine;
    }

    /** 默认按当前设备选引擎；可传 { engine: 'flip'|'scroll' } 强制指定。 */
    function render(pdfUrl, options) {
        var url = String(pdfUrl || '').trim();
        if (!url) {
            return '';
        }
        return resolveEngine(options) === ENGINE.FLIP
            ? markupFlip(url)
            : markupScroll(url);
    }

    function renderFlip(pdfUrl) {
        return render(pdfUrl, { engine: ENGINE.FLIP });
    }

    function markupScroll(url) {
        previewSeq += 1;
        var stageId = 'hosPdfStage_' + previewSeq;
        return ''
            + '<div class="hos-pdf-preview is-paged" data-pdf-url="' + escapeAttr(url) + '">'
            + '  <div class="hos-pdf-preview__box">'
            + '    <div class="hos-pdf-preview__toolbar">'
            + '      <div class="hos-pdf-preview__modes">'
            + '        <button type="button" class="hos-pdf-preview__mode is-active" data-mode="paged">' + t('pdf.mode.paged', '分页查看') + '</button>'
            + '        <button type="button" class="hos-pdf-preview__mode" data-mode="expand">' + t('pdf.mode.expand', '展开全部') + '</button>'
            + '      </div>'
            + '      <div class="hos-pdf-preview__pager"><span data-role="now">1</span>/<span data-role="total">1</span></div>'
            + '    </div>'
            + '    <div class="hos-pdf-preview__viewport">'
            + '      <div class="hos-pdf-preview__stage" id="' + stageId + '"></div>'
            + '    </div>'
            + '    <div class="hos-pdf-preview__progress" hidden>'
            + '      <div class="hos-pdf-preview__progress-track">'
            + '        <div class="hos-pdf-preview__progress-thumb"></div>'
            + '      </div>'
            + '    </div>'
            + '  </div>'
            + openLink(url)
            + '</div>';
    }

    function markupFlip(url) {
        previewSeq += 1;
        return ''
            + '<div class="hos-pdf-flip" id="hosPdfFlip_' + previewSeq + '" data-pdf-url="' + escapeAttr(url) + '">'
            + '  <div class="hos-pdf-flip__box">'
            + '    <div class="hos-pdf-flip__toolbar">'
            + '      <span class="hos-pdf-flip__title">' + t('pdf.title', 'PDF预览') + '</span>'
            + '      <span class="hos-pdf-flip__pager"><span data-role="now">1</span>/<span data-role="total">1</span></span>'
            + '    </div>'
            + '    <div class="swiper-container hos-pdf-flip__swiper">'
            + '      <div class="swiper-wrapper" data-role="slides"></div>'
            + '      <button type="button" class="hos-pdf-flip__prev" aria-label="' + t('aria.prevPage', '上一页') + '"></button>'
            + '      <button type="button" class="hos-pdf-flip__next" aria-label="' + t('aria.nextPage', '下一页') + '"></button>'
            + '    </div>'
            + '  </div>'
            + openLink(url)
            + '</div>';
    }

    function pageMedia(pageEl) {
        return pageEl ? pageEl.querySelector('canvas, img, svg') : null;
    }

    function measurePageHeight(pageEl, fallbackWidth) {
        if (!pageEl) {
            return 0;
        }
        var width = pageEl.clientWidth || fallbackWidth || 0;
        var ratio = parseFloat(pageEl.getAttribute('data-scale') || '');
        if (width > 0 && ratio > 0.2) {
            return Math.round(width / ratio);
        }
        var media = pageMedia(pageEl);
        if (media) {
            var mw = media.naturalWidth || media.width || media.clientWidth || 0;
            var mh = media.naturalHeight || media.height || media.clientHeight || 0;
            if (mw > 0 && mh > 0 && width > 0) {
                return Math.round(width * mh / mw);
            }
            if (media.clientHeight > 8) {
                return media.clientHeight;
            }
        }
        if (pageEl.offsetHeight > 8) {
            return pageEl.offsetHeight;
        }
        return width > 0 ? Math.round(width * 9 / 16) : 0;
    }

    function initScrollOne(root) {
        if (!root || root.getAttribute('data-inited') === '1') {
            return;
        }
        var pdfUrl = (root.getAttribute('data-pdf-url') || '').trim();
        var stage = root.querySelector('.hos-pdf-preview__stage');
        var viewport = root.querySelector('.hos-pdf-preview__viewport');
        var progress = root.querySelector('.hos-pdf-preview__progress');
        var thumb = root.querySelector('.hos-pdf-preview__progress-thumb');
        var nowEl = root.querySelector('[data-role="now"]');
        var totalEl = root.querySelector('[data-role="total"]');
        var modes = root.querySelector('.hos-pdf-preview__modes');
        var profile = currentProfile();
        if (!pdfUrl || !stage || !viewport) {
            return;
        }

        // 滚动引擎不适合当前画像时，就地升级为翻页引擎。
        if (profile.engine === ENGINE.FLIP) {
            var host = document.createElement('div');
            host.innerHTML = markupFlip(pdfUrl);
            var flipRoot = host.firstChild;
            root.parentNode.replaceChild(flipRoot, root);
            initFlipOne(flipRoot);
            return;
        }

        root.setAttribute('data-inited', '1');
        bindOpenTracking(root);

        var mode = 'paged';
        var pageCount = 1;
        var pdfh5 = null;
        var pagedHeight = Math.max(160, Math.round((viewport.clientWidth || root.clientWidth || 300) * 9 / 16));
        viewport.style.height = pagedHeight + 'px';
        if (!profile.allowExpand && modes) {
            modes.style.display = 'none';
        }

        function viewerEl() {
            return stage.querySelector('.viewerContainer');
        }

        function pages() {
            return stage.querySelectorAll('.pageContainer');
        }

        function containerWidth() {
            return stage.clientWidth || viewport.clientWidth || root.clientWidth || 0;
        }

        function fitPdfWidth() {
            var width = containerWidth();
            if (!pdfh5 || width <= 0) {
                return;
            }
            pdfh5.docWidth = width;
            pdfh5.winWidth = width;
        }

        function setModeButtons() {
            root.querySelectorAll('.hos-pdf-preview__mode').forEach(function (btn) {
                btn.classList.toggle('is-active', btn.getAttribute('data-mode') === mode);
            });
            root.classList.toggle('is-paged', mode === 'paged');
            root.classList.toggle('is-expanded', mode === 'expand');
        }

        function eachPageHeight(pageEl) {
            var next = measurePageHeight(pageEl, containerWidth());
            return next > 8 ? next : pagedHeight;
        }

        function totalPagesHeight() {
            var list = pages();
            var gap = 8;
            if (!list.length) {
                return pagedHeight * Math.max(pageCount, 1);
            }
            var total = 0;
            for (var i = 0; i < list.length; i++) {
                total += eachPageHeight(list[i]);
                if (i < list.length - 1) {
                    total += gap;
                }
            }
            if (pageCount > list.length) {
                total += (eachPageHeight(list[0]) + gap) * (pageCount - list.length);
            }
            return Math.max(total, pagedHeight);
        }

        function resetInnerShell() {
            var pinch = stage.querySelector('.pinch-zoom-container');
            var viewer = stage.querySelector('.pdfViewer');
            var scroller = viewerEl();
            [pinch, viewer, scroller, stage].forEach(function (el) {
                if (!el) {
                    return;
                }
                el.style.height = '';
                el.style.maxHeight = '';
                el.style.overflow = '';
                el.style.transform = '';
            });
            if (pdfh5 && pdfh5.pinchZoom) {
                pdfh5.pinchZoom.zoomFactor = 1;
                pdfh5.pinchZoom.offset = { x: 0, y: 0 };
                pdfh5.pinchZoom.lastclientY = 0;
            }
        }

        function applyPagedHeight() {
            resetInnerShell();
            var first = pages()[0];
            var next = measurePageHeight(first, containerWidth());
            if (next > 8) {
                pagedHeight = next;
            }
            viewport.style.height = pagedHeight + 'px';
            stage.style.height = '100%';
            var scroller = viewerEl();
            if (scroller) {
                scroller.style.height = '100%';
                scroller.style.overflow = 'auto';
            }
        }

        function applyExpandHeight() {
            var total = totalPagesHeight();
            resetInnerShell();
            viewport.style.height = total + 'px';
            stage.style.height = total + 'px';
            var pinch = stage.querySelector('.pinch-zoom-container');
            var viewer = stage.querySelector('.pdfViewer');
            var scroller = viewerEl();
            if (pinch) {
                pinch.style.height = total + 'px';
                pinch.style.overflow = 'visible';
            }
            if (scroller) {
                scroller.style.height = total + 'px';
                scroller.style.overflow = 'visible';
            }
            if (viewer) {
                viewer.style.transform = 'none';
                viewer.style.height = 'auto';
            }
        }

        function applyMode() {
            if (!profile.allowExpand && mode === 'expand') {
                mode = 'paged';
            }
            setModeButtons();
            if (mode === 'expand') {
                applyExpandHeight();
                if (progress) {
                    progress.hidden = true;
                }
                window.setTimeout(function () {
                    if (mode === 'expand') {
                        applyExpandHeight();
                    }
                }, 120);
            } else {
                applyPagedHeight();
                syncProgress();
            }
        }

        function updatePager() {
            var list = pages();
            if (totalEl) {
                totalEl.textContent = String(pageCount || list.length || 1);
            }
            if (!nowEl) {
                return;
            }
            if (mode === 'expand') {
                var mid = window.innerHeight * 0.35;
                var current = 1;
                list.forEach(function (el, idx) {
                    var rect = el.getBoundingClientRect();
                    if (rect.top <= mid && rect.bottom > mid) {
                        current = idx + 1;
                    }
                });
                nowEl.textContent = String(current);
                return;
            }
            var box = viewport.getBoundingClientRect();
            var line = box.top + Math.max(16, box.height / 3);
            var currentPaged = 1;
            list.forEach(function (el, idx) {
                var rect = el.getBoundingClientRect();
                if (rect.top <= line && rect.bottom > line) {
                    currentPaged = idx + 1;
                }
            });
            nowEl.textContent = String(currentPaged);
        }

        function syncProgress() {
            if (!progress || !thumb) {
                return;
            }
            if (mode !== 'paged' || pageCount <= 1) {
                progress.hidden = true;
                return;
            }
            var scroller = viewerEl();
            if (!scroller) {
                progress.hidden = true;
                return;
            }
            var max = scroller.scrollHeight - scroller.clientHeight;
            if (max <= 4) {
                progress.hidden = true;
                return;
            }
            progress.hidden = false;
            var track = progress.querySelector('.hos-pdf-preview__progress-track');
            var trackW = (track && track.clientWidth) || progress.clientWidth || 1;
            var ratio = scroller.clientHeight / scroller.scrollHeight;
            var thumbW = Math.max(24, Math.round(trackW * ratio));
            var maxLeft = Math.max(0, trackW - thumbW);
            var left = maxLeft * (scroller.scrollTop / max);
            thumb.style.width = thumbW + 'px';
            thumb.style.left = left + 'px';
            thumb.style.top = '50%';
        }

        function setScrollRatio(ratio) {
            var scroller = viewerEl();
            if (!scroller) {
                return;
            }
            var max = scroller.scrollHeight - scroller.clientHeight;
            if (max <= 0) {
                return;
            }
            scroller.scrollTop = Math.max(0, Math.min(1, ratio)) * max;
        }

        function bindScroller() {
            var scroller = viewerEl();
            if (!scroller || scroller.getAttribute('data-hos-pdf-scroll') === '1') {
                return;
            }
            scroller.setAttribute('data-hos-pdf-scroll', '1');
            scroller.addEventListener('scroll', function () {
                updatePager();
                syncProgress();
            }, { passive: true });
        }

        function afterPagePaint() {
            pageCount = (pdfh5 && pdfh5.totalNum) || pages().length || pageCount;
            if (modes) {
                modes.style.display = (!profile.allowExpand || pageCount <= 1) ? 'none' : '';
            }
            fitPdfWidth();
            bindScroller();
            applyMode();
            updatePager();
            syncProgress();
        }

        root.querySelectorAll('.hos-pdf-preview__mode').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var next = btn.getAttribute('data-mode');
                if (next !== 'paged' && next !== 'expand') {
                    return;
                }
                if (!profile.allowExpand && next === 'expand') {
                    return;
                }
                mode = next;
                applyMode();
                updatePager();
            });
        });

        if (progress && thumb) {
            var startX = 0;
            var startLeft = 0;
            function trackWidth() {
                var track = progress.querySelector('.hos-pdf-preview__progress-track');
                return (track && track.clientWidth) || progress.clientWidth || 1;
            }
            function onMove(clientX) {
                var trackW = trackWidth();
                var thumbW = thumb.offsetWidth || 24;
                var maxLeft = Math.max(0, trackW - thumbW);
                var nextLeft = Math.max(0, Math.min(maxLeft, startLeft + (clientX - startX)));
                thumb.style.left = nextLeft + 'px';
                setScrollRatio(maxLeft === 0 ? 0 : nextLeft / maxLeft);
            }
            function stopDrag() {
                window.removeEventListener('mousemove', onMouseMove);
                window.removeEventListener('mouseup', stopDrag);
                window.removeEventListener('touchmove', onTouchMove);
                window.removeEventListener('touchend', stopDrag);
            }
            function onMouseMove(ev) {
                onMove(ev.clientX);
            }
            function onTouchMove(ev) {
                if (ev.touches && ev.touches[0]) {
                    onMove(ev.touches[0].clientX);
                    ev.preventDefault();
                }
            }
            function startDrag(clientX) {
                startX = clientX;
                startLeft = parseFloat(thumb.style.left || '0') || 0;
                window.addEventListener('mousemove', onMouseMove);
                window.addEventListener('mouseup', stopDrag);
                window.addEventListener('touchmove', onTouchMove, { passive: false });
                window.addEventListener('touchend', stopDrag);
            }
            progress.addEventListener('mousedown', function (ev) {
                var track = progress.querySelector('.hos-pdf-preview__progress-track');
                if (!track) {
                    return;
                }
                var rect = track.getBoundingClientRect();
                var thumbW = thumb.offsetWidth || 24;
                var maxLeft = Math.max(0, rect.width - thumbW);
                var nextLeft = Math.max(0, Math.min(maxLeft, ev.clientX - rect.left - thumbW / 2));
                thumb.style.left = nextLeft + 'px';
                setScrollRatio(maxLeft === 0 ? 0 : nextLeft / maxLeft);
                startDrag(ev.clientX);
            });
            progress.addEventListener('touchstart', function (ev) {
                if (!ev.touches || !ev.touches[0]) {
                    return;
                }
                startDrag(ev.touches[0].clientX);
            }, { passive: true });
        }

        window.addEventListener('scroll', function () {
            if (mode === 'expand') {
                updatePager();
            }
        }, { passive: true });

        window.addEventListener('resize', function () {
            fitPdfWidth();
            applyMode();
            updatePager();
        });

        if (typeof window.Pdfh5 === 'undefined') {
            stage.innerHTML = failMarkup(pdfUrl);
            return;
        }

        try {
            pdfh5 = new window.Pdfh5('#' + stage.id, {
                pdfurl: pdfUrl,
                pageNum: false,
                backTop: false,
                zoomEnable: false,
                scrollEnable: true,
                loadingBar: true,
                lazy: true,
                maxZoom: 3,
                resize: false
            });
        } catch (err) {
            stage.innerHTML = failMarkup(pdfUrl);
            return;
        }
        fitPdfWidth();

        pdfh5.on('ready', function () {
            fitPdfWidth();
            afterPagePaint();
        });
        pdfh5.on('render', function (pageNum) {
            if (Number(pageNum) === 1 && !pageMedia(pages()[0])) {
                window.setTimeout(afterPagePaint, 50);
                return;
            }
            afterPagePaint();
        });
        pdfh5.on('success', function () {
            window.setTimeout(afterPagePaint, 0);
        });
        pdfh5.on('error', function () {
            stage.innerHTML = failMarkup(pdfUrl);
        });
    }

    function pdfLib() {
        return window.pdfjsLib || window.PDFJS || null;
    }

    function pageViewport(page, scale) {
        try {
            return page.getViewport(scale);
        } catch (e) {
            return page.getViewport({ scale: scale });
        }
    }

    function loadPdfDocument(url, profile) {
        var lib = pdfLib();
        if (!lib || !lib.getDocument) {
            return Promise.reject(new Error(t('pdf.jsMissing', 'PDF.js未加载')));
        }
        if (lib.GlobalWorkerOptions) {
            lib.GlobalWorkerOptions.workerSrc = '/static/hoshealth/js/pdf/pdf.worker.js';
        }
        var task = lib.getDocument({
            url: url,
            cMapUrl: 'https://www.gjtool.cn/cmaps/',
            cMapPacked: true,
            disableAutoFetch: !!profile.disableAutoFetch,
            disableStream: false
        });
        if (task && typeof task.then === 'function') {
            return task;
        }
        return task && task.promise ? task.promise : Promise.resolve(task);
    }

    function renderPdfPage(page, canvas, cssWidth, profile) {
        var base = pageViewport(page, 1);
        var dpr = Math.min(window.devicePixelRatio || 1, profile.dprCap);
        var scale = (cssWidth > 0 ? cssWidth / base.width : 1) * dpr;
        var viewport = pageViewport(page, scale);
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        canvas.style.width = '100%';
        canvas.style.height = 'auto';
        return page.render({
            canvasContext: canvas.getContext('2d', { alpha: false }),
            viewport: viewport
        });
    }

    function releaseCanvas(canvas) {
        if (!canvas) {
            return;
        }
        try {
            var ctx = canvas.getContext('2d');
            if (ctx) {
                ctx.clearRect(0, 0, canvas.width || 0, canvas.height || 0);
            }
        } catch (e) { /* ignore */ }
        canvas.width = 0;
        canvas.height = 0;
        canvas.setAttribute('data-ready', '0');
    }

    function delay(ms) {
        return new Promise(function (resolve) {
            window.setTimeout(resolve, ms);
        });
    }

    function initFlipOne(root) {
        if (!root || root.getAttribute('data-inited') === '1') {
            return;
        }
        var pdfUrl = (root.getAttribute('data-pdf-url') || '').trim();
        var swiperEl = root.querySelector('.hos-pdf-flip__swiper');
        var wrapper = root.querySelector('[data-role="slides"]');
        var nowEl = root.querySelector('[data-role="now"]');
        var totalEl = root.querySelector('[data-role="total"]');
        var profile = currentProfile();
        if (!pdfUrl || !swiperEl || !wrapper) {
            return;
        }
        root.setAttribute('data-inited', '1');
        bindOpenTracking(root);

        var cssWidth = swiperEl.clientWidth || root.clientWidth || 300;
        if (profile.maxCssWidth > 0) {
            cssWidth = Math.min(cssWidth, profile.maxCssWidth);
        }
        swiperEl.style.height = Math.round(cssWidth * 9 / 16) + 'px';
        wrapper.innerHTML = '<div class="swiper-slide hos-pdf-flip__slide"><div class="hos-pdf-flip__loading">'
            + escapeAttr(t('pdf.loading', 'PDF加载中…')) + '</div></div>';

        var settled = false;
        function fail() {
            if (settled) {
                return;
            }
            settled = true;
            var box = root.querySelector('.hos-pdf-flip__box');
            if (box) {
                box.innerHTML = failMarkup(pdfUrl);
            } else {
                swiperEl.innerHTML = failMarkup(pdfUrl);
            }
        }

        var watchdog = window.setTimeout(fail, profile.loadTimeoutMs);

        loadPdfDocument(pdfUrl, profile).then(function (pdf) {
            if (settled) {
                return null;
            }
            var total = pdf.numPages || 1;
            if (totalEl) {
                totalEl.textContent = String(total);
            }
            var slides = [];
            for (var i = 1; i <= total; i++) {
                slides.push('<div class="swiper-slide hos-pdf-flip__slide"><canvas data-page="' + i + '" data-ready="0"></canvas></div>');
            }
            wrapper.innerHTML = slides.join('');
            var prevBtn = root.querySelector('.hos-pdf-flip__prev');
            var nextBtn = root.querySelector('.hos-pdf-flip__next');
            var painting = {};

            function paintPage(num) {
                if (num < 1 || num > total || painting[num]) {
                    return Promise.resolve();
                }
                var canvas = wrapper.querySelector('canvas[data-page="' + num + '"]');
                if (!canvas || canvas.getAttribute('data-ready') === '1') {
                    return Promise.resolve();
                }
                painting[num] = true;
                return pdf.getPage(num).then(function (page) {
                    if (num === 1) {
                        var base = pageViewport(page, 1);
                        if (base.width > 0 && base.height > 0) {
                            swiperEl.style.height = Math.round(cssWidth * base.height / base.width) + 'px';
                        }
                    }
                    var task = renderPdfPage(page, canvas, cssWidth, profile);
                    return task && task.promise ? task.promise : task;
                }).then(function () {
                    canvas.setAttribute('data-ready', '1');
                    painting[num] = false;
                }).catch(function () {
                    painting[num] = false;
                    releaseCanvas(canvas);
                });
            }

            function releaseFarPages(centerPage) {
                for (var i = 1; i <= total; i++) {
                    if (Math.abs(i - centerPage) <= profile.keepRadius) {
                        continue;
                    }
                    releaseCanvas(wrapper.querySelector('canvas[data-page="' + i + '"]'));
                }
            }

            function paintAround(index) {
                var page = index + 1;
                releaseFarPages(page);
                return paintPage(page).then(function () {
                    if (!profile.staggerAdjacent) {
                        return Promise.all([paintPage(page + 1), paintPage(page - 1)]);
                    }
                    return delay(40)
                        .then(function () { return paintPage(page + 1); })
                        .then(function () { return paintPage(page - 1); });
                });
            }

            var swiper = null;
            if (typeof window.Swiper !== 'undefined') {
                swiper = new window.Swiper(swiperEl, {
                    observer: true,
                    observeParents: true,
                    navigation: { nextEl: nextBtn, prevEl: prevBtn },
                    on: {
                        slideChange: function () {
                            if (nowEl) {
                                nowEl.textContent = String((this.activeIndex || 0) + 1);
                            }
                            paintAround(this.activeIndex || 0);
                        }
                    }
                });
            }
            if (total <= 1) {
                if (prevBtn) {
                    prevBtn.style.display = 'none';
                }
                if (nextBtn) {
                    nextBtn.style.display = 'none';
                }
            }

            return paintAround(0).then(function () {
                settled = true;
                window.clearTimeout(watchdog);
                if (swiper && typeof swiper.update === 'function') {
                    swiper.update();
                }
                var first = wrapper.querySelector('canvas[data-page="1"]');
                if (!first || first.getAttribute('data-ready') !== '1') {
                    fail();
                }
            });
        }).catch(function () {
            window.clearTimeout(watchdog);
            fail();
        });
    }

    function initAll(root) {
        var scope = root && root.querySelectorAll ? root : document;
        scope.querySelectorAll('.hos-pdf-preview[data-pdf-url]').forEach(initScrollOne);
    }

    function initFlipAll(root) {
        var scope = root && root.querySelectorAll ? root : document;
        scope.querySelectorAll('.hos-pdf-flip[data-pdf-url]').forEach(initFlipOne);
    }

    window.HosPdfPreview = {
        render: render,
        renderFlip: renderFlip,
        initAll: initAll,
        initFlipAll: initFlipAll,
        ENGINE: ENGINE
    };
})(window);
