/**
 * 消息：通知 + 班级群同一会话列表；多班可筛选、可群内切换。
 */
(function (window) {
    var Ui = window.SmartUi;
    var Http = window.SmartHttp;
    var Ctx = window.SmartCourseContext;

    function filterFromHash() {
        var m = (location.hash || '').match(/[?&]filter=([^&]+)/);
        var f = m ? decodeURIComponent(m[1]) : '';
        return (f === 'notices' || f === 'rooms' || f === 'all') ? f : 'all';
    }

    function syncPageTitle(filter) {
        var titleEl = document.getElementById('smartPageTitle');
        if (!titleEl) {
            return;
        }
        if (filter === 'notices') {
            titleEl.textContent = Ui.t('smart.grid.notices', '通知');
        } else if (filter === 'rooms') {
            titleEl.textContent = Ui.t('smart.grid.chat', '群沟通');
        } else {
            titleEl.textContent = Ui.t('smart.mod.messages', '消息');
        }
    }

    function mount(root, ctx) {
        var state = {
            filter: filterFromHash(),
            view: 'inbox',
            rooms: [],
            notices: [],
            overview: {},
            noticeId: null,
            chatClassId: null,
            chatFeed: [],
            chatMembers: null,
            membersLoading: false,
            switcherOpen: false,
            emojiOpen: false,
            atOpen: false,
            atQuery: '',
            atStart: -1,
            atIndex: 0,
            mentionAll: false,
            mentionUserIds: [],
            draft: '',
            sending: false,
            courseScope: (Ctx && Ctx.id && Ctx.id()) ? 'course' : 'all',
            ctx: ctx
        };
        syncPageTitle(state.filter);

        root.innerHTML = '<div class="smart-msg" id="smartMsgRoot"><div class="smart-loading">' + Ui.t('smart.msg.load', '加载消息…') + '</div></div>';
        var box = root.querySelector('#smartMsgRoot');

        function paint() {
            if (state.view === 'chat') {
                paintChat(box, state, paint, openRoom, sendChat);
                return;
            }
            if (state.view === 'notice') {
                paintNoticeDetail(box, state, paint);
                return;
            }
            paintInbox(box, state, paint, openRoom, openNotice);
        }

        function openNotice(messageId) {
            state.view = 'notice';
            state.noticeId = messageId;
            state.noticeDetail = null;
            paint();
            Promise.all([
                Http.messageDetail(messageId),
                Http.markMessageRead(messageId).catch(function () { return null; })
            ]).then(function (pair) {
                state.noticeDetail = pair[0];
                if (state.view === 'notice') {
                    paint();
                }
                refreshMeta(state);
                // 已读后刷新列表角标
                return Http.messageNotices(80, 3).then(function (list) {
                    state.notices = list || [];
                }).catch(function () { /* ignore */ });
            }).catch(function (err) {
                if (state.view === 'notice') {
                    box.innerHTML = Ui.emptyError(err)
                        + '<button type="button" class="smart-btn is-ghost" id="smartMsgBackInbox">' + Ui.t('smart.back', '返回') + '</button>';
                    bindOnce(box, '#smartMsgBackInbox', function () {
                        state.view = 'inbox';
                        paint();
                    });
                }
            });
        }

        function openRoom(classId) {
            state.view = 'chat';
            state.chatClassId = Number(classId);
            state.chatFeed = [];
            state.chatMembers = null;
            state.switcherOpen = false;
            state.emojiOpen = false;
            state.atOpen = false;
            state.atQuery = '';
            state.atStart = -1;
            state.atIndex = 0;
            state.mentionAll = false;
            state.mentionUserIds = [];
            state.draft = '';
            state.sending = false;
            paint();
            loadRoomMembers(state, Number(classId), null);
            Promise.all([
                Http.messageRoomFeed(classId, { limit: 80 }),
                Http.markRoomRead(classId).catch(function () { return null; })
            ]).then(function (pair) {
                state.chatFeed = pair[0] || [];
                if (state.view === 'chat' && Number(state.chatClassId) === Number(classId)) {
                    paint();
                }
                refreshMeta(state);
            }).catch(function (err) {
                if (state.view === 'chat') {
                    box.innerHTML = Ui.emptyError(err)
                        + '<button type="button" class="smart-btn is-ghost" id="smartMsgBackInbox">' + Ui.t('smart.back', '返回') + '</button>';
                    bindOnce(box, '#smartMsgBackInbox', function () {
                        state.view = 'inbox';
                        paint();
                    });
                }
            });
        }

        function sendChat() {
            var input = box.querySelector('#smartChatInput');
            var content = (input && input.value || state.draft || '').trim();
            if (!content || !state.chatClassId || state.sending) {
                return;
            }
            var pruned = pruneMentions(content, state.mentionAll, state.mentionUserIds, flatMembers(state));
            state.sending = true;
            state.draft = '';
            state.emojiOpen = false;
            state.atOpen = false;
            state.mentionAll = false;
            state.mentionUserIds = [];
            paint();
            Http.postClassChat(state.chatClassId, content, pruned).then(function () {
                return Http.messageRoomFeed(state.chatClassId, { limit: 80 });
            }).then(function (feed) {
                state.chatFeed = feed || [];
                state.sending = false;
                paint();
            }).catch(function (err) {
                state.sending = false;
                state.draft = content;
                state.mentionAll = pruned.mentionAll;
                state.mentionUserIds = pruned.mentionUserIds || [];
                paint();
                Ui.alert(err.message || Ui.t('smart.msg.sendFail', '发送失败'));
            });
        }

        Promise.all([
            Http.messageOverview().catch(function () { return {}; }),
            Http.messageRooms().catch(function () { return []; }),
            Http.messageNotices(80, 3).catch(function () { return []; })
        ]).then(function (pack) {
            state.overview = pack[0] || {};
            state.rooms = pack[1] || [];
            state.notices = pack[2] || [];
            paint();
        }).catch(function (err) {
            box.innerHTML = Ui.emptyError(err);
        });
    }

    function refreshMeta(state) {
        Promise.all([
            Http.messageOverview().catch(function () { return state.overview; }),
            Http.messageRooms().catch(function () { return state.rooms; })
        ]).then(function (pack) {
            state.overview = pack[0] || state.overview;
            state.rooms = pack[1] || state.rooms;
        });
    }

    function bindOnce(root, sel, fn) {
        var el = root.querySelector(sel);
        if (el) {
            el.addEventListener('click', fn);
        }
    }

    function noticeUnread(state) {
        var o = state.overview || {};
        return Number(o.unreadNotices || o.unreadCourseNotice || 0) || 0;
    }

    function roomUnreadTotal(state) {
        var o = state.overview || {};
        if (o.unreadRooms != null) {
            return Number(o.unreadRooms) || 0;
        }
        return (state.rooms || []).reduce(function (n, r) { return n + (r.unread || 0); }, 0);
    }

    function currentRoom(state) {
        var id = Number(state.chatClassId);
        return (state.rooms || []).filter(function (r) { return Number(r.classId) === id; })[0] || null;
    }

    function groupRooms(rooms) {
        var groups = [];
        var map = {};
        (rooms || []).forEach(function (r) {
            var key = String(r.courseId || r.courseName || '0');
            if (!map[key]) {
                map[key] = {
                    key: key,
                    courseId: r.courseId,
                    courseName: r.courseName || Ui.t('smart.msg.course', '课程'),
                    rooms: []
                };
                groups.push(map[key]);
            }
            map[key].rooms.push(r);
        });
        return groups;
    }

    /** 班号多为数字时取末两位，避免头像全是「2」。 */
    function roomGlyph(name) {
        var s = String(name || Ui.t('smart.msg.class', '班')).trim();
        if (!s) {
            return Ui.t('smart.msg.class', '班');
        }
        if (/^\d+$/.test(s) && s.length >= 2) {
            return s.slice(-2);
        }
        return s.slice(0, 1);
    }

    function visibleRooms(state) {
        var rooms = state.rooms || [];
        var cid = Ctx && Ctx.id ? Ctx.id() : '';
        if (state.courseScope !== 'course' || !cid) {
            return rooms;
        }
        return rooms.filter(function (r) {
            return String(r.courseId) === String(cid);
        });
    }

    function visibleNotices(state) {
        var list = state.notices || [];
        var cid = Ctx && Ctx.id ? Ctx.id() : '';
        if (state.courseScope !== 'course' || !cid) {
            return list;
        }
        return list.filter(function (n) {
            return String(n.courseId) === String(cid);
        });
    }

    /** 解析时间字符串为可比较数值（越大越新）。 */
    function timeScore(text) {
        if (!text) {
            return 0;
        }
        var t = Date.parse(String(text).replace(/-/g, '/').replace('T', ' '));
        return isNaN(t) ? 0 : t;
    }

    function buildInboxRows(state) {
        var filter = state.filter;
        var rows = [];
        if (filter === 'all' || filter === 'notices') {
            visibleNotices(state).forEach(function (n) {
                rows.push({
                    kind: 'notice',
                    sort: timeScore(n.createTime),
                    notice: n
                });
            });
        }
        if (filter === 'all' || filter === 'rooms') {
            visibleRooms(state).forEach(function (r) {
                rows.push({
                    kind: 'room',
                    sort: timeScore(r.lastTime),
                    room: r
                });
            });
        }
        rows.sort(function (a, b) {
            return b.sort - a.sort;
        });
        return rows;
    }

    function renderNoticeConv(n) {
        var title = n.title || Ui.t('smart.msg.notice', '通知');
        var sub = n.summary || n.typeLabel || Ui.t('smart.msg.noticeHint', '作业、考试与课程提醒');
        var meta = [n.courseName, n.className, shortTime(n.createTime)].filter(Boolean).join(' · ');
        return '<button type="button" class="smart-conv is-notice' + (n.read ? '' : ' is-unread') + '" data-mid="'
            + n.messageId + '">'
            + '<span class="smart-conv-av is-bell" aria-hidden="true">' + Ui.t('smart.msg.noticeAv', '通') + '</span>'
            + '<span class="smart-conv-body">'
            + '<span class="smart-conv-top"><b>' + Ui.escapeHtml(title) + '</b>'
            + (n.read ? '' : '<i class="smart-conv-badge">1</i>')
            + '</span>'
            + '<span class="smart-conv-sub">' + Ui.escapeHtml(sub) + '</span>'
            + (meta ? '<span class="smart-conv-meta">' + Ui.escapeHtml(meta) + '</span>' : '')
            + '</span></button>';
    }

    function renderRoomConv(r) {
        var role = r.myRole === 'TEACHER' ? Ui.t('smart.msg.teach', '授课') : Ui.t('smart.msg.study', '在读');
        var sub = r.lastSummary || Ui.t('smart.msg.noChat', '暂无消息');
        var meta = [r.courseName, role, r.termName, shortTime(r.lastTime)].filter(Boolean).join(' · ');
        return '<button type="button" class="smart-conv' + (r.unread ? ' is-unread' : '') + '" data-cid="'
            + r.classId + '">'
            + '<span class="smart-conv-av">' + Ui.escapeHtml(roomGlyph(r.className)) + '</span>'
            + '<span class="smart-conv-body">'
            + '<span class="smart-conv-top"><b>' + Ui.escapeHtml(r.className || Ui.t('smart.msg.class', '班级')) + '</b>'
            + (r.unread ? '<i class="smart-conv-badge">' + Math.min(99, r.unread) + '</i>' : '')
            + '</span>'
            + '<span class="smart-conv-sub">' + Ui.escapeHtml(sub) + '</span>'
            + '<span class="smart-conv-meta">' + Ui.escapeHtml(meta) + '</span>'
            + '</span></button>';
    }

    function paintInbox(box, state, paint, openRoom, openNotice) {
        var rooms = visibleRooms(state);
        var notices = visibleNotices(state);
        var nUnread = notices.filter(function (n) { return !n.read; }).length
            || noticeUnread(state);
        var rUnread = rooms.reduce(function (n, r) { return n + (r.unread || 0); }, 0);
        var filter = state.filter;
        var cur = Ctx && Ctx.get ? Ctx.get() : null;
        var html = '';
        if (cur) {
            html += '<div class="smart-seg smart-msg-scope" role="tablist">'
                + '<button type="button" data-course-scope="course" class="'
                + (state.courseScope === 'course' ? 'is-on' : '') + '">'
                + Ui.escapeHtml(Ui.t('smart.msg.thisCourse', '本课')) + '</button>'
                + '<button type="button" data-course-scope="all" class="'
                + (state.courseScope === 'all' ? 'is-on' : '') + '">'
                + Ui.escapeHtml(Ui.t('smart.msg.allCourses', '全部')) + '</button>'
                + '</div>';
            if (state.courseScope === 'course') {
                html += '<p class="smart-cal-scope-hint">' + Ui.escapeHtml(cur.courseName || '') + '</p>';
            }
        }
        html += '<div class="smart-msg-filters" role="tablist">'
            + filterBtn('all', Ui.t('smart.msg.filterAll', '全部'), 0, filter)
            + filterBtn('notices', Ui.t('smart.msg.filterNotices', '通知'), nUnread, filter)
            + filterBtn('rooms', Ui.t('smart.msg.filterRooms', '群沟通'), rUnread, filter)
            + '</div>';
        html += '<div class="smart-msg-list">';

        var rows = buildInboxRows(state);
        if (!rows.length) {
            var emptyTitle = Ui.t('smart.msg.emptyInbox', '暂无消息');
            var emptyHint = Ui.t('smart.msg.emptyInboxHint', '班级群与近三月课程通知会出现在这里');
            if (filter === 'notices') {
                emptyTitle = Ui.t('smart.msg.noNotices', '暂无通知');
                emptyHint = Ui.t('smart.msg.noNoticesHint3m', '近三个月暂无课程通知');
            } else if (filter === 'rooms') {
                emptyTitle = Ui.t('smart.msg.noRooms', '暂无班级群');
                emptyHint = state.courseScope === 'course'
                    ? Ui.t('smart.msg.noRoomsCourse', '当前课程暂无班级群，可切到「全部」')
                    : Ui.t('smart.msg.noRoomsHint', '入班或授课后会出现班级群');
            }
            html += Ui.empty(emptyTitle, emptyHint);
        } else {
            rows.forEach(function (row) {
                if (row.kind === 'notice') {
                    html += renderNoticeConv(row.notice);
                } else {
                    html += renderRoomConv(row.room);
                }
            });
        }

        html += '</div>';
        box.innerHTML = html;

        box.querySelectorAll('.smart-msg-scope [data-course-scope]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                state.courseScope = btn.getAttribute('data-course-scope') || 'all';
                paint();
            });
        });
        box.querySelectorAll('.smart-msg-filters [data-filter]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                state.filter = btn.getAttribute('data-filter') || 'all';
                syncPageTitle(state.filter);
                paint();
            });
        });
        box.querySelectorAll('[data-mid]').forEach(function (el) {
            el.addEventListener('click', function () {
                openNotice(el.getAttribute('data-mid'));
            });
        });
        box.querySelectorAll('[data-cid]').forEach(function (el) {
            el.addEventListener('click', function () {
                openRoom(el.getAttribute('data-cid'));
            });
        });
    }

    function filterBtn(id, label, badge, current) {
        return '<button type="button" class="' + (current === id ? 'is-on' : '') + '" data-filter="' + id + '">'
            + Ui.escapeHtml(label)
            + (badge ? '<i>' + Math.min(99, badge) + '</i>' : '')
            + '</button>';
    }

    function paintNoticeDetail(box, state, paint) {
        function backInbox() {
            state.view = 'inbox';
            state.noticeDetail = null;
            state.noticeId = null;
            paint();
        }
        var n = state.noticeDetail;
        if (!n) {
            box.innerHTML = '<button type="button" class="smart-back-inline" id="smartMsgBackInbox">'
                + Ui.t('smart.msg.backInbox', '‹ 返回消息') + '</button>'
                + '<div class="smart-loading">' + Ui.t('smart.msg.loadDetail', '加载详情…') + '</div>';
            bindOnce(box, '#smartMsgBackInbox', backInbox);
            return;
        }
        var html = '<button type="button" class="smart-back-inline" id="smartMsgBackInbox">'
            + Ui.t('smart.msg.backInbox', '‹ 返回消息') + '</button>';
        html += '<div class="smart-card">';
        html += '<div class="smart-card-title">' + Ui.escapeHtml(n.title || Ui.t('smart.msg.notice', '通知')) + '</div>';
        html += '<div class="smart-card-meta" style="margin-top:.1rem;">'
            + Ui.escapeHtml([n.courseName, n.className, n.createTime, n.senderName].filter(Boolean).join(' · '))
            + '</div>';
        html += '<div class="smart-msg-body">'
            + Ui.escapeHtml(n.bodyText || n.content || n.summary || '')
            + '</div>';
        if (n.templateBlocks && n.templateBlocks.length) {
            html += '<div class="smart-msg-blocks">';
            n.templateBlocks.forEach(function (b) {
                html += '<div><span>' + Ui.escapeHtml(b.label) + '</span><b>'
                    + Ui.escapeHtml(b.value) + '</b></div>';
            });
            html += '</div>';
        }
        if (n.linkPath) {
            var href = n.linkPath.indexOf('/tcpc') === 0 || n.linkPath.indexOf('http') === 0
                ? n.linkPath
                : ('/tcpc' + (n.linkPath.charAt(0) === '/' ? '' : '/') + n.linkPath);
            html += '<a class="smart-btn" style="margin-top:.2rem;" href="'
                + Ui.escapeHtml(href) + '">' + Ui.t('btn.more', '更多') + '</a>';
        }
        html += '</div>';
        box.innerHTML = html;
        bindOnce(box, '#smartMsgBackInbox', backInbox);
    }

    var CHAT_EMOJIS = [
        '😀', '😁', '😂', '🤣', '😊', '😇', '🙂', '😉',
        '😍', '🥰', '😘', '😗', '😋', '😜', '🤗', '🤔',
        '🤨', '😐', '😑', '😶', '🙄', '😏', '😣', '😥',
        '😮', '😯', '😪', '😫', '😴', '😌', '😛', '😝',
        '😒', '😓', '😔', '😕', '🙃', '😲', '🙁', '😖',
        '😞', '😟', '😤', '😢', '😭', '😨', '😩', '🤯',
        '😬', '😰', '😱', '😳', '🤪', '😵', '😡', '😠',
        '😷', '🤒', '🤕', '🤢', '👍', '👎', '👏', '🙏',
        '💪', '✌️', '🤝', '❤️', '💔', '💯', '⭐', '✨',
        '🔥', '🎉', '🎊', '✅', '❌', '⚠️', '📌', '📚'
    ];

    function avatarUrl(src) {
        if (window.HosAvatar && window.HosAvatar.resolve) {
            return window.HosAvatar.resolve(src);
        }
        return (src && String(src).trim()) || '/static/hoshealth/images/avatar3.png';
    }

    function shortTime(text) {
        if (!text) {
            return '';
        }
        var s = String(text).replace('T', ' ');
        if (s.length >= 16) {
            return s.slice(5, 16);
        }
        return s;
    }

    function chatText(m) {
        return String(m.bodyText || m.content || m.summary || '').trim();
    }

    function loadRoomMembers(state, classId, done) {
        if (!classId || !Http.messageRoomMembers) {
            if (done) {
                done();
            }
            return;
        }
        if (state.chatMembers && Number(state.chatMembers.classId) === Number(classId) && !state.membersLoading) {
            if (done) {
                done();
            }
            return;
        }
        state.membersLoading = true;
        Http.messageRoomMembers(classId).then(function (board) {
            if (Number(state.chatClassId) !== Number(classId)) {
                return;
            }
            state.chatMembers = board || null;
            state.membersLoading = false;
            if (done) {
                done();
            }
        }).catch(function () {
            if (Number(state.chatClassId) === Number(classId)) {
                state.membersLoading = false;
            }
            if (done) {
                done();
            }
        });
    }

    function flatMembers(state) {
        var board = state.chatMembers || {};
        var meId = Number(localStorage.getItem('hosUserId') || 0);
        var rows = [];
        var seen = {};
        function push(m, role) {
            var id = Number(m && m.userId);
            if (!id || seen[id] || id === meId) {
                return;
            }
            seen[id] = true;
            rows.push({
                userId: id,
                name: String((m.userName || ('用户' + id))).trim(),
                roleLabel: m.roleLabel || role || '',
                avatar: m.avatar || ''
            });
        }
        (board.teachers || []).forEach(function (m) { push(m, '老师'); });
        (board.students || []).forEach(function (m) { push(m, '学生'); });
        return rows;
    }

    function detectAtQuery(text, caret) {
        var raw = String(text || '');
        var pos = Math.max(0, Math.min(Number(caret) || 0, raw.length));
        var i = pos - 1;
        while (i >= 0) {
            var ch = raw.charAt(i);
            if (ch === '@') {
                var prev = i === 0 ? ' ' : raw.charAt(i - 1);
                if (prev === ' ' || prev === '\n' || prev === '\t' || i === 0) {
                    return { start: i, query: raw.slice(i + 1, pos) };
                }
                return null;
            }
            if (ch === ' ' || ch === '\n' || ch === '\t') {
                return null;
            }
            i -= 1;
        }
        return null;
    }

    function pruneMentions(content, mentionAll, mentionUserIds, members) {
        var text = String(content || '');
        var all = text.indexOf('@所有人') >= 0;
        var ids = [];
        var map = {};
        (members || []).forEach(function (m) {
            map[Number(m.userId)] = m.name;
        });
        (mentionUserIds || []).forEach(function (id) {
            var name = map[Number(id)];
            if (name && text.indexOf('@' + name) >= 0) {
                ids.push(Number(id));
            }
        });
        return { mentionAll: all, mentionUserIds: all ? [] : ids };
    }

    function mentionSegments(m) {
        var text = chatText(m);
        if (!text) {
            return [];
        }
        var tokens = [];
        if (m.mentionAll) {
            tokens.push('@所有人');
        }
        (m.mentions || []).forEach(function (u) {
            var n = String((u && u.name) || '').trim();
            if (n) {
                var t = '@' + n;
                if (tokens.indexOf(t) < 0) {
                    tokens.push(t);
                }
            }
        });
        if (tokens.indexOf('@所有人') < 0 && text.indexOf('@所有人') >= 0) {
            tokens.unshift('@所有人');
        }
        tokens.sort(function (a, b) { return b.length - a.length; });
        if (!tokens.length) {
            return [{ text: text, mention: false }];
        }
        var segs = [];
        var rest = text;
        while (rest.length) {
            var at = -1;
            var hit = null;
            tokens.forEach(function (token) {
                var i = rest.indexOf(token);
                if (i < 0) {
                    return;
                }
                if (at < 0 || i < at || (i === at && token.length > (hit ? hit.length : 0))) {
                    at = i;
                    hit = token;
                }
            });
            if (at < 0 || !hit) {
                segs.push({ text: rest, mention: false });
                break;
            }
            if (at > 0) {
                segs.push({ text: rest.slice(0, at), mention: false });
            }
            segs.push({ text: hit, mention: true });
            rest = rest.slice(at + hit.length);
        }
        return segs;
    }

    function renderBubbleHtml(m) {
        return mentionSegments(m).map(function (seg) {
            if (seg.mention) {
                return '<span class="smart-at">' + Ui.escapeHtml(seg.text) + '</span>';
            }
            return Ui.escapeHtml(seg.text);
        }).join('');
    }

    function atCandidates(state) {
        var q = String(state.atQuery || '').trim().toLowerCase();
        var rows = flatMembers(state);
        if (!q) {
            return rows.slice(0, 24);
        }
        return rows.filter(function (m) {
            return String(m.name || '').toLowerCase().indexOf(q) >= 0
                || String(m.roleLabel || '').toLowerCase().indexOf(q) >= 0;
        }).slice(0, 24);
    }

    function showAtAll(state) {
        var q = String(state.atQuery || '').trim().toLowerCase();
        if (!q) {
            return true;
        }
        return '所有人'.indexOf(q) >= 0 || q === 'all' || q.indexOf('every') === 0;
    }

    function renderAtPanel(state) {
        var showAll = showAtAll(state);
        var list = atCandidates(state);
        var html = '<div class="smart-at-panel" id="smartAtPanel" role="listbox">'
            + (showAll
                ? ('<button type="button" class="smart-at-item is-all" data-at-all="1">'
                    + '<span class="smart-at-glyph">全</span>'
                    + '<span class="smart-at-meta"><b>' + Ui.t('smart.msg.atAll', '所有人') + '</b>'
                    + '<em>' + Ui.t('smart.msg.atAllHint', '提醒本班全体成员') + '</em></span></button>')
                : '');
        list.forEach(function (m) {
            html += '<button type="button" class="smart-at-item" data-at-uid="' + m.userId + '">'
                + '<img class="smart-at-av" src="' + Ui.escapeHtml(avatarUrl(m.avatar)) + '" alt="">'
                + '<span class="smart-at-meta"><b>' + Ui.escapeHtml(m.name) + '</b>'
                + '<em>' + Ui.escapeHtml(m.roleLabel || '') + '</em></span></button>';
        });
        if (!showAll && !list.length) {
            html += '<p class="smart-at-empty">'
                + (state.membersLoading
                    ? Ui.t('smart.msg.loadMembers', '加载通讯录…')
                    : Ui.t('smart.msg.noMember', '没有匹配的成员'))
                + '</p>';
        }
        html += '</div>';
        return html;
    }

    function replaceAtToken(state, token, paint) {
        var text = String(state.draft || '');
        var start = state.atStart >= 0 ? state.atStart : text.length;
        var end = text.length;
        try {
            var input = document.querySelector('#smartChatInput');
            if (input && typeof input.selectionStart === 'number') {
                end = input.selectionStart;
            }
        } catch (e) { /* ignore */ }
        state.draft = text.slice(0, start) + token + ' ' + text.slice(end);
        state._restoreCaret = start + token.length + 1;
        state.atOpen = false;
        state.atQuery = '';
        state.atStart = -1;
        paint();
    }

    function paintChat(box, state, paint, openRoom, sendChat) {
        var room = currentRoom(state);
        var className = (room && room.className) || Ui.t('smart.msg.filterRooms', '班级群');
        var courseName = (room && room.courseName) || '';
        var termName = (room && room.termName) || '';
        var members = room && room.memberCount ? (room.memberCount + ' ' + Ui.t('smart.msg.people', '人')) : '';
        var meId = Number(localStorage.getItem('hosUserId') || 0);
        var feed = (state.chatFeed || []).filter(function (m) {
            return !!chatText(m);
        });

        var html = '<div class="smart-chat-shell">'
            + '<div class="smart-chat-head">'
            + '<button type="button" class="smart-chat-back" id="smartMsgBackInbox" aria-label="'
            + Ui.escapeHtml(Ui.t('smart.back', '返回')) + '">‹</button>'
            + '<div class="smart-chat-titles">'
            + '<button type="button" class="smart-chat-switch" id="smartChatSwitch">'
            + '<b>' + Ui.escapeHtml(className) + '</b><span>' + Ui.t('smart.msg.switch', '切换') + '</span></button>'
            + '<div class="smart-chat-sub">'
            + Ui.escapeHtml([members, courseName, termName].filter(Boolean).join(' · '))
            + '</div></div></div>';

        html += '<div class="smart-chat" id="smartChatFeed">';
        if (!feed.length) {
            html += '<div class="smart-empty" style="padding:.4rem;">'
                + '<strong>' + Ui.t('smart.msg.emptyChat', '还没有发言，打个招呼吧') + '</strong></div>';
        } else {
            feed.forEach(function (m) {
                var mine = meId && Number(m.senderUserId) === meId;
                var name = m.senderName || Ui.t('smart.msg.peer', '同学');
                var role = m.senderIdentityLabel || '';
                var av = avatarUrl(m.senderAvatar);
                var hit = !!m.mentioned;
                html += '<div class="smart-bubble-row' + (mine ? ' is-mine' : '') + (hit ? ' is-hit' : '') + '">'
                    + '<img class="smart-chat-av" src="' + Ui.escapeHtml(av) + '" alt="" loading="lazy">'
                    + '<div class="smart-bubble-col">'
                    + (mine ? '' : ('<div class="smart-bubble-who"><b>' + Ui.escapeHtml(name) + '</b>'
                        + (role ? '<em>' + Ui.escapeHtml(role) + '</em>' : '')
                        + (hit ? '<i class="smart-hit-tag">' + Ui.t('smart.msg.mentionedYou', '提到了你') + '</i>' : '')
                        + '</div>'))
                    + '<div class="smart-bubble' + (hit ? ' is-hit' : '') + '">' + renderBubbleHtml(m) + '</div>'
                    + '<time class="smart-bubble-time">' + Ui.escapeHtml(shortTime(m.createTime)) + '</time>'
                    + '</div></div>';
            });
        }
        html += '</div>';

        html += '<div class="smart-compose">'
            + (state.atOpen ? renderAtPanel(state) : '')
            + (state.emojiOpen ? ('<div class="smart-emoji-panel" id="smartEmojiPanel" role="listbox" aria-label="'
                + Ui.escapeHtml(Ui.t('smart.msg.emoji', '表情')) + '">'
                + CHAT_EMOJIS.map(function (e) {
                    return '<button type="button" class="smart-emoji-item" data-emoji="'
                        + e + '">' + e + '</button>';
                }).join('')
                + '</div>') : '')
            + '<textarea id="smartChatInput" class="smart-compose-input" rows="2" maxlength="2000" placeholder="'
            + Ui.escapeHtml(Ui.t('smart.msg.placeholderAt', '说点什么，@ 可提及同学…')) + '">'
            + Ui.escapeHtml(state.draft || '') + '</textarea>'
            + '<div class="smart-compose-ops">'
            + '<button type="button" class="smart-compose-tool' + (state.atOpen ? ' is-on' : '')
            + '" id="smartChatAt" aria-label="@">@</button>'
            + '<button type="button" class="smart-compose-tool' + (state.emojiOpen ? ' is-on' : '')
            + '" id="smartChatEmoji" aria-label="' + Ui.escapeHtml(Ui.t('smart.msg.emoji', '表情')) + '">☺</button>'
            + '<span class="smart-compose-hint">' + Ui.t('smart.msg.sendHintAt', '@ 提及 · 回车发送') + '</span>'
            + '<button type="button" id="smartChatSend" class="smart-btn smart-compose-send"'
            + (state.sending || !(state.draft || '').trim() ? ' disabled' : '') + '>'
            + (state.sending ? Ui.t('btn.sending', '发送中...') : Ui.t('btn.send', '发送'))
            + '</button></div></div></div>';

        if (state.switcherOpen) {
            html += paintSwitcher(state);
        }

        box.innerHTML = html;
        var feedEl = box.querySelector('#smartChatFeed');
        if (feedEl) {
            feedEl.scrollTop = feedEl.scrollHeight;
        }
        box.querySelectorAll('.smart-chat-av, .smart-at-av').forEach(function (img) {
            img.onerror = function () {
                this.onerror = null;
                this.src = '/static/hoshealth/images/avatar3.png';
            };
        });

        bindOnce(box, '#smartMsgBackInbox', function () {
            state.view = 'inbox';
            state.switcherOpen = false;
            state.emojiOpen = false;
            state.atOpen = false;
            paint();
        });
        bindOnce(box, '#smartChatSwitch', function () {
            state.switcherOpen = !state.switcherOpen;
            state.emojiOpen = false;
            state.atOpen = false;
            paint();
        });
        bindOnce(box, '#smartChatAt', function () {
            var input = box.querySelector('#smartChatInput');
            var cur = input ? input.value : (state.draft || '');
            var pos = input && typeof input.selectionStart === 'number' ? input.selectionStart : cur.length;
            var needAt = !(pos > 0 && cur.charAt(pos - 1) === '@');
            state.draft = needAt ? (cur.slice(0, pos) + '@' + cur.slice(pos)) : cur;
            state.emojiOpen = false;
            state.atOpen = true;
            state.atStart = needAt ? pos : pos - 1;
            state.atQuery = '';
            state.atIndex = 0;
            loadRoomMembers(state, state.chatClassId, function () {
                if (state.view === 'chat' && state.atOpen) {
                    var ta = box.querySelector('#smartChatInput');
                    if (ta) {
                        state.draft = ta.value;
                        state._restoreCaret = ta.selectionStart;
                    }
                    paint();
                }
            });
            paint();
        });
        bindOnce(box, '#smartChatEmoji', function () {
            var input = box.querySelector('#smartChatInput');
            if (input) {
                state.draft = input.value;
            }
            state.emojiOpen = !state.emojiOpen;
            state.atOpen = false;
            paint();
        });
        bindOnce(box, '#smartChatSend', function () {
            var input = box.querySelector('#smartChatInput');
            if (input) {
                state.draft = input.value;
            }
            sendChat();
        });
        box.querySelectorAll('[data-at-all]').forEach(function (el) {
            el.addEventListener('click', function () {
                state.mentionAll = true;
                state.mentionUserIds = [];
                replaceAtToken(state, '@所有人', paint);
            });
        });
        box.querySelectorAll('[data-at-uid]').forEach(function (el) {
            el.addEventListener('click', function () {
                var uid = Number(el.getAttribute('data-at-uid'));
                var hit = flatMembers(state).filter(function (m) {
                    return Number(m.userId) === uid;
                })[0];
                if (!hit) {
                    return;
                }
                state.mentionAll = false;
                if (state.mentionUserIds.indexOf(uid) < 0) {
                    state.mentionUserIds = state.mentionUserIds.concat(uid);
                }
                replaceAtToken(state, '@' + hit.name, paint);
            });
        });
        var input = box.querySelector('#smartChatInput');
        if (input) {
            input.addEventListener('input', function () {
                var caret = typeof input.selectionStart === 'number' ? input.selectionStart : input.value.length;
                state.draft = input.value;
                var pruned = pruneMentions(state.draft, state.mentionAll, state.mentionUserIds, flatMembers(state));
                state.mentionAll = pruned.mentionAll;
                state.mentionUserIds = pruned.mentionUserIds;
                var hit = detectAtQuery(state.draft, caret);
                var wantAt = !!(hit && String(hit.query || '').indexOf(' ') < 0);
                var changed = false;
                if (wantAt) {
                    changed = !state.atOpen || state.atQuery !== hit.query || state.atStart !== hit.start;
                    state.atOpen = true;
                    state.atStart = hit.start;
                    state.atQuery = hit.query;
                    state.emojiOpen = false;
                    loadRoomMembers(state, state.chatClassId, function () {
                        if (state.view === 'chat' && state.atOpen) {
                            state._restoreCaret = caret;
                            paint();
                        }
                    });
                } else if (state.atOpen) {
                    state.atOpen = false;
                    changed = true;
                }
                if (changed) {
                    state._restoreCaret = caret;
                    paint();
                    return;
                }
                var sendBtn = box.querySelector('#smartChatSend');
                if (sendBtn && !state.sending) {
                    sendBtn.disabled = !String(state.draft || '').trim();
                }
            });
            input.addEventListener('keydown', function (e) {
                if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
                    e.preventDefault();
                    state.draft = input.value;
                    sendChat();
                }
            });
            input.addEventListener('focus', function () {
                if (state.emojiOpen) {
                    state.draft = input.value;
                    state.emojiOpen = false;
                    paint();
                }
            });
            var restore = state._restoreCaret;
            state._restoreCaret = null;
            if (!state.emojiOpen) {
                try {
                    input.focus();
                    var pos = typeof restore === 'number' ? restore : input.value.length;
                    input.setSelectionRange(pos, pos);
                } catch (e) { /* ignore */ }
            }
        }
        box.querySelectorAll('[data-emoji]').forEach(function (el) {
            el.addEventListener('click', function () {
                var emoji = el.getAttribute('data-emoji') || '';
                var ta = box.querySelector('#smartChatInput');
                var cur = ta ? ta.value : (state.draft || '');
                var start = ta && typeof ta.selectionStart === 'number' ? ta.selectionStart : cur.length;
                var end = ta && typeof ta.selectionEnd === 'number' ? ta.selectionEnd : cur.length;
                state.draft = cur.slice(0, start) + emoji + cur.slice(end);
                state.emojiOpen = false;
                paint();
            });
        });
        if (feedEl) {
            feedEl.addEventListener('click', function () {
                if (state.emojiOpen || state.atOpen) {
                    var ta = box.querySelector('#smartChatInput');
                    if (ta) {
                        state.draft = ta.value;
                    }
                    state.emojiOpen = false;
                    state.atOpen = false;
                    paint();
                }
            });
        }
        bindOnce(box, '#smartSwitcherMask', function () {
            state.switcherOpen = false;
            paint();
        });
        box.querySelectorAll('[data-switch-cid]').forEach(function (el) {
            el.addEventListener('click', function () {
                var cid = el.getAttribute('data-switch-cid');
                state.switcherOpen = false;
                openRoom(cid);
            });
        });
    }

    function paintSwitcher(state) {
        var cur = Number(state.chatClassId);
        var rooms = state.rooms || [];
        var html = '<div class="smart-switcher" id="smartSwitcher">'
            + '<div class="smart-switcher-mask" id="smartSwitcherMask"></div>'
            + '<div class="smart-switcher-sheet" role="dialog" aria-label="' + Ui.escapeHtml(Ui.t('smart.msg.switchTitle', '切换班级群')) + '">'
            + '<div class="smart-switcher-handle"></div>'
            + '<div class="smart-switcher-title">' + Ui.t('smart.msg.switchTitle', '切换班级群') + '</div>';
        if (!rooms.length) {
            html += '<div class="smart-empty">' + Ui.t('smart.msg.noRooms', '暂无班级群') + '</div>';
        } else {
            groupRooms(rooms).forEach(function (g) {
                html += '<div class="smart-conv-group">' + Ui.escapeHtml(g.courseName) + '</div>';
                g.rooms.forEach(function (r) {
                    var on = Number(r.classId) === cur;
                    html += '<button type="button" class="smart-switcher-item' + (on ? ' is-on' : '') + '" data-switch-cid="'
                        + r.classId + '">'
                        + '<span><b>' + Ui.escapeHtml(r.className || Ui.t('smart.msg.class', '班级')) + '</b>'
                        + '<i>' + Ui.escapeHtml(r.termName || (r.myRole === 'TEACHER' ? Ui.t('smart.msg.teach', '授课') : Ui.t('smart.msg.study', '在读'))) + '</i></span>'
                        + (r.unread ? '<em>' + Math.min(99, r.unread) + '</em>' : (on ? '<em class="is-cur">' + Ui.t('smart.msg.current', '当前') + '</em>' : ''))
                        + '</button>';
                });
            });
        }
        html += '</div></div>';
        return html;
    }

    window.SmartRegistry.register({
        id: 'messages',
        title: '消息',
        tab: false,
        order: 60,
        roles: ['STUDENT', 'TEACHER'],
        icon: 'messages',
        mount: mount
    });
})(window);
