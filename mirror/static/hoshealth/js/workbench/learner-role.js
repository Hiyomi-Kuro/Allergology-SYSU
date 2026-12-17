(function (window) {
    var STUDENT_ROLES = ['NON_MED_STUDENT', 'MED_UNDERGRAD', 'GRADUATE', 'RESIDENT', 'SPECIALIST', 'PRIMARY_CARE'];
    var CLOSED_ROLES = [];
    var OPEN_WORKBENCH = STUDENT_ROLES;

    var LABEL_META = {
        NON_MED_STUDENT: ['role.label.nonMed', '非医学专业学生'],
        MED_UNDERGRAD: ['role.label.undergrad', '医学专业本科生'],
        GRADUATE: ['role.label.grad', '研究生'],
        RESIDENT: ['role.label.resident', '住培/进修人员'],
        SPECIALIST: ['role.label.specialist', '专科医生/护士'],
        PRIMARY_CARE: ['role.label.primary', '基层医生'],
        TEACHER: ['role.label.teacher', '教师'],
        GENERAL_VISITOR: ['role.label.generalVisitor', '一般访客']
    };

    var PATH_META = {
        NON_MED_STUDENT: ['role.path.nonMed', '变态反应学通识学习路径'],
        MED_UNDERGRAD: ['role.path.undergrad', '医学本科变态反应学学习路径'],
        GRADUATE: ['role.path.grad', '研究生变态反应学学习路径'],
        RESIDENT: ['role.path.resident', '临床能力提升路径'],
        SPECIALIST: ['role.path.specialist', '专病及临床实践路径'],
        PRIMARY_CARE: ['role.path.primary', '常见过敏性疾病识别与转诊路径'],
        TEACHER: ['role.path.teacher', '我的课程、教研活动、共建任务、贡献档案']
    };

    function t(key, fb) {
        return window.HosI18n ? window.HosI18n.t(key) : fb;
    }

    function resolveMap(meta) {
        var out = {};
        Object.keys(meta).forEach(function (code) {
            out[code] = t(meta[code][0], meta[code][1]);
        });
        return out;
    }

    window.HosLearnerRole = {
        OPEN_WORKBENCH: OPEN_WORKBENCH,
        STUDENT_ROLES: STUDENT_ROLES,
        CLOSED_ROLES: CLOSED_ROLES,
        get label() {
            return resolveMap(LABEL_META);
        },
        get pathLabel() {
            return resolveMap(PATH_META);
        },
        toIdentityType: function (role) {
            if (role === 'TEACHER') {
                return 'TEACHER';
            }
            if (role === 'GENERAL_VISITOR') {
                return 'GENERAL_VISITOR';
            }
            return STUDENT_ROLES.indexOf(role) >= 0 ? 'STUDENT' : null;
        },
        isGeneralVisitor: function (role) {
            return role === 'GENERAL_VISITOR';
        },
        isStudent: function (role) {
            return STUDENT_ROLES.indexOf(role) >= 0;
        },
        isOpen: function (role) {
            return OPEN_WORKBENCH.indexOf(role) >= 0;
        },
        isStudentForm: function (role) {
            return STUDENT_ROLES.indexOf(role) >= 0;
        },
        isClosed: function (role) {
            return CLOSED_ROLES.indexOf(role) >= 0;
        },
        isTeacher: function (role) {
            return role === 'TEACHER';
        },
        isSubmittable: function (role) {
            return this.isStudentForm(role) || this.isTeacher(role) || this.isGeneralVisitor(role);
        }
    };
})(window);
