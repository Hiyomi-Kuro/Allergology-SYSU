/**
 * 本课考试：待完成 / 已完成 / 全部，交卷后直达结果页。
 */
(function (window) {
    var Work = window.SmartStudentWork;
    var Ctx = window.SmartCourseContext;
    var Http = window.SmartHttp;

    window.SmartRegistry.register({
        id: 'exam',
        title: '考试',
        tab: false,
        order: 24,
        roles: ['STUDENT'],
        icon: 'exam',
        mount: function (root) {
            Work.mountBoard(root, 'exam', Ctx, Http);
        }
    });
})(window);
