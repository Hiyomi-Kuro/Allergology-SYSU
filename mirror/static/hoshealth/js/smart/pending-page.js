/**
 * 教师待批中心：作业 / 试卷列表与名单。
 */
(function (window) {
    var Ui = window.SmartUi;
    var Http = window.SmartHttp;
    var Ctx = window.SmartCourseContext;
    var state = {
        tab: 'homework',
        view: 'hub',
        courseId: '',
        pending: null,
        roster: null,
        filter: 'pending'
    };

    function root() {
        return document.getElementById('smartPendingRoot');
    }

    function courseId() {
        return root().getAttribute('data-course-id');
    }

    function queryTab() {
        var m = (location.search || '').match(/[?&]tab=([^&]+)/);
        var t = m ? decodeURIComponent(m[1]) : '';
        return t === 'exam' ? 'exam' : 'homework';
    }

    function boot() {
        if (!window.HosAuth || !window.HosAuth.resolveHosToken()) {
            if (Ui && typeof Ui.goMyLogin === 'function') {
                Ui.goMyLogin(location.pathname + location.search);
            } else {
                location.replace('/hoshealth/my?return=' + encodeURIComponent(location.pathname + location.search));
            }
            return;
        }
        state.courseId = courseId();
        state.tab = queryTab();
        if (Ctx && state.courseId) {
            Ctx.set({ courseId: state.courseId });
        }
        loadHub();
    }

    function loadHub() {
        state.view = 'hub';
        state.roster = null;
        var body = document.getElementById('smartPendingBody');
        body.innerHTML = '<div class="smart-loading">加载待批…</div>';
        Http.teacherPending(state.courseId).then(function (data) {
            state.pending = data || {};
            paint();
        }).catch(function (err) {
            body.innerHTML = Ui.emptyError(err);
        });
    }

    function openHwRoster(homeworkId) {
        state.view = 'hwRoster';
        state.filter = 'pending';
        var body = document.getElementById('smartPendingBody');
        body.innerHTML = '<div class="smart-loading">加载名单…</div>';
        Http.teacherHomeworkRoster(homeworkId).then(function (data) {
            state.roster = data || {};
            paint();
        }).catch(function (err) {
            body.innerHTML = Ui.emptyError(err)
                + '<button type="button" class="smart-btn is-ghost" id="pendingBackHub">返回</button>';
            document.getElementById('pendingBackHub').onclick = loadHub;
        });
    }

    function openExRoster(examId) {
        state.view = 'exRoster';
        state.filter = 'pending';
        var body = document.getElementById('smartPendingBody');
        body.innerHTML = '<div class="smart-loading">加载名单…</div>';
        Http.teacherExamRoster(examId).then(function (data) {
            state.roster = data || {};
            paint();
        }).catch(function (err) {
            body.innerHTML = Ui.emptyError(err)
                + '<button type="button" class="smart-btn is-ghost" id="pendingBackHub">返回</button>';
            document.getElementById('pendingBackHub').onclick = loadHub;
        });
    }

    function paint() {
        if (state.view === 'hwRoster') {
            paintHwRoster();
            return;
        }
        if (state.view === 'exRoster') {
            paintExRoster();
            return;
        }
        paintHub();
    }

    function paintHub() {
        var body = document.getElementById('smartPendingBody');
        var hw = (state.pending && state.pending.homeworks) || [];
        var ex = (state.pending && state.pending.exams) || [];
        var hwN = (state.pending && state.pending.pendingHomework) || 0;
        var exN = (state.pending && state.pending.pendingExam) || 0;
        var html = ''
            + '<div class="smart-seg" role="tablist">'
            + '<button type="button" data-tab="homework" class="' + (state.tab === 'homework' ? 'is-on' : '') + '">作业'
            + (hwN ? (' ' + hwN) : '') + '</button>'
            + '<button type="button" data-tab="exam" class="' + (state.tab === 'exam' ? 'is-on' : '') + '">试卷'
            + (exN ? (' ' + exN) : '') + '</button>'
            + '</div>';

        var list = state.tab === 'exam' ? ex : hw;
        if (!list.length) {
            html += Ui.empty(
                state.tab === 'exam' ? '暂无待批试卷' : '暂无待批作业',
                '学生交卷后会出现在这里'
            );
        } else {
            html += '<div class="sg-list">';
            list.forEach(function (item) {
                if (state.tab === 'exam') {
                    html += '<button type="button" class="sg-card" data-exam-id="'
                        + Ui.escapeHtml(String(item.examId)) + '">'
                        + '<div class="sg-card-top">'
                        + '<span class="sg-chip is-exam">试卷</span>'
                        + '<i class="sg-badge">' + (item.pendingCount || 0) + '</i>'
                        + '</div>'
                        + '<div class="sg-card-title">' + Ui.escapeHtml(item.examName || '考试') + '</div>'
                        + '<div class="sg-card-meta">已交 '
                        + (item.submittedCount || 0) + ' · 已批 ' + (item.gradedCount || 0)
                        + (item.fullScore != null ? (' · 满分 ' + item.fullScore) : '')
                        + '</div></button>';
                } else {
                    html += '<button type="button" class="sg-card" data-homework-id="'
                        + Ui.escapeHtml(String(item.homeworkId)) + '">'
                        + '<div class="sg-card-top">'
                        + '<span class="sg-chip">作业</span>'
                        + '<i class="sg-badge">' + (item.pendingCount || 0) + '</i>'
                        + '</div>'
                        + '<div class="sg-card-title">' + Ui.escapeHtml(item.homeworkName || '作业') + '</div>'
                        + '<div class="sg-card-meta">'
                        + (item.fullScore != null ? ('满分 ' + item.fullScore + ' · ') : '')
                        + '待批 ' + (item.pendingCount || 0) + ' 份'
                        + '</div></button>';
                }
            });
            html += '</div>';
        }
        body.innerHTML = html;
        body.querySelectorAll('[data-tab]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                state.tab = btn.getAttribute('data-tab') || 'homework';
                paintHub();
            });
        });
        body.querySelectorAll('[data-homework-id]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                openHwRoster(btn.getAttribute('data-homework-id'));
            });
        });
        body.querySelectorAll('[data-exam-id]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                openExRoster(btn.getAttribute('data-exam-id'));
            });
        });
    }

    function isHwPending(row) {
        return row && row.result !== 'UNSUBMITTED' && !row.graded
            && (row.gradingStatus === 'PENDING' || row.result === 'SUBMITTED' || row.result === 'REDO');
    }

    function isExPending(row) {
        if (!row) return false;
        var st = row.status;
        var submitted = st === 'SUBMITTED' || st === 'AUTO_SUBMITTED';
        return submitted && row.gradingStatus === 'PENDING';
    }

    function paintHwRoster() {
        var body = document.getElementById('smartPendingBody');
        var hw = (state.roster && state.roster.homework) || {};
        var rows = (state.roster && state.roster.rows) || [];
        var pending = rows.filter(isHwPending);
        var shown = state.filter === 'pending' ? pending : rows.filter(function (r) {
            return r && r.result !== 'UNSUBMITTED';
        });
        var html = ''
            + '<button type="button" class="sg-back" id="pendingBackHub">‹ 待批列表</button>'
            + '<h2 class="sg-section-title">' + Ui.escapeHtml(hw.homeworkName || '作业') + '</h2>'
            + '<div class="smart-seg is-compact">'
            + '<button type="button" data-filter="pending" class="' + (state.filter === 'pending' ? 'is-on' : '') + '">未批 '
            + pending.length + '</button>'
            + '<button type="button" data-filter="all" class="' + (state.filter === 'all' ? 'is-on' : '') + '">已交 '
            + rows.filter(function (r) { return r && r.result !== 'UNSUBMITTED'; }).length + '</button>'
            + '</div>';
        if (!shown.length) {
            html += Ui.empty(state.filter === 'pending' ? '没有待批提交' : '暂无提交', '');
        } else {
            html += '<div class="sg-list">';
            shown.forEach(function (row) {
                html += '<a class="sg-card is-link" href="/hoshealth/smart/homework/'
                    + encodeURIComponent(hw.homeworkId) + '/grade/' + encodeURIComponent(row.id)
                    + '?courseId=' + encodeURIComponent(state.courseId) + '">'
                    + '<div class="sg-card-title">' + Ui.escapeHtml(row.userName || '学生') + '</div>'
                    + '<div class="sg-card-meta">'
                    + Ui.escapeHtml([row.studentNo, row.className, row.submitTime].filter(Boolean).join(' · '))
                    + '</div>'
                    + '<div class="sg-card-foot">'
                    + '<span class="sg-status ' + (isHwPending(row) ? 'is-warn' : 'is-ok') + '">'
                    + (isHwPending(row) ? '待批' : '已批') + '</span>'
                    + (row.score != null ? '<span>得分 ' + row.score + '</span>' : '')
                    + '</div></a>';
            });
            html += '</div>';
        }
        body.innerHTML = html;
        document.getElementById('pendingBackHub').onclick = loadHub;
        body.querySelectorAll('[data-filter]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                state.filter = btn.getAttribute('data-filter') || 'pending';
                paintHwRoster();
            });
        });
    }

    function paintExRoster() {
        var body = document.getElementById('smartPendingBody');
        var exam = (state.roster && state.roster.exam) || {};
        var rows = (state.roster && state.roster.rows) || [];
        var pending = rows.filter(isExPending);
        var shown = state.filter === 'pending' ? pending : rows.filter(function (r) {
            return r && (r.status === 'SUBMITTED' || r.status === 'AUTO_SUBMITTED');
        });
        var html = ''
            + '<button type="button" class="sg-back" id="pendingBackHub">‹ 待批列表</button>'
            + '<h2 class="sg-section-title">' + Ui.escapeHtml(exam.examName || '考试') + '</h2>'
            + '<div class="smart-seg is-compact">'
            + '<button type="button" data-filter="pending" class="' + (state.filter === 'pending' ? 'is-on' : '') + '">未批 '
            + pending.length + '</button>'
            + '<button type="button" data-filter="all" class="' + (state.filter === 'all' ? 'is-on' : '') + '">已交 '
            + rows.filter(function (r) {
                return r && (r.status === 'SUBMITTED' || r.status === 'AUTO_SUBMITTED');
            }).length + '</button>'
            + '</div>';
        if (!shown.length) {
            html += Ui.empty(state.filter === 'pending' ? '没有待批答卷' : '暂无交卷', '');
        } else {
            html += '<div class="sg-list">';
            shown.forEach(function (row) {
                html += '<a class="sg-card is-link" href="/hoshealth/smart/exam/attempts/'
                    + encodeURIComponent(row.attemptId) + '/grade?courseId='
                    + encodeURIComponent(state.courseId) + '">'
                    + '<div class="sg-card-title">' + Ui.escapeHtml(row.userName || '考生') + '</div>'
                    + '<div class="sg-card-meta">'
                    + Ui.escapeHtml([row.studentNo, row.submitTime].filter(Boolean).join(' · '))
                    + '</div>'
                    + '<div class="sg-card-foot">'
                    + '<span class="sg-status ' + (isExPending(row) ? 'is-warn' : 'is-ok') + '">'
                    + (isExPending(row) ? '待批' : '已批') + '</span>'
                    + (row.score != null ? '<span>得分 ' + row.score + '</span>' : '')
                    + '</div></a>';
            });
            html += '</div>';
        }
        body.innerHTML = html;
        document.getElementById('pendingBackHub').onclick = loadHub;
        body.querySelectorAll('[data-filter]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                state.filter = btn.getAttribute('data-filter') || 'pending';
                paintExRoster();
            });
        });
    }

    document.addEventListener('DOMContentLoaded', boot);
})(window);
