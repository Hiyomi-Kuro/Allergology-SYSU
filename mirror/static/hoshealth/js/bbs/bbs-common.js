(function (window) {
  'use strict';

  var API = '/api/hoshealth/bbs';
  var DEFAULT_AVATAR = '/static/hoshealth/images/avatar3.png';

  function t(key, fallback, params) {
    if (window.HosI18n && typeof window.HosI18n.t === 'function') {
      var text = window.HosI18n.t(key, params);
      if (text && text !== key) return text;
    }
    if (fallback != null) {
      if (params && typeof params === 'object') {
        return String(fallback).replace(/\{(\w+)\}/g, function (_, name) {
          return params[name] != null ? String(params[name]) : '{' + name + '}';
        });
      }
      return String(fallback);
    }
    return key || '';
  }

  function request(method, path, body) {
    var opts = {
      method: method,
      headers: (window.HosAuth && window.HosAuth.getAuthHeaders()) || {}
    };
    if (body !== undefined && body !== null) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    var url = API + path;
    if (window.HosAuth && window.HosAuth.withLangParam) {
      url = window.HosAuth.withLangParam(url);
    }
    return fetch(url, opts).then(function (res) {
      return res.json();
    }).then(function (json) {
      if (!json || json.code !== 0) {
        var msg = (json && json.msg) || t('bbs.toast.requestFail', '请求失败');
        return Promise.reject(new Error(msg));
      }
      return json;
    });
  }

  function uploadImage(file) {
    var fd = new FormData();
    fd.append('file', file);
    var headers = (window.HosAuth && window.HosAuth.getAuthHeaders()) || {};
    delete headers['Content-Type'];
    var url = API + '/upload/image';
    if (window.HosAuth && window.HosAuth.withLangParam) {
      url = window.HosAuth.withLangParam(url);
    }
    return fetch(url, { method: 'POST', headers: headers, body: fd }).then(function (res) {
      return res.json();
    }).then(function (json) {
      if (!json || json.code !== 0) {
        return Promise.reject(new Error((json && json.msg) || t('bbs.toast.uploadFail', '上传失败')));
      }
      return json.data && json.data.url;
    });
  }

  function escapeHtml(str) {
    if (str == null) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatTime(v) {
    if (!v) return '';
    var d = new Date(v);
    if (isNaN(d.getTime())) return String(v).replace('T', ' ').substring(0, 16);
    var pad = function (n) { return n < 10 ? '0' + n : '' + n; };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' '
      + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function avatarUrl(url) {
    return url || DEFAULT_AVATAR;
  }

  function formatAuthorName(user, prefix) {
    if (!user) return t('fallback.user', '用户');
    var p = prefix || 'user';
    var school = String(user[p + 'School'] || user.school || '').trim();
    var college = String(user[p + 'College'] || user.college || '').trim();
    var realName = String(user[p + 'RealName'] || user.realName || '').trim();
    var parts = [];
    if (school) parts.push(school);
    if (college) parts.push(college);
    if (realName) parts.push(realName);
    if (parts.length) return parts.join(' · ');
    return String(user[p + 'Nickname'] || user.nickname || t('fallback.user', '用户')).trim()
      || t('fallback.user', '用户');
  }

  function formatAuthorNameHtml(user, prefix) {
    return escapeHtml(formatAuthorName(user, prefix));
  }

  function identityLabel(type) {
    if (type === 'TEACHER') return t('enum.identity.teacher', '老师');
    if (type === 'STUDENT') return t('enum.identity.student', '学生');
    return '';
  }

  function scopeLabel(scope) {
    if (!scope) return '';
    return t('bbs.scopeLabel.' + scope, ({
      TEACHER: '仅老师可回',
      STUDENT: '仅学生可回',
      ALL: '不限',
      NONE: '禁止评论'
    })[scope] || '');
  }

  function toast(msg, type) {
    if (window.HosDialog && window.HosDialog.toast) {
      window.HosDialog.toast(msg, type ? { type: type } : undefined);
      return;
    }
    if (window.HosDialog && window.HosDialog.alert) {
      window.HosDialog.alert(msg);
      return;
    }
    alert(msg);
  }

  function requireLogin() {
    var token = window.HosAuth && window.HosAuth.resolveHosToken && window.HosAuth.resolveHosToken();
    if (!token) {
      if (window.HosAuth && window.HosAuth.openLoginModal) {
        window.HosAuth.openLoginModal();
      } else {
        location.href = '/hoshealth/login';
      }
      return false;
    }
    return true;
  }

  function renderBadges(post) {
    var html = '';
    if (post.isTop === '1') html += '<span class="bbs-badge top">' + escapeHtml(t('bbs.badge.top', '置顶')) + '</span>';
    if (post.isEssence === '1') html += '<span class="bbs-badge essence">' + escapeHtml(t('bbs.badge.essence', '精品')) + '</span>';
    if (post.isClosed === '1') html += '<span class="bbs-badge closed">' + escapeHtml(t('bbs.badge.closed', '已关闭')) + '</span>';
    return html;
  }

  function iconSvg(type) {
    return window.HosRender ? window.HosRender.iconSvg(type) : '';
  }

  function renderPostCard(post) {
    var name = formatAuthorNameHtml(post);
    var title = escapeHtml(post.title || '');
    var excerpt = escapeHtml((post.content || '').replace(/\s+/g, ' ').substring(0, 80));
    var idLabel = identityLabel(post.userIdentityType);
    var cover = post.coverUrl
      ? '<img class="bbs-cover" src="' + escapeHtml(post.coverUrl) + '" alt=""/>'
      : '';
    return (
      '<div class="bbs-card" data-id="' + post.postId + '">' +
        '<div class="bbs-card-head">' +
          '<img class="bbs-avatar" src="' + escapeHtml(avatarUrl(post.userAvatar)) + '" alt=""/>' +
          '<div class="bbs-author">' +
            '<div class="bbs-author-name"><span class="bbs-author-text">' + name + '</span>' +
              (idLabel ? ' <span class="bbs-badge">' + escapeHtml(idLabel) + '</span>' : '') +
              renderBadges(post) +
            '</div>' +
            '<div class="bbs-meta">' + formatTime(post.createTime) + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="bbs-title">' + title + '</div>' +
        (excerpt ? '<div class="bbs-excerpt">' + excerpt + '</div>' : '') +
        cover +
        '<div class="bbs-stats interaction-stats">' +
          '<span class="stat-item">' + iconSvg('view') + '<span>' + (post.viewCount || 0) + '</span></span>' +
          '<span class="stat-item">' + iconSvg('like') + '<span>' + (post.likeCount || 0) + '</span></span>' +
          '<span class="stat-item">' + iconSvg('favorite') + '<span>' + (post.favoriteCount || 0) + '</span></span>' +
          '<span class="stat-item">' + iconSvg('comment') + '<span>' + (post.replyCount || 0) + '</span></span>' +
        '</div>' +
      '</div>'
    );
  }

  window.HosBbs = {
    API: API,
    t: t,
    request: request,
    uploadImage: uploadImage,
    escapeHtml: escapeHtml,
    formatTime: formatTime,
    avatarUrl: avatarUrl,
    formatAuthorName: formatAuthorName,
    formatAuthorNameHtml: formatAuthorNameHtml,
    identityLabel: identityLabel,
    scopeLabel: scopeLabel,
    toast: toast,
    requireLogin: requireLogin,
    renderBadges: renderBadges,
    renderPostCard: renderPostCard,
    iconSvg: iconSvg,
    DEFAULT_AVATAR: DEFAULT_AVATAR
  };
})(window);
