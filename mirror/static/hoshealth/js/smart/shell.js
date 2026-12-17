/**
 * 智慧课堂壳（手机端）：一级底栏归教研室；概览 + 子页返回；支持中英文。
 */
(function (window) {
    var state = {
        role: null,
        displayName: '',
        badges: {},
        modules: []
    };

    function t(key, fb, params) {
        return window.SmartUi ? window.SmartUi.t(key, fb, params)
            : (window.HosI18n ? window.HosI18n.t(key, params) : (fb || key));
    }

    function modTitle(id) {
        return t('smart.mod.' + id, (window.SmartRegistry.get(id) || {}).title || t('smart.brand', '智慧课堂'));
    }

    function currentModuleId() {
        var hash = (location.hash || '#/home').replace(/^#\/?/, '');
        var id = hash.split(/[/?]/)[0] || 'home';
        if (!window.SmartRegistry.get(id)) {
            return 'home';
        }
        var allowed = window.SmartRegistry.forRole(state.role).some(function (m) { return m.id === id; });
        return allowed ? id : 'home';
    }

    function isHome() {
        return currentModuleId() === 'home';
    }

    function renderChrome() {
        var name = state.displayName || '';
        var greet = state.role === 'TEACHER'
            ? t('smart.greet.teacher', '老师好，{name}', { name: name })
            : t('smart.greet.student', '同学好，{name}', { name: name });
        var brand = document.getElementById('smartBrand');
        var greetEl = document.getElementById('smartGreet');
        var pagebar = document.getElementById('smartPagebar');
        var hero = document.getElementById('smartHeroHome');
        var bell = document.getElementById('smartMsgBell');
        var loading = document.getElementById('smartLoading');

        if (loading && loading.style.display !== 'none') {
            loading.textContent = t('smart.loading', '正在进入智慧课堂…');
        }

        if (isHome()) {
            if (hero) {
                hero.style.display = 'block';
            }
            if (pagebar) {
                pagebar.style.display = 'none';
            }
            if (brand) {
                brand.textContent = t('smart.brand', '智慧课堂');
            }
            if (greetEl) {
                greetEl.textContent = greet;
            }
        } else {
            if (hero) {
                hero.style.display = 'none';
            }
            if (pagebar) {
                pagebar.style.display = 'flex';
            }
            var titleEl = document.getElementById('smartPageTitle');
            if (titleEl) {
                titleEl.textContent = modTitle(currentModuleId());
            }
        }

        if (bell) {
            var unread = state.badges.messages || 0;
            bell.classList.toggle('has-dot', !!unread);
            bell.setAttribute('href', '#/messages');
            bell.setAttribute('aria-label', unread
                ? t('smart.msgN', '消息 {n}', { n: unread })
                : t('smart.msg', '消息'));
        }

        var back = document.querySelector('.smart-pagebar-back');
        if (back) {
            back.setAttribute('aria-label', t('smart.back', '返回'));
        }

        if (window.HosI18n && window.HosI18n.apply) {
            window.HosI18n.apply(document.getElementById('smartMain') || document);
        }
    }

    function mountActive() {
        var id = currentModuleId();
        var mod = window.SmartRegistry.get(id);
        var stage = document.getElementById('smartStage');
        renderChrome();
        document.body.classList.toggle('smart-is-home', id === 'home');
        stage.innerHTML = '<div class="smart-panel is-active" id="smartPanel"></div>';
        if (!mod) {
            stage.innerHTML = '<div class="smart-empty">' + t('smart.missingMod', '模块不存在') + '</div>';
            return;
        }
        mod.mount(document.getElementById('smartPanel'), {
            role: state.role,
            displayName: state.displayName,
            badges: state.badges,
            bootstrap: state,
            course: window.SmartCourseContext ? window.SmartCourseContext.get() : null
        });
        try {
            window.scrollTo(0, 0);
        } catch (e) { /* ignore */ }
    }

    function showGate(title, desc, primaryHref, primaryText, secondaryHref, secondaryText) {
        document.getElementById('smartApp').innerHTML = ''
            + '<div class="smart-gate"><h2>' + title + '</h2><p>' + desc + '</p>'
            + '<div class="smart-btn-row">'
            + '<a class="smart-btn" href="' + primaryHref + '">' + primaryText + '</a>'
            + (secondaryHref ? '<a class="smart-btn is-ghost" href="' + secondaryHref + '">'
                + secondaryText + '</a>' : '')
            + '</div></div>';
    }

    function handleReason(err) {
        var reason = err && err.body && err.body.data && err.body.data.reason;
        if (!reason && err && /NEED_ONBOARD|PENDING_AUDIT|NOT_READY/.test(err.message || '')) {
            reason = err.message;
        }
        if (reason === 'NEED_ONBOARD') {
            location.replace('/hoshealth/workbench/onboard');
            return true;
        }
        if (reason === 'PENDING_AUDIT') {
            showGate(t('smart.gate.pendingTitle', '身份审核中'),
                t('smart.gate.pendingDesc', '审核通过后即可使用智慧课堂。'),
                '/hoshealth/my/identity', t('smart.gate.viewId', '查看认证'),
                '/hoshealth', t('smart.gate.home', '返回首页'));
            return true;
        }
        if (reason === 'NOT_READY') {
            showGate(t('smart.gate.closedTitle', '暂未开放'),
                t('smart.gate.closedDesc', '当前身份暂未开通智慧课堂。'),
                '/hoshealth', t('smart.gate.home', '返回首页'), null, null);
            return true;
        }
        return false;
    }

    function boot() {
        if (!window.HosAuth || !window.HosAuth.resolveHosToken()) {
            if (window.SmartUi && typeof window.SmartUi.goMyLogin === 'function') {
                window.SmartUi.goMyLogin('/hoshealth/smart');
            } else {
                location.replace('/hoshealth/my?return=' + encodeURIComponent('/hoshealth/smart'));
            }
            return;
        }
        var loading = document.getElementById('smartLoading');
        if (loading) {
            loading.textContent = t('smart.loading', '正在进入智慧课堂…');
        }
        window.SmartHttp.bootstrap().then(function (data) {
            state.role = data.role;
            state.displayName = data.displayName || '';
            state.teacherNo = data.teacherNo || '';
            state.badges = data.badges || {};
            state.modules = data.modules || [];
            document.getElementById('smartLoading').style.display = 'none';
            document.getElementById('smartMain').style.display = 'block';
            mountActive();
        }).catch(function (err) {
            if (handleReason(err)) {
                return;
            }
            showGate(t('smart.gate.failTitle', '无法进入智慧课堂'),
                err.message || t('smart.retry', '请稍后重试'),
                '/hoshealth/my?return=' + encodeURIComponent('/hoshealth/smart'),
                t('smart.gate.relogin', '重新登录'),
                '/hoshealth', t('smart.gate.home', '返回首页'));
        });
    }

    window.addEventListener('hashchange', function () {
        if (state.role) {
            mountActive();
        }
    });

    document.addEventListener('hos:localechange', function () {
        if (state.role) {
            mountActive();
        } else {
            var loading = document.getElementById('smartLoading');
            if (loading) {
                loading.textContent = t('smart.loading', '正在进入智慧课堂…');
            }
        }
    });

    window.SmartShell = {
        boot: boot,
        remount: mountActive,
        teacherNo: function () { return state.teacherNo || ''; },
        role: function () { return state.role || ''; }
    };

    function start() {
        try {
            boot();
        } catch (err) {
            var el = document.getElementById('smartLoading') || document.getElementById('smartApp');
            if (el) {
                el.textContent = (err && err.message) || 'boot error';
            }
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', start);
    } else {
        start();
    }
})(window);
