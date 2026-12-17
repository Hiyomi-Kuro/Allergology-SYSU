;(function (window, document) {
    'use strict';

    var STYLE_ID = 'hosAuthModalStyle';
    var MASK_ID = 'hosAuthModalMask';
    var afterLoginAction = null;

    var MODAL_CSS = [
        '.hos-auth-mask{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:2000;display:flex;align-items:center;justify-content:center;padding:.24rem}',
        '.hos-auth-panel{position:relative;width:100%;max-width:6.6rem;background:#fff;border-radius:.16rem;padding:.28rem .24rem .24rem;box-sizing:border-box;max-height:88vh;overflow-y:auto}',
        '.hos-auth-close{position:absolute;right:.2rem;top:.12rem;border:none;background:transparent;font-size:.44rem;color:#9ca3af;cursor:pointer}',
        '.hos-auth-brand{text-align:center;margin-bottom:.16rem}',
        '.hos-auth-brand-logo{width:1.1rem;height:1.1rem;border-radius:50%;object-fit:cover;border:.04rem solid #ecfdf3}',
        '.hos-auth-brand-title{font-size:.28rem;font-weight:700;color:#111827;margin-top:.1rem}',
        '.hos-auth-brand-sub{font-size:.22rem;color:#64748b;margin-top:.04rem}',
        '.hos-auth-tagline{font-size:.2rem;color:#64748b;text-align:center;margin:0 0 .12rem;line-height:1.45}',
        '.hos-auth-service-desc{font-size:.22rem;line-height:1.6;color:#4b5563;margin:0 0 .1rem;padding:.16rem .18rem;background:#f8fafc;border-radius:.1rem;border:.02rem solid #e2e8f0}',
        '.hos-auth-legal-hint{font-size:.18rem;color:#94a3b8;line-height:1.45;margin:0 0 .12rem}',
        '.hos-auth-legal-link{color:#0e8f53;text-decoration:none}',
        '.hos-auth-scope-card{background:#fff;border:.02rem solid #e5e7eb;border-radius:.1rem;padding:.14rem .16rem;margin-bottom:.14rem}',
        '.hos-auth-scope-title{font-size:.26rem;font-weight:700;color:#111827;margin-bottom:.1rem}',
        '.hos-auth-scope-list{margin:0;padding:0 0 0 .26rem;font-size:.22rem;color:#374151;line-height:1.5}',
        '.hos-auth-scope-check{color:#0e8f53;margin-right:.06rem;font-weight:700}',
        '.hos-auth-agree-row{display:flex;align-items:flex-start;gap:.1rem;margin-bottom:.16rem;font-size:.2rem;color:#64748b;line-height:1.45}',
        '.hos-auth-agree-checkbox{margin-top:.04rem;flex-shrink:0;width:.3rem;height:.3rem}',
        '.hos-auth-wechat-primary{width:100%;border:none;border-radius:.36rem;padding:.2rem .24rem;background:#0e8f53;color:#fff;display:flex;align-items:center;justify-content:center;gap:.1rem;font-size:.28rem;line-height:1;cursor:pointer;box-shadow:0 .06rem .18rem rgba(14,143,83,.28)}',
        '.hos-auth-wechat-primary:disabled{opacity:.65}',
        '.hos-auth-wechat-icon-inline{display:inline-flex;align-items:center;justify-content:center}',
        '.hos-auth-qr-wrap{display:none;text-align:center;margin:.12rem 0 .08rem}',
        '.hos-auth-qr-mount{min-height:196px;display:flex;align-items:center;justify-content:center}',
        '.hos-auth-qr-status{font-size:.22rem;color:#64748b;line-height:1.45;min-height:.36rem;margin-top:.08rem}',
        '.hos-auth-qr-refresh{margin-top:.1rem;border:none;background:transparent;color:#0e8f53;font-size:.22rem;cursor:pointer;padding:.06rem}',
        '.hos-auth-hint{min-height:.32rem;font-size:.22rem;line-height:.32rem;color:#ef4444;margin-top:.12rem}'
    ].join('');

    function t(key, fb) {
        return window.HosI18n ? window.HosI18n.t(key) : fb;
    }

    function resolveHosUserId() {
        var params = new URLSearchParams(window.location.search || '');
        return params.get('hosUserId') || params.get('userId') || localStorage.getItem('hosUserId') || localStorage.getItem('userId');
    }

    function resolveHosToken() {
        return localStorage.getItem('hosToken');
    }

    function ensureLogin(nextAction) {
        var userId = resolveHosUserId();
        var token = resolveHosToken();
        if (userId && token) {
            return true;
        }
        open(nextAction);
        return false;
    }

    function open(nextAction) {
        afterLoginAction = typeof nextAction === 'function' ? nextAction : null;
        var mask = document.getElementById(MASK_ID);
        if (mask) {
            mask.style.display = 'flex';
            applyModalLocale();
            return;
        }
        injectStyle();
        createModal();
    }

    function close() {
        if (window.HosAuth && typeof window.HosAuth.stopQrPoller === 'function') {
            window.HosAuth.stopQrPoller();
        }
        var mask = document.getElementById(MASK_ID);
        if (mask) {
            mask.remove();
        }
    }

    function injectStyle() {
        if (document.getElementById(STYLE_ID)) {
            return;
        }
        var style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = MODAL_CSS;
        document.head.appendChild(style);
    }

    function buildModalHtml(svg) {
        return '<div class="hos-auth-panel">' +
            '<button type="button" class="hos-auth-close" aria-label="' + t('btn.close', '关闭') + '">×</button>' +
            '<div class="hos-auth-brand">' +
            '<img class="hos-auth-brand-logo" src="/static/hoshealth/images/logo_1.png" alt="">' +
            '<div class="hos-auth-brand-title">' + t('brand.hospital', '中山大学附属第三医院') + '</div>' +
            '<div class="hos-auth-brand-sub">' + t('brand.name', '中山大学变态反应学教研室') + '</div>' +
            '</div>' +
            '<p class="hos-auth-tagline">' + t('auth.tagline', '使用微信授权登录后，即可使用学习与互动功能') + '</p>' +
            '<p class="hos-auth-service-desc">' + t('auth.serviceDesc', '中山大学附属第三医院，提供变态反应学教学资源与学习服务') + '</p>' +
            '<p class="hos-auth-legal-hint">' + t('auth.legalHint', '点击「一键授权」即表示您已阅读并同意') +
            '<a href="javascript:void(0)" class="hos-auth-legal-link">' + t('legal.userAgreement', '《用户许可协议》') + '</a>' +
            ((window.HosI18n && window.HosI18n.getLocale && window.HosI18n.getLocale() === 'en-US') ? ' and ' : '与') +
            '<a href="javascript:void(0)" class="hos-auth-legal-link">' + t('legal.privacy', '《隐私政策》') + '</a></p>' +
            '<div class="hos-auth-scope-card">' +
            '<div class="hos-auth-scope-title">' + t('auth.scopeTitle', '以下权限') + '</div>' +
            '<ul class="hos-auth-scope-list"><li><span class="hos-auth-scope-check">✓</span>' +
            t('auth.scope.nicknameAvatar', '获得你的昵称、头像（用于展示个人资料）') + '</li></ul>' +
            '</div>' +
            '<label class="hos-auth-agree-row">' +
            '<input type="checkbox" id="hosAuthAgree" class="hos-auth-agree-checkbox">' +
            '<span class="hos-auth-agree-text">' + t('auth.checkbox', '本人已阅读上述说明，并同意使用微信授权登录') + '</span>' +
            '</label>' +
            '<div id="hosAuthQrWrap" class="hos-auth-qr-wrap">' +
            '<div id="hosWechatQrMount" class="hos-auth-qr-mount"></div>' +
            '<div id="hosWechatQrStatus" class="hos-auth-qr-status"></div>' +
            '<button type="button" id="hosAuthQrRefresh" class="hos-auth-qr-refresh">' + t('wechat.qr.refresh', '刷新二维码') + '</button>' +
            '</div>' +
            '<button type="button" id="hosAuthWechatBtn" class="hos-auth-wechat-primary">' +
            '<span class="hos-auth-wechat-icon-inline" aria-hidden="true">' + svg + '</span>' +
            '<span id="hosAuthWechatBtnText">' + resolveAuthBtnText() + '</span></button>' +
            '<div id="hosAuthHint" class="hos-auth-hint"></div>' +
            '</div>';
    }

    function resolveAuthBtnText() {
        var inWechat = window.HosAuth && typeof window.HosAuth.isWechatBrowser === 'function'
            ? window.HosAuth.isWechatBrowser()
            : /MicroMessenger/i.test(navigator.userAgent || '');
        return inWechat
            ? t('btn.wechatAuth', '一键授权（微信登录）')
            : t('btn.wechatQrLogin', '微信扫码登录');
    }

    function applyModalLocale() {
        var mask = document.getElementById(MASK_ID);
        if (!mask) {
            return;
        }
        var checked = false;
        var agree = document.getElementById('hosAuthAgree');
        if (agree) {
            checked = !!agree.checked;
        }
        var svg = mask.querySelector('.hos-auth-wechat-icon-inline');
        var svgHtml = svg ? svg.innerHTML : '';
        var panel = mask.querySelector('.hos-auth-panel');
        if (!panel) {
            return;
        }
        panel.outerHTML = buildModalHtml(svgHtml || '<svg viewBox="0 0 1024 1024" width="18" height="18"></svg>');
        agree = document.getElementById('hosAuthAgree');
        if (agree) {
            agree.checked = checked;
        }
        mask.querySelector('.hos-auth-close').addEventListener('click', close);
        bindModalEvents();
    }

    function createModal() {
        var svg = '<svg viewBox="0 0 1024 1024" width="18" height="18"><path fill="currentColor" d="M693.4 389.4c-138 0-249.8 91.6-249.8 204.6 0 64 35.8 121 91.8 158.6l-20.8 64.8 75.6-40.6c31.4 8.8 65 13.4 100.2 13.4 138 0 249.8-91.6 249.8-204.6S831.4 389.4 693.4 389.4zM607.8 552c-14 0-25.2-11.2-25.2-25.2s11.2-25.2 25.2-25.2 25.2 11.2 25.2 25.2-11.2 25.2-25.2 25.2zm171.2 0c-14 0-25.2-11.2-25.2-25.2s11.2-25.2 25.2-25.2 25.2 11.2 25.2 25.2-11.2 25.2-25.2 25.2zM382.2 262.4c-166.2 0-301 110.2-301 246.2 0 77 42.8 145.4 109.8 190.6l-24.8 77.4 90.8-48.8c37.6 10.6 77.8 16 120 16 14.2 0 28.2-0.6 41.8-1.8-16.8-30-26.2-63.8-26.2-99.6 0-141.6 130.8-256.4 292.2-256.4 4.4 0 8.8 0.2 13.2 0.2-34.8-72.6-123-123.8-225.8-123.8zm-100.2 204c-16.8 0-30.4-13.6-30.4-30.4s13.6-30.4 30.4-30.4 30.4 13.6 30.4 30.4-13.6 30.4-30.4 30.4zm200.4 0c-16.8 0-30.4-13.6-30.4-30.4s13.6-30.4 30.4-30.4 30.4 13.6 30.4 30.4-13.6 30.4-30.4 30.4z"/></svg>';
        var mask = document.createElement('div');
        mask.id = MASK_ID;
        mask.className = 'hos-auth-mask';
        mask.innerHTML = buildModalHtml(svg);
        document.body.appendChild(mask);

        mask.addEventListener('click', function (event) {
            if (event.target === mask) {
                close();
            }
        });
        mask.querySelector('.hos-auth-close').addEventListener('click', close);

        bindModalEvents();
    }

    function bindModalEvents() {
        var submitBtn = document.getElementById('hosAuthWechatBtn');
        var btnText = document.getElementById('hosAuthWechatBtnText');
        var hint = document.getElementById('hosAuthHint');
        var refreshBtn = document.getElementById('hosAuthQrRefresh');
        if (!submitBtn || submitBtn.getAttribute('data-hos-bound') === '1') {
            return;
        }
        submitBtn.setAttribute('data-hos-bound', '1');

        function runLogin() {
            hint.textContent = '';
            var agree = document.getElementById('hosAuthAgree');
            if (agree && !agree.checked) {
                hint.textContent = t('auth.hint.needAgree', '请先阅读说明并勾选同意后再进行微信授权');
                return;
            }
            if (!window.HosAuth || typeof window.HosAuth.startWechatLogin !== 'function') {
                hint.textContent = t('auth.hint.notReady', '微信登录能力未加载，请刷新后重试');
                return;
            }
            var inWechat = window.HosAuth.isWechatBrowser && window.HosAuth.isWechatBrowser();
            var qrWrap = document.getElementById('hosAuthQrWrap');
            submitBtn.disabled = true;
            btnText.textContent = t('btn.redirecting', '跳转中...');
            // 先探测 mock：开启时不展示扫码区；关闭且非微信内才展示二维码
            var mockProbe = (window.HosAuth.fetchMockLoginEnabled
                ? window.HosAuth.fetchMockLoginEnabled()
                : Promise.resolve(false));
            mockProbe.then(function (mockOn) {
                if (!mockOn && !inWechat && qrWrap) {
                    qrWrap.style.display = 'block';
                    btnText.textContent = t('wechat.qr.creating', '正在生成登录二维码…');
                } else if (qrWrap && mockOn) {
                    qrWrap.style.display = 'none';
                }
                return window.HosAuth.startWechatLogin(function (err) {
                    hint.textContent = (err && err.message) || t('auth.hint.unavailable', '微信登录暂不可用，请稍后重试');
                }, {
                    qrMount: document.getElementById('hosWechatQrMount'),
                    statusEl: document.getElementById('hosWechatQrStatus')
                });
            })
                .then(function (success) {
                    if (!success && inWechat) {
                        hint.textContent = t('auth.hint.unavailable', '微信登录暂不可用，请稍后重试');
                    }
                })
                .catch(function () {
                    hint.textContent = t('toast.networkRetry', '网络异常，请稍后重试');
                })
                .finally(function () {
                    submitBtn.disabled = false;
                    btnText.textContent = resolveAuthBtnText();
                });
        }

        submitBtn.addEventListener('click', runLogin);
        if (refreshBtn && refreshBtn.getAttribute('data-hos-bound') !== '1') {
            refreshBtn.setAttribute('data-hos-bound', '1');
            refreshBtn.addEventListener('click', function () {
                runLogin();
            });
        }
    }

    document.addEventListener('hos:localechange', function () {
        if (document.getElementById(MASK_ID)) {
            applyModalLocale();
        }
    });

    window.HosAuthModal = {
        ensureLogin: ensureLogin,
        open: open,
        close: close
    };
})(window, document);
