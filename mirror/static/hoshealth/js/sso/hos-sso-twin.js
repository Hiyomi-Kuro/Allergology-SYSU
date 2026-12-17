/**
 * 数字患者 Ticket SSO 前端入口。
 * 登录 → POST /api/hoshealth/user/sso/ticket → location.href = redirectUrl（孪生 JUMP）
 */
(function (window) {
    "use strict";

    var issuing = false;

    function alertMsg(msg) {
        if (window.HosDialog && typeof window.HosDialog.alert === "function") {
            window.HosDialog.alert(msg);
        } else {
            window.alert(msg);
        }
    }

    /**
     * 回跳路径：仅 pathname+search，且必须以 /hoshealth 开头（对齐后端校验）。
     */
    function resolveReturnUrl() {
        var path = (window.location.pathname || "") + (window.location.search || "");
        if (!path || path.indexOf("/hoshealth") !== 0) {
            return "/hoshealth";
        }
        return path;
    }

    function ensureLoginThen(next) {
        if (window.HosAuth && window.HosAuth.resolveHosToken && window.HosAuth.resolveHosToken()) {
            next();
            return;
        }
        if (window.HosAuthModal && typeof window.HosAuthModal.ensureLogin === "function") {
            window.HosAuthModal.ensureLogin(function () {
                next();
            });
            return;
        }
        if (window.HosAuth && typeof window.HosAuth.ensureHosLogin === "function") {
            window.HosAuth.ensureHosLogin(function () {
                next();
            });
            return;
        }
        alertMsg("请先登录");
    }

    function issueAndRedirect() {
        ensureLoginThen(function () {
            doIssueAndRedirect();
        });
    }

    function doIssueAndRedirect() {
        if (issuing) {
            return;
        }
        if (!window.HosAuth || !window.HosAuth.resolveHosToken || !window.HosAuth.resolveHosToken()) {
            alertMsg("请先登录");
            return;
        }

        issuing = true;
        var headers = Object.assign({}, window.HosAuth.getAuthHeaders(), {
            "Content-Type": "application/json",
            "X-Requested-With": "XMLHttpRequest"
        });

        fetch("/api/hoshealth/user/sso/ticket", {
            method: "POST",
            headers: headers,
            body: JSON.stringify({ returnUrl: resolveReturnUrl() }),
            cache: "no-store"
        })
            .then(function (res) {
                return res.text().then(function (text) {
                    var data = null;
                    if (text) {
                        try {
                            data = JSON.parse(text);
                        } catch (e) {
                            data = null;
                        }
                    }
                    if (!res.ok) {
                        throw new Error((data && data.msg) || ("签发失败 HTTP " + res.status));
                    }
                    return data;
                });
            })
            .then(function (data) {
                if (!data || data.code !== 0 || !data.data || !data.data.redirectUrl) {
                    alertMsg((data && data.msg) || "无法进入数字患者，请稍后重试");
                    return;
                }
                window.location.href = data.data.redirectUrl;
            })
            .catch(function (err) {
                alertMsg((err && err.message) || "网络异常，请稍后重试");
            })
            .finally(function () {
                issuing = false;
            });
    }

    function bindEntry(selector) {
        var nodes = document.querySelectorAll(selector || "[data-sso-twin]");
        nodes.forEach(function (el) {
            if (el.getAttribute("data-sso-bound") === "1") {
                return;
            }
            el.setAttribute("data-sso-bound", "1");
            el.addEventListener("click", function (event) {
                event.preventDefault();
                event.stopPropagation();
                issueAndRedirect();
            });
        });
    }

    window.HosSsoTwin = {
        issueAndRedirect: issueAndRedirect,
        bindEntry: bindEntry
    };
})(window);
