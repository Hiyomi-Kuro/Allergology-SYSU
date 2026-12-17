/*
 * Shared privacy sanitizer for captured hoshealth data.
 *
 * Works both in Node (tools/sanitize-auth.js) and in the browser capture
 * script (served together with tools/capture-in-page.js).
 *
 * Rules are deliberately field-based: person-identifying properties are
 * replaced with neutral values, id fields collapse to 1, and every literal
 * from the captured profile (name, nickname, student number, avatar URL...)
 * is removed from free text.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.HosPrivacy = factory();
    }
})(typeof self !== 'undefined' ? self : this, function () {
    const AVATAR_PLACEHOLDER = '/static/hoshealth/images/avatar3.png';
    const NAME_PLACEHOLDER = '匿名用户';

    const FIELD_VALUES = {
        realName: NAME_PLACEHOLDER,
        nickName: NAME_PLACEHOLDER,
        nickname: NAME_PLACEHOLDER,
        userName: NAME_PLACEHOLDER,
        userRealName: NAME_PLACEHOLDER,
        userNickname: NAME_PLACEHOLDER,
        publisherNickname: NAME_PLACEHOLDER,
        ownerName: NAME_PLACEHOLDER,
        leaderName: NAME_PLACEHOLDER,
        displayName: '本地用户',
        loginName: '',
        publisherLoginName: '',
        operatorSysLoginName: '',
        operatorSysUserName: '',
        avatar: AVATAR_PLACEHOLDER,
        userAvatar: AVATAR_PLACEHOLDER,
        phone: '',
        email: '',
        studentNo: '',
        teacherNo: '',
        openid: '',
        userOpenid: '',
        school: '',
        college: '',
        grade: '',
        major: '',
        education: '',
        residence: '',
        allergyStatus: '',
        allergyInterests: '',
        gender: '',
        age: null,
        learnerRole: ''
    };

    const ID_FIELDS = /^(userId|ownerUserId|publisherHosUserId|operatorSysUserId|hiddenByHosUserId|replyToUserId|createBy|updateBy)$/;

    // Site-specific literals that should not be reproduced verbatim.
    const LITERAL_REPLACEMENTS = {
        '26级临床学术型研究生（东校园）': '临床变态反应学'
    };

    function collectSensitive(profile) {
        const set = new Set();
        if (!profile) return set;
        for (const key of ['realName', 'nickname', 'loginName', 'studentNo', 'teacherNo', 'phone', 'email', 'avatar', 'openid']) {
            const value = profile[key];
            if (typeof value === 'string' && value.trim().length > 1) set.add(value.trim());
        }
        return set;
    }

    function replaceLiterals(text, sensitive) {
        let out = String(text);
        for (const [from, to] of Object.entries(LITERAL_REPLACEMENTS)) {
            out = out.split(from).join(to);
        }
        for (const literal of sensitive) {
            if (!literal) continue;
            const replacement = literal.includes('://') ? AVATAR_PLACEHOLDER : NAME_PLACEHOLDER;
            out = out.split(literal).join(replacement);
        }
        return out;
    }

    function sanitize(value, sensitive) {
        if (typeof value === 'string') return replaceLiterals(value, sensitive);
        if (Array.isArray(value)) return value.map((item) => sanitize(item, sensitive));
        if (value && typeof value === 'object') {
            const out = {};
            for (const [key, item] of Object.entries(value)) {
                if (Object.prototype.hasOwnProperty.call(FIELD_VALUES, key)) {
                    out[key] = FIELD_VALUES[key];
                    continue;
                }
                if (ID_FIELDS.test(key) && (typeof item === 'number' || /^\d+$/.test(String(item || '')))) {
                    out[key] = 1;
                    continue;
                }
                out[key] = sanitize(item, sensitive);
            }
            return out;
        }
        return value;
    }

    function sanitizeJsonText(text, sensitive) {
        try {
            return JSON.stringify(sanitize(JSON.parse(text), sensitive));
        } catch (error) {
            return replaceLiterals(text, sensitive);
        }
    }

    return {
        AVATAR_PLACEHOLDER,
        NAME_PLACEHOLDER,
        collectSensitive,
        sanitize,
        sanitizeJsonText,
        replaceLiterals
    };
});
