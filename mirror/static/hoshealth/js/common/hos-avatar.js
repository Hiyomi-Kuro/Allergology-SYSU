/**
 * Hos C 端用户头像常量与兜底
 */
(function (global) {
    var DEFAULT_AVATAR = '/static/hoshealth/images/avatar3.png';

    function resolveAvatar(url) {
        return url && String(url).trim() ? String(url).trim() : DEFAULT_AVATAR;
    }

    function bindAvatarImg(img, url) {
        if (!img) {
            return;
        }
        img.src = resolveAvatar(url);
        img.onerror = function () {
            this.onerror = null;
            this.src = DEFAULT_AVATAR;
        };
    }

    global.HosAvatar = {
        DEFAULT: DEFAULT_AVATAR,
        resolve: resolveAvatar,
        bind: bindAvatarImg
    };
})(typeof window !== 'undefined' ? window : this);
