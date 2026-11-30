// T07: Dashboard page strings.
export default {
  dashboard: {
    title: 'Dashboard',
    welcome: 'Welcome back, Owner',
    refresh: 'Refresh',
    refreshed: 'Dashboard refreshed',
    lastUpdated: 'Updated {time}',
    range: {
      label: 'Trend range',
      d7: '7D',
      d30: '30D',
      d90: '90D'
    },
    // --- KPI cards (Row 1 — core metrics) ---
    totalCompanies: 'Total Companies',
    totalContacts: 'Total Contacts',
    newLeads: 'New Leads',
    newLeadsSub: 'Added in last {days} days',
    qualifiedLeads: 'Qualified Leads',
    qualifiedSub: 'Current snapshot',
    qualifiedHint: 'Definition: status Qualified or later, snapshot (TBD-17)',
    activeOpportunities: 'Active Opportunities',
    activeOpportunitiesSub: 'Current snapshot',
    activeOpportunitiesHint: 'Open opportunities (any stage except Won / Lost) of active companies — same count as the Opportunities board (stages TBD-18)',
    // --- Email cards (Row 2) ---
    emailsSent: 'Emails Sent',
    emailsSentHint: 'Send attempts in the period. SMTP accepted ≠ delivered.',
    emailsSentSub: '{accepted} accepted by SMTP · {failed} failed',
    emailsDelivered: 'Emails Delivered',
    emailsDeliveredNa: 'No reliable delivery events — SMTP accepted ≠ delivered',
    emailsDeliveredNaHint: 'Shown only when a verified provider delivery event source exists (EMAIL-FLOW §7)',
    emailsReplied: 'Emails Replied',
    emailsRepliedSub: '{pending} pending manual handling',
    replyRate: 'Reply Rate',
    replyRateHint: 'Definition: replies / SMTP-accepted in period (TBD-17)',
    replyRateSub: '{replied} / {accepted} accepted',
    replyRateSubNoAccepted: 'No accepted emails in period',
    // --- Lead Acquisition Trend ---
    trendTitle: 'Lead Acquisition Trend',
    kpiEmpty: 'No companies yet',
    trendSub: 'New companies per day',
    trendSummary: '{total} new {company} · last {days} days · avg {avg}/day',
    trendCompany: 'company | companies',
    trendEmpty: 'No new companies in the last {days} days',
    trendEmptyDesc: 'Run a Global Search or import a file to add leads.',
    trendEmptyAction: 'Go to Global Search',
    // --- Country Distribution ---
    countryTitle: 'Customer Country Distribution',
    countrySub: 'Click a country to open the filtered company list',
    countryEmpty: 'No companies yet',
    // --- Source Performance ---
    sourceTitle: 'Lead Source Performance',
    sourceSub: 'Companies by primary source and share',
    sourceAttr: 'Attribution: {text}. Quality metrics → {link}.',
    sourceLink: 'Source Performance',
    sourceEmpty: 'No sourced companies yet',
    // --- Grade Distribution ---
    gradeTitle: 'Customer Grade Distribution',
    gradeSub: 'A / B / C / D / Unknown',
    gradeHint: 'Score thresholds for A/B/C/D are TBD-16; Unknown = not yet assessed.',
    gradeEmpty: 'No companies yet',
    // --- Recent Activities ---
    activitiesTitle: 'Recent Activities',
    activitiesSub: 'Latest business events',
    activitiesHistory: 'Activity History',
    activitiesEmpty: 'No recent activity',
    activity: {
      company: 'Company',
      email: 'Email',
      reply: 'Reply',
      stop: 'Failed'
    },
    // --- Upcoming Follow-ups ---
    followupTitle: 'Upcoming Follow-ups',
    followupSub: "Today · overdue · next 7 days",
    followupCenter: 'Follow-up Center',
    followupTabToday: 'Today',
    followupTabOverdue: 'Overdue',
    followupTabNext7: 'Next 7 days',
    followupEmptyToday: 'Nothing due today',
    followupEmptyOverdue: 'No overdue tasks',
    followupEmptyNext7: 'Nothing scheduled in the next 7 days',
    followupMore: '+{count} more in Follow-up Center',
    followupApprovalNote: 'Tasks are suggestions — sending always needs approval and pre-send checks.',
    // --- Sales Funnel ---
    funnelTitle: 'Sales Funnel',
    funnelSub: 'Count per stage, step conversion and conversion from entry stage',
    funnelNote: 'Each stage counts companies that reached it or later. Status → stage mapping: {mapping}; cohort: {cohort}. {excluded} Lost / Nurture / Do-not-contact companies are not placed in the funnel.',
    funnelEmpty: 'No leads in the funnel yet',
    // --- Pending replies alert (prototype: "${count} customer reply/replies waiting for manual handling") ---
    /** Singular | Plural: used as "count pendingReplyLabel" */
    pendingReply: 'customer reply | customer replies',
    pendingAlertSuffix: 'waiting for manual handling. Automatic follow-ups for these contacts are stopped; AI never replies automatically.',
    /** Whole sentence (count is shown in <strong> before it); | = singular | plural */
    pendingReplyAlert: 'customer reply waiting for manual handling. Automatic follow-ups for these contacts are stopped; AI never replies automatically. | customer replies waiting for manual handling. Automatic follow-ups for these contacts are stopped; AI never replies automatically.',
    pendingOpen: 'Open Inbox'
  }
}
