/**
 * 移动端题型解析（对齐 PC paperExam.classifyKind，精简触控交互）。
 */
(function (window) {
    function classifyKind(type) {
        var text = String(type || '');
        if (text.indexOf('单选') >= 0) return 'single';
        if (text.indexOf('多选') >= 0) return 'multi';
        if (text.indexOf('判断') >= 0) return 'judge';
        if (text.indexOf('填空') >= 0) return 'blank';
        if (text.indexOf('名词') >= 0) return 'term';
        if (text.indexOf('计算') >= 0) return 'calc';
        if (text.indexOf('讨论') >= 0 || text.indexOf('写作') >= 0) return 'discuss';
        return 'essay';
    }

    function isChoice(kind) {
        return kind === 'single' || kind === 'multi' || kind === 'judge';
    }

    function parseOptions(raw) {
        try {
            var data = typeof raw === 'string' ? JSON.parse(raw) : raw;
            if (!Array.isArray(data)) {
                return [];
            }
            return data.map(function (item, i) {
                var label = String.fromCharCode(65 + i);
                if (typeof item === 'string') {
                    return { label: label, value: label, text: item };
                }
                if (item && (item.label || item.key)) {
                    var key = String(item.label || item.key);
                    return { label: key, value: key, text: item.text || item.content || item.value || '' };
                }
                return { label: label, value: label, text: String(item) };
            });
        } catch (e) {
            return [];
        }
    }

    function judgeOptions(question) {
        var parsed = parseOptions(question && question.options);
        if (parsed.length >= 2) {
            return parsed;
        }
        return [
            { label: 'A', value: 'A', text: '正确' },
            { label: 'B', value: 'B', text: '错误' }
        ];
    }

    function escapeHtml(text) {
        return String(text == null ? '' : text)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    /**
     * 渲染一题触控作答区。answers 为 { [questionId]: string }。
     */
    function renderQuestion(q, index, answers, canWrite) {
        var kind = classifyKind(q.qtype);
        var qid = q.questionId;
        var val = answers[qid] || '';
        var html = '<article class="smart-q" data-qid="' + qid + '" data-kind="' + kind + '">';
        html += '<div class="smart-q-head"><span class="smart-q-no">' + (index + 1) + '</span>'
            + '<span class="smart-chip">' + escapeHtml(q.qtype || '试题') + '</span>'
            + '<span class="smart-q-score">' + Number(q.score || 0).toFixed(0) + ' 分</span></div>';
        html += '<div class="smart-q-stem">' + escapeHtml(q.stem || '') + '</div>';

        if (isChoice(kind)) {
            var opts = kind === 'judge' ? judgeOptions(q) : parseOptions(q.options);
            html += '<div class="smart-opts">';
            opts.forEach(function (opt) {
                var selected = kind === 'multi'
                    ? String(val).split(/[,，]/).filter(Boolean).indexOf(opt.value) >= 0
                    : (val === opt.value || val === opt.text);
                html += '<button type="button" class="smart-opt' + (selected ? ' is-on' : '') + '"'
                    + (canWrite ? '' : ' disabled')
                    + ' data-qid="' + qid + '" data-value="' + escapeHtml(opt.value) + '" data-multi="'
                    + (kind === 'multi' ? '1' : '0') + '">'
                    + '<b>' + escapeHtml(opt.label) + '</b>'
                    + '<span>' + escapeHtml(opt.text) + '</span></button>';
            });
            html += '</div>';
        } else {
            html += '<textarea class="smart-textarea" data-qid="' + qid + '"'
                + (canWrite ? '' : ' disabled readonly')
                + ' rows="' + (kind === 'blank' ? 2 : 5) + '" placeholder="在此作答…">'
                + escapeHtml(val) + '</textarea>';
        }

        if (q.answer != null && String(q.answer).length) {
            html += '<div class="smart-q-ref"><span>参考答案</span><p>' + escapeHtml(q.answer) + '</p></div>';
        }
        if (q.analysis) {
            html += '<div class="smart-q-ref"><span>解析</span><p>' + escapeHtml(q.analysis) + '</p></div>';
        }
        if (q.gainedScore != null) {
            html += '<div class="smart-q-ref"><span>得分</span><p>' + Number(q.gainedScore).toFixed(1) + '</p></div>';
        }
        html += '</article>';
        return html;
    }

    function bindInteractions(root, answers, onChange) {
        root.querySelectorAll('.smart-opt').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var qid = btn.getAttribute('data-qid');
                var value = btn.getAttribute('data-value');
                var multi = btn.getAttribute('data-multi') === '1';
                if (multi) {
                    var set = {};
                    String(answers[qid] || '').split(/[,，]/).filter(Boolean).forEach(function (x) {
                        set[x] = true;
                    });
                    if (set[value]) {
                        delete set[value];
                    } else {
                        set[value] = true;
                    }
                    answers[qid] = Object.keys(set).sort().join(',');
                } else {
                    answers[qid] = value;
                }
                if (typeof onChange === 'function') {
                    onChange(qid);
                }
            });
        });
        root.querySelectorAll('.smart-textarea').forEach(function (area) {
            area.addEventListener('input', function () {
                var qid = area.getAttribute('data-qid');
                answers[qid] = area.value;
                if (typeof onChange === 'function') {
                    onChange(qid);
                }
            });
        });
    }

    function formatRemain(sec) {
        sec = Math.max(0, Math.floor(Number(sec) || 0));
        var m = Math.floor(sec / 60);
        var s = sec % 60;
        return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
    }

    window.SmartQuestions = {
        classifyKind: classifyKind,
        isChoice: isChoice,
        parseOptions: parseOptions,
        renderQuestion: renderQuestion,
        bindInteractions: bindInteractions,
        formatRemain: formatRemain,
        escapeHtml: escapeHtml
    };
})(window);
