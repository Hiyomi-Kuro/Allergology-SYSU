(function (window) {
    var Ui = window.SmartUi;
    var Http = window.SmartHttp;
    var Q = window.SmartQuestions;
    var state = {
        brief: null,
        paper: null,
        answers: {},
        remain: 0,
        timer: null,
        hb: null,
        saveTimer: null
    };

    function examId() {
        return document.getElementById('smartExamRoot').getAttribute('data-exam-id');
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
        var hash = (location.hash || '').replace(/^#/, '');
        if (hash.indexOf('take') === 0) {
            loadTake();
        } else if (hash === 'result') {
            loadResult();
        } else {
            loadLobby();
        }
        window.addEventListener('hashchange', function () {
            stopTimers();
            var h = (location.hash || '').replace(/^#/, '');
            if (h.indexOf('take') === 0) loadTake();
            else if (h === 'result') loadResult();
            else loadLobby();
        });
    }

    function stopTimers() {
        if (state.timer) clearInterval(state.timer);
        if (state.hb) clearInterval(state.hb);
        state.timer = null;
        state.hb = null;
        document.removeEventListener('visibilitychange', onVis);
    }

    function onVis() {
        if (document.hidden && state.paper) {
            Http.examEvent(state.paper.attemptId, 'BLUR', 'mobile-visibility').catch(function () {});
        }
    }

    function loadLobby() {
        var body = document.getElementById('smartExamBody');
        body.innerHTML = '<div class="smart-loading">加载考试…</div>';
        Http.examBrief(examId()).then(function (b) {
            state.brief = b;
            document.getElementById('smartExamTitle').textContent = b.examName || '考试';
            var html = '<div class="smart-card">';
            html += '<div class="smart-card-title">' + Ui.escapeHtml(b.examName || '') + '</div>';
            html += '<div class="smart-card-meta">' + Ui.escapeHtml([
                '时长 ' + (b.durationMinutes || 0) + ' 分钟',
                '满分 ' + Number(b.fullScore || 0).toFixed(0),
                b.startTime ? Ui.t('smart.exam.start', '开始 {t}', { t: Ui.formatDateTime(b.startTime) }) : '',
                b.endTime ? Ui.t('smart.exam.end', '结束 {t}', { t: Ui.formatDateTime(b.endTime) }) : ''
            ].filter(Boolean).join(' · ')) + '</div>';
            if (b.description) {
                html += '<div class="smart-msg-body">' + Ui.escapeHtml(b.description) + '</div>';
            }
            html += '<ul class="smart-rules">'
                + '<li>请在稳定网络环境下作答，中途离开可能记为切屏。</li>'
                + (b.limitEarlySubmit ? '<li>限制提前交卷：仅剩 30 秒内可手动交卷。</li>' : '')
                + (b.limitPaste ? '<li>作答过程限制粘贴。</li>' : '')
                + '<li>手机端不强制全屏，建议竖屏专心作答。</li>'
                + '</ul>';
            if (b.blockReason) {
                html += '<p class="smart-hint">' + Ui.escapeHtml(b.blockReason) + '</p>';
            }
            html += '</div><div class="smart-btn-row" style="flex-direction:column;">';
            if (b.canEnter) {
                html += '<a class="smart-btn" href="#take">'
                    + (b.attemptStatus === 'IN_PROGRESS' ? '继续考试' : '开始考试') + '</a>';
            }
            if (b.canViewResult) {
                var scoreHint = '';
                if (window.SmartStudentWork && window.SmartStudentWork.published(b.gradePublished)) {
                    scoreHint = window.SmartStudentWork.formatScore(b.score, b.fullScore);
                }
                html += '<a class="smart-btn' + (b.canEnter ? ' is-ghost' : '') + '" href="#result">'
                    + (scoreHint ? ('查看结果 · ' + scoreHint + ' 分') : '查看结果')
                    + '</a>';
            }
            html += '<a class="smart-btn is-ghost" href="/hoshealth/smart#/exam">返回考试列表</a>';
            html += '<a class="smart-btn is-ghost" href="/hoshealth/smart/course/' + b.courseId + '">返回课程</a>';
            html += '</div>';
            body.innerHTML = html;
        }).catch(function (err) {
            body.innerHTML = Ui.emptyError(err);
        });
    }

    function loadTake() {
        var body = document.getElementById('smartExamBody');
        body.innerHTML = '<div class="smart-loading">进入考场…</div>';
        Http.examEnter(examId()).then(function (paper) {
            state.paper = paper;
            state.answers = {};
            state.remain = Number(paper.remainSeconds || 0);
            (paper.questions || []).forEach(function (q) {
                state.answers[q.questionId] = q.studentAnswer || '';
            });
            document.getElementById('smartExamTitle').textContent = paper.examName || '考试中';
            var html = '<div class="smart-exam-timer">剩余 <b id="smartRemain">'
                + Q.formatRemain(state.remain) + '</b></div>';
            html += '<div class="smart-take-meta" id="smartSaveHint">答题自动保存</div>';
            html += '<div id="smartQList">';
            (paper.questions || []).forEach(function (q, i) {
                html += Q.renderQuestion(q, i, state.answers, true);
            });
            html += '</div>';
            html += '<div class="smart-take-bar">'
                + '<button type="button" class="smart-btn" id="smartExamSubmit">交卷</button>'
                + '</div>';
            body.innerHTML = html;
            if (paper.limitPaste) {
                body.addEventListener('paste', function (e) {
                    e.preventDefault();
                    Ui.toast('本次考试禁止粘贴', { type: 'err' });
                }, true);
            }
            Q.bindInteractions(body.querySelector('#smartQList'), state.answers, function () {
                scheduleSave();
                refreshOpts(body);
            });
            body.querySelector('#smartExamSubmit').addEventListener('click', confirmSubmit);
            document.addEventListener('visibilitychange', onVis);
            state.timer = setInterval(tick, 1000);
            state.hb = setInterval(function () {
                if (state.paper) {
                    Http.examHeartbeat(state.paper.attemptId).catch(function () {});
                }
            }, 20000);
        }).catch(function (err) {
            body.innerHTML = Ui.empty('无法进入考试', err.message || '')
                + '<a class="smart-btn is-ghost" href="#">返回</a>';
        });
    }

    function refreshOpts(body) {
        body.querySelectorAll('.smart-q').forEach(function (art) {
            var qid = art.getAttribute('data-qid');
            var kind = art.getAttribute('data-kind');
            var val = state.answers[qid] || '';
            art.querySelectorAll('.smart-opt').forEach(function (btn) {
                var value = btn.getAttribute('data-value');
                var on = kind === 'multi'
                    ? String(val).split(/[,，]/).filter(Boolean).indexOf(value) >= 0
                    : val === value;
                btn.classList.toggle('is-on', on);
            });
        });
    }

    function tick() {
        state.remain -= 1;
        var el = document.getElementById('smartRemain');
        if (el) {
            el.textContent = Q.formatRemain(state.remain);
        }
        if (state.remain <= 0) {
            stopTimers();
            doSubmit(true);
        }
    }

    function scheduleSave() {
        if (state.saveTimer) clearTimeout(state.saveTimer);
        state.saveTimer = setTimeout(flushSave, 1200);
    }

    function flushSave() {
        if (!state.paper) return Promise.resolve();
        var answers = Object.keys(state.answers).map(function (qid) {
            return { questionId: Number(qid), answerText: state.answers[qid] || '' };
        });
        return Http.examSaveAnswers(state.paper.attemptId, answers).then(function () {
            var hint = document.getElementById('smartSaveHint');
            if (hint) hint.textContent = '已自动保存';
        }).catch(function () {
            var hint = document.getElementById('smartSaveHint');
            if (hint) hint.textContent = '保存失败';
        });
    }

    function confirmSubmit() {
        if (!state.paper) return;
        if (state.paper.limitEarlySubmit && state.remain > 30) {
            Ui.alert('本次考试限制提前交卷，请在最后 30 秒内提交');
            return;
        }
        var qs = state.paper.questions || [];
        var answered = qs.filter(function (q) {
            return String(state.answers[q.questionId] || '').trim();
        }).length;
        var blank = qs.length - answered;
        var tip = blank > 0
            ? ('还有 ' + blank + ' 题未作答，确认交卷？交卷后不可继续。')
            : '确认交卷？交卷后不可继续作答。';
        Ui.confirm(tip).then(function (ok) {
            if (ok) {
                doSubmit(false);
            }
        });
    }

    function doSubmit(auto) {
        if (!state.paper) return;
        stopTimers();
        flushSave().then(function () {
            var answers = Object.keys(state.answers).map(function (qid) {
                return { questionId: Number(qid), answerText: state.answers[qid] || '' };
            });
            return Http.examSubmit(state.paper.attemptId, {
                auto: !!auto,
                early: !auto,
                answers: answers
            });
        }).then(function () {
            location.hash = 'result';
        }).catch(function (e) {
            Ui.alert(e.message || '交卷失败');
            if (!auto) {
                state.timer = setInterval(tick, 1000);
            }
        });
    }

    function loadResult() {
        var body = document.getElementById('smartExamBody');
        body.innerHTML = '<div class="smart-loading">加载成绩…</div>';
        Http.examResultByExam(examId()).then(function (r) {
            document.getElementById('smartExamTitle').textContent = '考试结果';
            var html = '<div class="smart-stat-grid">';
            html += '<div class="smart-stat"><b>'
                + (r.score != null ? Number(r.score).toFixed(1) : '—')
                + '</b><span>得分</span></div>';
            html += '<div class="smart-stat"><b>' + Number(r.fullScore || 0).toFixed(0)
                + '</b><span>满分</span></div>';
            html += '</div>';
            if (r.teacherComment) {
                html += '<div class="smart-card"><div class="smart-card-title">评语</div>'
                    + '<div class="smart-msg-body">' + Ui.escapeHtml(r.teacherComment) + '</div></div>';
            }
            if (!r.gradePublished && r.score == null) {
                html += '<p class="smart-hint">成绩尚未发布，请等待教师公布。</p>';
            }
            var qs = r.questions || [];
            state.answers = {};
            qs.forEach(function (q) {
                state.answers[q.questionId] = q.studentAnswer || '';
            });
            qs.forEach(function (q, i) {
                html += Q.renderQuestion(q, i, state.answers, false);
            });
            html += '<a class="smart-btn is-ghost" href="#">返回大厅</a>';
            body.innerHTML = html;
        }).catch(function (err) {
            body.innerHTML = Ui.empty('暂无法查看结果', err.message || '');
        });
    }

    document.addEventListener('DOMContentLoaded', boot);
})(window);
