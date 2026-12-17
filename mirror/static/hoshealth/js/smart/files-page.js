/**
 * 课程学习资源：分类型卡片列表；视频流式播放，Office 引导下载。
 */
(function (window) {
    var Ui = window.SmartUi;
    var Http = window.SmartHttp;
    var Ctx = window.SmartCourseContext;
    var Media = window.SmartFileMedia;
    var state = { objectUrl: '' };

    function courseId() {
        return document.getElementById('smartFilesRoot').getAttribute('data-course-id');
    }

    function mediaRefs() {
        return {
            layer: document.getElementById('smartMediaLayer'),
            titleEl: document.getElementById('smartMediaTitle'),
            bodyEl: document.getElementById('smartMediaBody')
        };
    }

    function groupFiles(files) {
        var order = ['video', 'ppt', 'pdf', 'word', 'excel', 'image', 'audio', 'archive', 'file'];
        var buckets = {};
        order.forEach(function (k) { buckets[k] = []; });
        (files || []).forEach(function (f) {
            var kind = Media.kindOf(f);
            if (!buckets[kind]) buckets[kind] = [];
            buckets[kind].push(f);
        });
        return order.map(function (k) {
            return { kind: k, meta: Media.kindMeta(k), items: buckets[k] || [] };
        }).filter(function (g) { return g.items.length; });
    }

    /** 上传日期只到年月日。 */
    function formatUploadDate(value) {
        if (value == null || value === '') return '';
        var text = String(value).replace('T', ' ').trim();
        var matched = text.match(/^(\d{4}-\d{2}-\d{2})/);
        if (matched) return matched[1];
        var date = new Date(value);
        if (isNaN(date.getTime())) return '';
        var y = date.getFullYear();
        var m = String(date.getMonth() + 1);
        var d = String(date.getDate());
        if (m.length < 2) m = '0' + m;
        if (d.length < 2) d = '0' + d;
        return y + '-' + m + '-' + d;
    }

    function renderFileCard(f) {
        var kind = Media.kindOf(f);
        var meta = Media.kindMeta(kind);
        var size = Media.formatSize(f.fileSize);
        var bits = [meta.label, (f.fileExt || '').toUpperCase(), size, formatUploadDate(f.createTime), f.ownerName]
            .filter(Boolean);
        return '<button type="button" class="smart-res-card" data-file-id="'
            + Ui.escapeHtml(String(f.fileId)) + '" data-kind="' + kind + '" data-name="'
            + Ui.escapeHtml(f.fileName || '文件') + '">'
            + '<span class="smart-res-ico is-' + meta.tone + '" aria-hidden="true">'
            + Ui.escapeHtml(meta.mark) + '</span>'
            + '<span class="smart-res-main">'
            + '<span class="smart-res-title">' + Ui.escapeHtml(f.fileName || '文件') + '</span>'
            + '<span class="smart-res-meta">' + Ui.escapeHtml(bits.join(' · ')) + '</span>'
            + '</span>'
            + '<span class="smart-res-act">' + Ui.escapeHtml(meta.action) + '</span>'
            + '</button>';
    }

    function boot() {
        if (!window.HosAuth || !window.HosAuth.resolveHosToken()) {
            if (Ui && typeof Ui.goMyLogin === 'function') {
                Ui.goMyLogin(location.pathname);
            } else {
                location.replace('/hoshealth/my?return=' + encodeURIComponent(location.pathname));
            }
            return;
        }
        if (Ctx && courseId()) {
            Ctx.set({ courseId: courseId() });
        }
        var body = document.getElementById('smartFilesBody');
        body.innerHTML = '<div class="smart-loading">加载文件…</div>';
        Http.courseFiles(courseId()).then(function (files) {
            files = files || [];
            if (!files.length) {
                body.innerHTML = Ui.empty('暂无开放文件', '教师分发到你所在班级后会出现在这里');
                return;
            }
            var groups = groupFiles(files);
            var html = '<div class="smart-res-page">'
                + '<p class="smart-res-lead">本班已分发的课程资料。视频可边下边播；PPT / Word / Excel 请下载后用办公软件打开。</p>';
            groups.forEach(function (g) {
                html += '<section class="smart-res-group">'
                    + '<header class="smart-res-group-head">'
                    + '<b>' + Ui.escapeHtml(g.meta.label) + '</b>'
                    + '<span>' + g.items.length + '</span></header>'
                    + '<div class="smart-res-list">';
                g.items.forEach(function (f) {
                    html += renderFileCard(f);
                });
                html += '</div></section>';
            });
            html += '<div id="smartMediaLayer" class="smart-media-layer" hidden>'
                + '<div class="smart-media-panel">'
                + '<div class="smart-media-bar"><b id="smartMediaTitle"></b>'
                + '<button type="button" class="smart-btn is-ghost" id="smartMediaClose">关闭</button></div>'
                + '<div id="smartMediaBody" class="smart-media-body"></div>'
                + '</div></div></div>';
            body.innerHTML = html;
            body.querySelectorAll('[data-file-id]').forEach(function (btn) {
                btn.addEventListener('click', function () {
                    var refs = mediaRefs();
                    Media.open({
                        fileId: btn.getAttribute('data-file-id'),
                        kind: btn.getAttribute('data-kind'),
                        name: btn.getAttribute('data-name'),
                        layer: refs.layer,
                        titleEl: refs.titleEl,
                        bodyEl: refs.bodyEl,
                        state: state
                    });
                });
            });
            var close = document.getElementById('smartMediaClose');
            if (close) {
                close.addEventListener('click', function () {
                    var refs = mediaRefs();
                    Media.closeLayer({
                        layer: refs.layer,
                        body: refs.bodyEl
                    }, state);
                });
            }
        }).catch(function (err) {
            body.innerHTML = Ui.emptyError(err);
        });
    }

    document.addEventListener('DOMContentLoaded', boot);
})(window);
