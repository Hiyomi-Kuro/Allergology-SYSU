/**
 * 学生作业/考试列表：状态归类、chip、直达结果链接。
 * 供壳模块与首页角标复用，避免魔法字符串散落。
 */
(function (window) {
    var Ui = window.SmartUi;

    var FILTER = {
        OPEN: 'open',
        DONE: 'done',
        ALL: 'all'
    };

    var EXAM_STATUS = {
        NOT_ENTERED: 'NOT_ENTERED',
        IN_PROGRESS: 'IN_PROGRESS',
        SUBMITTED: 'SUBMITTED',
        AUTO_SUBMITTED: 'AUTO_SUBMITTED'
    };

    var HW_RESULT = {
        REDO: 'REDO',
        SUBMITTED: 'SUBMITTED',
        PASS: 'PASS',
        UNSUBMITTED: 'UNSUBMITTED'
    };

    function published(flag) {
        return flag === true || flag === 'Y' || flag === '1' || flag === 1;
    }

    function formatScore(score, full) {
        if (score == null || score === '') {
            return '';
        }
        var s = Number(score);
        if (!isFinite(s)) {
            return '';
        }
        var text = String(Math.round(s * 10) / 10);
        var max = Number(full);
        if (isFinite(max) && max > 0) {
            return text + '/' + Math.round(max);
        }
        return text;
    }

    function homeworkOpen(hw) {
        if (!hw) {
            return false;
        }
        if (hw.canSubmit || hw.canModify) {
            return true;
        }
        return hw.resultStatus === HW_RESULT.REDO;
    }

    function homeworkCanViewResult(hw) {
        if (!hw) {
            return false;
        }
        if (published(hw.gradePublished)) {
            return true;
        }
        var submit = hw.submitStatus;
        if (submit === 'SUBMITTED' || submit === 'LATE' || submit === 'RETURNED') {
            return true;
        }
        return hw.resultStatus === HW_RESULT.SUBMITTED
            || hw.resultStatus === HW_RESULT.PASS
            || hw.resultStatus === HW_RESULT.REDO;
    }

    function homeworkChip(hw) {
        if (hw.canModify) {
            return { text: Ui.t('smart.work.chip.modify', '可修改'), tone: 'warn' };
        }
        if (hw.canSubmit || hw.resultStatus === HW_RESULT.REDO) {
            return { text: Ui.t('smart.work.chip.todo', '待交'), tone: 'warn' };
        }
        if (published(hw.gradePublished)) {
            var scored = formatScore(hw.score, hw.fullScore);
            return {
                text: scored
                    ? Ui.t('smart.work.chip.scored', '已出分 {s}', { s: scored })
                    : Ui.t('smart.work.chip.graded', '已出分'),
                tone: 'ok'
            };
        }
        if (hw.redoPending) {
            return { text: Ui.t('smart.work.chip.redoPending', '重做审批中'), tone: 'muted' };
        }
        return { text: Ui.t('smart.work.chip.submitted', '已交·待出分'), tone: 'muted' };
    }

    function homeworkMeta(hw) {
        var parts = [];
        if (hw.deadline) {
            parts.push(Ui.t('smart.deadlineShort', '截止 {t}', { t: Ui.formatDateTime(hw.deadline) }));
        }
        if (hw.fullScore != null) {
            parts.push(Ui.t('smart.work.fullScore', '满分 {n}', { n: Number(hw.fullScore || 0).toFixed(0) }));
        }
        if (hw.blockReason) {
            parts.push(hw.blockReason);
        }
        return parts.join(' · ');
    }

    function homeworkHref(hw) {
        var base = '/hoshealth/smart/homework/' + encodeURIComponent(hw.homeworkId);
        if (!homeworkOpen(hw) && homeworkCanViewResult(hw)) {
            return base + '#result';
        }
        return base;
    }

    function examSubmitted(ex) {
        var status = ex && ex.status;
        return status === EXAM_STATUS.SUBMITTED || status === EXAM_STATUS.AUTO_SUBMITTED;
    }

    function examMissed(ex) {
        if (examSubmitted(ex) || (ex && ex.status === EXAM_STATUS.IN_PROGRESS)) {
            return false;
        }
        if (!ex || !ex.endTime) {
            return false;
        }
        var end = Date.parse(String(ex.endTime).replace(/-/g, '/'));
        return isFinite(end) && Date.now() > end;
    }

    function examDone(ex) {
        return examSubmitted(ex) || examMissed(ex);
    }

    function examOpen(ex) {
        return !examDone(ex);
    }

    function examCanViewResult(ex) {
        return examSubmitted(ex);
    }

    function examChip(ex) {
        if (published(ex.gradePublished) && examSubmitted(ex)) {
            var scored = formatScore(ex.score, ex.fullScore);
            return {
                text: scored
                    ? Ui.t('smart.work.chip.scored', '已出分 {s}', { s: scored })
                    : Ui.t('smart.work.chip.graded', '已出分'),
                tone: 'ok'
            };
        }
        if (ex.status === EXAM_STATUS.IN_PROGRESS) {
            return { text: Ui.t('smart.exam.chip.resume', '继续答题'), tone: 'warn' };
        }
        if (examSubmitted(ex)) {
            return { text: Ui.t('smart.exam.chip.submitted', '已交卷'), tone: 'muted' };
        }
        if (examMissed(ex)) {
            return { text: Ui.t('smart.exam.chip.missed', '缺考'), tone: 'muted' };
        }
        if (ex.startTime) {
            var start = Date.parse(String(ex.startTime).replace(/-/g, '/'));
            if (isFinite(start) && Date.now() < start) {
                return { text: Ui.t('smart.exam.chip.upcoming', '未开始'), tone: 'muted' };
            }
        }
        return { text: Ui.t('smart.exam.chip.enter', '进入考试'), tone: 'warn' };
    }

    function examMeta(ex) {
        return [
            ex.endTime ? Ui.t('smart.exam.end', '结束 {t}', { t: Ui.formatDateTime(ex.endTime) }) : '',
            ex.durationMinutes
                ? Ui.t('smart.exam.duration', '{n} 分钟', { n: ex.durationMinutes })
                : ''
        ].filter(Boolean).join(' · ');
    }

    function examHref(ex) {
        var id = ex.id != null ? ex.id : ex.examId;
        var base = '/hoshealth/smart/exam/' + encodeURIComponent(id);
        if (examCanViewResult(ex)) {
            return base + '#result';
        }
        return base;
    }

    function countOpen(kind, rows) {
        rows = rows || [];
        if (kind === 'homework') {
            return rows.filter(homeworkOpen).length;
        }
        return rows.filter(examOpen).length;
    }

    function filterRows(kind, rows, filter) {
        rows = rows || [];
        if (filter === FILTER.ALL) {
            return rows.slice();
        }
        var openFn = kind === 'homework' ? homeworkOpen : examOpen;
        if (filter === FILTER.OPEN) {
            return rows.filter(openFn);
        }
        return rows.filter(function (row) { return !openFn(row); });
    }

    function defaultFilter(kind, rows) {
        return countOpen(kind, rows) > 0 ? FILTER.OPEN : FILTER.DONE;
    }

    function filterTabs(active, counts) {
        var tabs = [
            { id: FILTER.OPEN, label: Ui.t('smart.work.tab.open', '待完成'), count: counts.open },
            { id: FILTER.DONE, label: Ui.t('smart.work.tab.done', '已完成'), count: counts.done },
            { id: FILTER.ALL, label: Ui.t('smart.work.tab.all', '全部'), count: counts.all }
        ];
        var html = '<div class="smart-filters" role="tablist">';
        tabs.forEach(function (tab) {
            html += '<button type="button" role="tab" data-work-filter="' + tab.id + '"'
                + ' aria-selected="' + (tab.id === active ? 'true' : 'false') + '"'
                + ' class="' + (tab.id === active ? 'is-on' : '') + '">'
                + Ui.escapeHtml(tab.label)
                + (tab.count != null ? (' · ' + tab.count) : '')
                + '</button>';
        });
        html += '</div>';
        return html;
    }

    function summaryHtml(kind, courseName, counts) {
        var noun = kind === 'homework'
            ? Ui.t('smart.kind.hw', '作业')
            : Ui.t('smart.kind.exam', '考试');
        return ''
            + '<div class="smart-work-summary">'
            + '<div class="smart-work-summary-title">'
            + Ui.escapeHtml(courseName || Ui.t('smart.work.course', '本课'))
            + '</div>'
            + '<div class="smart-work-summary-meta">'
            + Ui.escapeHtml(Ui.t('smart.work.summary', '{open} 待完成 · {done} 已完成 · 共 {all} 项{noun}', {
                open: counts.open,
                done: counts.done,
                all: counts.all,
                noun: noun
            }))
            + '</div></div>';
    }

    function emptyFor(kind, filter) {
        if (filter === FILTER.OPEN) {
            return Ui.empty(
                Ui.t('smart.work.emptyOpen', '暂无待完成'),
                Ui.t('smart.work.emptyOpenHint', '可切换到「已完成」查看成绩与作答结果')
            );
        }
        if (filter === FILTER.DONE) {
            return Ui.empty(
                Ui.t('smart.work.emptyDone', '还没有已完成项'),
                kind === 'homework'
                    ? Ui.t('smart.work.emptyDoneHw', '提交作业后，可在这里回看结果与成绩')
                    : Ui.t('smart.work.emptyDoneExam', '交卷后，可在这里回看答卷与成绩')
            );
        }
        return Ui.empty(
            kind === 'homework'
                ? Ui.t('smart.work.emptyAllHw', '暂无作业')
                : Ui.t('smart.work.emptyAllExam', '暂无考试'),
            Ui.t('smart.work.emptyAllHint', '教师发布后会出现在这里')
        );
    }

    function renderList(kind, rows) {
        if (!rows.length) {
            return '';
        }
        var html = '<div class="smart-work-list">';
        rows.forEach(function (row) {
            if (kind === 'homework') {
                html += Ui.cardLink(
                    homeworkHref(row),
                    row.homeworkName || Ui.t('smart.kind.hw', '作业'),
                    homeworkMeta(row),
                    homeworkChip(row)
                );
            } else {
                html += Ui.cardLink(
                    examHref(row),
                    row.title || row.examName || Ui.t('smart.kind.exam', '考试'),
                    examMeta(row),
                    examChip(row)
                );
            }
        });
        html += '</div>';
        return html;
    }

    /**
     * 挂载本课作业或考试看板。
     * @param {HTMLElement} root
     * @param {'homework'|'exam'} kind
     * @param {object} Ctx SmartCourseContext
     * @param {object} Http SmartHttp
     */
    function mountBoard(root, kind, Ctx, Http) {
        root.innerHTML = '<div class="smart-loading">' + Ui.t('smart.load', '加载中…') + '</div>';
        var currentId = Ctx && Ctx.id ? Ctx.id() : '';

        function paint(course, data, courseList, filter) {
            var rows = kind === 'homework' ? (data.homeworks || []) : (data.exams || []);
            var counts = {
                open: countOpen(kind, rows),
                done: rows.length - countOpen(kind, rows),
                all: rows.length
            };
            var active = filter || defaultFilter(kind, rows);
            var filtered = filterRows(kind, rows, active);
            var html = '';
            html += Ctx.barHtml(course, { infoHref: '/hoshealth/smart/course/' + course.courseId });
            html += summaryHtml(kind, course.courseName, counts);
            html += filterTabs(active, counts);
            html += filtered.length ? renderList(kind, filtered) : emptyFor(kind, active);
            root.innerHTML = html;
            Ui.loadCovers(root);
            var filters = root.querySelectorAll('[data-work-filter]');
            for (var i = 0; i < filters.length; i++) {
                (function (btn) {
                    btn.addEventListener('click', function () {
                        paint(course, data, courseList, btn.getAttribute('data-work-filter'));
                    });
                })(filters[i]);
            }
            var switchBtn = root.querySelector('[data-smart-ctx="pick"]');
            if (switchBtn && Ctx) {
                switchBtn.addEventListener('click', function () {
                    Ctx.openPicker({
                        list: courseList || [],
                        onPick: function (picked) {
                            loadCourse(picked.courseId).catch(function (err) {
                                root.innerHTML = Ui.emptyError(err);
                            });
                        }
                    });
                });
            }
        }

        function loadCourse(courseId) {
            return Promise.all([
                Http.courses({}).catch(function () { return { courses: [] }; }),
                Http.studentCourse(courseId)
            ]).then(function (pack) {
                var list = (pack[0] && pack[0].courses) || [];
                var synced = Ctx ? Ctx.syncWithList(list) : { course: null };
                var course = synced.course;
                if (!course || String(course.courseId) !== String(courseId)) {
                    course = null;
                    for (var i = 0; i < list.length; i++) {
                        if (String(list[i].courseId) === String(courseId)) {
                            course = list[i];
                            break;
                        }
                    }
                    course = course || { courseId: courseId, courseName: Ui.t('smart.work.course', '本课') };
                    if (Ctx && course.courseId) {
                        Ctx.set(course);
                    }
                }
                paint(course, pack[1] || {}, list, null);
            });
        }

        if (currentId) {
            loadCourse(currentId).catch(function (err) {
                root.innerHTML = Ui.emptyError(err);
            });
            return;
        }

        Http.courses({}).then(function (data) {
            var list = (data && data.courses) || [];
            var synced = Ctx ? Ctx.syncWithList(list) : { course: null, needPick: true, list: list };
            if (synced.course) {
                loadCourse(synced.course.courseId).catch(function (err) {
                    root.innerHTML = Ui.emptyError(err);
                });
                return;
            }
            if (!list.length) {
                root.innerHTML = Ui.empty(
                    Ui.t('smart.empty.coursesS', '暂无在读课程'),
                    Ui.t('smart.work.needCourseHint', '入班后可在这里查看作业与考试结果')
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
                        loadCourse(c.courseId).catch(function (err) {
                            root.innerHTML = Ui.emptyError(err);
                        });
                    }
                });
            }
        }).catch(function (err) {
            root.innerHTML = Ui.emptyError(err);
        });
    }

    window.SmartStudentWork = {
        FILTER: FILTER,
        EXAM_STATUS: EXAM_STATUS,
        published: published,
        formatScore: formatScore,
        homeworkOpen: homeworkOpen,
        homeworkCanViewResult: homeworkCanViewResult,
        homeworkChip: homeworkChip,
        homeworkHref: homeworkHref,
        examOpen: examOpen,
        examCanViewResult: examCanViewResult,
        examChip: examChip,
        examHref: examHref,
        countOpen: countOpen,
        mountBoard: mountBoard
    };
})(window);
