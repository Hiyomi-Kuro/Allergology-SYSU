(function (window) {
    function resolveHosUserId() {
        var id = localStorage.getItem("hosUserId");
        if (id === null || id === undefined || id === "") {
            return "";
        }
        return String(id);
    }

    function resolveHosToken() {
        return localStorage.getItem("hosToken") || "";
    }

    function getLocaleHeader() {
        var locale = (window.HosI18n && typeof window.HosI18n.getLocale === "function")
            ? window.HosI18n.getLocale()
            : (localStorage.getItem("hos.locale") || "zh-CN");
        return locale || "zh-CN";
    }

    function getAuthHeaders() {
        var token = resolveHosToken();
        var userId = resolveHosUserId();
        var headers = {
            "Accept-Language": getLocaleHeader()
        };
        if (token) {
            headers.Authorization = "Bearer " + token;
        }
        if (userId) {
            headers["X-Hos-User-Id"] = userId;
            headers["X-User-Id"] = userId;
        }
        return headers;
    }

    function isLoggedIn() {
        return !!resolveHosToken();
    }

    function ensureHosLogin(nextAction) {
        var token = resolveHosToken();
        var userId = resolveHosUserId();
        if (token && userId) {
            return true;
        }
        if (window.HosAuthModal && typeof window.HosAuthModal.ensureLogin === "function") {
            window.HosAuthModal.ensureLogin(nextAction || function () {});
        } else if (typeof window.showAuthModal === "function") {
            window.showAuthModal(true);
        } else if (window.HosDialog) {
            window.HosDialog.alert(window.HosI18n ? window.HosI18n.t("toast.loginRequired") : "请先登录");
        } else {
            alert(window.HosI18n ? window.HosI18n.t("toast.loginRequired") : "请先登录");
        }
        return false;
    }

    function isWechatBrowser() {
        return /MicroMessenger/i.test(navigator.userAgent || "");
    }

    var LOGIN_RETURN_KEY = "hos.login.return";

    /**
     * 只接受站内课程中心或现网路径，拒绝外链和协议相对地址。
     */
    function safeReturnPath(value) {
        if (!value || typeof value !== "string") {
            return "";
        }
        if (value.indexOf("//") >= 0 || value.indexOf("\\") >= 0 || value.charAt(0) !== "/") {
            return "";
        }
        if (value.indexOf("/hoshealth/login") === 0) {
            return "";
        }
        if (value.indexOf("/tcpc/") === 0 || value === "/tcpc" || value.indexOf("/hoshealth/") === 0) {
            return value;
        }
        return "";
    }

    /**
     * 登录页打开时记住 ?return=。微信授权往返会丢掉查询参数，所以先写入 sessionStorage。
     * 没有合法返回地址时清掉旧值，避免下次登录被带到课程中心。
     */
    function rememberLoginReturn() {
        var params = new URLSearchParams(window.location.search || "");
        var ret = safeReturnPath(params.get("return") || "");
        try {
            if (ret) {
                sessionStorage.setItem(LOGIN_RETURN_KEY, ret);
            } else {
                sessionStorage.removeItem(LOGIN_RETURN_KEY);
            }
        } catch (e) { /* 隐私模式忽略 */ }
    }

    function consumeReturnPath() {
        var stored = "";
        try {
            stored = sessionStorage.getItem(LOGIN_RETURN_KEY) || "";
            sessionStorage.removeItem(LOGIN_RETURN_KEY);
        } catch (e) { /* 忽略 */ }
        return safeReturnPath(stored) || "/hoshealth/workbench";
    }

    /**
     * 登录成功后进入返回地址；没有时进入工作台。
     */
    function redirectToMyOrBindPhone() {
        window.location.replace(consumeReturnPath());
    }

    function applyLoginResult(data) {
        if (!data || !data.token) {
            return false;
        }
        localStorage.setItem("hosToken", data.token);
        localStorage.setItem("hosUserId", String(data.userId || ""));
        return true;
    }

    var activeQrPoller = null;

    function stopQrPoller() {
        if (activeQrPoller) {
            clearInterval(activeQrPoller);
            activeQrPoller = null;
        }
    }

    function renderQrCode(container, text) {
        if (!container) {
            return;
        }
        container.innerHTML = "";
        if (typeof window.QRCode !== "function") {
            container.textContent = text;
            return;
        }
        var holder = document.createElement("div");
        holder.style.cssText = "display:inline-block;padding:8px;background:#fff;border-radius:8px;";
        container.appendChild(holder);
        new window.QRCode(holder, {
            text: text,
            width: 180,
            height: 180,
            correctLevel: window.QRCode.CorrectLevel ? window.QRCode.CorrectLevel.M : 0
        });
    }

    /**
     * PC/非微信浏览器：自建扫码登录。
     * @param {Function} onError
     * @param {{qrMount?: HTMLElement, statusEl?: HTMLElement, onTicket?: Function}} options
     */
    function startPcQrWechatLogin(onError, options) {
        options = options || {};
        stopQrPoller();
        var mount = options.qrMount || document.getElementById("hosWechatQrMount");
        var statusEl = options.statusEl || document.getElementById("hosWechatQrStatus");
        function setStatus(msg) {
            if (statusEl) {
                statusEl.textContent = msg || "";
            }
        }
        setStatus(window.HosI18n ? window.HosI18n.t("wechat.qr.creating") : "正在生成登录二维码…");
        return fetch("/api/hoshealth/auth/wechat/qr/create", {
            method: "POST",
            headers: { "X-Requested-With": "XMLHttpRequest" }
        })
            .then(function (response) {
                return response.text().then(function (text) {
                    var data = null;
                    if (text) {
                        try {
                            data = JSON.parse(text);
                        } catch (e) {
                            data = null;
                        }
                    }
                    if (!response.ok || !data) {
                        throw new Error((data && data.msg)
                            || (window.HosI18n ? window.HosI18n.t("wechat.qr.createFail") : "生成二维码失败")
                            + " (HTTP " + response.status + ")");
                    }
                    return data;
                });
            })
            .then(function (data) {
                if (data.code !== 0 || !data.data || !data.data.ticket || !data.data.scanUrl) {
                    throw new Error(data.msg || (window.HosI18n ? window.HosI18n.t("wechat.qr.createFail") : "生成二维码失败"));
                }
                var ticket = data.data.ticket;
                var scanUrl = data.data.scanUrl;
                var expireSeconds = data.data.expireSeconds || 120;
                if (typeof options.onTicket === "function") {
                    options.onTicket(data.data);
                }
                if (mount) {
                    mount.style.display = "block";
                    renderQrCode(mount, scanUrl);
                }
                setStatus(window.HosI18n
                    ? window.HosI18n.t("wechat.qr.scanHint", { seconds: expireSeconds })
                    : ("请使用微信扫一扫登录（" + expireSeconds + " 秒内有效）"));
                return new Promise(function (resolve) {
                    var startedAt = Date.now();
                    activeQrPoller = setInterval(function () {
                        if (Date.now() - startedAt > expireSeconds * 1000 + 3000) {
                            stopQrPoller();
                            setStatus(window.HosI18n ? window.HosI18n.t("wechat.qr.expired") : "二维码已过期，请点击刷新");
                            resolve(false);
                            return;
                        }
                        fetch("/api/hoshealth/auth/wechat/qr/status?ticket=" + encodeURIComponent(ticket), {
                            cache: "no-store",
                            headers: { "X-Requested-With": "XMLHttpRequest" }
                        })
                            .then(function (response) { return response.json(); })
                            .then(function (statusData) {
                                if (statusData.code !== 0 || !statusData.data) {
                                    return;
                                }
                                var status = statusData.data.status;
                                if (status === "SCANNED") {
                                    setStatus(window.HosI18n ? window.HosI18n.t("wechat.qr.scanned") : "已扫码，请在手机上确认授权");
                                    return;
                                }
                                if (status === "EXPIRED" || status === "CONSUMED") {
                                    stopQrPoller();
                                    setStatus(window.HosI18n ? window.HosI18n.t("wechat.qr.expired") : "二维码已过期，请点击刷新");
                                    resolve(false);
                                    return;
                                }
                                if (status === "CONFIRMED" && statusData.data.token) {
                                    stopQrPoller();
                                    applyLoginResult(statusData.data);
                                    setStatus(window.HosI18n ? window.HosI18n.t("wechat.successRedirect") : "登录成功，正在跳转...");
                                    redirectToMyOrBindPhone();
                                    resolve(true);
                                }
                            })
                            .catch(function () { /* 轮询失败忽略，等下次 */ });
                    }, 2000);
                });
            })
            .catch(function (error) {
                stopQrPoller();
                setStatus("");
                if (typeof onError === "function") {
                    onError(error);
                }
                return false;
            });
    }

    function startInWechatOAuth(onError) {
        return fetch("/api/hoshealth/auth/wechat/url")
            .then(function (response) { return response.json(); })
            .then(function (data) {
                if (data.code !== 0) {
                    throw new Error(data.msg || (window.HosI18n ? window.HosI18n.t("toast.wechatAuthUrlFail") : "获取微信授权地址失败"));
                }
                // 仅当服务端开关开启时走模拟登录。前端标志可被篡改，真正放行由后端接口与业务校验决定。
                if (data.mockLoginEnabled === true) {
                    return testMockWechatLogin(onError);
                }
                if (!data.authorizeUrl) {
                    throw new Error(data.msg || (window.HosI18n ? window.HosI18n.t("toast.wechatAuthUrlFail") : "获取微信授权地址失败"));
                }
                window.location.href = data.authorizeUrl;
                return true;
            })
            .catch(function (error) {
                if (typeof onError === "function") {
                    onError(error);
                }
                return false;
            });
    }

    /**
     * 查询服务端是否开启模拟登录（以 /auth/wechat/url 返回为准）。
     * @returns {Promise<boolean>}
     */
    function fetchMockLoginEnabled() {
        return fetch("/api/hoshealth/auth/wechat/url", {
            cache: "no-store",
            headers: { "X-Requested-With": "XMLHttpRequest" }
        })
            .then(function (response) { return response.json(); })
            .then(function (data) {
                return !!(data && data.code === 0 && data.mockLoginEnabled === true);
            })
            .catch(function () {
                return false;
            });
    }

    /**
     * 微信登录入口：mock 开启时 PC/微信内统一走模拟登录；
     * 否则微信内走公众号 OAuth，PC 走自建扫码。
     * @param {Function} [onError]
     * @param {{qrMount?: HTMLElement, statusEl?: HTMLElement, onTicket?: Function}} [options]
     */
    function startWechatLogin(onError, options) {
        return fetchMockLoginEnabled().then(function (mockOn) {
            if (mockOn) {
                return testMockWechatLogin(onError);
            }
            if (isWechatBrowser()) {
                return startInWechatOAuth(onError);
            }
            return startPcQrWechatLogin(onError, options);
        });
    }

    /**
     * 输入已有 userId 模拟登录（不新建账号）。上线关闭：保留函数声明，避免调用处报未定义；函数体直接返回。
     * 本地联调时删掉下面这行 return，并保证 application.yml 的 mockLoginEnabled 为 true。
     */
    function testMockWechatLogin(onError) {
        // return false;
        var userIdRaw = window.prompt(window.HosI18n ? window.HosI18n.t("prompt.mockUserId") : "【测试环境】请输入 hos_user.user_id");
        if (userIdRaw === null) {
            return true;
        }
        userIdRaw = String(userIdRaw).trim();
        var userId = Number(userIdRaw);
        if (!userIdRaw || !Number.isFinite(userId) || userId < 1 || Math.floor(userId) !== userId) {
            var enterIdMsg = window.HosI18n ? window.HosI18n.t("toast.enterUserId") : "请输入有效的用户ID";
            alert(enterIdMsg);
            if (typeof onError === "function") {
                onError(new Error(enterIdMsg));
            }
            return false;
        }
        return fetch("/api/hoshealth/auth/wechat/mock-login", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-Requested-With": "XMLHttpRequest"
            },
            body: JSON.stringify({ userId: userId })
        })
            .then(function (response) {
                return response.text().then(function (text) {
                    var data = null;
                    if (text) {
                        try {
                            data = JSON.parse(text);
                        } catch (e) {
                            data = null;
                        }
                    }
                    if (!response.ok || !data || data.code !== 0 || !data.data || !data.data.token) {
                        throw new Error((data && data.msg) || (response.status === 404
                            ? (window.HosI18n ? window.HosI18n.t("toast.mockLoginOff") : "模拟登录未开启")
                            : (window.HosI18n ? window.HosI18n.t("toast.mockLoginFail") : "模拟登录失败")));
                    }
                    return data;
                });
            })
            .then(function (data) {
                localStorage.setItem("hosToken", data.data.token);
                localStorage.setItem("hosUserId", String(data.data.userId || ""));
                alert(data.msg || (window.HosI18n ? window.HosI18n.t("toast.loginSuccess") : "登录成功"));
                window.location.replace("/hoshealth/workbench");
                return true;
            })
            .catch(function (error) {
                if (typeof onError === "function") {
                    onError(error);
                } else {
                    alert((error && error.message) ? error.message : (window.HosI18n ? window.HosI18n.t("toast.mockLoginFail") : "模拟登录失败"));
                }
                return false;
            });
    }

    var identityAuditPushPollerId = null;

    function showHosIdentityAuditToast(message) {
        var text = (message || "").trim();
        if (!text) {
            return;
        }
        var usedCustom = false;
        if (typeof window.dispatchHosIdentityAuditPush === "function") {
            try {
                window.dispatchHosIdentityAuditPush(text);
                usedCustom = true;
            } catch (e1) {
                usedCustom = false;
            }
        }
        if (usedCustom) {
            return;
        }
        var el = document.getElementById("hos-identity-audit-toast");
        if (!el) {
            el = document.createElement("div");
            el.id = "hos-identity-audit-toast";
            el.setAttribute("role", "status");
            el.style.cssText = [
                "position:fixed", "left:50%", "bottom:18%", "transform:translateX(-50%)",
                "max-width:86%", "padding:12px 18px", "border-radius:8px", "z-index:2147483000",
                "font-size:15px", "line-height:1.45", "text-align:center", "color:#fff",
                "background:rgba(17,24,39,0.9)", "box-shadow:0 4px 16px rgba(0,0,0,0.2)",
                "pointer-events:none", "box-sizing:border-box"
            ].join(";");
            document.body.appendChild(el);
        }
        el.textContent = text;
        el.style.display = "block";
        el.style.opacity = "1";
        clearTimeout(el._hosHideT);
        var holdMs = Math.min(8000, Math.max(4200, 2800 + text.length * 50));
        el._hosHideT = setTimeout(function () {
            el.style.opacity = "0";
            setTimeout(function () {
                el.style.display = "none";
            }, 200);
        }, holdMs);
    }

    function acknowledgeIdentityAuditPushNet() {
        var headers = Object.assign({}, getAuthHeaders(), { "X-Requested-With": "XMLHttpRequest" });
        return fetch("/api/hoshealth/user/identity-audit-push/ack", {
            method: "POST",
            headers: headers
        }).catch(function () {});
    }

    /** 拉取资料；若有后台审核结果一次性吐司则展示一次并 ack 清空 */
    function pullIdentityAuditPushOnce() {
        if (!resolveHosToken()) {
            return Promise.resolve();
        }
        var headers = Object.assign({}, getAuthHeaders(), { "X-Requested-With": "XMLHttpRequest" });
        return fetch("/api/hoshealth/user/profile", { cache: "no-store", headers: headers })
            .then(function (response) {
                return response.text().then(function (text) {
                    var t = (text || "").trim();
                    if (!t) {
                        return null;
                    }
                    try {
                        return JSON.parse(t);
                    } catch (e) {
                        return null;
                    }
                });
            })
            .then(function (data) {
                if (!data || data.code !== 0 || !data.data) {
                    return;
                }
                window.__hosIdentityType = data.data.identityType || "VISITOR";
                window.__hosAuditStatus = data.data.identityAuditStatus || "";
                var msg = data.data.identityAuditPushMsg;
                if (!msg || !String(msg).trim()) {
                    return;
                }
                showHosIdentityAuditToast(String(msg).trim());
                acknowledgeIdentityAuditPushNet();
            });
    }

    function startIdentityAuditPushPoller(intervalMs) {
        if (identityAuditPushPollerId) {
            return;
        }
        var ms = intervalMs && intervalMs > 5000 ? intervalMs : 45000;
        pullIdentityAuditPushOnce().catch(function () {});
        identityAuditPushPollerId = setInterval(function () {
            pullIdentityAuditPushOnce().catch(function () {});
        }, ms);
    }

    /** 登录后同页补启轮询（整页跳转后脚本初始化即可，无需调用） */
    function ensureIdentityAuditPushPoller(intervalMs) {
        if (!resolveHosToken()) {
            return;
        }
        startIdentityAuditPushPoller(intervalMs);
    }

    document.addEventListener("visibilitychange", function () {
        if (document.visibilityState === "visible" && resolveHosToken()) {
            pullIdentityAuditPushOnce().catch(function () {});
        }
    });

    window.HosAuth = {
        resolveHosUserId: resolveHosUserId,
        resolveHosToken: resolveHosToken,
        getAuthHeaders: getAuthHeaders,
        applyLoginResult: applyLoginResult,
        isLoggedIn: isLoggedIn,
        ensureHosLogin: ensureHosLogin,
        isWechatBrowser: isWechatBrowser,
        startWechatLogin: startWechatLogin,
        startPcQrWechatLogin: startPcQrWechatLogin,
        fetchMockLoginEnabled: fetchMockLoginEnabled,
        stopQrPoller: stopQrPoller,
        rememberLoginReturn: rememberLoginReturn,
        safeReturnPath: safeReturnPath,
        redirectToMyOrBindPhone: redirectToMyOrBindPhone,
        pullIdentityAuditPushOnce: pullIdentityAuditPushOnce,
        startIdentityAuditPushPoller: startIdentityAuditPushPoller,
        ensureIdentityAuditPushPoller: ensureIdentityAuditPushPoller
    };

    if (resolveHosToken()) {
        ensureIdentityAuditPushPoller(45000);
    }
})(window);
