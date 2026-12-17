(function (window) {
    var Ui = window.SmartUi;
    var Http = window.SmartHttp;
    var Ctx = window.SmartCourseContext;

    function mount(root, ctx) {
        root.innerHTML = '<div class="smart-loading">' + Ui.t('smart.courses.load', '加载课程…') + '</div>';
        Http.courses({}).then(function (data) {
            var list = (data && data.courses) || [];
            if (!list.length) {
                root.innerHTML = Ui.empty(
                    ctx.role === 'TEACHER'
                        ? Ui.t('smart.empty.coursesT', '暂无授课课程')
                        : Ui.t('smart.empty.coursesS', '暂无在读课程'),
                    ctx.role === 'TEACHER'
                        ? Ui.t('smart.empty.coursesTHint', '请到 PC 智课空间建课或加入团队')
                        : Ui.t('smart.empty.coursesSHint', '请联系教师入班后再来')
                );
                return;
            }
            if (Ctx) {
                Ctx.syncWithList(list);
            }
            var html = '';
            if (ctx.role === 'STUDENT' && data.terms && data.terms.length) {
                html += '<div class="smart-filters" id="smartTermFilters">';
                html += '<button type="button" class="is-on" data-term="">'
                    + Ui.t('smart.courses.termAll', '全部学期') + '</button>';
                data.terms.forEach(function (term) {
                    html += '<button type="button" data-term="' + Ui.escapeHtml(term) + '">'
                        + Ui.escapeHtml(term) + '</button>';
                });
                html += '</div>';
            }
            html += '<div id="smartCourseList"></div>';
            root.innerHTML = html;
            var box = root.querySelector('#smartCourseList');
            paint(box, list, ctx.role);
            var filters = root.querySelector('#smartTermFilters');
            if (filters) {
                filters.addEventListener('click', function (e) {
                    var btn = e.target.closest('button[data-term]');
                    if (!btn) {
                        return;
                    }
                    filters.querySelectorAll('button').forEach(function (b) {
                        b.classList.toggle('is-on', b === btn);
                    });
                    var term = btn.getAttribute('data-term') || '';
                    Http.courses({ termName: term || undefined }).then(function (next) {
                        paint(box, (next && next.courses) || [], ctx.role);
                    });
                });
            }
        }).catch(function (err) {
            root.innerHTML = Ui.emptyError(err);
        });
    }

    function paint(box, list, role) {
        if (!list.length) {
            box.innerHTML = Ui.empty(Ui.t('smart.empty.noMatch', '没有匹配课程'), '');
            return;
        }
        var curId = Ctx && Ctx.id ? Ctx.id() : '';
        var html = '';
        list.forEach(function (c) {
            var id = c.courseId;
            var name = c.courseName || Ui.t('smart.courses.unnamed', '未命名课程');
            var meta;
            if (role === 'TEACHER') {
                meta = [c.roleLabel, c.statusLabel, c.kicker || c.subtitle].filter(Boolean).join(' · ');
            } else {
                meta = [c.termName, c.className,
                    c.leaderName ? ('负责人 ' + c.leaderName) : (c.teachers || c.ownerName),
                    c.courseStatus]
                    .filter(Boolean).join(' · ');
            }
            var chip = '';
            if (curId && String(id) === String(curId)) {
                chip = '<span class="smart-chip">' + Ui.t('smart.ctx.current', '当前') + '</span>';
            } else if (role === 'TEACHER' && c.pendingCount) {
                chip = '<span class="smart-chip is-warn">'
                    + Ui.escapeHtml(Ui.t('smart.courses.pending', '待批 {n}', { n: c.pendingCount }))
                    + '</span>';
            }
            var coverAttr = c.coverUrl
                ? (' data-cover="' + Ui.escapeHtml(c.coverUrl) + '"')
                : '';
            html += '<a class="smart-course-card' + (curId && String(id) === String(curId) ? ' is-current' : '')
                + '" href="/hoshealth/smart/course/'
                + Ui.escapeHtml(String(id)) + '" data-pick-course="' + Ui.escapeHtml(String(id)) + '">'
                + '<div class="smart-course-cover"' + coverAttr + '></div>'
                + '<div class="smart-course-body">'
                + '<div class="smart-course-title">' + Ui.escapeHtml(name) + '</div>'
                + (meta ? '<div class="smart-course-meta">' + Ui.escapeHtml(meta) + '</div>' : '')
                + (chip ? '<div class="smart-course-foot">' + chip + '</div>' : '')
                + '</div></a>';
        });
        box.innerHTML = html;
        Ui.loadCovers(box);
        box.querySelectorAll('[data-pick-course]').forEach(function (a) {
            a.addEventListener('click', function () {
                if (!Ctx) {
                    return;
                }
                var cid = a.getAttribute('data-pick-course');
                for (var i = 0; i < list.length; i++) {
                    if (String(list[i].courseId) === String(cid)) {
                        Ctx.set(list[i]);
                        break;
                    }
                }
            });
        });
    }

    window.SmartRegistry.register({
        id: 'courses',
        title: '我的课程',
        tab: false,
        order: 20,
        roles: ['STUDENT', 'TEACHER'],
        icon: 'courses',
        mount: mount
    });
})(window);
