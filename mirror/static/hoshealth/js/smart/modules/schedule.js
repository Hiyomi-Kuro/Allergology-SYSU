/**
 * 课表：默认月历；优先当前课程，可切「全部」。
 */
(function (window) {
    var Ui = window.SmartUi;
    var Http = window.SmartHttp;
    var Ctx = window.SmartCourseContext;

    var cursor = new Date();
    cursor = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    var selected = Ui.ymd(new Date());
    /** course | all */
    var scope = 'course';
    /** all | mine — 教师可选只看自己授课；不改变管理权限 */
    var teachScope = 'all';
    var myTeacherNo = '';

    function mount(root) {
        if (Ctx && Ctx.id && Ctx.id()) {
            scope = 'course';
        } else {
            scope = 'all';
        }
        teachScope = 'all';
        myTeacherNo = '';
        if (window.SmartShell && typeof window.SmartShell.teacherNo === 'function') {
            myTeacherNo = String(window.SmartShell.teacherNo() || '').trim();
        }
        paint(root);
    }

    function periodText(ev) {
        var start = ev && ev.startPeriod != null ? Number(ev.startPeriod) : NaN;
        var end = ev && ev.endPeriod != null ? Number(ev.endPeriod) : NaN;
        if (!isFinite(start) || start < 1) {
            return '';
        }
        if (!isFinite(end) || end < 1 || end === start) {
            return '第' + start + '节';
        }
        return '第' + start + '–' + end + '节';
    }

    function placeText(ev) {
        var campus = String((ev && ev.campus) || '').trim();
        var place = String((ev && ev.place) || '').trim();
        if (!campus) {
            return place;
        }
        if (!place) {
            return campus;
        }
        if (place.indexOf(campus) === 0) {
            return place;
        }
        return campus + '·' + place;
    }

    function teacherText(ev) {
        var name = String((ev && ev.teacherName) || '').trim();
        var no = String((ev && ev.teacherNo) || '').trim();
        if (!name && !no) {
            return '';
        }
        if (!no) {
            return name;
        }
        if (!name) {
            return no;
        }
        return name + '（' + no + '）';
    }

    function topicText(ev) {
        var raw = String((ev && ev.topic) || '').trim();
        if (!raw) {
            return '';
        }
        var breakAt = raw.search(/[\n\r]/);
        return (breakAt < 0 ? raw : raw.slice(0, breakAt)).trim();
    }

    function isMineEv(ev) {
        if (!myTeacherNo || !ev) {
            return false;
        }
        var kind = ev.kind || '';
        if (kind === '作业' || kind === 'HOMEWORK') {
            return false;
        }
        return String(ev.teacherNo || '').trim() === myTeacherNo;
    }

    function filterEvents(events) {
        events = events || [];
        if (teachScope !== 'mine' || !myTeacherNo) {
            return events;
        }
        return events.filter(function (ev) {
            if ((ev.kind || '') === '作业' || (ev.kind || '') === 'HOMEWORK') {
                return true;
            }
            return isMineEv(ev);
        });
    }

    function dayHasMine(list) {
        if (!myTeacherNo || !list || !list.length) {
            return false;
        }
        for (var i = 0; i < list.length; i += 1) {
            if (isMineEv(list[i])) {
                return true;
            }
        }
        return false;
    }

    function activeCourseId() {
        if (scope !== 'course' || !Ctx || !Ctx.id) {
            return undefined;
        }
        return Ctx.id() || undefined;
    }

    function monthLabel(d) {
        return Ui.t('smart.cal.month', '{y}年{m}月', {
            y: d.getFullYear(),
            m: d.getMonth() + 1
        });
    }

    function shiftMonth(n) {
        cursor = new Date(cursor.getFullYear(), cursor.getMonth() + n, 1);
    }

    function gridRange() {
        var first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
        var last = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0);
        var start = Ui.startOfWeek(first);
        var end = Ui.addDays(Ui.startOfWeek(last), 6);
        return { first: first, last: last, start: start, end: end };
    }

    function paint(root) {
        var range = gridRange();
        var today = Ui.ymd(new Date());
        if (selected.slice(0, 7) !== Ui.ymd(cursor).slice(0, 7)) {
            selected = (today.slice(0, 7) === Ui.ymd(cursor).slice(0, 7))
                ? today
                : Ui.ymd(range.first);
        }

        var cur = Ctx && Ctx.get ? Ctx.get() : null;
        var scopeHtml = '';
        if (cur) {
            scopeHtml = '<div class="smart-seg smart-cal-scope" role="tablist">'
                + '<button type="button" data-scope="course" class="' + (scope === 'course' ? 'is-on' : '') + '">'
                + Ui.escapeHtml(Ui.t('smart.cal.thisCourse', '本课')) + '</button>'
                + '<button type="button" data-scope="all" class="' + (scope === 'all' ? 'is-on' : '') + '">'
                + Ui.escapeHtml(Ui.t('smart.cal.allCourses', '全部')) + '</button>'
                + '</div>'
                + (scope === 'course'
                    ? '<p class="smart-cal-scope-hint">' + Ui.escapeHtml(cur.courseName || '') + '</p>'
                    : '');
        }
        if (myTeacherNo) {
            scopeHtml += '<div class="smart-seg smart-cal-scope" role="tablist" style="margin-top:8px">'
                + '<button type="button" data-teach="all" class="' + (teachScope === 'all' ? 'is-on' : '') + '">'
                + Ui.escapeHtml(Ui.t('smart.cal.allSessions', '全部课次')) + '</button>'
                + '<button type="button" data-teach="mine" class="' + (teachScope === 'mine' ? 'is-on' : '') + '">'
                + Ui.escapeHtml(Ui.t('smart.cal.mySessions', '仅我的授课')) + '</button>'
                + '</div>';
        }

        root.innerHTML = ''
            + '<div class="smart-cal">'
            + scopeHtml
            + '<div class="smart-cal-bar">'
            + '<button type="button" data-shift="-1" aria-label="'
            + Ui.escapeHtml(Ui.t('smart.cal.prev', '上一月')) + '">‹</button>'
            + '<div class="smart-cal-label">' + Ui.escapeHtml(monthLabel(cursor)) + '</div>'
            + '<button type="button" data-shift="1" aria-label="'
            + Ui.escapeHtml(Ui.t('smart.cal.next', '下一月')) + '">›</button>'
            + '</div>'
            + '<div class="smart-cal-weekdays">'
            + '<span>' + Ui.t('smart.cal.wd1', '一') + '</span>'
            + '<span>' + Ui.t('smart.cal.wd2', '二') + '</span>'
            + '<span>' + Ui.t('smart.cal.wd3', '三') + '</span>'
            + '<span>' + Ui.t('smart.cal.wd4', '四') + '</span>'
            + '<span>' + Ui.t('smart.cal.wd5', '五') + '</span>'
            + '<span>' + Ui.t('smart.cal.wd6', '六') + '</span>'
            + '<span>' + Ui.t('smart.cal.wd7', '日') + '</span></div>'
            + '<div class="smart-cal-grid" id="smartCalGrid"><div class="smart-loading">'
            + Ui.t('smart.cal.load', '加载…') + '</div></div>'
            + '<div class="smart-cal-dayhead" id="smartCalDayHead"></div>'
            + '<div id="smartCalDayBody" class="smart-cal-daybody is-loading">'
            + Ui.t('smart.cal.loadDay', '加载课次…') + '</div>'
            + '</div>';

        root.querySelector('.smart-cal-bar').addEventListener('click', function (e) {
            var btn = e.target.closest('button[data-shift]');
            if (!btn) {
                return;
            }
            shiftMonth(Number(btn.getAttribute('data-shift')));
            paint(root);
        });
        root.querySelectorAll('.smart-cal-scope').forEach(function (scopeBar) {
            scopeBar.addEventListener('click', function (e) {
                var scopeBtn = e.target.closest('button[data-scope]');
                if (scopeBtn) {
                    scope = scopeBtn.getAttribute('data-scope') || 'all';
                    paint(root);
                    return;
                }
                var teachBtn = e.target.closest('button[data-teach]');
                if (teachBtn) {
                    teachScope = teachBtn.getAttribute('data-teach') || 'all';
                    paint(root);
                }
            });
        });

        var query = { from: Ui.ymd(range.start), to: Ui.ymd(range.end) };
        var cid = activeCourseId();
        if (cid) {
            query.courseId = cid;
        }
        Http.calendar(query).then(function (events) {
            events = filterEvents(events || []);
            var byDay = {};
            events.forEach(function (ev) {
                var day = (ev.date || '').slice(0, 10);
                if (!day) {
                    return;
                }
                if (!byDay[day]) {
                    byDay[day] = [];
                }
                byDay[day].push(ev);
            });
            renderGrid(root, range, byDay, today);
            renderDayList(root, byDay);
        }).catch(function (err) {
            var grid = root.querySelector('#smartCalGrid');
            var body = root.querySelector('#smartCalDayBody');
            if (grid) {
                grid.innerHTML = Ui.emptyError(err);
            }
            if (body) {
                body.className = 'smart-cal-daybody';
                body.innerHTML = '';
            }
        });
    }

    function renderGrid(root, range, byDay, today) {
        var grid = root.querySelector('#smartCalGrid');
        var month = cursor.getMonth();
        var html = '';
        var d = new Date(range.start.getFullYear(), range.start.getMonth(), range.start.getDate());
        while (d <= range.end) {
            var key = Ui.ymd(d);
            var inMonth = d.getMonth() === month;
            var dayList = byDay[key] || [];
            var count = dayList.length;
            var mineDay = dayHasMine(dayList);
            var cls = 'smart-cal-cell';
            if (!inMonth) {
                cls += ' is-out';
            }
            if (key === today) {
                cls += ' is-today';
            }
            if (key === selected) {
                cls += ' is-on';
            }
            if (count) {
                cls += ' has-ev';
            }
            if (mineDay) {
                cls += ' has-mine';
            }
            html += '<button type="button" class="' + cls + '" data-day="' + key + '">'
                + '<em>' + d.getDate() + '</em>'
                + (count ? ('<i' + (mineDay ? ' class="is-mine"' : '') + '></i>') : '')
                + '</button>';
            d = Ui.addDays(d, 1);
        }
        grid.innerHTML = html;
        grid.querySelectorAll('[data-day]').forEach(function (cell) {
            cell.addEventListener('click', function () {
                selected = cell.getAttribute('data-day');
                grid.querySelectorAll('.smart-cal-cell').forEach(function (c) {
                    c.classList.toggle('is-on', c.getAttribute('data-day') === selected);
                });
                renderDayList(root, byDay);
            });
        });
    }

    function sessionTime(ev) {
        if (ev.time) {
            return String(ev.time);
        }
        var start = String(ev.startTime || '').slice(0, 5);
        var end = String(ev.endTime || '').slice(0, 5);
        if (start && end) {
            return start + '–' + end;
        }
        return start || end || '';
    }

    function renderDayList(root, byDay) {
        var head = root.querySelector('#smartCalDayHead');
        var body = root.querySelector('#smartCalDayBody');
        var list = byDay[selected] || [];
        body.className = 'smart-cal-daybody';
        head.innerHTML = '<div class="smart-cal-daytitle">'
            + '<span class="smart-cal-daytitle-date">' + Ui.escapeHtml(Ui.formatDay(selected)) + '</span>'
            + (list.length
                ? ('<span class="smart-cal-daytitle-count">'
                    + Ui.escapeHtml(Ui.t('smart.cal.items', '{n} 项', { n: list.length }))
                    + '</span>')
                : '')
            + '</div>';
        if (!list.length) {
            body.innerHTML = '<div class="smart-cal-dayempty">'
                + '<strong>' + Ui.escapeHtml(Ui.t('smart.empty.day', '当日暂无安排')) + '</strong>'
                + '<span>' + Ui.escapeHtml(Ui.t('smart.empty.dayHint', '点日历上的圆点日期可查看课次')) + '</span>'
                + '</div>';
            return;
        }
        var html = '<div class="smart-cal-sessions">';
        list.forEach(function (ev) {
            var time = sessionTime(ev);
            var topic = topicText(ev);
            var title = topic || ev.title || ev.course || Ui.t('smart.focus.session', '课次');
            var period = periodText(ev);
            var teacher = teacherText(ev);
            var place = placeText(ev);
            var weekBit = ev.weekNo ? ('第' + ev.weekNo + '周') : '';
            var line = [ev.course && topic ? ev.course : '', ev.className, weekBit, period]
                .filter(Boolean).join(' · ');
            var href = ev.courseId ? ('/hoshealth/smart/course/' + ev.courseId) : '#';
            var kind = ev.kind || '';
            var isHw = kind === 'HOMEWORK' || kind === '作业';
            var mine = isMineEv(ev);
            var chip = isHw
                ? Ui.t('smart.kind.hw', '作业')
                : (mine ? Ui.t('smart.cal.myClass', '我的课') : (kind || Ui.t('smart.kind.class', '上课')));
            html += '<a class="smart-cal-session'
                + (isHw ? ' is-hw' : '')
                + (mine ? ' is-mine' : '')
                + '" href="' + Ui.escapeHtml(href) + '">'
                + '<div class="smart-cal-session-rail" aria-hidden="true"></div>'
                + '<div class="smart-cal-session-main">'
                + (time ? '<div class="smart-cal-session-time">' + Ui.escapeHtml(time) + '</div>' : '')
                + '<div class="smart-cal-session-top">'
                + '<div class="smart-cal-session-title">' + Ui.escapeHtml(title) + '</div>'
                + '<span class="smart-chip'
                + (isHw ? ' is-warn' : '')
                + (mine ? ' is-mine' : '')
                + '">' + Ui.escapeHtml(chip) + '</span></div>'
                + (line ? '<div class="smart-cal-session-meta">' + Ui.escapeHtml(line) + '</div>' : '')
                + (teacher ? '<div class="smart-cal-session-meta">' + Ui.escapeHtml(teacher) + '</div>' : '')
                + (place ? '<div class="smart-cal-session-place">'
                    + Ui.escapeHtml(place) + '</div>' : '')
                + '</div></a>';
        });
        html += '</div>';
        body.innerHTML = html;
    }

    window.SmartRegistry.register({
        id: 'schedule',
        title: '课表',
        tab: false,
        order: 40,
        roles: ['STUDENT', 'TEACHER'],
        icon: 'schedule',
        mount: mount
    });
})(window);
