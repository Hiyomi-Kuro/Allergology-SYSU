/**
 * 教师教学数据：KPI + 轻量 SVG 曲线/饼图（对齐 AnalyticsOverviewService）。
 */
(function (window) {
    var Ui = window.SmartUi;
    var Http = window.SmartHttp;

    var RANGE_DAYS = 30;
    var PIE_COLORS = ['#0b6b45', '#e8a317', '#3b82f6', '#ef6c5a', '#7c6cf0', '#0f9cb5', '#64748b'];
    var LINE_COLORS = {
        hw: '#0b6b45',
        topic: '#3b82f6',
        exam: '#e8a317'
    };

    function num(v, fb) {
        if (v == null || v === '') {
            return fb != null ? fb : '—';
        }
        return v;
    }

    function asNum(v) {
        var n = Number(v);
        return isNaN(n) ? 0 : n;
    }

    function pctText(v) {
        if (v == null || v === '') {
            return '—';
        }
        var n = Number(v);
        if (isNaN(n)) {
            return String(v);
        }
        return (Math.round(n * 10) / 10) + '%';
    }

    function pctClass(v) {
        var n = asNum(v);
        if (n >= 80) {
            return 'is-ok';
        }
        if (n >= 50) {
            return 'is-mid';
        }
        return 'is-low';
    }

    function mount(root) {
        root.innerHTML = '<div class="smart-loading">' + Ui.t('smart.load', '加载中…') + '</div>';
        Promise.all([
            Http.insightsOverview(RANGE_DAYS),
            Http.insightsWarns(10)
        ]).then(function (pair) {
            var overview = pair[0] || {};
            var agg = overview.aggregate || {};
            var warns = pair[1] || [];
            var days = overview.rangeDays || RANGE_DAYS;
            var hwBoard = overview.homeworkBoard || {};
            var examBoard = overview.examBoard || {};
            var rate = asNum(agg.activityParticipationPct);
            var activeRate = agg.learnerCount
                ? Math.round(asNum(agg.activeLearners) * 1000 / Math.max(asNum(agg.learnerCount), 1)) / 10
                : 0;
            var hwDone = hwCompletion(hwBoard);

            var html = '<p class="smart-hint">'
                + Ui.t('smart.insights.hint', '近 {n} 日摘要。完整分析请到 PC。', { n: days })
                + ' <a href="/tcpc/analytics">' + Ui.t('smart.insights.pc', 'PC 教学分析') + '</a></p>';

            html += '<div class="smart-kpi-row">';
            html += ringKpi(Ui.t('smart.insights.hwRate', '作业完成率'), rate, pctText(rate),
                Ui.t('smart.insights.hwRateSub', '提交覆盖率'));
            html += ringKpi(Ui.t('smart.insights.activeRate', '近7日活跃率'), activeRate, pctText(activeRate),
                num(agg.activeLearners, 0) + ' / ' + num(agg.learnerCount, 0));
            html += '</div>';

            html += '<div class="smart-stat-grid">';
            html += card(Ui.t('smart.insights.course', '课程'), num(agg.courseCount, 0));
            html += card(Ui.t('smart.insights.learners', '在读'), num(agg.learnerCount, 0));
            html += card(Ui.t('smart.insights.hw', '作业'), num(agg.homeworkFreq, 0));
            html += card(Ui.t('smart.insights.submit', '提交'), num(agg.homeworkSubmits, 0));
            html += '</div>';

            html += '<div class="smart-chart-card">'
                + '<div class="smart-chart-head">'
                + '<div class="smart-chart-title">'
                + Ui.t('smart.insights.learnTrend', '近一月学习趋势') + '</div>'
                + '<div class="smart-chart-sub">'
                + Ui.t('smart.insights.learnTrendSub', '作业提交 · 话题回复 · 考试作答') + '</div>'
                + '</div>'
                + lineChart(overview.trends || [])
                + '</div>';

            html += '<div class="smart-chart-grid">';
            html += '<div class="smart-chart-card">'
                + '<div class="smart-chart-head"><div class="smart-chart-title">'
                + Ui.t('smart.insights.hwStatus', '作业状态') + '</div>'
                + '<div class="smart-chart-sub">'
                + Ui.t('smart.insights.hwDone', '已处理 {n}%', { n: hwDone })
                + '</div></div>'
                + donutChart(hwBoard.statusDist || [], Ui.t('smart.insights.hwStatusEmpty', '暂无作业状态'))
                + '</div>';
            html += '<div class="smart-chart-card">'
                + '<div class="smart-chart-head"><div class="smart-chart-title">'
                + Ui.t('smart.insights.examStatus', '考试状态') + '</div></div>'
                + donutChart(examBoard.statusDist || [], Ui.t('smart.insights.examStatusEmpty', '暂无考试状态'))
                + '</div>';
            html += '</div>';

            var mix = overview.activityMix || [];
            if (mix.length) {
                html += '<div class="smart-chart-card">'
                    + '<div class="smart-chart-head"><div class="smart-chart-title">'
                    + Ui.t('smart.insights.mix', '活动构成') + '</div>'
                    + '<div class="smart-chart-sub">'
                    + Ui.t('smart.insights.mixSub', '作业 / 考试 / 话题 / 小组 / 备课')
                    + '</div></div>'
                    + donutChart(mix, Ui.t('smart.insights.mixEmpty', '暂无活动'))
                    + '</div>';
            }

            html += '<div class="smart-section-title"><span>'
                + Ui.t('smart.insights.hwExam', '作业 / 考试看板') + '</span></div>';
            html += '<div class="smart-stat-grid">';
            html += card(Ui.t('smart.insights.toGrade', '待批'), num(hwBoard.pending, 0));
            html += card(Ui.t('smart.insights.unsubmit', '未交'), num(hwBoard.unsubmitted, 0));
            html += card(Ui.t('smart.insights.notEnter', '考试未入场'), num(examBoard.notEntered, 0));
            html += card(Ui.t('smart.insights.inProg', '作答中'), num(examBoard.inProgress, 0));
            html += '</div>';

            var classes = overview.classBoard || [];
            if (classes.length) {
                html += renderClassCompare(classes);
            }

            var courses = overview.courses || [];
            if (courses.length) {
                html += '<div class="smart-section-title"><span>'
                    + Ui.t('smart.insights.byCourse', '分课摘要') + '</span></div>';
                courses.slice(0, 8).forEach(function (c) {
                    var s = c.summary || {};
                    var meta = [
                        c.termName,
                        Ui.t('smart.insights.learners', '在读') + ' ' + num(s.learnerCount, 0),
                        Ui.t('smart.insights.active', '活跃') + ' ' + num(s.activeLearners, 0),
                        Ui.t('smart.insights.rate', '参与率') + ' ' + pctText(s.activityParticipationPct),
                        Ui.t('smart.insights.submit', '提交') + ' ' + num(s.homeworkSubmits, 0)
                    ].filter(Boolean).join(' · ');
                    html += Ui.cardLink(
                        '/hoshealth/smart/course/' + c.courseId,
                        c.courseName || Ui.t('smart.msg.course', '课程'),
                        meta,
                        null
                    );
                });
            }

            html += '<div class="smart-section-title"><span>'
                + Ui.t('smart.section.alerts', '需关注') + '</span></div>';
            if (!warns.length) {
                html += Ui.empty(Ui.t('smart.empty.warns', '暂无预警'),
                    Ui.t('smart.empty.warnsHint', '学情平稳，异常会出现在这里'));
            } else {
                warns.forEach(function (w) {
                    html += warnCard(w);
                });
            }
            root.innerHTML = html;
        }).catch(function (err) {
            root.innerHTML = Ui.emptyError(err);
        });
    }

    function hwCompletion(board) {
        var u = asNum(board.unsubmitted);
        var p = asNum(board.pending);
        var r = asNum(board.redo);
        var ok = asNum(board.pass);
        var total = u + p + r + ok;
        if (!total) {
            return 0;
        }
        return Math.round((p + r + ok) * 1000 / total) / 10;
    }

    function card(label, value) {
        return '<div class="smart-stat"><b>' + Ui.escapeHtml(String(value)) + '</b><span>'
            + Ui.escapeHtml(label) + '</span></div>';
    }

    function ringKpi(label, pct, valueText, sub) {
        var n = Math.max(0, Math.min(100, asNum(pct)));
        var r = 42;
        var c = 2 * Math.PI * r;
        var dash = (n / 100) * c;
        var color = n >= 80 ? '#0b6b45' : (n >= 50 ? '#e8a317' : '#ef6c5a');
        return '<div class="smart-kpi">'
            + '<svg class="smart-kpi-ring" viewBox="0 0 100 100" aria-hidden="true">'
            + '<circle cx="50" cy="50" r="' + r + '" fill="none" stroke="#e8f0eb" stroke-width="10"/>'
            + '<circle cx="50" cy="50" r="' + r + '" fill="none" stroke="' + color
            + '" stroke-width="10" stroke-linecap="round"'
            + ' stroke-dasharray="' + dash.toFixed(2) + ' ' + c.toFixed(2) + '"'
            + ' transform="rotate(-90 50 50)"/>'
            + '<text x="50" y="54" text-anchor="middle" class="smart-kpi-ring-val">'
            + Ui.escapeHtml(valueText) + '</text>'
            + '</svg>'
            + '<div class="smart-kpi-meta">'
            + '<div class="smart-kpi-label">' + Ui.escapeHtml(label) + '</div>'
            + '<div class="smart-kpi-sub">' + Ui.escapeHtml(String(sub || '')) + '</div>'
            + '</div></div>';
    }

    function slicePath(cx, cy, rOuter, rInner, start, end) {
        var large = (end - start) > Math.PI ? 1 : 0;
        function pt(rad, ang) {
            return [cx + rad * Math.cos(ang), cy + rad * Math.sin(ang)];
        }
        var o0 = pt(rOuter, start);
        var o1 = pt(rOuter, end);
        var i1 = pt(rInner, end);
        var i0 = pt(rInner, start);
        return 'M' + o0[0] + ' ' + o0[1]
            + ' A' + rOuter + ' ' + rOuter + ' 0 ' + large + ' 1 ' + o1[0] + ' ' + o1[1]
            + ' L' + i1[0] + ' ' + i1[1]
            + ' A' + rInner + ' ' + rInner + ' 0 ' + large + ' 0 ' + i0[0] + ' ' + i0[1]
            + ' Z';
    }

    function donutChart(rows, emptyText) {
        var list = (rows || []).map(function (r) {
            return { name: r.name || r.label || '—', value: asNum(r.value != null ? r.value : r.count) };
        }).filter(function (r) {
            return r.value > 0;
        });
        if (!list.length) {
            return '<div class="smart-chart-empty">' + Ui.escapeHtml(emptyText || '暂无数据') + '</div>';
        }
        var total = 0;
        list.forEach(function (r) {
            total += r.value;
        });
        var cx = 70;
        var cy = 70;
        var rOuter = 58;
        var rInner = 34;
        var angle = -Math.PI / 2;
        var paths = '';
        list.forEach(function (r, i) {
            var sweep = (r.value / total) * Math.PI * 2;
            var next = angle + sweep;
            if (sweep > 0.001) {
                paths += '<path d="' + slicePath(cx, cy, rOuter, rInner, angle, next)
                    + '" fill="' + PIE_COLORS[i % PIE_COLORS.length] + '"/>';
            }
            angle = next;
        });
        var legend = '<div class="smart-chart-legend">';
        list.forEach(function (r, i) {
            var share = Math.round(r.value * 1000 / total) / 10;
            legend += '<div class="smart-chart-legend-item">'
                + '<i style="background:' + PIE_COLORS[i % PIE_COLORS.length] + '"></i>'
                + '<span>' + Ui.escapeHtml(r.name) + '</span>'
                + '<b>' + Ui.escapeHtml(String(r.value)) + '</b>'
                + '<em>' + share + '%</em></div>';
        });
        legend += '</div>';
        return '<div class="smart-donut-wrap">'
            + '<svg class="smart-donut" viewBox="0 0 140 140" aria-hidden="true">' + paths
            + '<text x="70" y="68" text-anchor="middle" class="smart-donut-total">'
            + Ui.escapeHtml(String(total)) + '</text>'
            + '<text x="70" y="86" text-anchor="middle" class="smart-donut-cap">'
            + Ui.escapeHtml(Ui.t('smart.insights.total', '合计')) + '</text>'
            + '</svg>' + legend + '</div>';
    }

    function lineChart(trends) {
        var rows = trends || [];
        if (!rows.length) {
            return '<div class="smart-chart-empty">'
                + Ui.escapeHtml(Ui.t('smart.insights.learnEmpty', '近段暂无学习行为'))
                + '</div>';
        }
        var has = rows.some(function (r) {
            return asNum(r.homeworkSubmits) || asNum(r.topicReplies) || asNum(r.examAttempts);
        });
        if (!has) {
            return '<div class="smart-chart-empty">'
                + Ui.escapeHtml(Ui.t('smart.insights.learnEmpty', '近段暂无学习行为'))
                + '</div>';
        }

        var w = 320;
        var h = 148;
        var padL = 28;
        var padR = 8;
        var padT = 12;
        var padB = 24;
        var plotW = w - padL - padR;
        var plotH = h - padT - padB;
        var series = [
            { key: 'homeworkSubmits', color: LINE_COLORS.hw, name: Ui.t('smart.insights.seriesHw', '作业提交') },
            { key: 'topicReplies', color: LINE_COLORS.topic, name: Ui.t('smart.insights.seriesTopic', '话题回复') },
            { key: 'examAttempts', color: LINE_COLORS.exam, name: Ui.t('smart.insights.seriesExam', '考试作答') }
        ];
        var maxY = 1;
        rows.forEach(function (r) {
            series.forEach(function (s) {
                maxY = Math.max(maxY, asNum(r[s.key]));
            });
        });
        var step = Math.max(1, Math.ceil(maxY / 4));
        maxY = step * 4;

        function xAt(i) {
            return padL + (rows.length === 1 ? plotW / 2 : (i * plotW / (rows.length - 1)));
        }
        function yAt(v) {
            return padT + plotH - (asNum(v) / maxY) * plotH;
        }

        var grid = '';
        for (var g = 0; g <= 4; g++) {
            var gy = padT + (plotH * g / 4);
            var label = String(Math.round(maxY * (4 - g) / 4));
            grid += '<line x1="' + padL + '" y1="' + gy + '" x2="' + (w - padR)
                + '" y2="' + gy + '" class="smart-line-grid"/>';
            grid += '<text x="' + (padL - 4) + '" y="' + (gy + 3)
                + '" text-anchor="end" class="smart-line-axis">' + label + '</text>';
        }

        var paths = '';
        series.forEach(function (s) {
            var d = '';
            rows.forEach(function (r, i) {
                var x = xAt(i);
                var y = yAt(r[s.key]);
                d += (i ? ' L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
            });
            var area = d + ' L' + xAt(rows.length - 1).toFixed(1) + ' ' + (padT + plotH)
                + ' L' + xAt(0).toFixed(1) + ' ' + (padT + plotH) + ' Z';
            paths += '<path d="' + area + '" fill="' + s.color + '" opacity="0.1"/>';
            paths += '<path d="' + d + '" fill="none" stroke="' + s.color
                + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>';
        });

        var labels = '';
        var tickEvery = rows.length > 20 ? 7 : (rows.length > 12 ? 4 : 3);
        rows.forEach(function (r, i) {
            if (i !== 0 && i !== rows.length - 1 && i % tickEvery !== 0) {
                return;
            }
            labels += '<text x="' + xAt(i).toFixed(1) + '" y="' + (h - 6)
                + '" text-anchor="middle" class="smart-line-axis">'
                + Ui.escapeHtml(String(r.date || '').slice(5)) + '</text>';
        });

        var legend = '<div class="smart-line-legend">';
        series.forEach(function (s) {
            legend += '<span><i style="background:' + s.color + '"></i>'
                + Ui.escapeHtml(s.name) + '</span>';
        });
        legend += '</div>';

        return legend
            + '<svg class="smart-line-chart" viewBox="0 0 ' + w + ' ' + h
            + '" preserveAspectRatio="xMidYMid meet" aria-hidden="true">'
            + grid + paths + labels + '</svg>';
    }

    function classLabel(row) {
        return [row.className, row.courseName].filter(Boolean).join(' · ') || '—';
    }

    function shortClassLabel(row) {
        var name = String(row.className || row.courseName || '—');
        return name.length > 6 ? name.slice(0, 6) + '…' : name;
    }

    function avgOf(list, key) {
        if (!list.length) {
            return 0;
        }
        var sum = 0;
        list.forEach(function (r) {
            sum += asNum(r[key]);
        });
        return Math.round(sum * 10 / list.length) / 10;
    }

    function avgScoreOf(list) {
        var scored = list.filter(function (r) {
            return r.examAvgScore != null && r.examAvgScore !== '';
        });
        if (!scored.length) {
            return null;
        }
        var sum = 0;
        scored.forEach(function (r) {
            sum += asNum(r.examAvgScore);
        });
        return Math.round(sum * 10 / scored.length) / 10;
    }

    function scoreText(v) {
        if (v == null || v === '') {
            return '—';
        }
        var n = Number(v);
        if (isNaN(n)) {
            return String(v);
        }
        return String(Math.round(n * 10) / 10);
    }

    function renderClassCompare(classes) {
        var list = (classes || []).slice();
        if (!list.length) {
            return '';
        }
        list.sort(function (a, b) {
            var da = asNum(a.homeworkSubmitPct) + asNum(a.examSubmitPct);
            var db = asNum(b.homeworkSubmitPct) + asNum(b.examSubmitPct);
            return da - db;
        });

        var byHw = list.slice().sort(function (a, b) {
            return asNum(b.homeworkSubmitPct) - asNum(a.homeworkSubmitPct);
        });
        var byScore = list.filter(function (r) {
            return r.examAvgScore != null && r.examAvgScore !== '';
        }).sort(function (a, b) {
            return asNum(b.examAvgScore) - asNum(a.examAvgScore);
        });

        var avgHw = avgOf(list, 'homeworkSubmitPct');
        var avgExam = avgOf(list, 'examSubmitPct');
        var avgScore = avgScoreOf(list);
        var bestHw = byHw[0];
        var weakHw = byHw[byHw.length - 1];
        var bestScore = byScore[0];
        var weakScore = byScore.length ? byScore[byScore.length - 1] : null;

        var html = '<div class="smart-chart-card smart-compare-card">';
        html += '<div class="smart-chart-head">'
            + '<div class="smart-chart-title">'
            + Ui.t('smart.insights.classCompare', '班级对比') + '</div>'
            + '<div class="smart-chart-sub">'
            + Ui.t('smart.insights.classCompareSub', '作业完成 · 考试完成 · 考试均分 · 共 {n} 班', {
                n: list.length
            })
            + '</div></div>';

        html += '<div class="smart-compare-summary">';
        html += '<div class="smart-compare-chip"><em>'
            + Ui.t('smart.insights.avgHw', '作业均值') + '</em><b>'
            + pctText(avgHw) + '</b></div>';
        html += '<div class="smart-compare-chip"><em>'
            + Ui.t('smart.insights.avgExam', '考试均值') + '</em><b>'
            + pctText(avgExam) + '</b></div>';
        html += '<div class="smart-compare-chip"><em>'
            + Ui.t('smart.insights.avgScore', '均分均值') + '</em><b>'
            + (avgScore == null ? '—' : scoreText(avgScore)) + '</b></div>';
        html += '</div>';

        html += '<div class="smart-compare-highlights">';
        if (bestHw) {
            html += '<div class="smart-compare-hl is-best">'
                + '<span>' + Ui.t('smart.insights.bestHw', '作业领先') + '</span>'
                + '<b>' + Ui.escapeHtml(shortClassLabel(bestHw)) + '</b>'
                + '<em>' + pctText(bestHw.homeworkSubmitPct) + '</em></div>';
        }
        if (weakHw && list.length > 1) {
            html += '<div class="smart-compare-hl is-weak">'
                + '<span>' + Ui.t('smart.insights.weakHw', '作业待提升') + '</span>'
                + '<b>' + Ui.escapeHtml(shortClassLabel(weakHw)) + '</b>'
                + '<em>' + pctText(weakHw.homeworkSubmitPct) + '</em></div>';
        }
        if (bestScore) {
            html += '<div class="smart-compare-hl is-best">'
                + '<span>' + Ui.t('smart.insights.bestScore', '成绩领先') + '</span>'
                + '<b>' + Ui.escapeHtml(shortClassLabel(bestScore)) + '</b>'
                + '<em>' + scoreText(bestScore.examAvgScore) + '</em></div>';
        }
        if (weakScore && byScore.length > 1) {
            html += '<div class="smart-compare-hl is-weak">'
                + '<span>' + Ui.t('smart.insights.weakScore', '成绩待提升') + '</span>'
                + '<b>' + Ui.escapeHtml(shortClassLabel(weakScore)) + '</b>'
                + '<em>' + scoreText(weakScore.examAvgScore) + '</em></div>';
        }
        html += '</div>';

        html += '<div class="smart-chart-sub" style="margin:.12rem 0 .06rem;">'
            + Ui.t('smart.insights.compareBars', '完成率对比（作业 / 考试）') + '</div>';
        html += classRateBars(list.slice(0, 10));

        if (byScore.length) {
            html += '<div class="smart-chart-sub" style="margin:.16rem 0 .06rem;">'
                + Ui.t('smart.insights.scoreBars', '考试均分对比') + '</div>';
            html += classScoreBars(byScore.slice(0, 10));
        }

        html += '<div class="smart-chart-sub" style="margin:.16rem 0 .08rem;">'
            + Ui.t('smart.insights.classDetail', '分班明细') + '</div>';
        html += '<div class="smart-rate-list">';
        list.slice(0, 10).forEach(function (row, idx) {
            var hw = asNum(row.homeworkSubmitPct);
            var exam = asNum(row.examSubmitPct);
            var href = row.courseId ? ('/hoshealth/smart/course/' + row.courseId) : '#';
            var rank = idx + 1;
            html += '<a class="smart-rate-row smart-compare-row" href="'
                + Ui.escapeHtml(href) + '">'
                + '<div class="smart-rate-top">'
                + '<span class="smart-compare-rank">#' + rank + '</span>'
                + '<span class="smart-rate-name">' + Ui.escapeHtml(classLabel(row)) + '</span>'
                + '<span class="smart-compare-learners">'
                + Ui.escapeHtml(String(num(row.learners, 0)))
                + Ui.t('smart.insights.people', '人') + '</span></div>'
                + '<div class="smart-compare-metrics">'
                + metricBar(Ui.t('smart.insights.hwShort', '作业'), hw, pctText(hw), pctClass(hw))
                + metricBar(Ui.t('smart.insights.examShort', '考试'), exam, pctText(exam), pctClass(exam))
                + scoreMetric(row)
                + '</div>'
                + '<div class="smart-rate-meta">'
                + Ui.escapeHtml(Ui.t('smart.insights.classMetaFull',
                    '作业 {hs}/{ha} · 待批 {hp} · 考试 {es} · 未入场 {en}', {
                        hs: num(row.homeworkSubmitted, 0),
                        ha: num(row.homeworkAssigned, 0),
                        hp: num(row.homeworkPending, 0),
                        es: num(row.examSubmitted, 0),
                        en: num(row.examNotEntered, 0)
                    }))
                + '</div></a>';
        });
        html += '</div></div>';
        return html;
    }

    function metricBar(label, pct, text, cls) {
        return '<div class="smart-compare-metric">'
            + '<div class="smart-compare-metric-top"><span>' + Ui.escapeHtml(label)
            + '</span><b class="' + cls + '">' + Ui.escapeHtml(text) + '</b></div>'
            + '<div class="smart-rate-track"><i class="' + cls
            + '" style="width:' + Math.max(3, Math.min(100, asNum(pct))) + '%"></i></div>'
            + '</div>';
    }

    function scoreMetric(row) {
        var score = row.examAvgScore;
        var text = scoreText(score);
        var n = asNum(score);
        var cls = score == null || score === '' ? '' : (n >= 80 ? 'is-ok' : (n >= 60 ? 'is-mid' : 'is-low'));
        var width = score == null || score === '' ? 0 : Math.max(3, Math.min(100, n));
        return '<div class="smart-compare-metric">'
            + '<div class="smart-compare-metric-top"><span>'
            + Ui.escapeHtml(Ui.t('smart.insights.scoreShort', '均分'))
            + '</span><b class="' + cls + '">' + Ui.escapeHtml(text) + '</b></div>'
            + '<div class="smart-rate-track"><i class="' + cls
            + '" style="width:' + width + '%"></i></div>'
            + '</div>';
    }

    function classRateBars(list) {
        if (!list.length) {
            return '';
        }
        var rowH = 28;
        var gap = 10;
        var labelW = 56;
        var padL = labelW + 4;
        var padR = 36;
        var padT = 4;
        var padB = 8;
        var barH = 8;
        var w = 320;
        var h = padT + list.length * (rowH + gap) - gap + padB;
        var plotW = w - padL - padR;
        var svg = '<svg class="smart-compare-bars" viewBox="0 0 ' + w + ' ' + h
            + '" preserveAspectRatio="xMidYMid meet" aria-hidden="true">';
        list.forEach(function (row, i) {
            var y = padT + i * (rowH + gap);
            var hw = Math.max(0, Math.min(100, asNum(row.homeworkSubmitPct)));
            var exam = Math.max(0, Math.min(100, asNum(row.examSubmitPct)));
            svg += '<text x="0" y="' + (y + 14) + '" class="smart-compare-bar-label">'
                + Ui.escapeHtml(shortClassLabel(row)) + '</text>';
            svg += '<rect x="' + padL + '" y="' + y + '" width="' + plotW
                + '" height="' + barH + '" rx="3" fill="#eef3ef"/>';
            svg += '<rect x="' + padL + '" y="' + y + '" width="'
                + Math.max(2, plotW * hw / 100).toFixed(1)
                + '" height="' + barH + '" rx="3" fill="#0b6b45"/>';
            svg += '<text x="' + (padL + plotW + 4) + '" y="' + (y + 8)
                + '" class="smart-compare-bar-val">' + pctText(hw) + '</text>';
            svg += '<rect x="' + padL + '" y="' + (y + barH + 3) + '" width="' + plotW
                + '" height="' + barH + '" rx="3" fill="#eef3ef"/>';
            svg += '<rect x="' + padL + '" y="' + (y + barH + 3) + '" width="'
                + Math.max(2, plotW * exam / 100).toFixed(1)
                + '" height="' + barH + '" rx="3" fill="#3b82f6"/>';
            svg += '<text x="' + (padL + plotW + 4) + '" y="' + (y + barH + 11)
                + '" class="smart-compare-bar-val">' + pctText(exam) + '</text>';
        });
        svg += '</svg>';
        return '<div class="smart-compare-legend">'
            + '<span><i style="background:#0b6b45"></i>'
            + Ui.t('smart.insights.hwShort', '作业') + '</span>'
            + '<span><i style="background:#3b82f6"></i>'
            + Ui.t('smart.insights.examShort', '考试') + '</span></div>' + svg;
    }

    function classScoreBars(list) {
        if (!list.length) {
            return '';
        }
        var maxScore = 100;
        list.forEach(function (r) {
            maxScore = Math.max(maxScore, asNum(r.examAvgScore));
        });
        var rowH = 22;
        var gap = 8;
        var labelW = 56;
        var padL = labelW + 4;
        var padR = 36;
        var padT = 4;
        var padB = 8;
        var barH = 12;
        var w = 320;
        var h = padT + list.length * (rowH + gap) - gap + padB;
        var plotW = w - padL - padR;
        var svg = '<div class="smart-compare-legend">'
            + '<span><i style="background:#e8a317"></i>'
            + Ui.t('smart.insights.scoreShort', '均分') + '</span></div>';
        svg += '<svg class="smart-compare-bars" viewBox="0 0 ' + w + ' ' + h
            + '" preserveAspectRatio="xMidYMid meet" aria-hidden="true">';
        list.forEach(function (row, i) {
            var y = padT + i * (rowH + gap);
            var score = asNum(row.examAvgScore);
            var width = Math.max(2, plotW * score / maxScore);
            var color = score >= 80 ? '#0b6b45' : (score >= 60 ? '#e8a317' : '#ef6c5a');
            svg += '<text x="0" y="' + (y + 12) + '" class="smart-compare-bar-label">'
                + Ui.escapeHtml(shortClassLabel(row)) + '</text>';
            svg += '<rect x="' + padL + '" y="' + y + '" width="' + plotW
                + '" height="' + barH + '" rx="4" fill="#eef3ef"/>';
            svg += '<rect x="' + padL + '" y="' + y + '" width="' + width.toFixed(1)
                + '" height="' + barH + '" rx="4" fill="' + color + '"/>';
            svg += '<text x="' + (padL + plotW + 4) + '" y="' + (y + 10)
                + '" class="smart-compare-bar-val">' + scoreText(score) + '</text>';
        });
        svg += '</svg>';
        return svg;
    }

    function warnCard(w) {
        var kind = w.kind || Ui.t('smart.kind.alert', '关注');
        var title = w.title || w.courseName || Ui.t('smart.kind.alert', '关注');
        var meta = [w.courseName, w.className, w.meta].filter(Boolean).join(' · ');
        var href = w.courseId
            ? ('/hoshealth/smart/course/' + w.courseId)
            : '/tcpc/analytics';
        var chip = { text: kind, warn: w.level === 'high' || w.level === 'medium' };
        return Ui.cardLink(href, title, meta, chip);
    }

    window.SmartRegistry.register({
        id: 'insights',
        title: '教学数据',
        tab: false,
        order: 50,
        roles: ['TEACHER'],
        icon: 'insights',
        mount: mount
    });
})(window);
