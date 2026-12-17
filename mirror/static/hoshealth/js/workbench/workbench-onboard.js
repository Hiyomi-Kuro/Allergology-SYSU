(function () {
    var ICONS = {
        cap: '<svg class="wb-role-ico" viewBox="0 0 24 24" fill="none"><path d="M3 10.2 12 6l9 4.2-9 4.2L3 10.2Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M7 12.2v4.2c1.6 1.2 3.2 1.8 5 1.8s3.4-.6 5-1.8v-4.2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
        person: '<svg class="wb-role-ico" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="8" r="3.1" stroke="currentColor" stroke-width="1.7"/><path d="M5.5 19c1.1-3 3.3-4.4 6.5-4.4S17.4 16 18.5 19" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
        bag: '<svg class="wb-role-ico" viewBox="0 0 24 24" fill="none"><rect x="4.5" y="8" width="15" height="11.5" rx="2" stroke="currentColor" stroke-width="1.7"/><path d="M9 8V6.6A2.4 2.4 0 0 1 11.4 4.2h1.2A2.4 2.4 0 0 1 15 6.6V8M12 12.2v4M10 14.2h4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
        clinic: '<svg class="wb-role-ico" viewBox="0 0 24 24" fill="none"><path d="M5 20V9.2L12 4.6 19 9.2V20H5Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M10 13h4M12 11v4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
        book: '<svg class="wb-role-ico" viewBox="0 0 24 24" fill="none"><path d="M6 5.5h11.2v13.2H6A1.8 1.8 0 0 1 4.2 16.9V7.3A1.8 1.8 0 0 1 6 5.5Z" stroke="currentColor" stroke-width="1.7"/><path d="M8.4 9.2h6.4M8.4 12.2h6.4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>'
    };

    var ROLE_DEFS = [
        { role: 'NON_MED_STUDENT', icon: ICONS.cap },
        { role: 'MED_UNDERGRAD', icon: ICONS.cap },
        { role: 'GRADUATE', icon: ICONS.cap },
        { role: 'RESIDENT', icon: ICONS.person },
        { role: 'SPECIALIST', icon: ICONS.bag },
        { role: 'PRIMARY_CARE', icon: ICONS.clinic },
        { role: 'TEACHER', icon: ICONS.book },
        { role: 'GENERAL_VISITOR', icon: ICONS.person }
    ];

    var DISEASES = [
        ['ALLERGIC_RHINITIS', 'disease.rhinitis', '过敏性鼻炎'],
        ['ALLERGIC_ASTHMA', 'disease.asthma', '过敏性哮喘'],
        ['ALLERGIC_CONJUNCTIVITIS', 'disease.conjunctivitis', '过敏性结膜炎'],
        ['URTICARIA', 'disease.urticaria', '荨麻疹'],
        ['ATOPIC_DERMATITIS', 'disease.atopic', '特应性皮炎 / 湿疹'],
        ['CONTACT_DERMATITIS', 'disease.contact', '接触性皮炎'],
        ['FOOD_ALLERGY', 'disease.food', '食物过敏'],
        ['DRUG_ALLERGY', 'disease.drug', '药物过敏'],
        ['ANAPHYLAXIS', 'disease.anaphylaxis', '严重过敏反应 / 过敏性休克']
    ];

    var selectedRole = '';
    var currentProfile = null;
    var pendingLocked = false;
    /** 学生/老师默认花名册短表；切「完善资料」后为 true（走原审批） */
    var rosterFullForm = false;

    function t(key, fb) {
        return window.HosI18n ? window.HosI18n.t(key) : fb;
    }

    function $(id) {
        return document.getElementById(id);
    }

    function setHint(msg) {
        var el = $('wbHint');
        if (el) {
            el.textContent = msg || '';
        }
    }

    function hasCertifiedLearner(p) {
        if (!p) {
            return false;
        }
        if (p.learnerRole && HosLearnerRole.isSubmittable(p.learnerRole)) {
            return true;
        }
        return p.identityType === 'STUDENT' || p.identityType === 'TEACHER';
    }

    function renderStatusHint(p) {
        var el = $('wbStatusHint');
        if (!el) {
            return;
        }
        var audit = p && p.identityAuditStatus ? p.identityAuditStatus : '';
        el.className = 'wb-hint';
        if (audit === 'PENDING') {
            el.className = 'wb-hint is-pending';
            el.textContent = t('onboard.hint.pending', '当前审核状态：审核中，审核处理期间不可修改，请等待审核结束。');
            return;
        }
        if (audit === 'REJECTED') {
            el.className = 'wb-hint is-rejected';
            el.textContent = t('onboard.hint.rejected', '请核对资料后重新提交审核。');
            return;
        }
        if (audit === 'APPROVED' && p && (p.identityType === 'GENERAL_VISITOR' || p.learnerRole === 'GENERAL_VISITOR')) {
            el.className = 'wb-hint is-approved';
            el.textContent = t('onboard.hint.generalVisitor', '一般访客资料已生效，无需审核。修改后提交立即更新。');
            return;
        }
        if (audit === 'APPROVED' && hasCertifiedLearner(p)) {
            el.className = 'wb-hint is-approved';
            el.textContent = t('onboard.hint.approved', '需修改资料提交后将重新进入审核。');
            return;
        }
        el.textContent = t('onboard.hint.initial', '请选择学习身份并填写认证资料，提交后由管理员审核；');
    }

    function headers() {
        return window.HosAuth ? Object.assign({}, window.HosAuth.getAuthHeaders(), {
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest'
        }) : {};
    }

    function parseJson(response) {
        return response.text().then(function (text) {
            var raw = (text || '').trim();
            if (!raw) {
                throw new Error(t('err.serverNoResponse', '服务器无响应'));
            }
            try {
                return JSON.parse(raw);
            } catch (e) {
                throw new Error(t('err.serverError', '服务异常'));
            }
        });
    }

    function renderRoles() {
        var grid = $('wbRoleGrid');
        grid.innerHTML = ROLE_DEFS.map(function (item) {
            var closed = HosLearnerRole.isClosed(item.role);
            var on = selectedRole === item.role;
            var cls = 'wb-role-card' + (closed ? ' is-closed' : '') + (on ? ' is-on' : '');
            var badge = closed
                ? '<span class="wb-role-badge">' + t('badge.notOpen', '暂未开通') + '</span>'
                : '<span class="wb-role-check">✓</span>';
            return '<button type="button" class="' + cls + '" data-role="' + item.role + '">'
                + badge + item.icon
                + '<div class="wb-role-name">' + HosLearnerRole.label[item.role] + '</div></button>';
        }).join('');
        grid.querySelectorAll('.wb-role-card').forEach(function (btn) {
            btn.addEventListener('click', function () {
                if (pendingLocked) {
                    setHint(t('onboard.locked', '审核处理期间不可修改，请等待审核结束'));
                    return;
                }
                selectedRole = btn.getAttribute('data-role');
                rosterFullForm = false;
                renderRoles();
                syncPanels();
            });
        });
    }

    function val(id) {
        var el = $(id);
        return el ? (el.value || '').trim() : '';
    }

    function isApprovedStudent() {
        return !!(currentProfile
            && currentProfile.identityType === 'STUDENT'
            && currentProfile.identityAuditStatus === 'APPROVED');
    }

    function isApprovedTeacher() {
        return !!(currentProfile
            && currentProfile.identityType === 'TEACHER'
            && currentProfile.identityAuditStatus === 'APPROVED');
    }

    function isTeacherRosterRole() {
        return HosLearnerRole.isTeacher(selectedRole);
    }

    function isStudentRosterRole() {
        return HosLearnerRole.isStudentForm(selectedRole);
    }

    function showRosterMode() {
        if (rosterFullForm) {
            return false;
        }
        if (isStudentRosterRole() && !isApprovedStudent()) {
            return true;
        }
        if (isTeacherRosterRole() && !isApprovedTeacher()) {
            return true;
        }
        return false;
    }

    function syncRosterPanelCopy() {
        var panel = $('wbRosterPanel');
        var title = $('wbRosterTitle');
        var desc = $('wbRosterDesc');
        var noLabel = $('rosterNoLabel');
        var noInput = $('rosterNo');
        if (!panel) {
            return;
        }
        if (isTeacherRosterRole()) {
            panel.classList.add('is-teacher');
            if (title) {
                title.textContent = '老师名单一键绑定';
            }
            if (desc) {
                desc.textContent = '已在预导入名单中？只需工号与姓名，免审入驻。';
            }
            if (noLabel) {
                noLabel.innerHTML = '工号<span class="wb-req">*</span>';
            }
            if (noInput) {
                noInput.placeholder = '与名单工号一致';
            }
        } else {
            panel.classList.remove('is-teacher');
            if (title) {
                title.textContent = '花名册一键绑定';
            }
            if (desc) {
                desc.textContent = '已在选课名单中？只需学号与姓名，免填学校学院年级专业。';
            }
            if (noLabel) {
                noLabel.innerHTML = '学号<span class="wb-req">*</span>';
            }
            if (noInput) {
                noInput.placeholder = '与花名册一致';
            }
        }
    }

    function syncPanels() {
        var form = $('wbFormPanel');
        var closed = $('wbClosedPanel');
        var roster = $('wbRosterPanel');
        var student = $('studentFields');
        var teacher = $('teacherFields');
        var general = $('generalFields');
        var cert = $('certFields');
        var btn = $('wbSubmitBtn');
        var backBtn = $('wbRosterBackBtn');
        setHint('');
        if (roster) {
            roster.style.display = 'none';
        }
        if (backBtn) {
            backBtn.style.display = 'none';
        }
        if (!selectedRole) {
            form.style.display = 'none';
            closed.style.display = 'none';
            btn.style.display = '';
            btn.disabled = true;
            btn.textContent = t('btn.selectIdentity', '请选择认证身份');
            return;
        }
        if (HosLearnerRole.isClosed(selectedRole)) {
            form.style.display = 'none';
            closed.style.display = 'block';
            btn.style.display = '';
            btn.disabled = true;
            btn.textContent = t('onboard.roleClosed', '该身份暂未开通');
            return;
        }
        closed.style.display = 'none';

        if (showRosterMode()) {
            form.style.display = 'none';
            btn.style.display = 'none';
            if (roster) {
                syncRosterPanelCopy();
                roster.style.display = 'block';
            }
            var bindBtn = $('wbRosterBindBtn');
            if (bindBtn) {
                bindBtn.disabled = pendingLocked;
            }
            return;
        }

        form.style.display = 'block';
        btn.style.display = '';
        var generalOn = HosLearnerRole.isGeneralVisitor(selectedRole);
        if (general) {
            general.style.display = generalOn ? 'block' : 'none';
        }
        if (cert) {
            cert.style.display = generalOn ? 'none' : 'block';
        }
        student.style.display = isStudentRosterRole() ? 'block' : 'none';
        teacher.style.display = isTeacherRosterRole() ? 'block' : 'none';
        if ($('studentCollegeRow')) {
            $('studentCollegeRow').style.display = isTeacherRosterRole() ? 'none' : '';
        }
        if (backBtn && ((isStudentRosterRole() && !isApprovedStudent()) || (isTeacherRosterRole() && !isApprovedTeacher()))) {
            backBtn.style.display = 'block';
        }
        syncTeacherCollege();
        btn.disabled = pendingLocked;
        btn.textContent = pendingLocked
            ? t('btn.auditing', '审核中，请等待结果')
            : (generalOn ? t('btn.submitNow', '提交并生效') : t('btn.submitAudit', '提交审核'));
    }

    function syncTeacherCollege() {
        var choice = val('editTeacherCollege');
        var customRow = $('teacherCollegeCustomRow');
        var noRow = $('teacherNoRow');
        if (customRow) {
            customRow.style.display = choice === 'OTHER' ? 'flex' : 'none';
        }
        if (noRow) {
            noRow.style.display = choice === 'HOSPITAL' ? 'flex' : 'none';
        }
    }

    window.wbSyncTeacherCollege = syncTeacherCollege;

    function teacherCollegePayload() {
        var api = window.HosTeacherCollege;
        if (!api) {
            return { college: '', affiliation: '' };
        }
        return api.resolve(val('editTeacherCollege'), val('editTeacherCollegeCustom'));
    }

    function renderDiseases(selected) {
        var box = $('allergyInterestBox');
        if (!box) {
            return;
        }
        var picked = {};
        (selected || '').split(',').forEach(function (code) {
            if (code) {
                picked[code] = true;
            }
        });
        box.innerHTML = DISEASES.map(function (item) {
            var on = !!picked[item[0]];
            return '<label class="wb-check' + (on ? ' is-on' : '') + '"><input type="checkbox" class="allergy-interest" value="' + item[0] + '"' + (on ? ' checked' : '') + '><span>'
                + t(item[1], item[2]) + '</span></label>';
        }).join('');
        var inputs = box.querySelectorAll('.allergy-interest');
        for (var i = 0; i < inputs.length; i++) {
            inputs[i].addEventListener('change', function () {
                this.parentNode.classList.toggle('is-on', this.checked);
            });
        }
    }

    function selectedDiseases() {
        var nodes = document.querySelectorAll('.allergy-interest:checked');
        var codes = [];
        nodes.forEach(function (node) {
            codes.push(node.value);
        });
        return codes.join(',');
    }

    function applyProfile(p) {
        $('editRealName').value = p.realName || '';
        $('editSchool').value = p.school || '';
        $('editCollege').value = p.college || '';
        if ($('editTeacherCollege') && window.HosTeacherCollege) {
            var storedCollege = window.HosTeacherCollege.applyStored(p.college);
            $('editTeacherCollege').value = storedCollege.choice;
            if ($('editTeacherCollegeCustom')) {
                $('editTeacherCollegeCustom').value = storedCollege.custom;
            }
        }
        $('editGrade').value = p.grade || '';
        $('editMajor').value = p.major || '';
        $('editStudentNo').value = p.studentNo || '';
        $('editTeacherNo').value = p.teacherNo || '';
        if ($('editNickname')) {
            $('editNickname').value = p.nickname || '';
        }
        if ($('editGender')) {
            $('editGender').value = p.gender === '1' || p.gender === '2' ? p.gender : '';
        }
        if ($('editAge')) {
            $('editAge').value = p.age || '';
        }
        if ($('editEducation')) {
            $('editEducation').value = p.education || '';
        }
        if ($('editResidence')) {
            $('editResidence').value = p.residence || '';
        }
        if ($('editAllergy')) {
            $('editAllergy').value = p.allergyStatus || '';
        }
        renderDiseases(p.allergyInterests || '');
        $('bindPhoneInput').value = p.phone || '';
        $('editEmail').value = p.email || '';
        if (p.learnerRole && HosLearnerRole.isSubmittable(p.learnerRole)) {
            selectedRole = p.learnerRole;
        } else if (p.identityType === 'GENERAL_VISITOR') {
            selectedRole = 'GENERAL_VISITOR';
        }
        pendingLocked = p.identityAuditStatus === 'PENDING'
            && (p.identityType === 'STUDENT' || p.identityType === 'TEACHER');
        var ids = ['editRealName', 'editSchool', 'editCollege', 'editTeacherCollege', 'editTeacherCollegeCustom',
            'editGrade', 'editMajor', 'editStudentNo', 'editTeacherNo', 'bindPhoneInput', 'editEmail',
            'editNickname', 'editGender', 'editAge', 'editEducation', 'editResidence', 'editAllergy'];
        ids.forEach(function (id) {
            var el = $(id);
            if (el) {
                el.disabled = pendingLocked;
            }
        });
        renderRoles();
        syncPanels();
        renderStatusHint(p);
    }

    function validate() {
        if (!selectedRole) {
            return t('btn.selectIdentity', '请选择认证身份');
        }
        if (!HosLearnerRole.isSubmittable(selectedRole)) {
            return t('onboard.roleClosedPeriod', '该身份本期暂未开通');
        }
        var phone = val('bindPhoneInput');
        if (phone && !/^1[3-9]\d{9}$/.test(phone)) {
            return t('validate.phoneOptional', '手机号需为11位中国大陆号码，或留空不填');
        }
        var realName = val('editRealName');
        var school = val('editSchool');
        var college = val('editCollege');
        if (HosLearnerRole.isStudentForm(selectedRole)) {
            if (!school || !college || !val('editGrade') || !val('editMajor') || !realName || !val('editStudentNo')) {
                return t('validate.studentFields', '学生身份需填写：学校、学院、年级、专业、姓名、学号');
            }
        }
        if (HosLearnerRole.isTeacher(selectedRole)) {
            var teacherCollege = teacherCollegePayload();
            if (!school || !realName || !val('editTeacherCollege')) {
                return t('validate.teacherBase', '老师身份需填写：学校、学院、姓名');
            }
            if (val('editTeacherCollege') === 'OTHER' && !teacherCollege.college) {
                return t('validate.teacherCollegeOther', '请填写学院');
            }
            if (teacherCollege.affiliation !== 'EXTERNAL' && !val('editTeacherNo')) {
                return t('validate.teacherStaffNo', '本院老师请填写工号');
            }
        }
        if (HosLearnerRole.isGeneralVisitor(selectedRole)) {
            if (!val('editNickname') || !val('editGender') || !val('editAge') || !val('editEducation') || !val('editResidence') || !val('editAllergy')) {
                return t('validate.generalVisitor', '一般访客需填写：昵称、性别、年龄段、学历、常住地，并选择是否有过敏性疾病');
            }
        }
        return '';
    }

    function bindRoster() {
        setHint('');
        if (pendingLocked) {
            setHint(t('onboard.locked', '审核处理期间不可修改，请等待审核结束'));
            return;
        }
        var rosterNo = val('rosterNo');
        var realName = val('rosterRealName');
        var teacherMode = isTeacherRosterRole();
        if (!rosterNo || !realName) {
            setHint(teacherMode ? '请填写工号与姓名' : '请填写学号与姓名');
            return;
        }
        var bindBtn = $('wbRosterBindBtn');
        if (bindBtn) {
            bindBtn.disabled = true;
            bindBtn.textContent = '绑定中…';
        }
        var url = teacherMode ? '/api/hoshealth/user/teacher-roster-bind' : '/api/hoshealth/user/roster-bind';
        var payload = teacherMode
            ? { teacherNo: rosterNo, realName: realName }
            : { studentNo: rosterNo, realName: realName };
        fetch(url, {
            method: 'POST',
            headers: headers(),
            body: JSON.stringify(payload)
        })
            .then(parseJson)
            .then(function (data) {
                if (data.code !== 0 || !data.data || !data.data.token) {
                    throw new Error(data.msg || '绑定失败');
                }
                if (window.HosAuth && typeof window.HosAuth.applyLoginResult === 'function') {
                    window.HosAuth.applyLoginResult({
                        token: data.data.token,
                        userId: data.data.userId
                    });
                } else {
                    localStorage.setItem('hosToken', data.data.token);
                    localStorage.setItem('hosUserId', String(data.data.userId || ''));
                }
                window.location.replace('/hoshealth/workbench');
            })
            .catch(function (e) {
                setHint(e.message || '绑定失败');
                if (bindBtn) {
                    bindBtn.disabled = pendingLocked;
                    bindBtn.textContent = '绑定并进入';
                }
            });
    }

    function submit() {
        setHint('');
        if (pendingLocked) {
            setHint(t('onboard.locked', '审核处理期间不可修改，请等待审核结束'));
            return;
        }
        var err = validate();
        if (err) {
            setHint(err);
            return;
        }
        var generalOn = HosLearnerRole.isGeneralVisitor(selectedRole);
        var teacherOn = HosLearnerRole.isTeacher(selectedRole);
        var teacherCollege = teacherOn ? teacherCollegePayload() : { college: '', affiliation: '' };
        var body = {
            learnerRole: selectedRole,
            identityType: HosLearnerRole.toIdentityType(selectedRole),
            realName: generalOn ? '' : val('editRealName'),
            school: generalOn ? '' : val('editSchool'),
            college: generalOn ? '' : (teacherOn ? teacherCollege.college : val('editCollege')),
            grade: HosLearnerRole.isStudentForm(selectedRole) ? val('editGrade') : '',
            major: HosLearnerRole.isStudentForm(selectedRole) ? val('editMajor') : '',
            studentNo: HosLearnerRole.isStudentForm(selectedRole) ? val('editStudentNo') : '',
            teacherNo: teacherOn && teacherCollege.affiliation !== 'EXTERNAL' ? val('editTeacherNo') : '',
            teacherAffiliation: teacherOn ? teacherCollege.affiliation : '',
            email: val('editEmail'),
            nickname: generalOn ? val('editNickname') : (currentProfile && currentProfile.nickname ? currentProfile.nickname : ''),
            gender: generalOn ? val('editGender') : '',
            age: generalOn ? val('editAge') : '',
            education: generalOn ? val('editEducation') : '',
            residence: generalOn ? val('editResidence') : '',
            allergyStatus: generalOn ? val('editAllergy') : '',
            allergyInterests: generalOn ? selectedDiseases() : ''
        };
        var phone = val('bindPhoneInput');
        if (phone) {
            body.phone = phone;
        }
        if (!generalOn && currentProfile && currentProfile.nickname && !body.nickname) {
            body.nickname = currentProfile.nickname;
        }
        if (currentProfile && currentProfile.avatar) {
            body.avatar = currentProfile.avatar;
        }
        var btn = $('wbSubmitBtn');
        btn.disabled = true;
        btn.textContent = t('btn.submitting', '提交中...');
        fetch('/api/hoshealth/workbench/profile-submit', {
            method: 'POST',
            headers: headers(),
            body: JSON.stringify(body)
        })
            .then(parseJson)
            .then(function (data) {
                if (data.code !== 0) {
                    throw new Error(data.msg || t('toast.submitFail', '资料提交失败'));
                }
                return fetch('/api/hoshealth/user/profile', { headers: headers() }).then(parseJson);
            })
            .then(function (data) {
                if (data.code !== 0 || !data.data) {
                    throw new Error(data.msg || t('toast.submitted', '资料已提交，请刷新查看审核状态'));
                }
                currentProfile = data.data;
                applyProfile(currentProfile);
                window.scrollTo(0, 0);
                if (generalOn) {
                    showGeneralVisitorCertified();
                }
            })
            .catch(function (e) {
                var msg = e.message || t('toast.submitFailShort', '提交失败');
                syncPanels();
                setHint(msg);
            });
    }

    function showGeneralVisitorCertified() {
        var message = t('gv.certified.message', '您已认证「一般访客」权限，无需管理员审核。');
        var homeText = t('gv.certified.home', '进入首页');
        var profileText = t('gv.certified.profile', '查看认证资料');
        if (!window.HosDialog || typeof window.HosDialog.choose !== 'function') {
            window.location.href = '/hoshealth/my/profile';
            return;
        }
        window.HosDialog.choose(message, {
            cancelText: homeText,
            confirmText: profileText,
            dismissOnBackdrop: false
        }).then(function (viewProfile) {
            window.location.href = viewProfile ? '/hoshealth/my/profile' : '/hoshealth';
        });
    }

    function rerenderOnLocaleChange() {
        renderRoles();
        renderDiseases(currentProfile && currentProfile.allergyInterests ? currentProfile.allergyInterests : selectedDiseases());
        syncPanels();
        renderStatusHint(currentProfile);
    }

    function init() {
        if (!window.HosAuth || !window.HosAuth.resolveHosToken()) {
            window.location.replace('/hoshealth/login');
            return;
        }
        renderRoles();
        renderDiseases('');
        syncPanels();
        fetch('/api/hoshealth/user/profile', { headers: headers() })
            .then(parseJson)
            .then(function (data) {
                if (data.code !== 0 || !data.data) {
                    setHint(data.msg || t('toast.profileLoadFail', '无法加载资料'));
                    return;
                }
                currentProfile = data.data;
                applyProfile(currentProfile);
            })
            .catch(function () {
                setHint(t('toast.profileNetwork', '网络异常，请刷新重试'));
            });
        $('wbSubmitBtn').addEventListener('click', submit);
        if ($('wbRosterBindBtn')) {
            $('wbRosterBindBtn').addEventListener('click', bindRoster);
        }
        if ($('wbRosterFullBtn')) {
            $('wbRosterFullBtn').addEventListener('click', function () {
                rosterFullForm = true;
                syncPanels();
            });
        }
        if ($('wbRosterBackBtn')) {
            $('wbRosterBackBtn').addEventListener('click', function () {
                rosterFullForm = false;
                syncPanels();
            });
        }
    }

    document.addEventListener('hos:localechange', rerenderOnLocaleChange);
    init();
})();
