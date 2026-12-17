(function (window) {
    var Ui = window.SmartUi;
    var Http = window.SmartHttp;
    var Ctx = window.SmartCourseContext;

    function courseId() {
        return document.getElementById('smartGroupsRoot').getAttribute('data-course-id');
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
        var body = document.getElementById('smartGroupsBody');
        body.innerHTML = '<div class="smart-loading">加载小组…</div>';
        Http.groupMine(courseId()).then(function (list) {
            list = list || [];
            if (!list.length) {
                body.innerHTML = Ui.empty(
                    Ui.t('smart.group.empty', '暂无小组项目'),
                    Ui.t('smart.group.emptyHint', '教师发布分组方案后显示')
                );
                return;
            }
            var html = '';
            list.forEach(function (p) {
                var meta = [
                    Ui.groupSchemeStatus(p.status),
                    p.myGroupName ? Ui.t('smart.group.myGroup', '我的组：{name}', { name: p.myGroupName }) : '',
                    p.canJoin ? Ui.t('smart.group.canJoin', '可加入') : '',
                    p.deadline ? Ui.t('smart.group.deadline', '截止 {t}', { t: Ui.formatDateTime(p.deadline) }) : ''
                ].filter(Boolean).join(' · ');
                html += Ui.cardLink(
                    '/hoshealth/smart/group/scheme/' + p.schemeId + '?courseId=' + courseId(),
                    p.schemeName || Ui.t('smart.group.project', '小组项目'),
                    meta,
                    p.leader ? { text: Ui.t('smart.group.leader', '组长') } : null
                );
            });
            body.innerHTML = html;
        }).catch(function (err) {
            body.innerHTML = Ui.emptyError(err);
        });
    }

    document.addEventListener('DOMContentLoaded', boot);
})(window);
