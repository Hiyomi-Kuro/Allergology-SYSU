/**
 * 智慧课堂 HTTP：统一 /api/hoshealth/smart 与鉴权头。
 */
(function (window) {
    var BASE = '/api/hoshealth/smart';

    function headers() {
        return (window.HosAuth && window.HosAuth.getAuthHeaders)
            ? window.HosAuth.getAuthHeaders()
            : {};
    }

    function parse(res) {
        return res.json().then(function (body) {
            if (!res.ok) {
                throw new Error((body && body.msg) || '请求失败');
            }
            return body;
        });
    }

    function get(path, query) {
        var url = BASE + path;
        if (query) {
            var pairs = [];
            Object.keys(query).forEach(function (key) {
                var val = query[key];
                if (val === undefined || val === null || val === '') {
                    return;
                }
                pairs.push(encodeURIComponent(key) + '=' + encodeURIComponent(val));
            });
            if (pairs.length) {
                url += (url.indexOf('?') >= 0 ? '&' : '?') + pairs.join('&');
            }
        }
        if (window.HosRequest && window.HosRequest.withLangParam) {
            url = window.HosRequest.withLangParam(url);
        }
        return fetch(url, { headers: headers(), cache: 'no-store' }).then(parse);
    }

    function ensureOk(body, fallback) {
        if (!body || body.code !== 0) {
            var msg = (body && body.msg) || fallback || '加载失败';
            var err = new Error(msg);
            err.body = body;
            throw err;
        }
        return body.data;
    }

    /** 非 smart 前缀的 hoshealth API（如教师风采简档） */
    function getHos(path, query) {
        var url = '/api/hoshealth' + path;
        if (query) {
            var pairs = [];
            Object.keys(query).forEach(function (key) {
                var val = query[key];
                if (val === undefined || val === null || val === '') {
                    return;
                }
                pairs.push(encodeURIComponent(key) + '=' + encodeURIComponent(val));
            });
            if (pairs.length) {
                url += (url.indexOf('?') >= 0 ? '&' : '?') + pairs.join('&');
            }
        }
        if (window.HosRequest && window.HosRequest.withLangParam) {
            url = window.HosRequest.withLangParam(url);
        }
        return fetch(url, { headers: headers(), cache: 'no-store' }).then(parse);
    }

    window.SmartHttp = {
        get: get,
        getHos: getHos,
        ensureOk: ensureOk,
        bootstrap: function () { return get('/bootstrap').then(function (b) { return ensureOk(b); }); },
        courses: function (q) { return get('/courses', q).then(function (b) { return ensureOk(b); }); },
        todos: function (q) { return get('/todos', q).then(function (b) { return ensureOk(b); }); },
        calendar: function (q) { return get('/calendar', q).then(function (b) { return ensureOk(b); }); },
        insightsOverview: function (days) {
            return get('/insights/overview', { days: days || 14 }).then(function (b) { return ensureOk(b); });
        },
        insightsWarns: function (limit) {
            return get('/insights/warns', { limit: limit || 8 }).then(function (b) { return ensureOk(b); });
        },
        teacherCourse: function (id) {
            return get('/teacher/courses/' + encodeURIComponent(id)).then(function (b) { return ensureOk(b); });
        },
        teacherPending: function (courseId) {
            return get('/teacher/courses/' + encodeURIComponent(courseId) + '/pending')
                .then(function (b) { return ensureOk(b); });
        },
        teacherHomeworkRoster: function (homeworkId, classId) {
            return get('/teacher/homework/' + encodeURIComponent(homeworkId) + '/roster',
                classId ? { classId: classId } : null).then(function (b) { return ensureOk(b); });
        },
        teacherHomeworkReview: function (submissionId, body) {
            return post('/teacher/submissions/' + encodeURIComponent(submissionId) + '/review', body || {})
                .then(function (b) { return ensureOk(b); });
        },
        teacherHomeworkScore: function (submissionId, body) {
            return post('/teacher/submissions/' + encodeURIComponent(submissionId) + '/score', body || {})
                .then(function (b) { return ensureOk(b); });
        },
        teacherExamRoster: function (examId, classId) {
            return get('/teacher/exam/' + encodeURIComponent(examId) + '/roster',
                classId ? { classId: classId } : null).then(function (b) { return ensureOk(b); });
        },
        teacherExamGradeView: function (attemptId) {
            return get('/teacher/exam/attempts/' + encodeURIComponent(attemptId) + '/grade')
                .then(function (b) { return ensureOk(b); });
        },
        teacherExamGrade: function (attemptId, body) {
            return post('/teacher/exam/attempts/' + encodeURIComponent(attemptId) + '/grade', body || {})
                .then(function (b) { return ensureOk(b); });
        },
        studentCourse: function (id) {
            return get('/student/courses/' + encodeURIComponent(id)).then(function (b) { return ensureOk(b); });
        },
        /** 按平台用户解析教师风采简档（课程负责人） */
        teacherProfileByUser: function (userId) {
            return getHos('/teacher-profile/by-user', { userId: userId })
                .then(function (b) { return ensureOk(b); });
        },
        homeworkDetail: function (id) {
            return get('/student/homework/' + encodeURIComponent(id)).then(function (b) { return ensureOk(b); });
        },
        homeworkResult: function (id) {
            return get('/student/homework/' + encodeURIComponent(id) + '/result').then(function (b) { return ensureOk(b); });
        },
        homeworkSaveAnswers: function (id, answers) {
            return put('/student/homework/' + encodeURIComponent(id) + '/answers', { answers: answers })
                .then(function (b) { return ensureOk(b); });
        },
        homeworkSubmit: function (id, body) {
            return post('/student/homework/' + encodeURIComponent(id) + '/submit', body || {})
                .then(function (b) { return ensureOk(b); });
        },
        homeworkRedoApply: function (id, reason) {
            return post('/student/homework/' + encodeURIComponent(id) + '/redo-apply', { reason: reason || '' })
                .then(function (b) { return ensureOk(b); });
        },
        examBrief: function (id) {
            return get('/student/exam/' + encodeURIComponent(id) + '/brief').then(function (b) { return ensureOk(b); });
        },
        examEnter: function (id) {
            return post('/student/exam/' + encodeURIComponent(id) + '/enter', {})
                .then(function (b) { return ensureOk(b); });
        },
        examPaper: function (attemptId) {
            return get('/student/exam/attempts/' + encodeURIComponent(attemptId) + '/paper')
                .then(function (b) { return ensureOk(b); });
        },
        examSaveAnswers: function (attemptId, answers) {
            return put('/student/exam/attempts/' + encodeURIComponent(attemptId) + '/answers', { answers: answers })
                .then(function (b) { return ensureOk(b); });
        },
        examHeartbeat: function (attemptId) {
            return post('/student/exam/attempts/' + encodeURIComponent(attemptId) + '/heartbeat', {})
                .then(function (b) { return ensureOk(b); });
        },
        examEvent: function (attemptId, eventType, detail) {
            return post('/student/exam/attempts/' + encodeURIComponent(attemptId) + '/event', {
                eventType: eventType,
                detail: detail || ''
            }).then(function (b) { return ensureOk(b); });
        },
        examSubmit: function (attemptId, body) {
            return post('/student/exam/attempts/' + encodeURIComponent(attemptId) + '/submit', body || {})
                .then(function (b) { return ensureOk(b); });
        },
        examResult: function (attemptId) {
            return get('/student/exam/attempts/' + encodeURIComponent(attemptId) + '/result')
                .then(function (b) { return ensureOk(b); });
        },
        examResultByExam: function (examId) {
            return get('/student/exam/' + encodeURIComponent(examId) + '/result')
                .then(function (b) { return ensureOk(b); });
        },
        topicBoard: function (courseId, tab, role) {
            var path = (role === 'TEACHER' ? '/teacher' : '/student')
                + '/courses/' + encodeURIComponent(courseId) + '/topics';
            return get(path, tab ? { tab: tab } : null).then(function (b) { return ensureOk(b); });
        },
        topicPublish: function (courseId, body, role) {
            var path = (role === 'TEACHER' ? '/teacher' : '/student')
                + '/courses/' + encodeURIComponent(courseId) + '/topics';
            return post(path, body || {}).then(function (b) { return ensureOk(b); });
        },
        topicDetail: function (topicId, role) {
            var path = (role === 'TEACHER' ? '/teacher' : '/student')
                + '/topics/' + encodeURIComponent(topicId);
            return get(path).then(function (b) { return ensureOk(b); });
        },
        topicReply: function (topicId, content, parentId, role) {
            var path = (role === 'TEACHER' ? '/teacher' : '/student')
                + '/topics/' + encodeURIComponent(topicId) + '/replies';
            return post(path, {
                content: content,
                parentId: parentId || null
            }).then(function (b) { return ensureOk(b); });
        },
        topicLike: function (topicId) {
            return post('/student/topics/' + encodeURIComponent(topicId) + '/like', {})
                .then(function (b) { return ensureOk(b); });
        },
        topicWatch: function (topicId) {
            return post('/student/topics/' + encodeURIComponent(topicId) + '/watch', {})
                .then(function (b) { return ensureOk(b); });
        },
        topicEssence: function (topicId) {
            return post('/teacher/topics/' + encodeURIComponent(topicId) + '/essence', {})
                .then(function (b) { return ensureOk(b); });
        },
        topicTop: function (topicId) {
            return post('/teacher/topics/' + encodeURIComponent(topicId) + '/top', {})
                .then(function (b) { return ensureOk(b); });
        },
        topicApprove: function (topicId) {
            return post('/teacher/topics/' + encodeURIComponent(topicId) + '/approve', {})
                .then(function (b) { return ensureOk(b); });
        },
        topicReject: function (topicId, reason) {
            return post('/teacher/topics/' + encodeURIComponent(topicId) + '/reject', { reason: reason || '' })
                .then(function (b) { return ensureOk(b); });
        },
        topicClose: function (topicId) {
            return post('/teacher/topics/' + encodeURIComponent(topicId) + '/close', {})
                .then(function (b) { return ensureOk(b); });
        },
        topicReopen: function (topicId) {
            return post('/teacher/topics/' + encodeURIComponent(topicId) + '/reopen', {})
                .then(function (b) { return ensureOk(b); });
        },
        topicDelete: function (topicId) {
            return del('/teacher/topics/' + encodeURIComponent(topicId))
                .then(function (b) { return ensureOk(b); });
        },
        replyDelete: function (replyId, role) {
            var path = (role === 'TEACHER' ? '/teacher' : '/student')
                + '/topics/replies/' + encodeURIComponent(replyId);
            return del(path).then(function (b) { return ensureOk(b); });
        },
        replyLike: function (replyId) {
            return post('/student/topics/replies/' + encodeURIComponent(replyId) + '/like', {})
                .then(function (b) { return ensureOk(b); });
        },
        groupMine: function (courseId) {
            return get('/student/courses/' + encodeURIComponent(courseId) + '/groups')
                .then(function (b) { return ensureOk(b); });
        },
        groupScheme: function (courseId, schemeId) {
            return get('/student/group/schemes/' + encodeURIComponent(schemeId), { courseId: courseId })
                .then(function (b) { return ensureOk(b); });
        },
        groupWork: function (workId) {
            return get('/student/group/works/' + encodeURIComponent(workId)).then(function (b) { return ensureOk(b); });
        },
        groupSubmit: function (workId, content) {
            return post('/student/group/works/' + encodeURIComponent(workId) + '/submit', { content: content })
                .then(function (b) { return ensureOk(b); });
        },
        groupJoin: function (courseId, schemeId, groupId) {
            return post('/student/group/schemes/' + encodeURIComponent(schemeId) + '/join?courseId='
                + encodeURIComponent(courseId), { groupId: groupId })
                .then(function (b) { return ensureOk(b); });
        },
        groupPeer: function (courseId, peer) {
            return post('/student/group/peers?courseId=' + encodeURIComponent(courseId), peer)
                .then(function (b) { return ensureOk(b); });
        },
        courseFiles: function (courseId) {
            return get('/student/courses/' + encodeURIComponent(courseId) + '/files')
                .then(function (b) { return ensureOk(b); });
        },
        fileContentUrl: function (fileId, inline) {
            return '/api/hoshealth/smart/student/files/' + encodeURIComponent(fileId)
                + '/content?inline=' + (inline ? 'true' : 'false');
        },
        messageOverview: function () {
            return get('/messages/overview').then(function (b) { return ensureOk(b); });
        },
        messageRooms: function () {
            return get('/messages/rooms').then(function (b) { return ensureOk(b); });
        },
        messageNotices: function (limit, months) {
            return get('/messages/notices', {
                limit: limit || 80,
                months: months == null ? 3 : months
            }).then(function (b) { return ensureOk(b); });
        },
        messageRoomFeed: function (classId, q) {
            return get('/messages/rooms/' + encodeURIComponent(classId) + '/feed', q || {})
                .then(function (b) { return ensureOk(b); });
        },
        messageDetail: function (id) {
            return get('/messages/' + encodeURIComponent(id)).then(function (b) { return ensureOk(b); });
        },
        markMessageRead: function (id) {
            return put('/messages/' + encodeURIComponent(id) + '/read').then(function (b) { return ensureOk(b); });
        },
        markRoomRead: function (classId) {
            return put('/messages/rooms/' + encodeURIComponent(classId) + '/read')
                .then(function (b) { return ensureOk(b); });
        },
        messageRoomMembers: function (classId) {
            return get('/messages/rooms/' + encodeURIComponent(classId) + '/members')
                .then(function (b) { return ensureOk(b); });
        },
        postClassChat: function (classId, content, opts) {
            var body = { content: content };
            if (opts && opts.mentionAll) {
                body.mentionAll = true;
            } else if (opts && opts.mentionUserIds && opts.mentionUserIds.length) {
                body.mentionUserIds = opts.mentionUserIds;
            }
            return post('/messages/rooms/' + encodeURIComponent(classId) + '/chat', body)
                .then(function (b) { return ensureOk(b); });
        }
    };

    function put(path, body) {
        var url = BASE + path;
        if (window.HosRequest && window.HosRequest.withLangParam) {
            url = window.HosRequest.withLangParam(url);
        }
        return fetch(url, {
            method: 'PUT',
            headers: Object.assign({ 'Content-Type': 'application/json' }, headers()),
            body: body ? JSON.stringify(body) : undefined,
            cache: 'no-store'
        }).then(parse);
    }

    function post(path, body) {
        var url = BASE + path;
        if (window.HosRequest && window.HosRequest.withLangParam) {
            url = window.HosRequest.withLangParam(url);
        }
        return fetch(url, {
            method: 'POST',
            headers: Object.assign({ 'Content-Type': 'application/json' }, headers()),
            body: JSON.stringify(body || {}),
            cache: 'no-store'
        }).then(parse);
    }

    function del(path) {
        var url = BASE + path;
        if (window.HosRequest && window.HosRequest.withLangParam) {
            url = window.HosRequest.withLangParam(url);
        }
        return fetch(url, {
            method: 'DELETE',
            headers: headers(),
            cache: 'no-store'
        }).then(parse);
    }
})(window);
