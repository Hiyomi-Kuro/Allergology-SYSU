/**
 * 学习资源 / 课前资料：类型识别、鉴权流式 URL、预览层与下载。
 * 视频走 Range 流式播放（不再整文件 blob），Office 引导下载。
 */
(function (window) {
    var VIDEO_EXT = { mp4: 1, mov: 1, webm: 1, m4v: 1 };
    var AUDIO_EXT = { mp3: 1, wav: 1, aac: 1, m4a: 1, ogg: 1 };
    var IMAGE_EXT = { png: 1, jpg: 1, jpeg: 1, gif: 1, webp: 1, bmp: 1 };
    var PPT_EXT = { ppt: 1, pptx: 1 };
    var WORD_EXT = { doc: 1, docx: 1 };
    var EXCEL_EXT = { xls: 1, xlsx: 1 };
    var ARCHIVE_EXT = { zip: 1, rar: 1, '7z': 1, tar: 1, gz: 1 };

    var KIND_META = {
        video: { label: '视频', tone: 'video', action: '播放', mark: 'VID' },
        audio: { label: '音频', tone: 'audio', action: '播放', mark: 'AUD' },
        image: { label: '图片', tone: 'image', action: '查看', mark: 'IMG' },
        pdf: { label: 'PDF', tone: 'pdf', action: '预览', mark: 'PDF' },
        ppt: { label: '课件', tone: 'ppt', action: '打开', mark: 'PPT' },
        word: { label: '文档', tone: 'word', action: '打开', mark: 'DOC' },
        excel: { label: '表格', tone: 'excel', action: '打开', mark: 'XLS' },
        archive: { label: '压缩包', tone: 'archive', action: '下载', mark: 'ZIP' },
        file: { label: '文件', tone: 'file', action: '下载', mark: 'FILE' }
    };

    function escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function extOf(file) {
        var raw = (file && (file.fileExt || '')) || '';
        if (raw) return String(raw).toLowerCase().replace(/^\./, '');
        var name = (file && file.fileName) || '';
        var i = name.lastIndexOf('.');
        return i >= 0 ? name.slice(i + 1).toLowerCase() : '';
    }

    function kindOf(file) {
        var ext = typeof file === 'string' ? String(file).toLowerCase().replace(/^\./, '') : extOf(file);
        if (VIDEO_EXT[ext]) return 'video';
        if (AUDIO_EXT[ext]) return 'audio';
        if (IMAGE_EXT[ext]) return 'image';
        if (ext === 'pdf') return 'pdf';
        if (PPT_EXT[ext]) return 'ppt';
        if (WORD_EXT[ext]) return 'word';
        if (EXCEL_EXT[ext]) return 'excel';
        if (ARCHIVE_EXT[ext]) return 'archive';
        return 'file';
    }

    function kindMeta(kind) {
        return KIND_META[kind] || KIND_META.file;
    }

    function formatSize(bytes) {
        var n = Number(bytes) || 0;
        if (n <= 0) return '';
        if (n < 1024) return n + ' B';
        if (n < 1024 * 1024) return Math.round(n / 1024) + ' KB';
        if (n < 1024 * 1024 * 1024) return (n / (1024 * 1024)).toFixed(n < 10 * 1024 * 1024 ? 1 : 0) + ' MB';
        return (n / (1024 * 1024 * 1024)).toFixed(1) + ' GB';
    }

    function resolveToken() {
        if (window.HosAuth && window.HosAuth.resolveHosToken) {
            return window.HosAuth.resolveHosToken() || '';
        }
        return localStorage.getItem('hosToken') || '';
    }

    /** 可供 &lt;video/audio/img/iframe&gt; 直接使用的鉴权 URL（支持 Range） */
    function contentUrl(fileId, inline) {
        var Http = window.SmartHttp;
        var base = Http && Http.fileContentUrl
            ? Http.fileContentUrl(fileId, !!inline)
            : ('/api/hoshealth/smart/student/files/' + encodeURIComponent(fileId)
                + '/content?inline=' + (inline ? 'true' : 'false'));
        var token = resolveToken();
        if (!token) return base;
        return base + (base.indexOf('?') >= 0 ? '&' : '?') + 'access_token=' + encodeURIComponent(token);
    }

    function canStreamPreview(kind) {
        return kind === 'video' || kind === 'audio' || kind === 'image' || kind === 'pdf';
    }

    function isOfficeKind(kind) {
        return kind === 'ppt' || kind === 'word' || kind === 'excel';
    }

    function revokeObjectUrl(state) {
        if (state && state.objectUrl) {
            URL.revokeObjectURL(state.objectUrl);
            state.objectUrl = '';
        }
    }

    function closeLayer(refs, state) {
        revokeObjectUrl(state);
        if (refs && refs.layer) refs.layer.hidden = true;
        if (refs && refs.body) refs.body.innerHTML = '';
    }

    function showLoading(refs, name) {
        if (!refs || !refs.layer || !refs.body) return;
        if (refs.title) refs.title.textContent = name || '打开中';
        refs.body.innerHTML = '<div class="smart-media-loading"><span class="smart-media-spinner"></span><p>正在打开…</p></div>';
        refs.layer.hidden = false;
    }

    function bindMediaReady(el, refs, kind) {
        if (!el) return;
        var done = function () {
            if (refs && refs.body) {
                var tip = refs.body.querySelector('.smart-media-wait');
                if (tip) tip.remove();
            }
        };
        el.addEventListener(kind === 'image' ? 'load' : 'loadeddata', done, { once: true });
        el.addEventListener('error', function () {
            if (refs && refs.body) {
                refs.body.innerHTML = '<div class="smart-media-office">'
                    + '<div class="smart-media-office-ico is-file">!</div>'
                    + '<b>无法播放</b>'
                    + '<p>请检查网络，或改用下载后本地打开。</p></div>';
            }
        }, { once: true });
    }

    function renderStream(refs, kind, name, src) {
        if (!refs || !refs.body) return;
        if (refs.title) refs.title.textContent = name || '预览';
        var wait = '<div class="smart-media-wait">缓冲中…</div>';
        if (kind === 'video') {
            refs.body.innerHTML = wait + '<video class="smart-media-video" controls playsinline webkit-playsinline '
                + 'preload="metadata" x5-playsinline x5-video-player-type="h5" src="'
                + escapeHtml(src) + '"></video>';
            bindMediaReady(refs.body.querySelector('video'), refs, kind);
        } else if (kind === 'audio') {
            refs.body.innerHTML = '<div class="smart-media-audio-wrap">'
                + '<div class="smart-media-audio-ico">♪</div>'
                + '<audio class="smart-media-audio" controls preload="metadata" src="'
                + escapeHtml(src) + '"></audio></div>';
            bindMediaReady(refs.body.querySelector('audio'), refs, kind);
        } else if (kind === 'image') {
            refs.body.innerHTML = wait + '<img class="smart-media-img" alt="" src="' + escapeHtml(src) + '">';
            bindMediaReady(refs.body.querySelector('img'), refs, kind);
        } else {
            refs.body.innerHTML = wait + '<iframe class="smart-media-frame" title="preview" src="'
                + escapeHtml(src) + '"></iframe>';
        }
        refs.layer.hidden = false;
    }

    function officeTip(kind) {
        if (kind === 'ppt') return '手机浏览器无法直接播放 PPT，请下载后用 WPS / Office 打开。';
        if (kind === 'word') return 'Word 文档需下载后用 WPS / Office 打开。';
        if (kind === 'excel') return 'Excel 表格需下载后用 WPS / Office 打开。';
        return '该格式不支持在线预览，请下载后打开。';
    }

    function renderOffice(refs, kind, name, fileId) {
        if (!refs || !refs.body) return;
        var meta = kindMeta(kind);
        if (refs.title) refs.title.textContent = name || meta.label;
        refs.body.innerHTML = '<div class="smart-media-office">'
            + '<div class="smart-media-office-ico is-' + meta.tone + '">' + escapeHtml(meta.mark) + '</div>'
            + '<b>' + escapeHtml(name || meta.label) + '</b>'
            + '<p>' + escapeHtml(officeTip(kind)) + '</p>'
            + '<button type="button" class="smart-btn" data-download="1">下载文件</button>'
            + '</div>';
        var btn = refs.body.querySelector('[data-download]');
        if (btn) {
            btn.addEventListener('click', function () {
                download(fileId, name);
            });
        }
        refs.layer.hidden = false;
    }

    function download(fileId, name) {
        var url = contentUrl(fileId, false);
        var a = document.createElement('a');
        a.href = url;
        a.rel = 'noopener';
        if (name) a.download = name;
        a.target = '_blank';
        document.body.appendChild(a);
        a.click();
        a.remove();
        if (window.SmartUi && window.SmartUi.toast) {
            window.SmartUi.toast('已开始下载', { type: 'ok' });
        }
    }

    /**
     * @param opts {{ fileId, kind, name, layer, titleEl, bodyEl, state? }}
     */
    function open(opts) {
        opts = opts || {};
        var fileId = opts.fileId;
        var kind = opts.kind || 'file';
        var name = opts.name || '文件';
        var refs = {
            layer: opts.layer,
            title: opts.titleEl,
            body: opts.bodyEl
        };
        var state = opts.state || {};
        if (!fileId) {
            if (window.SmartUi && window.SmartUi.alert) {
                window.SmartUi.alert('缺少文件编号');
            }
            return;
        }
        if (!refs.layer || !refs.body) {
            if (canStreamPreview(kind)) {
                window.open(contentUrl(fileId, true), '_blank');
            } else {
                download(fileId, name);
            }
            return;
        }
        revokeObjectUrl(state);
        if (canStreamPreview(kind)) {
            showLoading(refs, name);
            // 直接挂流式 URL，浏览器按需 Range，避免整包进内存
            renderStream(refs, kind, name, contentUrl(fileId, true));
            return;
        }
        renderOffice(refs, kind, name, fileId);
    }

    window.SmartFileMedia = {
        extOf: extOf,
        kindOf: kindOf,
        kindMeta: kindMeta,
        formatSize: formatSize,
        contentUrl: contentUrl,
        canStreamPreview: canStreamPreview,
        isOfficeKind: isOfficeKind,
        open: open,
        download: download,
        closeLayer: closeLayer,
        revokeObjectUrl: revokeObjectUrl,
        escapeHtml: escapeHtml
    };
})(window);
