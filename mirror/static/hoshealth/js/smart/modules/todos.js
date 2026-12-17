(function (window) {
    var Ui = window.SmartUi;
    var Http = window.SmartHttp;

    function mount(root) {
        root.innerHTML = '<div class="smart-loading">' + Ui.t('smart.todos.load', '加载待办…') + '</div>';
        Http.todos({}).then(function (todos) {
            todos = todos || [];
            if (!todos.length) {
                root.innerHTML = Ui.empty(
                    Ui.t('smart.empty.todosDone', '全部完成'),
                    Ui.t('smart.empty.todosDoneHint', '当前没有待提交项。已交作业/考试可在首页「作业」「考试」里查看结果')
                )
                    + '<div class="smart-btn-row" style="margin-top:.2rem;">'
                    + '<a class="smart-btn is-ghost" href="#/homework">' + Ui.t('smart.grid.homework', '作业') + '</a>'
                    + '<a class="smart-btn is-ghost" href="#/exam">' + Ui.t('smart.grid.exam', '考试') + '</a>'
                    + '</div>';
                return;
            }
            var html = '';
            todos.forEach(function (item) {
                var href = item.kind === 'EXAM'
                    ? '/hoshealth/smart/exam/' + item.id
                    : '/hoshealth/smart/homework/' + item.id;
                var kind = item.kind === 'EXAM'
                    ? Ui.t('smart.kind.exam', '考试')
                    : Ui.t('smart.kind.hw', '作业');
                var meta = [item.courseName, kind,
                    item.endTime
                        ? Ui.t('smart.deadlineShort', '截止 {t}', { t: Ui.formatDateTime(item.endTime) })
                        : ''].filter(Boolean).join(' · ');
                html += Ui.cardLink(href, item.title || Ui.t('smart.kind.task', '任务'), meta, {
                    text: item.statusLabel || Ui.t('smart.kind.task', '任务'),
                    warn: item.kind === 'HOMEWORK'
                });
            });
            root.innerHTML = html;
        }).catch(function (err) {
            root.innerHTML = Ui.emptyError(err);
        });
    }

    window.SmartRegistry.register({
        id: 'todos',
        title: '全部任务',
        tab: false,
        order: 30,
        roles: ['STUDENT'],
        icon: 'todos',
        mount: mount
    });
})(window);