/**
 * 本课作业：待完成 / 已完成 / 全部，已交可直达结果页。
 */
(function (window) {
    var Work = window.SmartStudentWork;
    var Ctx = window.SmartCourseContext;
    var Http = window.SmartHttp;

    window.SmartRegistry.register({
        id: 'homework',
        title: '作业',
        tab: false,
        order: 22,
        roles: ['STUDENT'],
        icon: 'task',
        mount: function (root) {
            Work.mountBoard(root, 'homework', Ctx, Http);
        }
    });
})(window);
