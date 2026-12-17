(function (window) {
    function t(key, fb) {
        return window.HosI18n ? window.HosI18n.t(key) : fb;
    }

    function currentLocale() {
        if (window.HosI18n && typeof window.HosI18n.getLocale === 'function') {
            return window.HosI18n.getLocale();
        }
        try {
            return localStorage.getItem('hos.locale') || 'zh-CN';
        } catch (e) {
            return 'zh-CN';
        }
    }

    /**
     * 给 URL 追加 lang 查询参数（已有则覆盖），与 Accept-Language 双通道兼容。
     *
     * @param {string} url
     * @returns {string}
     */
    function withLangParam(url) {
        if (!url || typeof url !== 'string') {
            return url;
        }
        var lang = currentLocale();
        var hash = '';
        var hashIdx = url.indexOf('#');
        if (hashIdx >= 0) {
            hash = url.substring(hashIdx);
            url = url.substring(0, hashIdx);
        }
        var parts = url.split('?');
        var path = parts[0];
        var query = parts[1] || '';
        var pairs = query ? query.split('&').filter(function (p) {
            return p && p.indexOf('lang=') !== 0;
        }) : [];
        pairs.push('lang=' + encodeURIComponent(lang));
        return path + '?' + pairs.join('&') + hash;
    }

    function requestJson(url, options) {
        return fetch(withLangParam(url), options || {}).then(function (response) {
            return response.json();
        });
    }

    function requestWithAuth(url, options) {
        var authHeaders = (window.HosAuth && window.HosAuth.getAuthHeaders)
            ? window.HosAuth.getAuthHeaders()
            : { 'Accept-Language': currentLocale() };
        var mergedOptions = Object.assign({}, options || {});
        mergedOptions.headers = Object.assign({}, authHeaders, (options && options.headers) || {});
        if (!mergedOptions.headers['Accept-Language']) {
            mergedOptions.headers['Accept-Language'] = currentLocale();
        }
        return requestJson(url, mergedOptions);
    }

    /**
     * 把 fetch / JSON 异常转成可读原因，避免弹出 TypeError: Failed to fetch。
     *
     * @param {*} error 异常
     * @param {string} fallback 兜底文案
     * @returns {string}
     */
    function describeError(error, fallback) {
        var fallbackText = fallback || t('err.requestFail', '请求失败');
        if (error == null) {
            return fallbackText;
        }
        var raw = error.message || String(error);
        if (/Failed to fetch/i.test(raw) || (error.name === 'TypeError' && /fetch/i.test(raw))) {
            return t('err.network', '网络连接失败，无法访问服务器。请确认服务已启动、网络正常后重试');
        }
        if (error.name === 'SyntaxError' || /JSON/i.test(raw)) {
            return t('err.parse', '服务器返回异常，无法解析结果');
        }
        return raw || fallbackText;
    }

    window.HosRequest = {
        requestJson: requestJson,
        requestWithAuth: requestWithAuth,
        withLangParam: withLangParam,
        describeError: describeError
    };
})(window);
