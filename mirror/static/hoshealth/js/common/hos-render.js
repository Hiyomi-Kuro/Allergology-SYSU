(function (window) {
    /**
     * iOS / Safari 不支持 "yyyy-MM-dd HH:mm:ss"（空格分隔），先归一再解析。
     *
     * @param {*} value 时间字符串、时间戳或 Date
     * @returns {Date|null}
     */
    function parseDate(value) {
        if (value == null || value === "") {
            return null;
        }
        if (value instanceof Date) {
            return isNaN(value.getTime()) ? null : value;
        }
        if (typeof value === "number") {
            var fromNum = new Date(value);
            return isNaN(fromNum.getTime()) ? null : fromNum;
        }
        var raw = String(value).trim();
        if (!raw) {
            return null;
        }
        var normalized = raw.replace(/(\.\d{1,3})/, "");
        if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?/.test(normalized)) {
            normalized = normalized.replace(" ", "T");
        }
        var date = new Date(normalized);
        if (!isNaN(date.getTime())) {
            return date;
        }
        date = new Date(normalized.replace(/-/g, "/").replace("T", " "));
        if (!isNaN(date.getTime())) {
            return date;
        }
        return null;
    }

    function pad2(n) {
        return String(n).padStart(2, "0");
    }

    function formatDate(dateStr) {
        var date = parseDate(dateStr);
        if (!date) {
            return "";
        }
        return date.getFullYear() + "-" + pad2(date.getMonth() + 1) + "-" + pad2(date.getDate());
    }

    function formatDateTime(dateStr) {
        var date = parseDate(dateStr);
        if (!date) {
            return "";
        }
        return formatDate(date) + " " + pad2(date.getHours()) + ":" + pad2(date.getMinutes());
    }

  /**
   * 评论列表用相对时间（如：刚刚、3分钟前、昨天）
   */
    function formatRelativeTime(dateStr) {
        if (!dateStr) {
            return "";
        }
        var date = parseDate(dateStr);
        if (!date) {
            return "";
        }
        var now = Date.now();
        var diff = now - date.getTime();
        function tr(key, params, fallback) {
            return window.HosI18n ? window.HosI18n.t(key, params) : fallback;
        }
        if (diff < 0) {
            return tr("time.justNow", null, "刚刚");
        }
        var sec = Math.floor(diff / 1000);
        if (sec < 60) {
            return tr("time.justNow", null, "刚刚");
        }
        var min = Math.floor(sec / 60);
        if (min < 60) {
            return tr("time.minutesAgo", { n: min }, min + "分钟前");
        }
        var hour = Math.floor(min / 60);
        if (hour < 24) {
            return tr("time.hoursAgo", { n: hour }, hour + "小时前");
        }
        var day = Math.floor(hour / 24);
        if (day < 7) {
            return tr("time.daysAgo", { n: day }, day + "天前");
        }
        if (day < 30) {
            var weeks = Math.floor(day / 7);
            return tr("time.weeksAgo", { n: weeks }, weeks + "周前");
        }
        return formatDateTime(dateStr);
    }

    function iconSvg(type) {
        var icons = {
            view: '<svg class="stat-icon" viewBox="0 0 24 24" fill="none"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.8"/></svg>',
            like: '<svg class="stat-icon" viewBox="0 0 24 24" fill="none"><path d="M14 10V5.5c0-1.4-1.1-2.5-2.5-2.5L8 10v10h9.4c1 0 1.9-.7 2.1-1.7l1.2-5.6c.3-1.4-.7-2.7-2.1-2.7H14Z" stroke="currentColor" stroke-width="1.8"/><path d="M4 10h4v10H4z" stroke="currentColor" stroke-width="1.8"/></svg>',
            favorite: '<svg class="stat-icon" viewBox="0 0 24 24" fill="none"><path d="M12 20s-7-4.5-9-8.5C1.4 8.6 3.2 5 6.9 5c2 0 3.1 1 4.1 2.2C12 6 13.1 5 15.1 5 18.8 5 20.6 8.6 21 11.5c-2 4-9 8.5-9 8.5Z" stroke="currentColor" stroke-width="1.8"/></svg>',
            comment: '<svg class="stat-icon" viewBox="0 0 24 24" fill="none"><path d="M4 5h16v11H8l-4 3V5Z" stroke="currentColor" stroke-width="1.8"/></svg>'
        };
        return icons[type] || "";
    }

    function escapeHtml(text) {
        return String(text || "").replace(/[&<>"']/g, function (ch) {
            return {
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            }[ch];
        });
    }

    /**
     * 列表卡片 meta 行：单位、作者、发布日期
     */
    function formatListMeta(item) {
        if (!item) {
            return "";
        }
        var left = [];
        var unit = String(item.authorUnit || "").trim();
        var author = String(item.author || "").trim();
        if (unit) {
            left.push('<span class="meta-unit">' + escapeHtml(unit) + "</span>");
        }
        if (author) {
            if (left.length) {
                left.push('<span class="meta-sep">·</span>');
            }
            left.push('<span class="meta-author">' + escapeHtml(author) + "</span>");
        }
        var html = "";
        if (left.length) {
            html += '<span class="meta-left">' + left.join("") + "</span>";
        }
        var dateStr = formatDate(item.createTime);
        if (dateStr) {
            html += '<span class="meta-date">' + escapeHtml(dateStr) + "</span>";
        }
        return html;
    }

    window.HosRender = {
        formatDate: formatDate,
        formatDateTime: formatDateTime,
        formatRelativeTime: formatRelativeTime,
        formatListMeta: formatListMeta,
        iconSvg: iconSvg,
        escapeHtml: escapeHtml
    };
})(window);
