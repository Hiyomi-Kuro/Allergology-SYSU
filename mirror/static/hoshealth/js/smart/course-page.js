/**
 * 课程信息页：班况 / 本课作业考试列表；功能入口已收敛到首页本课菜单。
 */
(function (window) {
    var Ui = window.SmartUi;
    var Http = window.SmartHttp;
    var Ctx = window.SmartCourseContext;

    function courseIdFromPage() {
        var el = document.getElementById('smartCourseRoot');
        return el ? el.getAttribute('data-course-id') : null;
    }

    function rememberCourse(course) {
        if (!Ctx || !course) {
            return;
        }
        Ctx.set({
            courseId: course.courseId || courseIdFromPage(),
            courseName: course.courseName,
            className: course.className,
            termName: course.termName,
            leaderUserId: course.leaderUserId || null,
            leaderName: course.leaderName || '',
            teachers: course.leaderName || course.teachers || course.ownerName,
            coverUrl: course.coverUrl,
            roleLabel: course.roleLabel,
            subtitle: course.subtitle || course.statusLabel
        });
    }

    function leaderDisplayName(course) {
        if (!course) {
            return '';
        }
        return String(course.leaderName || '').trim();
    }

    function courseMetaLine(course, extras) {
        var leader = leaderDisplayName(course);
        var parts = (extras || []).slice();
        if (leader) {
            parts.push('负责人 ' + leader);
        }
        return parts.filter(Boolean).join(' · ');
    }

    function loadLeaderProfile(course) {
        var uid = course && course.leaderUserId != null ? Number(course.leaderUserId) : 0;
        if (!uid || !isFinite(uid) || uid <= 0) {
            return Promise.resolve(null);
        }
        return Http.teacherProfileByUser(uid).catch(function () {
            return {
                found: false,
                userId: uid,
                displayName: leaderDisplayName(course)
            };
        });
    }

    function leaderCardHtml(course, profile) {
        var name = leaderDisplayName(course)
            || (profile && (profile.title || profile.displayName))
            || '';
        if (!course || !course.leaderUserId || !name) {
            return '';
        }
        var job = profile && profile.found ? String(profile.jobTitle || '').trim() : '';
        var bio = profile && profile.found ? String(profile.bioPlain || '').trim() : '';
        var avatar = profile && profile.found ? String(profile.avatar || '').trim() : '';
        var contentId = profile && profile.found && profile.hasDetail ? profile.contentId : null;
        var clickable = !!contentId;
        var photo = avatar
            ? ('<img src="' + Ui.escapeHtml(avatar) + '" alt="">')
            : ('<span class="smart-leader-fallback">' + Ui.escapeHtml(name.slice(0, 1)) + '</span>');
        var attrs = clickable
            ? (' data-teacher-id="' + Ui.escapeHtml(String(contentId)) + '" role="button" tabindex="0"')
            : '';
        var more = clickable ? '<span class="smart-leader-more">详情</span>' : '';
        return '<div class="smart-section-title"><span>课程负责人</span></div>'
            + '<div class="smart-leader-card' + (clickable ? ' is-clickable' : '') + '"' + attrs + '>'
            + '<div class="smart-leader-avatar">' + photo + '</div>'
            + '<div class="smart-leader-main">'
            + '<div class="smart-leader-name">' + Ui.escapeHtml(name) + '</div>'
            + (job ? '<div class="smart-leader-job">' + Ui.escapeHtml(job) + '</div>' : '')
            + (bio ? '<div class="smart-leader-bio">' + Ui.escapeHtml(bio) + '</div>'
                : (profile && profile.found ? '' : '<div class="smart-leader-bio is-muted">暂无教师风采简介</div>'))
            + '</div>'
            + more
            + '</div>';
    }

    function bindLeaderCard(root) {
        if (!root) {
            return;
        }
        root.querySelectorAll('.smart-leader-card.is-clickable[data-teacher-id]').forEach(function (el) {
            var open = function () {
                var id = el.getAttribute('data-teacher-id');
                if (id && window.HosTeacherModal) {
                    HosTeacherModal.open(id, { historyMode: 'none' });
                }
            };
            el.addEventListener('click', open);
            el.addEventListener('keydown', function (e) {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    open();
                }
            });
        });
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
        var courseId = courseIdFromPage();
        if (!courseId) {
            document.getElementById('smartCourseBody').innerHTML = Ui.empty('缺少课程', '');
            return;
        }
        var back = document.querySelector('.smart-back');
        if (back) {
            back.setAttribute('href', '/hoshealth/smart#/home');
        }
        Http.bootstrap().then(function (bootData) {
            if (bootData.role === 'TEACHER') {
                return renderTeacher(courseId);
            }
            return renderStudent(courseId);
        }).catch(function (err) {
            document.getElementById('smartCourseBody').innerHTML = Ui.emptyError(err);
        });
    }

    function weekFrom() {
        return Ui.ymd(Ui.startOfWeek(new Date()));
    }

    function weekTo() {
        return Ui.ymd(Ui.addDays(Ui.startOfWeek(new Date()), 6));
    }

    function renderTeacher(courseId) {
        return Promise.all([
            Http.teacherCourse(courseId),
            Http.calendar({ courseId: courseId, from: weekFrom(), to: weekTo() }).catch(function () { return []; })
        ]).then(function (pair) {
            var c = pair[0] || {};
            var events = (pair[1] || []).filter(function (ev) {
                return ev && ev.kind !== '作业' && ev.kind !== 'HOMEWORK';
            });
            rememberCourse(c);
            return loadLeaderProfile(c).then(function (profile) {
                return { c: c, events: events, profile: profile };
            });
        }).then(function (pack) {
            var c = pack.c;
            var events = pack.events;
            var profile = pack.profile;
            document.getElementById('smartCourseTitle').textContent = c.courseName || '课程信息';
            var html = '';
            html += '<div class="smart-card"><div class="smart-card-title">'
                + Ui.escapeHtml(c.courseName || '') + '</div>'
                + '<div class="smart-card-meta">'
                + Ui.escapeHtml(courseMetaLine(c, [c.statusLabel, c.creditText, c.hoursText]))
                + '</div></div>';

            html += leaderCardHtml(c, profile);

            html += '<div class="smart-stat-grid">';
            html += stat('在读学生', c.studentCount);
            html += stat('待批作业', c.pendingCount);
            html += stat('进行中考试', c.examCount);
            html += stat('本周课次', events.length);
            html += '</div>';

            if (c.pendingCount > 0) {
                html += Ui.cardLink('/hoshealth/smart/course/' + courseId + '/pending?tab=homework', '待批作业',
                    c.pendingCount + ' 份待批阅', { text: '去批阅', warn: true });
            }

            if (events.length) {
                html += '<div class="smart-section-title"><span>本周安排</span></div>';
                events.slice(0, 8).forEach(function (ev) {
                    var campus = String(ev.campus || '').trim();
                    var place = String(ev.place || '').trim();
                    var placeLine = campus && place && place.indexOf(campus) !== 0
                        ? (campus + '·' + place)
                        : (campus || place);
                    var teacher = String(ev.teacherName || '').trim();
                    var teacherNo = String(ev.teacherNo || '').trim();
                    if (teacher && teacherNo) teacher = teacher + '（' + teacherNo + '）';
                    else teacher = teacher || teacherNo;
                    var period = '';
                    if (ev.startPeriod != null) {
                        var ps = Number(ev.startPeriod);
                        var pe = ev.endPeriod != null ? Number(ev.endPeriod) : ps;
                        if (isFinite(ps) && ps > 0) {
                            period = (!isFinite(pe) || pe <= 0 || pe === ps)
                                ? ('第' + ps + '节')
                                : ('第' + ps + '–' + pe + '节');
                        }
                    }
                    var meta = [Ui.formatDay(ev.date), ev.time || ev.startTime, period, ev.className, teacher, placeLine]
                        .filter(Boolean).join(' · ');
                    html += '<div class="smart-card"><div class="smart-card-title">'
                        + Ui.escapeHtml(ev.title || ev.course || '课次') + '</div>'
                        + '<div class="smart-card-meta">' + Ui.escapeHtml(meta) + '</div></div>';
                });
            }

            if (c.description) {
                html += '<div class="smart-section-title"><span>课程简介</span></div>';
                html += '<div class="smart-card"><div class="smart-card-meta" style="white-space:pre-wrap;">'
                    + Ui.escapeHtml(c.description) + '</div></div>';
            }

            html += '<div class="smart-section-title"><span>近期活动</span></div>';
            var acts = c.activities || [];
            if (!acts.length) {
                html += Ui.empty('暂无活动', '');
            } else {
                acts.forEach(function (a) {
                    html += Ui.cardLink(a.href || ('/tcpc/course/' + courseId + '/home'),
                        a.title || '活动', a.meta || '', null);
                });
            }

            html += '<p class="smart-hint">话题、课表、教学数据请回'
                + '<a href="/hoshealth/smart#/home">智慧课堂首页</a>；'
                + '催交、批阅与完整设置请到 '
                + '<a href="/tcpc/course/' + courseId + '/home">PC 课程主页</a>。</p>';
            var body = document.getElementById('smartCourseBody');
            body.innerHTML = html;
            bindLeaderCard(body);
        });
    }

    function sessionCard(ev) {
        var campus = String(ev.campus || '').trim();
        var place = String(ev.place || '').trim();
        var placeLine = campus && place && place.indexOf(campus) !== 0
            ? (campus + '·' + place)
            : (campus || place);
        var teacher = String(ev.teacherName || '').trim();
        var teacherNo = String(ev.teacherNo || '').trim();
        if (teacher && teacherNo) teacher = teacher + '（' + teacherNo + '）';
        else teacher = teacher || teacherNo;
        var period = '';
        if (ev.startPeriod != null) {
            var ps = Number(ev.startPeriod);
            var pe = ev.endPeriod != null ? Number(ev.endPeriod) : ps;
            if (isFinite(ps) && ps > 0) {
                period = (!isFinite(pe) || pe <= 0 || pe === ps)
                    ? ('第' + ps + '节')
                    : ('第' + ps + '–' + pe + '节');
            }
        }
        var topic = String(ev.topic || '').trim().split(/[\n\r]/)[0];
        var meta = [Ui.formatDay(ev.date), ev.time || ev.startTime, period, teacher, placeLine]
            .filter(Boolean).join(' · ');
        return '<div class="smart-card"><div class="smart-card-title">'
            + Ui.escapeHtml(topic || ev.title || ev.course || '课次') + '</div>'
            + '<div class="smart-card-meta">' + Ui.escapeHtml(meta) + '</div></div>';
    }

    function renderStudent(courseId) {
        return Promise.all([
            Http.studentCourse(courseId),
            Http.calendar({ courseId: courseId, from: weekFrom(), to: weekTo() }).catch(function () { return []; })
        ]).then(function (pair) {
            var data = pair[0] || {};
            var events = (pair[1] || []).filter(function (ev) {
                return ev && ev.kind !== '作业' && ev.kind !== 'HOMEWORK';
            });
            var course = data.course || {};
            rememberCourse(course);
            return loadLeaderProfile(course).then(function (profile) {
                return { data: data, course: course, events: events, profile: profile };
            });
        }).then(function (pack) {
            var data = pack.data;
            var course = pack.course;
            var events = pack.events;
            var profile = pack.profile;
            document.getElementById('smartCourseTitle').textContent = course.courseName || '课程信息';
            var html = '';
            html += '<div class="smart-card"><div class="smart-card-title">'
                + Ui.escapeHtml(course.courseName || '') + '</div>'
                + '<div class="smart-card-meta">'
                + Ui.escapeHtml(courseMetaLine(course, [course.termName, course.className]))
                + '</div></div>';

            html += leaderCardHtml(course, profile);

            html += '<p class="smart-hint">话题、资源、小组请从'
                + '<a href="/hoshealth/smart#/home">首页本课菜单</a>进入；完整月历见'
                + '<a href="/hoshealth/smart#/schedule">课表</a>。</p>';

            html += '<div class="smart-section-title"><span>本周课次</span></div>';
            if (!events.length) {
                html += Ui.empty('本周暂无课次', '');
            } else {
                events.slice(0, 12).forEach(function (ev) {
                    html += sessionCard(ev);
                });
            }

            var Work = window.SmartStudentWork;
            html += '<div class="smart-section-title"><span>'
                + Ui.t('smart.kind.hw', '作业') + '</span>'
                + '<a class="smart-section-more" href="/hoshealth/smart#/homework">'
                + Ui.t('smart.more', '全部 ›') + '</a></div>';
            var hws = data.homeworks || [];
            if (!hws.length) {
                html += Ui.empty(Ui.t('smart.work.emptyAllHw', '暂无作业'), '');
            } else {
                hws.forEach(function (hw) {
                    var href = Work ? Work.homeworkHref(hw) : ('/hoshealth/smart/homework/' + hw.homeworkId);
                    var chip = Work ? Work.homeworkChip(hw) : { text: Ui.t('smart.kind.hw', '作业') };
                    html += '<div id="hw-' + hw.homeworkId + '">'
                        + Ui.cardLink(
                            href,
                            hw.homeworkName || Ui.t('smart.kind.hw', '作业'),
                            (hw.deadline ? Ui.t('smart.deadlineShort', '截止 {t}', { t: Ui.formatDateTime(hw.deadline) }) : '')
                                + (hw.blockReason ? (' · ' + hw.blockReason) : ''),
                            chip
                        ) + '</div>';
                });
            }

            html += '<div class="smart-section-title"><span>'
                + Ui.t('smart.kind.exam', '考试') + '</span>'
                + '<a class="smart-section-more" href="/hoshealth/smart#/exam">'
                + Ui.t('smart.more', '全部 ›') + '</a></div>';
            var exams = data.exams || [];
            if (!exams.length) {
                html += Ui.empty(Ui.t('smart.work.emptyAllExam', '暂无考试'), '');
            } else {
                exams.forEach(function (ex) {
                    var href = Work ? Work.examHref(ex) : ('/hoshealth/smart/exam/' + ex.id);
                    var chip = Work ? Work.examChip(ex) : { text: ex.statusLabel || Ui.t('smart.kind.exam', '考试') };
                    html += '<div id="exam-' + (ex.id || ex.examId) + '">'
                        + Ui.cardLink(
                            href,
                            ex.title || ex.examName || Ui.t('smart.kind.exam', '考试'),
                            [ex.statusLabel, ex.endTime
                                ? Ui.t('smart.exam.end', '结束 {t}', { t: Ui.formatDateTime(ex.endTime) }) : ''].filter(Boolean).join(' · '),
                            chip
                        ) + '</div>';
                });
            }
            var body = document.getElementById('smartCourseBody');
            body.innerHTML = html;
            bindLeaderCard(body);
        });
    }

    function stat(label, value) {
        return '<div class="smart-stat"><b>' + Ui.escapeHtml(String(value != null ? value : 0))
            + '</b><i>' + Ui.escapeHtml(label) + '</i></div>';
    }

    document.addEventListener('DOMContentLoaded', boot);
})(window);
