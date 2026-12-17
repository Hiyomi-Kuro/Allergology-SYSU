/**
 * 智慧课堂首页：本课板块（菜单 + 动态）与跨课板块分区展示。
 */
(function (window) {
    var Ui = window.SmartUi;
    var Http = window.SmartHttp;
    var Ctx = window.SmartCourseContext;

    function weekRange() {
        var start = Ui.startOfWeek(new Date());
        return { from: Ui.ymd(start), to: Ui.ymd(Ui.addDays(start, 6)) };
    }

    function todayYmd() {
        return Ui.ymd(new Date());
    }

    function nowMinutes() {
        var d = new Date();
        return d.getHours() * 60 + d.getMinutes();
    }

    function parseHm(text) {
        if (!text) {
            return null;
        }
        var m = String(text).match(/(\d{1,2}):(\d{2})/);
        return m ? Number(m[1]) * 60 + Number(m[2]) : null;
    }

    function isHomeworkKind(kind) {
        return kind === '作业' || kind === 'HOMEWORK';
    }

    function courseHref(suffix) {
        var cid = Ctx && Ctx.id ? Ctx.id() : '';
        if (!cid) {
            return '#/home';
        }
        return '/hoshealth/smart/course/' + encodeURIComponent(cid) + (suffix || '');
    }

    function shortCourseName(course) {
        if (!course || !course.courseName) {
            return '';
        }
        var name = String(course.courseName);
        return name.length > 12 ? (name.slice(0, 12) + '…') : name;
    }

    function filterCourseEvents(events, courseId) {
        return (events || []).filter(function (ev) {
            if (!ev || isHomeworkKind(ev.kind)) {
                return false;
            }
            if (!courseId) {
                return true;
            }
            return String(ev.courseId) === String(courseId);
        });
    }

    /** 本周课次中挑下一节 / 上课中。 */
    function pickNextSession(events) {
        var today = todayYmd();
        var now = nowMinutes();
        var live = null;
        var next = null;
        var i;
        for (i = 0; i < events.length; i++) {
            var ev = events[i];
            var day = (ev.date || '').slice(0, 10);
            if (day !== today) {
                continue;
            }
            var start = parseHm(ev.startTime || ev.time);
            if (start == null) {
                continue;
            }
            var end = parseHm(ev.endTime);
            if (end == null) {
                end = start + 90;
            }
            if (now >= start && now <= end) {
                live = ev;
                break;
            }
            if (now < start && (!next || start < parseHm(next.startTime || next.time))) {
                next = ev;
            }
        }
        if (live) {
            return { mode: 'live', event: live };
        }
        if (next) {
            return { mode: 'next', event: next };
        }
        for (i = 0; i < events.length; i++) {
            var day2 = (events[i].date || '').slice(0, 10);
            if (day2 >= today) {
                return { mode: 'week', event: events[i] };
            }
        }
        return events.length ? { mode: 'week', event: events[0] } : null;
    }

    function urgency(item) {
        if (!item || !item.endTime) {
            return { text: '', level: '' };
        }
        var end = new Date(String(item.endTime).replace('T', ' ').replace(/-/g, '/'));
        if (isNaN(end.getTime())) {
            return { text: '', level: '' };
        }
        var diff = end.getTime() - Date.now();
        if (diff < 0) {
            return { text: Ui.t('smart.urge.overdue', '已逾期'), level: 'danger' };
        }
        var hours = diff / 3600000;
        if (hours <= 24) {
            return { text: Ui.t('smart.urge.day1', '1天内截止'), level: 'warn' };
        }
        if (hours <= 72) {
            return { text: Ui.t('smart.urge.day3', '3天内截止'), level: 'warn' };
        }
        return { text: '', level: '' };
    }

    function kindLabel(item) {
        if (!item) {
            return Ui.t('smart.kind.task', '任务');
        }
        if (item.kind === 'EXAM') {
            return Ui.t('smart.kind.exam', '考试');
        }
        return item.statusLabel && /小组|Group/i.test(item.statusLabel)
            ? Ui.t('smart.kind.groupHw', '小组作业')
            : Ui.t('smart.kind.hw', '作业');
    }

    function todoCardRich(item) {
        var href = item.kind === 'EXAM'
            ? '/hoshealth/smart/exam/' + item.id
            : '/hoshealth/smart/homework/' + item.id;
        var u = urgency(item);
        var deadline = item.endTime
            ? Ui.t('smart.deadline', '截止于 {t}', {
                t: Ui.formatDateTime(item.endTime)
            })
            : '';
        return ''
            + '<a class="smart-task" href="' + Ui.escapeHtml(href) + '">'
            + '<div class="smart-task-top">'
            + '<span class="smart-task-tag' + (item.kind === 'EXAM' ? ' is-exam' : '') + '">'
            + Ui.escapeHtml(kindLabel(item)) + '</span>'
            + (u.text ? '<span class="smart-task-urge is-' + u.level + '">'
                + Ui.escapeHtml(u.text) + '</span>' : '')
            + '</div>'
            + '<div class="smart-task-title">'
            + Ui.escapeHtml(item.title || Ui.t('smart.kind.task', '任务')) + '</div>'
            + '<div class="smart-task-meta">'
            + Ui.escapeHtml([item.courseName, deadline].filter(Boolean).join(' · '))
            + '</div></a>';
    }

    function sectionTitle(title, moreHref, moreLabel) {
        return ''
            + '<div class="smart-section-title">'
            + '<span>' + Ui.escapeHtml(title) + '</span>'
            + (moreHref
                ? ('<a href="' + Ui.escapeHtml(moreHref) + '">'
                    + Ui.escapeHtml(moreLabel || Ui.t('smart.all', '全部 ›')) + '</a>')
                : '')
            + '</div>';
    }

    function courseBlock(course, menuHtml, feedHtml) {
        var name = shortCourseName(course);
        var head = name
            ? Ui.t('smart.block.courseNamed', '本课 · {name}', { name: name })
            : Ui.t('smart.block.course', '本课');
        return ''
            + '<section class="smart-home-block is-course" aria-label="' + Ui.escapeHtml(head) + '">'
            + '<div class="smart-home-block-head">'
            + '<span class="smart-home-block-tag">' + Ui.t('smart.block.courseTag', '本课') + '</span>'
            + '<h2 class="smart-home-block-title">' + Ui.escapeHtml(head) + '</h2>'
            + '</div>'
            + '<div class="smart-home-block-menu">'
            + sectionTitle(Ui.t('smart.section.courseMenu', '本课菜单'))
            + menuHtml
            + '</div>'
            + '<div class="smart-home-block-feed">'
            + feedHtml
            + '</div>'
            + '</section>';
    }

    function crossBlock(title, moreHref, bodyHtml) {
        return ''
            + '<section class="smart-home-block is-cross" aria-label="' + Ui.escapeHtml(title) + '">'
            + '<div class="smart-home-block-head">'
            + '<span class="smart-home-block-tag is-cross">' + Ui.t('smart.block.crossTag', '全部课程') + '</span>'
            + '<h2 class="smart-home-block-title">' + Ui.escapeHtml(title) + '</h2>'
            + (moreHref
                ? ('<a class="smart-home-block-more" href="' + Ui.escapeHtml(moreHref) + '">'
                    + Ui.t('smart.all', '全部 ›') + '</a>')
                : '')
            + '</div>'
            + '<div class="smart-home-block-body">' + bodyHtml + '</div>'
            + '</section>';
    }

    function courseMenu(role, badges) {
        var pending = (badges && badges.pending) || 0;
        var pendingExam = (badges && badges.pendingExam) || 0;
        var msgBadge = (badges && badges.messages) || 0;
        var items;
        if (role === 'TEACHER') {
            items = [
                { href: courseHref('/topics'), icon: 'tool', label: Ui.t('smart.grid.topics', '话题讨论') },
                { href: '#/messages?filter=notices', icon: 'notice', label: Ui.t('smart.grid.notices', '通知') },
                { href: '#/messages?filter=rooms', icon: 'chat', label: Ui.t('smart.grid.chat', '群沟通'), badge: msgBadge },
                {
                    href: courseHref('/pending?tab=homework'),
                    icon: 'task',
                    label: Ui.t('smart.grid.pending', '待批作业'),
                    badge: pending
                },
                {
                    href: courseHref('/pending?tab=exam'),
                    icon: 'exam',
                    label: Ui.t('smart.grid.pendingExam', '待批试卷'),
                    badge: pendingExam
                },
                { href: '#/schedule', icon: 'cal', label: Ui.t('smart.grid.schedule', '课表') },
                { href: '#/insights', icon: 'chart', label: Ui.t('smart.grid.stats', '教学数据') },
                { href: courseHref(''), icon: 'course', label: Ui.t('smart.grid.courseInfo', '课程信息') }
            ];
        } else {
            var hwBadge = (badges && badges.homework) || 0;
            var examBadge = (badges && badges.exam) || 0;
            items = [
                { href: '#/homework', icon: 'task', label: Ui.t('smart.grid.homework', '作业'), badge: hwBadge },
                { href: '#/exam', icon: 'exam', label: Ui.t('smart.grid.exam', '考试'), badge: examBadge },
                { href: courseHref('/topics'), icon: 'tool', label: Ui.t('smart.grid.topics', '话题讨论') },
                { href: courseHref('/files'), icon: 'res', label: Ui.t('smart.grid.resources', '学习资源') },
                { href: courseHref('/groups'), icon: 'group', label: Ui.t('smart.grid.groups', '小组学习') },
                { href: '#/messages?filter=notices', icon: 'notice', label: Ui.t('smart.grid.notices', '通知') },
                { href: '#/messages?filter=rooms', icon: 'chat', label: Ui.t('smart.grid.chat', '群沟通'), badge: msgBadge },
                { href: '#/schedule', icon: 'cal', label: Ui.t('smart.grid.schedule', '课表') },
                { href: courseHref(''), icon: 'course', label: Ui.t('smart.grid.courseInfo', '课程信息') }
            ];
        }
        var html = '<div class="smart-grid">';
        items.forEach(function (it) {
            html += '<a class="smart-grid-item" href="' + Ui.escapeHtml(it.href) + '">'
                + '<span class="smart-grid-ico is-' + it.icon + '" aria-hidden="true"></span>'
                + '<span class="smart-grid-label">' + Ui.escapeHtml(it.label) + '</span>'
                + (it.badge ? '<i class="smart-grid-badge">' + Math.min(99, it.badge) + '</i>' : '')
                + '</a>';
        });
        html += '</div>';
        return html;
    }

    function feedItem(opts) {
        return ''
            + '<a class="smart-feed-item" href="' + Ui.escapeHtml(opts.href || '#') + '">'
            + '<span class="smart-feed-kind is-' + (opts.kind || 'note') + '">'
            + Ui.escapeHtml(opts.kindLabel || '') + '</span>'
            + '<div class="smart-feed-main">'
            + '<div class="smart-feed-title">' + Ui.escapeHtml(opts.title || '') + '</div>'
            + (opts.meta ? '<div class="smart-feed-meta">' + Ui.escapeHtml(opts.meta) + '</div>' : '')
            + '</div></a>';
    }

    function feedEmpty(text) {
        return '<div class="smart-feed-empty">' + Ui.escapeHtml(text) + '</div>';
    }

    function sessionMeta(ev) {
        var campus = String((ev && ev.campus) || '').trim();
        var place = String((ev && ev.place) || '').trim();
        var placeLine = campus && place && place.indexOf(campus) !== 0
            ? (campus + '·' + place)
            : (campus || place);
        var teacher = String((ev && ev.teacherName) || '').trim();
        var teacherNo = String((ev && ev.teacherNo) || '').trim();
        if (teacher && teacherNo) {
            teacher = teacher + '（' + teacherNo + '）';
        } else {
            teacher = teacher || teacherNo;
        }
        var period = '';
        if (ev && ev.startPeriod != null) {
            var start = Number(ev.startPeriod);
            var end = ev.endPeriod != null ? Number(ev.endPeriod) : start;
            if (isFinite(start) && start > 0) {
                period = (!isFinite(end) || end <= 0 || end === start)
                    ? ('第' + start + '节')
                    : ('第' + start + '–' + end + '节');
            }
        }
        return [
            Ui.formatDay(ev.date),
            ev.time || ((ev.startTime || '') + (ev.endTime ? ('–' + ev.endTime) : '')),
            period,
            ev.className,
            teacher,
            placeLine
        ].filter(Boolean).join(' · ');
    }

    function teacherCourseFeed(courseEvents, pendingCount) {
        var html = sectionTitle(
            Ui.t('smart.section.weekSchedule', '本周课表'),
            '#/schedule',
            Ui.t('smart.more', '详情 ›')
        );
        var rows = [];
        if (pendingCount > 0) {
            rows.push(feedItem({
                kind: 'pending',
                kindLabel: Ui.t('smart.feed.pending', '待批'),
                title: Ui.t('smart.feed.pendingTitle', '{n} 份作业待批阅', { n: pendingCount }),
                meta: Ui.t('smart.feed.pendingHint', '点此进入移动端批阅'),
                href: courseHref('/pending?tab=homework')
            }));
        }
        var focus = pickNextSession(courseEvents);
        if (focus && focus.event) {
            var label = focus.mode === 'live'
                ? Ui.t('smart.focus.live', '上课中')
                : (focus.mode === 'next'
                    ? Ui.t('smart.focus.next', '下一节')
                    : Ui.t('smart.feed.session', '课次'));
            rows.push(feedItem({
                kind: 'cal',
                kindLabel: label,
                title: focus.event.title || focus.event.course || Ui.t('smart.focus.session', '课次'),
                meta: sessionMeta(focus.event),
                href: '#/schedule'
            }));
        }
        courseEvents.slice(0, 4).forEach(function (ev) {
            if (focus && focus.event && ev === focus.event) {
                return;
            }
            rows.push(feedItem({
                kind: 'cal',
                kindLabel: Ui.t('smart.feed.session', '课次'),
                title: ev.title || ev.course || Ui.t('smart.focus.session', '课次'),
                meta: sessionMeta(ev),
                href: '#/schedule'
            }));
        });
        if (!rows.length) {
            html += feedEmpty(Ui.t('smart.empty.weekSchedule', '本周暂无排课'));
        } else {
            html += '<div class="smart-feed-list">' + rows.slice(0, 5).join('') + '</div>';
        }
        return html;
    }

    function studentCourseFeed(courseEvents, files, notices) {
        var html = sectionTitle(
            Ui.t('smart.section.courseFeed', '本课动态'),
            courseHref('/files'),
            Ui.t('smart.more', '详情 ›')
        );
        var rows = [];
        var focus = pickNextSession(courseEvents);
        if (focus && focus.event) {
            var label = focus.mode === 'live'
                ? Ui.t('smart.focus.live', '上课中')
                : (focus.mode === 'next'
                    ? Ui.t('smart.focus.next', '下一节')
                    : Ui.t('smart.feed.session', '课次'));
            rows.push(feedItem({
                kind: 'cal',
                kindLabel: label,
                title: focus.event.title || focus.event.course || Ui.t('smart.focus.session', '课次'),
                meta: sessionMeta(focus.event),
                href: '#/schedule'
            }));
        }
        (files || []).slice(0, 3).forEach(function (f) {
            rows.push(feedItem({
                kind: 'file',
                kindLabel: Ui.t('smart.feed.file', '资料'),
                title: f.fileName || Ui.t('smart.feed.fileFallback', '学习资料'),
                meta: f.createTime
                    ? String(f.createTime).replace('T', ' ').slice(0, 16)
                    : '',
                href: courseHref('/files')
            }));
        });
        (notices || []).slice(0, 3).forEach(function (n) {
            rows.push(feedItem({
                kind: 'notice',
                kindLabel: Ui.t('smart.feed.notice', '通知'),
                title: n.title || Ui.t('smart.feed.noticeFallback', '课程通知'),
                meta: [n.createTime ? String(n.createTime).replace('T', ' ').slice(0, 16) : '', n.className]
                    .filter(Boolean).join(' · '),
                href: '#/messages?filter=notices'
            }));
        });
        if (!rows.length) {
            html += feedEmpty(Ui.t('smart.empty.courseFeed', '暂无新资料或通知'));
        } else {
            html += '<div class="smart-feed-list">' + rows.slice(0, 5).join('') + '</div>';
        }
        return html;
    }

    function bindCourseBar(root, courses) {
        if (!Ctx) {
            return;
        }
        root.querySelectorAll('[data-smart-ctx="pick"]').forEach(function (el) {
            el.addEventListener('click', function (e) {
                e.preventDefault();
                e.stopPropagation();
                Ctx.openPicker({
                    list: courses,
                    title: Ui.t('smart.ctx.pickTitle', '选择课程'),
                    onPick: function () {
                        if (window.SmartShell && window.SmartShell.remount) {
                            window.SmartShell.remount();
                        }
                    }
                });
            });
        });
    }

    function gatePick(root, courses) {
        root.innerHTML = ''
            + Ctx.barHtml(null)
            + '<p class="smart-topics-lead">'
            + Ui.t('smart.ctx.gateLead', '先选择一门课程，再使用本课菜单与动态。')
            + '</p>';
        bindCourseBar(root, courses);
        Ctx.openPicker({
            list: courses,
            title: Ui.t('smart.ctx.pickTitle', '选择课程'),
            onPick: function () {
                if (window.SmartShell && window.SmartShell.remount) {
                    window.SmartShell.remount();
                }
            }
        });
    }

    function renderStudent(root, ctx) {
        root.innerHTML = '<div class="smart-loading">' + Ui.t('smart.load', '加载中…') + '</div>';
        Promise.all([
            Http.todos({}),
            Http.courses({}).catch(function () { return { courses: [] }; })
        ]).then(function (pack) {
            var todos = pack[0] || [];
            var courses = (pack[1] && pack[1].courses) || [];
            var synced = Ctx ? Ctx.syncWithList(courses) : { course: null, needPick: !courses.length, list: courses };
            var course = synced.course;

            if (!courses.length) {
                root.innerHTML = Ui.empty(
                    Ui.t('smart.empty.coursesS', '暂无在读课程'),
                    Ui.t('smart.empty.coursesSHint', '请联系教师入班后再来')
                );
                return;
            }
            if (synced.needPick && !course) {
                gatePick(root, courses);
                return;
            }

            var cid = course.courseId;
            var range = weekRange();
            return Promise.all([
                Http.calendar({ courseId: cid, from: range.from, to: range.to }).catch(function () { return []; }),
                Http.courseFiles(cid).catch(function () { return []; }),
                Http.messageNotices(20).catch(function () { return []; }),
                Http.studentCourse(cid).catch(function () { return { homeworks: [], exams: [] }; })
            ]).then(function (extra) {
                var events = filterCourseEvents(extra[0] || [], cid);
                var files = extra[1] || [];
                var notices = (extra[2] || []).filter(function (n) {
                    return n && String(n.courseId) === String(cid);
                });
                var work = extra[3] || {};
                var Work = window.SmartStudentWork;
                var menuBadges = {};
                var srcBadges = ctx.badges || {};
                Object.keys(srcBadges).forEach(function (key) { menuBadges[key] = srcBadges[key]; });
                menuBadges.homework = Work ? Work.countOpen('homework', work.homeworks || []) : 0;
                menuBadges.exam = Work ? Work.countOpen('exam', work.exams || []) : 0;
                var html = '';
                html += Ctx.barHtml(course, { infoHref: courseHref('') });
                html += courseBlock(
                    course,
                    courseMenu('STUDENT', menuBadges),
                    studentCourseFeed(events, files, notices)
                );
                var crossBody = '';
                if (!todos.length) {
                    crossBody = Ui.empty(
                        Ui.t('smart.empty.todos', '暂无待办'),
                        Ui.t('smart.empty.todosHint', '各门课的作业与考试会出现在这里')
                    );
                } else {
                    todos.slice(0, 6).forEach(function (item) {
                        crossBody += todoCardRich(item);
                    });
                }
                html += crossBlock(
                    Ui.t('smart.block.allTodos', '全部待办')
                        + (todos.length ? (' (' + todos.length + ')') : ''),
                    '#/todos',
                    crossBody
                );
                root.innerHTML = html;
                Ui.loadCovers(root);
                bindCourseBar(root, courses);
            });
        }).catch(function (err) {
            root.innerHTML = Ui.emptyError(err);
        });
    }

    function renderTeacher(root, ctx) {
        root.innerHTML = '<div class="smart-loading">' + Ui.t('smart.load', '加载中…') + '</div>';
        Promise.all([
            Http.courses({}),
            Http.insightsWarns(6).catch(function () { return []; })
        ]).then(function (pack) {
            var courses = (pack[0] && pack[0].courses) || [];
            var warns = pack[1] || [];
            var synced = Ctx ? Ctx.syncWithList(courses) : { course: null, needPick: !courses.length, list: courses };
            var course = synced.course;

            if (!courses.length) {
                root.innerHTML = Ui.empty(
                    Ui.t('smart.empty.coursesT', '暂无授课课程'),
                    Ui.t('smart.empty.coursesTHint', '请到 PC 智课空间建课或加入团队')
                );
                return;
            }
            if (synced.needPick && !course) {
                gatePick(root, courses);
                return;
            }

            var cid = course.courseId;
            var range = weekRange();
            return Promise.all([
                Http.calendar({ courseId: cid, from: range.from, to: range.to }).catch(function () { return []; }),
                Http.teacherCourse(cid).catch(function () { return {}; }),
                Http.teacherPending(cid).catch(function () { return {}; })
            ]).then(function (extra) {
                var events = filterCourseEvents(extra[0] || [], cid);
                var detail = extra[1] || {};
                var pendingPack = extra[2] || {};
                var pending = pendingPack.pendingHomework != null
                    ? pendingPack.pendingHomework
                    : (detail.pendingCount || 0);
                var pendingExam = pendingPack.pendingExam || 0;
                var badges = Object.assign({}, ctx.badges || {}, {
                    pending: pending,
                    pendingExam: pendingExam
                });

                var html = '';
                html += Ctx.barHtml(course, { infoHref: courseHref('') });
                html += courseBlock(
                    course,
                    courseMenu('TEACHER', badges),
                    teacherCourseFeed(events, pending)
                );

                var crossBody = '';
                if (!warns.length) {
                    crossBody = Ui.empty(
                        Ui.t('smart.empty.warns', '暂无预警'),
                        Ui.t('smart.empty.warnsHint', '各门课的学情异常会出现在这里')
                    );
                } else {
                    warns.slice(0, 6).forEach(function (w) {
                        var meta = [w.courseName, w.className, w.meta].filter(Boolean).join(' · ');
                        crossBody += '<a class="smart-task" href="'
                            + Ui.escapeHtml(w.courseId ? ('/hoshealth/smart/course/' + w.courseId) : '#/insights')
                            + '"><div class="smart-task-top"><span class="smart-task-tag">'
                            + Ui.escapeHtml(w.kind || Ui.t('smart.kind.alert', '关注')) + '</span>'
                            + '<span class="smart-task-urge is-warn">'
                            + Ui.t('smart.urge.need', '需处理') + '</span></div>'
                            + '<div class="smart-task-title">'
                            + Ui.escapeHtml(w.title || Ui.t('smart.kind.alert', '关注')) + '</div>'
                            + '<div class="smart-task-meta">' + Ui.escapeHtml(meta) + '</div></a>';
                    });
                }
                html += crossBlock(
                    Ui.t('smart.block.allAlerts', '需关注')
                        + (warns.length ? (' (' + warns.length + ')') : ''),
                    '#/insights',
                    crossBody
                );
                root.innerHTML = html;
                Ui.loadCovers(root);
                bindCourseBar(root, courses);
            });
        }).catch(function (err) {
            root.innerHTML = Ui.emptyError(err);
        });
    }

    window.SmartRegistry.register({
        id: 'home',
        title: '概览',
        tab: false,
        order: 10,
        roles: ['STUDENT', 'TEACHER'],
        icon: 'home',
        mount: function (root, ctx) {
            if (ctx.role === 'TEACHER') {
                renderTeacher(root, ctx);
            } else {
                renderStudent(root, ctx);
            }
        }
    });
})(window);
