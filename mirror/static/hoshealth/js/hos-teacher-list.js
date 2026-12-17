/**
 * 教师风采列表工具：展示顺序等与弹层无关的纯逻辑。
 */
(function (window) {
    /**
     * sortOrder 升序（缺省靠后），同序按 contentId 升序。
     * 与后台 hos_cms_content.sort_order 一致。
     */
    function sortByDisplayOrder(rows) {
        return (rows || []).slice().sort(function (a, b) {
            var sa = a && a.sortOrder != null && a.sortOrder !== ''
                ? Number(a.sortOrder)
                : Number.MAX_SAFE_INTEGER;
            var sb = b && b.sortOrder != null && b.sortOrder !== ''
                ? Number(b.sortOrder)
                : Number.MAX_SAFE_INTEGER;
            if (!isFinite(sa)) {
                sa = Number.MAX_SAFE_INTEGER;
            }
            if (!isFinite(sb)) {
                sb = Number.MAX_SAFE_INTEGER;
            }
            if (sa !== sb) {
                return sa - sb;
            }
            return (Number(a && a.contentId) || 0) - (Number(b && b.contentId) || 0);
        });
    }

    function parseJobTitle(content) {
        if (!content || !content.extendData) {
            return '';
        }
        try {
            var ext = typeof content.extendData === 'string'
                ? JSON.parse(content.extendData)
                : content.extendData;
            return (ext.job_title || '').trim();
        } catch (e) {
            return '';
        }
    }

    window.HosTeacherList = {
        sortByDisplayOrder: sortByDisplayOrder,
        parseJobTitle: parseJobTitle
    };
})(window);
