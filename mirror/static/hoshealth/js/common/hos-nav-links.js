/**
 * 前台一级栏目（写死，与 hos_cms_category 根节点 category_code 一致）
 * 视频子栏目仍由接口 /api/hoshealth/categories?businessType=VIDEO_LIBRARY 动态加载
 */
(function (window) {
    var TEACHER_STYLE_CODE = 'TEACHER_STYLE';
    var VIDEO_LIBRARY_CODE = 'VIDEO_LIBRARY';

    /** @type {{categoryCode:string,nameKey:string,categoryName:string,businessType:string,sortOrder:number,parentId:number}[]} */
    var ROOT_NAV_CHANNELS = [
        { categoryCode: 'VIDEO_LIBRARY', nameKey: 'nav.cat.video', categoryName: '视频', businessType: 'VIDEO_LIBRARY', sortOrder: 1, parentId: 0 },
        { categoryCode: 'LESSON', nameKey: 'nav.cat.lesson', categoryName: '教案', businessType: 'LESSON', sortOrder: 2, parentId: 0 },
        { categoryCode: 'CASE', nameKey: 'nav.cat.case', categoryName: '案例', businessType: 'CASE', sortOrder: 3, parentId: 0 },
        { categoryCode: 'TEACHER_STYLE', nameKey: 'nav.cat.teacher', categoryName: '教师风采', businessType: 'TEACHER_STYLE', sortOrder: 4, parentId: 0 },
        { categoryCode: 'SCHEDULE', nameKey: 'nav.cat.schedule', categoryName: '课表', businessType: 'SCHEDULE', sortOrder: 5, parentId: 0 },
        { categoryCode: 'SCIENCE', nameKey: 'nav.cat.science', categoryName: '科普', businessType: 'SCIENCE', sortOrder: 6, parentId: 0 }
    ];

    function channelDisplayName(channel) {
        if (!channel) {
            return '';
        }
        if (channel.nameKey && window.HosI18n) {
            return window.HosI18n.t(channel.nameKey);
        }
        return channel.categoryName || '';
    }

    function normCode(cat) {
        return String((cat && cat.categoryCode) || '').trim().toUpperCase();
    }

    function normBt(cat) {
        return String((cat && cat.businessType) || '').trim().toUpperCase();
    }

    function isTeacherStyleCategory(cat) {
        return normCode(cat) === TEACHER_STYLE_CODE;
    }

    function isVideoRootCategory(cat) {
        return normCode(cat) === VIDEO_LIBRARY_CODE;
    }

    function isVideoChannelCategory(cat) {
        var bt = normBt(cat);
        return bt === 'VIDEO' || bt === 'VIDEO_LIBRARY';
    }

    function findByCode(list, categoryCode) {
        var want = String(categoryCode || '').trim().toUpperCase();
        if (!want) {
            return null;
        }
        return (list || []).find(function (c) {
            return normCode(c) === want;
        }) || null;
    }

    function findRootByCode(roots, categoryCode) {
        return findByCode(roots || getRootNavChannels(), categoryCode);
    }

    function isRootChannelCode(categoryCode) {
        return !!findRootByCode(ROOT_NAV_CHANNELS, categoryCode);
    }

    /** 返回一级栏目副本（避免页面脚本改写字面量）；categoryName 随当前语言解析 */
    function getRootNavChannels() {
        return ROOT_NAV_CHANNELS.map(function (c) {
            return {
                categoryCode: c.categoryCode,
                nameKey: c.nameKey,
                categoryName: channelDisplayName(c),
                businessType: c.businessType,
                sortOrder: c.sortOrder,
                parentId: c.parentId
            };
        });
    }

    /** 内容列表 API 的 businessType（视频栏目下内容为 VIDEO） */
    function resolveContentBusinessType(channelCodeOrBt) {
        var t = String(channelCodeOrBt || '').trim().toUpperCase();
        if (t === 'VIDEO' || t === 'VIDEO_LIBRARY') {
            return 'VIDEO';
        }
        if (t === 'TEACHER_STYLE') {
            return 'TEACHER';
        }
        return t;
    }

    /** 按 businessType 匹配一级栏目（VIDEO 对应 VIDEO_LIBRARY） */
    function findRootByBusinessType(roots, businessType) {
        var want = String(businessType || '').trim().toUpperCase();
        if (!want) {
            return null;
        }
        var list = roots || getRootNavChannels();
        if (want === 'VIDEO' || want === 'VIDEO_LIBRARY') {
            return findByCode(list, VIDEO_LIBRARY_CODE) || list.find(isVideoChannelCategory) || null;
        }
        return list.find(function (c) {
            return normBt(c) === want && Number(c.parentId != null ? c.parentId : 0) === 0;
        }) || null;
    }

    /**
     * 栏目前台链接：/hoshealth/category?categoryCode=LESSON（含教师风采，与其它栏目同一分类页）
     */
    function buildCategoryHref(categoryCode) {
        var code = String(categoryCode || '').trim().toUpperCase();
        if (!code) {
            return '/hoshealth/category';
        }
        return '/hoshealth/category?categoryCode=' + encodeURIComponent(code);
    }

    function buildRootCategoryHref(cat) {
        if (!cat) {
            return '/hoshealth/category';
        }
        return buildCategoryHref(normCode(cat));
    }

    function buildMoreHrefByCode(roots, categoryCode, fallbackHref) {
        var cat = findRootByCode(roots, categoryCode);
        return cat ? buildRootCategoryHref(cat) : buildCategoryHref(categoryCode) || fallbackHref || '/hoshealth/category';
    }

    /** 顶栏扩展项（非一级栏目），不参与「所有」匹配 */
    function isDecorNavAnchor(el) {
        if (!el || !el.getAttribute) {
            return false;
        }
        var role = el.getAttribute('data-nav-role');
        return role === 'contact' || role === 'weapp-fallback' || role === 'music-weapp' || role === 'music-care';
    }

    function forEachTopNavAnchor(callback) {
        var nav = document.getElementById('nav');
        if (!nav || typeof callback !== 'function') {
            return;
        }
        var list = nav.querySelectorAll('a');
        var i;
        for (i = 0; i < list.length; i++) {
            callback(list[i]);
        }
    }

    /**
     * 高亮顶栏扩展操作项（联系老师 / 音乐调节情绪）或「所有」。
     * @param {string} role all | contact | music-weapp | music-care
     */
    function setNavActionHighlight(role) {
        var want = String(role || '').trim();
        forEachTopNavAnchor(function (a) {
            var r = a.getAttribute('data-nav-role');
            if (isDecorNavAnchor(a)) {
                a.classList.toggle('active', r === want);
            } else if (r === 'all') {
                a.classList.toggle('active', want === 'all');
            } else {
                a.classList.remove('active');
            }
        });
    }

    function isHomeNavPath() {
        var path = String(window.location.pathname || '');
        return path === '/hoshealth' || path.endsWith('/hoshealth');
    }

    var lastCategoryNavActive = null;

    function restoreNavHighlightForPage() {
        if (isHomeNavPath()) {
            setNavActionHighlight('all');
        }
    }

    function reapplyCategoryNavActive() {
        if (!lastCategoryNavActive) {
            return;
        }
        applyCategoryNavActive(lastCategoryNavActive.type, lastCategoryNavActive.rootCode);
    }

    function restoreNavHighlightAfterAction() {
        if (isHomeNavPath()) {
            setNavActionHighlight('all');
            return;
        }
        reapplyCategoryNavActive();
    }

    /**
     * 分类页：高亮一级栏目 tab（「所有」或带 categoryCode 的项）。
     */
    function applyCategoryNavActive(type, rootCategoryCode) {
        lastCategoryNavActive = {
            type: type,
            rootCode: rootCategoryCode
        };
        var rootCode = rootCategoryCode != null ? String(rootCategoryCode).trim().toUpperCase() : '';
        var tabType = String(type || '').trim().toUpperCase();
        forEachTopNavAnchor(function (a) {
            if (isDecorNavAnchor(a)) {
                a.classList.remove('active');
                return;
            }
            var active = false;
            var navRole = a.getAttribute('data-nav-role');
            var dcode = (a.getAttribute('data-category-code') || '').trim().toUpperCase();
            if (tabType === 'ALL' && navRole === 'all') {
                active = true;
            } else if (rootCode && dcode && dcode === rootCode) {
                active = true;
            }
            a.classList.toggle('active', active);
        });
    }

    function bindTopNavClickHighlight() {
        var nav = document.getElementById('nav');
        if (!nav || nav.dataset.hosNavBound === '1') {
            return;
        }
        nav.dataset.hosNavBound = '1';
        nav.addEventListener('click', function (event) {
            var target = event.target;
            if (!target || !target.closest) {
                return;
            }
            var link = target.closest('a');
            if (!link || !nav.contains(link)) {
                return;
            }
            var role = link.getAttribute('data-nav-role');
            if (role === 'all') {
                setNavActionHighlight('all');
                return;
            }
            if (role === 'contact' || role === 'music-weapp' || role === 'music-care' || role === 'weapp-fallback') {
                return;
            }
            if (link.getAttribute('data-category-code')) {
                return;
            }
            var href = link.getAttribute('href') || '';
            if (href.indexOf('/hoshealth/category') !== -1) {
                forEachTopNavAnchor(function (a) {
                    a.classList.toggle('active', a === link);
                });
            }
        });
    }

    bindTopNavClickHighlight();

    window.HosNavLinks = {
        TEACHER_STYLE_CODE: TEACHER_STYLE_CODE,
        VIDEO_LIBRARY_CODE: VIDEO_LIBRARY_CODE,
        ROOT_NAV_CHANNELS: ROOT_NAV_CHANNELS,
        normCode: normCode,
        normBt: normBt,
        isTeacherStyleCategory: isTeacherStyleCategory,
        isVideoRootCategory: isVideoRootCategory,
        isVideoChannelCategory: isVideoChannelCategory,
        isRootChannelCode: isRootChannelCode,
        getRootNavChannels: getRootNavChannels,
        channelDisplayName: channelDisplayName,
        resolveContentBusinessType: resolveContentBusinessType,
        findByCode: findByCode,
        findRootByCode: findRootByCode,
        findRootByBusinessType: findRootByBusinessType,
        buildCategoryHref: buildCategoryHref,
        buildRootCategoryHref: buildRootCategoryHref,
        buildMoreHrefByCode: buildMoreHrefByCode,
        isDecorNavAnchor: isDecorNavAnchor,
        setNavActionHighlight: setNavActionHighlight,
        restoreNavHighlightForPage: restoreNavHighlightForPage,
        restoreNavHighlightAfterAction: restoreNavHighlightAfterAction,
        reapplyCategoryNavActive: reapplyCategoryNavActive,
        applyCategoryNavActive: applyCategoryNavActive
    };
})(window);
