/**
 * HosHealth 枚举值统一映射（展示文案走 HosI18n；无 i18n 时用中文 fallback，避免后台露出 0/1）
 */
(function (window) {
    var businessTypeKeys = {
        VIDEO_LIBRARY: 'enum.biz.videoLibrary',
        VIDEO: 'enum.biz.video',
        LESSON: 'enum.biz.lesson',
        CASE: 'enum.biz.case',
        IMAGE: 'enum.biz.image',
        TEACHER: 'enum.biz.teacher',
        SCIENCE: 'enum.biz.science',
        SCHEDULE: 'enum.biz.schedule',
        TEACHER_STYLE: 'enum.biz.teacher'
    };

    var businessTypeFallback = {
        VIDEO_LIBRARY: '视频库',
        VIDEO: '视频',
        LESSON: '教案',
        CASE: '案例',
        IMAGE: '图片集',
        TEACHER: '教师风采',
        SCIENCE: '科普',
        SCHEDULE: '课表',
        TEACHER_STYLE: '教师风采'
    };

    function tr(key, fallback) {
        if (window.HosI18n && key) {
            var text = window.HosI18n.t(key);
            if (text && text !== key) {
                return text;
            }
        }
        return fallback != null ? fallback : (key || '-');
    }

    function resolveMap(keyMap, fallbackMap) {
        var out = {};
        Object.keys(keyMap || {}).forEach(function (code) {
            var fb = fallbackMap && fallbackMap[code] != null ? fallbackMap[code] : code;
            out[code] = tr(keyMap[code], fb);
        });
        return out;
    }

    var HosEnum = {
        /** 内容发布状态码（与 hos_cms_content.status 一致） */
        contentStatus: {
            PUBLISHED: '1',
            OFFLINE: '0'
        },
        businessTypeKeyMap: businessTypeKeys,
        contentTypeKeyMap: businessTypeKeys,
        contentStatusKeyMap: {
            '1': 'enum.contentStatus.on',
            '0': 'enum.contentStatus.off'
        },
        contentStatusFallback: {
            '1': '发布',
            '0': '下线'
        },
        publishModeKeyMap: {
            SELF: 'enum.publishMode.self',
            DELEGATED: 'enum.publishMode.delegated'
        },
        publishModeFallback: {
            SELF: '本人发布',
            DELEGATED: '代发'
        },
        commonStatusKeyMap: {
            '0': 'enum.commonStatus.ok',
            '1': 'enum.commonStatus.off'
        },
        commonStatusFallback: {
            '0': '正常',
            '1': '停用'
        },
        identityTypeKeyMap: {
            TEACHER: 'enum.identity.teacher',
            STUDENT: 'enum.identity.student',
            VISITOR: 'enum.identity.visitor',
            GENERAL_VISITOR: 'enum.identity.generalVisitor',
            ADMIN: 'enum.identity.admin'
        },
        identityTypeFallback: {
            TEACHER: '教师',
            STUDENT: '学生',
            VISITOR: '游客',
            GENERAL_VISITOR: '一般访客',
            ADMIN: '管理员'
        },
        learnerRoleFallback: {
            NON_MED_STUDENT: '非医学专业学生',
            MED_UNDERGRAD: '医学专业本科生',
            GRADUATE: '研究生',
            RESIDENT: '住培/进修人员',
            SPECIALIST: '专科医生/护士',
            PRIMARY_CARE: '基层医生',
            TEACHER: '教师',
            GENERAL_VISITOR: '一般访客',
            VISITOR: '游客'
        },
        auditStatusKeyMap: {
            PENDING: 'enum.audit.pending',
            APPROVED: 'enum.audit.approved',
            REJECTED: 'enum.audit.rejected'
        },
        auditStatusFallback: {
            PENDING: '待审',
            APPROVED: '已通过',
            REJECTED: '已驳回'
        },
        avatarSourceKeyMap: {
            W: 'enum.avatarSource.wechat',
            D: 'enum.avatarSource.default',
            U: 'enum.avatarSource.upload'
        },
        avatarSourceFallback: {
            W: '微信',
            D: '默认',
            U: '上传'
        },
        bannerLinkTypeKeyMap: {
            VIDEO: 'enum.biz.video',
            LESSON: 'enum.biz.lesson',
            CASE: 'enum.biz.case',
            IMAGE: 'enum.biz.image',
            SCIENCE: 'enum.biz.science',
            SCHEDULE: 'enum.biz.schedule',
            URL: 'enum.link.url'
        },
        actionTypeKeyMap: {
            VIEW: 'enum.action.view',
            PLAY: 'enum.action.play',
            DOWNLOAD: 'enum.action.download',
            LIKE: 'enum.action.like',
            FAVORITE: 'enum.action.favorite',
            COMMENT: 'enum.action.comment'
        },
        abSwitchKeyMap: {
            '1': 'enum.ab.switch.on',
            '0': 'enum.ab.switch.off'
        },
        abSwitchFallback: {
            '1': '开启',
            '0': '关闭'
        },
        abAccessPolicyKeyMap: {
            CONTROL: 'enum.ab.policy.control',
            TREATMENT: 'enum.ab.policy.treatment'
        },
        abAccessPolicyFallback: {
            CONTROL: '对照组',
            TREATMENT: '实验组'
        },
        abDefaultAccessKeyMap: {
            ALLOW: 'enum.ab.default.allow',
            DENY: 'enum.ab.default.deny'
        },
        abDefaultAccessFallback: {
            ALLOW: '默认开放',
            DENY: '默认关闭'
        },
        get businessTypeMap() { return resolveMap(businessTypeKeys, businessTypeFallback); },
        get contentTypeMap() { return resolveMap(businessTypeKeys, businessTypeFallback); },
        get contentStatusMap() { return resolveMap(this.contentStatusKeyMap, this.contentStatusFallback); },
        get publishModeMap() { return resolveMap(this.publishModeKeyMap, this.publishModeFallback); },
        get commonStatusMap() { return resolveMap(this.commonStatusKeyMap, this.commonStatusFallback); },
        get identityTypeMap() {
            return resolveMap(this.identityTypeKeyMap, this.identityTypeFallback);
        },
        learnerRoleLabel: function (code) {
            var key = code === undefined || code === null ? '' : String(code);
            if (!key) {
                return '';
            }
            return (this.learnerRoleFallback && this.learnerRoleFallback[key]) || key;
        },
        get auditStatusMap() { return resolveMap(this.auditStatusKeyMap, this.auditStatusFallback); },
        get avatarSourceMap() { return resolveMap(this.avatarSourceKeyMap, this.avatarSourceFallback); },
        get bannerLinkTypeMap() { return resolveMap(this.bannerLinkTypeKeyMap, businessTypeFallback); },
        get actionTypeMap() { return resolveMap(this.actionTypeKeyMap); },
        get abSwitchMap() { return resolveMap(this.abSwitchKeyMap, this.abSwitchFallback); },
        get abAccessPolicyMap() { return resolveMap(this.abAccessPolicyKeyMap, this.abAccessPolicyFallback); },
        get abDefaultAccessMap() { return resolveMap(this.abDefaultAccessKeyMap, this.abDefaultAccessFallback); },
        labelOf: function (map, value, defaultValue) {
            var key = value === undefined || value === null ? '' : String(value);
            if (!map) {
                return defaultValue || '-';
            }
            var raw = map[key] || map[value];
            if (raw == null || raw === '') {
                return defaultValue || '-';
            }
            if (typeof raw === 'string' && raw.indexOf('.') > 0 && window.HosI18n && window.HosI18nMessages) {
                var locale = window.HosI18n.getLocale();
                var pack = window.HosI18nMessages[locale] || {};
                if (pack[raw]) {
                    return window.HosI18n.t(raw);
                }
            }
            return raw;
        },
        /** 内容状态展示：优先 map，兜底 contentStatusFallback */
        contentStatusLabel: function (value, defaultValue) {
            return this.labelOf(this.contentStatusMap, value, defaultValue || '-');
        },
        labelByKeyMap: function (keyMap, value, defaultValue) {
            var code = value === undefined || value === null ? '' : String(value);
            var i18nKey = keyMap && (keyMap[code] || keyMap[value]);
            if (!i18nKey) {
                return defaultValue || '-';
            }
            return tr(i18nKey, defaultValue || '-');
        }
    };
    window.HosEnum = HosEnum;

    var teacherCollegeHospital = '中山大学第三附属医院';
    window.HosTeacherCollege = {
        HOSPITAL: teacherCollegeHospital,
        applyStored: function (college) {
            var name = college == null ? '' : String(college).trim();
            if (name === teacherCollegeHospital) {
                return { choice: 'HOSPITAL', custom: '' };
            }
            if (name) {
                return { choice: 'OTHER', custom: name };
            }
            return { choice: '', custom: '' };
        },
        resolve: function (choice, custom) {
            if (choice === 'HOSPITAL') {
                return { college: teacherCollegeHospital, affiliation: 'INTERNAL' };
            }
            if (choice === 'OTHER') {
                return { college: (custom || '').trim(), affiliation: 'EXTERNAL' };
            }
            return { college: '', affiliation: '' };
        }
    };
})(window);
