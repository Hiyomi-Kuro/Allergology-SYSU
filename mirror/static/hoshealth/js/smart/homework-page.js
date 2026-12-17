(function (window) {
    var Ui = window.SmartUi;
    var Http = window.SmartHttp;
    var Q = window.SmartQuestions;
    var state = { detail: null, answers: {}, saveTimer: null, mode: 'lobby' };

    function homeworkId() {
        return document.getElementById('smartHwRoot').getAttribute('data-homework-id');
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
        if (hash === 'result') {
            loadResult();
        } else if (hash === 'take') {
            loadTake();
        } else {
            loadLobby();
        }
        window.addEventListener('hashchange', function () {
            var h = (location.hash || '').replace(/^#/, '');
            if (h === 'result') loadResult();
            else if (h === 'take') loadTake();
            else loadLobby();
        });
    }

    function loadLobby() {
        var body = document.getElementById('smartHwBody');
        body.innerHTML = '<div class="smart-loading">加载作业…</div>';
        Http.homeworkDetail(homeworkId()).then(function (d) {
            state.detail = d;
            document.getElementById('smartHwTitle').textContent = d.homeworkName || '作业';
            var html = '<div class="smart-card">';
            html += '<div class="smart-card-title">' + Ui.escapeHtml(d.homeworkName || '') + '</div>';
            html += '<div class="smart-card-meta">' + Ui.escapeHtml([
                d.htype === 'QUESTION' ? '题目作业' : (d.htype === 'CUSTOM' ? '自定义作业' : '讨论作业'),
                d.deadline ? Ui.t('smart.deadlineShort', '截止 {t}', { t: Ui.formatDateTime(d.deadline) }) : '',
                Ui.t('smart.work.fullScore', '满分 {n}', { n: Number(d.fullScore || 0).toFixed(0) })
            ].filter(Boolean).join(' · ')) + '</div>';
            if (d.description) {
                html += '<div class="smart-msg-body">' + Ui.escapeHtml(d.description) + '</div>';
            }
            if (d.blockReason) {
                html += '<p class="smart-hint">' + Ui.escapeHtml(d.blockReason) + '</p>';
            }
            html += '</div>';
            html += renderMaterials(d.files || []);
            var Work = window.SmartStudentWork;
            var canTake = !!(d.canSubmit || d.canModify);
            var canResult = Work
                ? Work.homeworkCanViewResult(d)
                : !!(d.gradePublished || d.submitStatus === 'SUBMITTED' || d.submitStatus === 'LATE'
                    || d.resultStatus === 'SUBMITTED');
            var scoreLine = '';
            if (Work && Work.published(d.gradePublished)) {
                scoreLine = Work.formatScore(d.score, d.fullScore);
            }
            html += '<div class="smart-btn-row" style="justify-content:stretch;flex-direction:column;">';
            if (canTake) {
                html += '<a class="smart-btn" href="#take">'
                    + (d.canModify ? '继续作答' : ((d.files && d.files.length) ? '预习后开始作答' : '开始作答'))
                    + '</a>';
            }
            if (canResult) {
                html += '<a class="smart-btn' + (canTake ? ' is-ghost' : '') + '" href="#result">'
                    + (scoreLine ? ('查看结果 · ' + scoreLine + ' 分') : '查看结果')
                    + '</a>';
            }
            if (d.canApplyRedo) {
                html += '<button type="button" class="smart-btn is-ghost" id="smartRedoBtn">申请重做</button>';
            }
            if (d.htype === 'DISCUSS') {
                html += '<p class="smart-hint">讨论作业请到话题模块参与（后续 H5 开放）。</p>';
            }
            html += '<a class="smart-btn is-ghost" href="/hoshealth/smart#/homework">返回作业列表</a>';
            html += '<a class="smart-btn is-ghost" href="/hoshealth/smart/course/' + d.courseId + '">返回课程</a>';
            html += '</div>';
            body.innerHTML = html;
            bindMaterialActions(body);
            var redo = document.getElementById('smartRedoBtn');
            if (redo) {
                redo.addEventListener('click', function () {
                    Ui.prompt({
                        title: '申请重做',
                        tip: '申请原因（可选）',
                        placeholder: '说明希望重做的原因'
                    }).then(function (reason) {
                        if (reason === null) {
                            return;
                        }
                        return Http.homeworkRedoApply(homeworkId(), reason || '').then(function () {
                            Ui.toast('已提交重做申请', { type: 'ok' });
                            loadLobby();
                        });
                    }).catch(function (e) { Ui.alert(e.message || '失败'); });
                });
            }
        }).catch(function (err) {
            body.innerHTML = Ui.emptyError(err);
        });
    }

    function materialKind(file) {
        return (window.SmartFileMedia && window.SmartFileMedia.kindOf)
            ? window.SmartFileMedia.kindOf(file)
            : 'file';
    }

    function renderMaterials(files) {
        if (!files || !files.length) return '';
        var Media = window.SmartFileMedia;
        var html = '<div class="smart-card smart-study">'
            + '<div class="smart-card-title">课前学习</div>'
            + '<p class="smart-hint">建议先观看教学视频或课件，再开始作答。PPT / Word / Excel 请下载后打开。</p>';
        files.forEach(function (f, index) {
            var kind = materialKind(f);
            var meta = Media && Media.kindMeta ? Media.kindMeta(kind) : { label: '资料', action: '打开', tone: 'file' };
            var rid = f.resourceId || f.fileId || '';
            html += '<button type="button" class="smart-study-item" data-resource-id="'
                + Ui.escapeHtml(String(rid)) + '" data-kind="' + kind + '" data-name="'
                + Ui.escapeHtml(f.fileName || ('资料' + (index + 1))) + '">'
                + '<span class="smart-chip">' + Ui.escapeHtml(meta.label) + '</span>'
                + '<span>' + Ui.escapeHtml(f.fileName || ('资料' + (index + 1))) + '</span>'
                + '<em>' + Ui.escapeHtml(meta.action) + '</em></button>';
        });
        html += '<div id="smartHwMediaLayer" class="smart-media-layer" hidden>'
            + '<div class="smart-media-panel">'
            + '<div class="smart-media-bar"><b id="smartHwMediaTitle"></b>'
            + '<button type="button" class="smart-btn is-ghost" id="smartHwMediaClose">关闭</button></div>'
            + '<div id="smartHwMediaBody" class="smart-media-body"></div></div></div>';
        html += '</div>';
        return html;
    }

    function bindMaterialActions(root) {
        var Media = window.SmartFileMedia;
        var state = { objectUrl: '' };
        var closeBtn = root.querySelector('#smartHwMediaClose');
        if (closeBtn && Media) {
            closeBtn.addEventListener('click', function () {
                Media.closeLayer({
                    layer: root.querySelector('#smartHwMediaLayer'),
                    body: root.querySelector('#smartHwMediaBody')
                }, state);
            });
        }
        root.querySelectorAll('.smart-study-item').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var rid = btn.getAttribute('data-resource-id');
                if (!rid) {
                    Ui.toast('资料缺少资源编号', { type: 'err' });
                    return;
                }
                if (!Media) {
                    Ui.alert('预览组件未加载');
                    return;
                }
                Media.open({
                    fileId: rid,
                    kind: btn.getAttribute('data-kind'),
                    name: btn.getAttribute('data-name') || '学习资料',
                    layer: root.querySelector('#smartHwMediaLayer'),
                    titleEl: root.querySelector('#smartHwMediaTitle'),
                    bodyEl: root.querySelector('#smartHwMediaBody'),
                    state: state
                });
            });
        });
    }

    function loadTake() {
        var body = document.getElementById('smartHwBody');
        body.innerHTML = '<div class="smart-loading">进入作答…</div>';
        Http.homeworkDetail(homeworkId()).then(function (d) {
            state.detail = d;
            state.answers = {};
            if (!(d.canSubmit || d.canModify)) {
                location.hash = '';
                return;
            }
            document.getElementById('smartHwTitle').textContent = d.homeworkName || '作答';
            if (d.htype === 'CUSTOM') {
                renderCustomTake(body, d);
                return;
            }
            if (d.htype !== 'QUESTION') {
                body.innerHTML = Ui.empty('暂不支持该类型', '请到 PC 完成讨论作业')
                    + '<a class="smart-btn is-ghost" href="#">返回</a>';
                return;
            }
            var answersMap = d.answers || {};
            (d.questions || []).forEach(function (q) {
                state.answers[q.questionId] = answersMap[String(q.questionId)] || answersMap[q.questionId] || '';
            });
            var html = '<div class="smart-take-meta" id="smartSaveHint">答题中 · 自动保存</div>';
            html += '<div id="smartQList">';
            (d.questions || []).forEach(function (q, i) {
                html += Q.renderQuestion(q, i, state.answers, true);
            });
            html += '</div>';
            html += '<div class="smart-take-bar">'
                + '<button type="button" class="smart-btn is-ghost" id="smartHwBack">返回</button>'
                + '<button type="button" class="smart-btn" id="smartHwSubmit">提交作业</button>'
                + '</div>';
            body.innerHTML = html;
            Q.bindInteractions(body.querySelector('#smartQList'), state.answers, function () {
                scheduleSave();
                refreshOptUi(body);
            });
            body.querySelector('#smartHwBack').addEventListener('click', function () {
                location.hash = '';
            });
            body.querySelector('#smartHwSubmit').addEventListener('click', submitTake);
        }).catch(function (err) {
            body.innerHTML = Ui.emptyError(err);
        });
    }

    function renderCustomTake(body, d) {
        var html = '<div class="smart-card"><textarea class="smart-textarea" id="smartCustomContent" rows="10" placeholder="填写作业内容…">'
            + Ui.escapeHtml(d.content || '') + '</textarea></div>';
        html += '<div class="smart-take-bar">'
            + '<button type="button" class="smart-btn is-ghost" id="smartHwBack">返回</button>'
            + '<button type="button" class="smart-btn" id="smartHwSubmit">提交作业</button>'
            + '</div>';
        body.innerHTML = html;
        body.querySelector('#smartHwBack').addEventListener('click', function () { location.hash = ''; });
        body.querySelector('#smartHwSubmit').addEventListener('click', function () {
            var content = body.querySelector('#smartCustomContent').value.trim();
            if (!content) {
                Ui.toast('请填写作业内容', { type: 'err' });
                return;
            }
            Ui.confirm('确认提交这份作业？').then(function (ok) {
                if (!ok) {
                    return;
                }
                return Http.homeworkSubmit(homeworkId(), { content: content }).then(function () {
                    location.hash = 'result';
                });
            }).catch(function (e) { Ui.alert(e.message || '提交失败'); });
        });
    }

    function refreshOptUi(body) {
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

    function scheduleSave() {
        var hint = document.getElementById('smartSaveHint');
        if (hint) {
            hint.textContent = '保存中…';
        }
        if (state.saveTimer) {
            clearTimeout(state.saveTimer);
        }
        state.saveTimer = setTimeout(flushSave, 1200);
    }

    function flushSave() {
        var answers = Object.keys(state.answers).map(function (qid) {
            return {
                questionId: Number(qid),
                answerText: state.answers[qid] || ''
            };
        });
        return Http.homeworkSaveAnswers(homeworkId(), answers).then(function () {
            var hint = document.getElementById('smartSaveHint');
            if (hint) {
                var now = new Date();
                hint.textContent = '已保存 '
                    + String(now.getHours()).padStart(2, '0') + ':'
                    + String(now.getMinutes()).padStart(2, '0') + ':'
                    + String(now.getSeconds()).padStart(2, '0');
            }
        }).catch(function () {
            var hint = document.getElementById('smartSaveHint');
            if (hint) {
                hint.textContent = '保存失败，将重试';
            }
        });
    }

    function submitTake() {
        var qs = (state.detail && state.detail.questions) || [];
        var answered = qs.filter(function (q) {
            return String(state.answers[q.questionId] || '').trim();
        }).length;
        var blank = qs.length - answered;
        var tip = blank > 0 ? ('还有 ' + blank + ' 题未作答，确认提交？') : '确认提交作业？';
        Ui.confirm(tip).then(function (ok) {
            if (!ok) {
                return;
            }
            return flushSave().then(function () {
                var answers = Object.keys(state.answers).map(function (qid) {
                    return { questionId: Number(qid), answerText: state.answers[qid] || '' };
                });
                return Http.homeworkSubmit(homeworkId(), { answers: answers });
            }).then(function () {
                location.hash = 'result';
            });
        }).catch(function (e) {
            Ui.alert(e.message || '提交失败');
        });
    }

    function loadResult() {
        var body = document.getElementById('smartHwBody');
        body.innerHTML = '<div class="smart-loading">加载结果…</div>';
        Http.homeworkResult(homeworkId()).then(function (d) {
            document.getElementById('smartHwTitle').textContent = '作业结果';
            var html = '<div class="smart-stat-grid">';
            html += '<div class="smart-stat"><b>'
                + (d.score != null ? Number(d.score).toFixed(1) : '—')
                + '</b><span>得分</span></div>';
            html += '<div class="smart-stat"><b>' + Number(d.fullScore || 0).toFixed(0)
                + '</b><span>满分</span></div>';
            html += '</div>';
            if (d.teacherComment) {
                html += '<div class="smart-card"><div class="smart-card-title">教师评语</div>'
                    + '<div class="smart-msg-body">' + Ui.escapeHtml(d.teacherComment) + '</div></div>';
            }
            if (d.htype === 'CUSTOM' && d.content) {
                html += '<div class="smart-card"><div class="smart-card-title">我的作答</div>'
                    + '<div class="smart-msg-body">' + Ui.escapeHtml(d.content) + '</div></div>';
            }
            if (d.htype === 'QUESTION' && d.questions) {
                var answersMap = d.answers || {};
                (d.questions || []).forEach(function (q) {
                    state.answers[q.questionId] = answersMap[String(q.questionId)] || '';
                });
                (d.questions || []).forEach(function (q, i) {
                    html += Q.renderQuestion(q, i, state.answers, false);
                });
            }
            html += '<a class="smart-btn is-ghost" href="#">返回大厅</a>';
            if (d.courseId) {
                html += '<a class="smart-btn is-ghost" style="margin-top:.12rem;" href="/hoshealth/smart/course/'
                    + d.courseId + '">返回课程</a>';
            }
            body.innerHTML = html;
        }).catch(function (err) {
            body.innerHTML = Ui.empty('暂无法查看结果', err.message || '');
        });
    }

    document.addEventListener('DOMContentLoaded', boot);
})(window);
