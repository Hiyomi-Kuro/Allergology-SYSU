/**
 * 学习资源：使用当前课程直达文件页；无上下文时回首页选课。
 */
(function (window) {
    var Ui = window.SmartUi;
    var Http = window.SmartHttp;
    var Ctx = window.SmartCourseContext;

    function mount(root) {
        root.innerHTML = '<div class="smart-loading">' + Ui.t('smart.resources.load', '加载课程…') + '</div>';
        var currentId = Ctx && Ctx.id ? Ctx.id() : '';
        if (currentId) {
            location.replace('/hoshealth/smart/course/' + encodeURIComponent(currentId) + '/files');
            return;
        }
        Http.courses({}).then(function (data) {
            var list = (data && data.courses) || [];
            var synced = Ctx ? Ctx.syncWithList(list) : { course: null, needPick: true, list: list };
            if (synced.course) {
                location.replace('/hoshealth/smart/course/' + encodeURIComponent(synced.course.courseId) + '/files');
                return;
            }
            if (!list.length) {
                root.innerHTML = Ui.empty(
                    Ui.t('smart.empty.coursesS', '暂无在读课程'),
                    Ui.t('smart.resources.emptyHint', '入班后可查看教师开放的学习资料')
                );
                return;
            }
            root.innerHTML = ''
                + '<p class="smart-hint">' + Ui.t('smart.ctx.needCourse', '请先选择课程') + '</p>'
                + '<a class="smart-btn" href="#/home">' + Ui.t('smart.ctx.goHome', '去首页选课') + '</a>';
            if (Ctx) {
                Ctx.openPicker({
                    list: list,
                    onPick: function (c) {
                        location.replace('/hoshealth/smart/course/' + encodeURIComponent(c.courseId) + '/files');
                    }
                });
            }
        }).catch(function (err) {
            root.innerHTML = Ui.emptyError(err);
        });
    }

    window.SmartRegistry.register({
        id: 'resources',
        title: '学习资源',
        tab: false,
        order: 35,
        roles: ['STUDENT'],
        icon: 'res',
        mount: mount
    });
})(window);
