// T07: 仪表板页面文字（中文）。
export default {
  dashboard: {
    title: '仪表板',
    welcome: '欢迎回来，负责人',
    refresh: '刷新',
    refreshed: '仪表板已刷新',
    lastUpdated: '已更新 {time}',
    range: {
      label: '趋势范围',
      d7: '7天',
      d30: '30天',
      d90: '90天'
    },
    // --- KPI 卡片（第一行——核心指标）---
    totalCompanies: '公司总数',
    totalContacts: '联系人总数',
    newLeads: '新增线索',
    newLeadsSub: '最近 {days} 天新增',
    qualifiedLeads: '合格线索',
    qualifiedSub: '当前快照',
    qualifiedHint: '定义：状态为"已合格"及以后，快照（TBD-17）',
    activeOpportunities: '活跃商机',
    activeOpportunitiesSub: '当前快照',
    activeOpportunitiesHint: '活跃公司的开放商机（除赢单/输单以外的所有阶段），与商机看板数量相同（阶段 TBD-18）',
    // --- 邮件卡片（第二行）---
    emailsSent: '已发邮件',
    emailsSentHint: '期间的发送尝试次数。SMTP 已接受 ≠ 已送达。',
    emailsSentSub: '{accepted} 条 SMTP 已接受 · {failed} 条失败',
    emailsDelivered: '已送达邮件',
    emailsDeliveredNa: '无可靠的送达事件 — SMTP 已接受 ≠ 已送达',
    emailsDeliveredNaHint: '仅在存在经验证的供应商送达事件来源时显示（EMAIL-FLOW §7）',
    emailsReplied: '已回复邮件',
    emailsRepliedSub: '{pending} 条待人工处理',
    replyRate: '回复率',
    replyRateHint: '定义：回复数 / 期间 SMTP 已接受数（TBD-17）',
    replyRateSub: '{replied} / {accepted} 条已接受',
    replyRateSubNoAccepted: '期间无已接受邮件',
    // --- 线索获取趋势 ---
    trendTitle: '线索获取趋势',
    kpiEmpty: '暂无公司',
    trendSub: '每日新增公司数',
    trendSummary: '最近 {days} 天新增 {total} 家{company}，平均 {avg} 家/天',
    trendCompany: '家公司 | 家公司',
    trendEmpty: '最近 {days} 天无新增公司',
    trendEmptyDesc: '运行全局搜索或导入文件以添加线索。',
    trendEmptyAction: '前往全局搜索',
    // --- 国家分布 ---
    countryTitle: '客户国家分布',
    countrySub: '点击国家可打开筛选后的公司列表',
    countryEmpty: '暂无公司',
    // --- 来源绩效 ---
    sourceTitle: '线索来源绩效',
    sourceSub: '按主要来源和占比统计',
    sourceAttr: '归因：{text}。质量指标 → {link}。',
    sourceLink: '来源绩效',
    sourceEmpty: '暂无来源数据',
    // --- 等级分布 ---
    gradeTitle: '客户等级分布',
    gradeSub: 'A / B / C / D / 未评级',
    gradeHint: 'A/B/C/D 评分阈值待定 (TBD-16)；未评级 = 尚未评估。',
    gradeEmpty: '暂无公司',
    // --- 最近活动 ---
    activitiesTitle: '最近活动',
    activitiesSub: '最近的业务事件',
    activitiesHistory: '跟进历史',
    activitiesEmpty: '暂无最近活动',
    activity: {
      company: '公司',
      email: '邮件',
      reply: '回复',
      stop: '失败'
    },
    // --- 即将跟进 ---
    followupTitle: '即将跟进',
    followupSub: '今日 · 逾期 · 未来 7 天',
    followupCenter: '跟进中心',
    followupTabToday: '今日',
    followupTabOverdue: '已逾期',
    followupTabNext7: '未来 7 天',
    followupEmptyToday: '今日无任务',
    followupEmptyOverdue: '无逾期任务',
    followupEmptyNext7: '未来 7 天无计划任务',
    followupMore: '跟进中心还有 +{count} 条',
    followupApprovalNote: '任务仅为建议 — 发送前始终需要批准和发送前检查。',
    // --- 销售漏斗 ---
    funnelTitle: '销售漏斗',
    funnelSub: '各阶段数量、环节转化率及首阶段转化率',
    funnelNote: '每个阶段统计达到该阶段及以后的公司数。状态 → 阶段映射：{mapping}；口径：{cohort}。{excluded} 家输单 / 维护 / 禁联系公司未纳入漏斗。',
    funnelEmpty: '漏斗中暂无线索',
    // --- 待处理回复提醒 ---
    /** 单数 | 复数（中文无区别）：用作 "count pendingReply suffix" */
    pendingReply: '条客户回复 | 条客户回复',
    pendingAlertSuffix: '等待人工处理。这些联系人的自动跟进已停止；AI 不会自动回复。',
    /** 整句（数量在 <strong> 中前置显示）；| = 单数 | 复数（中文相同） */
    pendingReplyAlert: '条客户回复等待人工处理。这些联系人的自动跟进已停止；AI 不会自动回复。 | 条客户回复等待人工处理。这些联系人的自动跟进已停止；AI 不会自动回复。',
    pendingOpen: '打开收件箱'
  }
}
