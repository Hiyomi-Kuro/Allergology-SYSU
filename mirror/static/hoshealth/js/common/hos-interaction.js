(function (window) {
    function t(key, fb) {
        return window.HosI18n ? window.HosI18n.t(key) : fb;
    }

    function setCountText(id, value) {
        var node = document.getElementById(id);
        if (node) {
            node.textContent = Number(value || 0);
        }
    }

    function setActionActive(id, active) {
        var node = document.getElementById(id);
        if (node) {
            node.classList.toggle("active", !!active);
        }
    }

    function renderListStats(item, state, handlers, extraClass) {
        var render = window.HosRender || {};
        var iconSvg = render.iconSvg || function () { return ""; };
        var viewCount = Number(item.viewCount || 0);
        var likeCount = Number(item.likeCount || 0);
        var favoriteCount = Number(item.favoriteCount || 0);
        var liked = !!(state && state.liked);
        var favorited = !!(state && state.favorited);
        var className = "interaction-stats" + (extraClass ? " " + extraClass : "");
        var allow = canReactOnList();
        var likeHtml = allow
            ? '<button class="stat-item stat-action ' + (liked ? "active" : "") + '" onclick="' + handlers.like + '(event, ' + item.contentId + ')" title="' + t('aria.stat.like', '点赞') + '">'
                + iconSvg("like") + '<span id="likeCount-' + item.contentId + '">' + likeCount + '</span></button>'
            : '<span class="stat-item" title="' + t('aria.stat.like', '点赞') + '">' + iconSvg("like") + '<span>' + likeCount + '</span></span>';
        var favoriteHtml = allow
            ? '<button class="stat-item stat-action ' + (favorited ? "active" : "") + '" onclick="' + handlers.favorite + '(event, ' + item.contentId + ')" title="' + t('aria.stat.love', '喜欢') + '">'
                + iconSvg("favorite") + '<span id="favoriteCount-' + item.contentId + '">' + favoriteCount + '</span></button>'
            : '<span class="stat-item" title="' + t('aria.stat.favorite', '收藏') + '">' + iconSvg("favorite") + '<span>' + favoriteCount + '</span></span>';
        return ''
            + '<div class="' + className + '">'
            + '<span class="stat-item" title="' + t('aria.stat.view', '浏览') + '">' + iconSvg("view") + '<span>' + viewCount + '</span></span>'
            + likeHtml
            + favoriteHtml
            + '</div>';
    }

    /**
     * 未登录或已知是游客时，列表不提供点赞、收藏按钮。
     */
    function canReactOnList() {
        if (!window.HosAuth || !window.HosAuth.resolveHosToken()) {
            return false;
        }
        return window.__hosIdentityType !== "VISITOR";
    }

    /**
     * 列表只读统计：浏览、评论、收藏（首页楼层等不可点赞处）
     *
     * @param item 内容
     * @returns {string} HTML
     */
    function renderListCountStats(item) {
        var render = window.HosRender || {};
        var iconSvg = render.iconSvg || function () { return ""; };
        var viewCount = Number((item && item.viewCount) || 0);
        var commentCount = Number((item && item.commentCount) || 0);
        var favoriteCount = Number((item && item.favoriteCount) || 0);
        return ''
            + '<div class="interaction-stats">'
            + '<span class="stat-item" title="' + t('aria.stat.view', '浏览') + '">' + iconSvg("view") + '<span>' + viewCount + '</span></span>'
            + '<span class="stat-item" title="' + t('aria.stat.comment', '评论') + '">' + iconSvg("comment") + '<span>' + commentCount + '</span></span>'
            + '<span class="stat-item" title="' + t('aria.stat.favorite', '收藏') + '">' + iconSvg("favorite") + '<span>' + favoriteCount + '</span></span>'
            + '</div>';
    }

    window.HosInteraction = {
        setCountText: setCountText,
        setActionActive: setActionActive,
        renderListStats: renderListStats,
        renderListCountStats: renderListCountStats
    };
})(window);
