// Each module file exports an object whose top-level key is the module namespace.
// T01: enum labels (`common.enums.*`) and validation messages (`common.validation.*`).
// 术语：Lead → 线索、Opportunity → 商机、RFQ → 询价单、Quotation → 报价单、Suppression List → 抑制名单、Follow-up → 跟进。
export default {
  common: {
    appName: 'PCB Lead Intelligence',
    placeholder: {
      title: '脚手架就绪',
      description: '临时占位页，后续任务 T01–T20 将逐模块替换实现。'
    },
    notEstimated: '未估算',
    notAvailable: 'N/A',
    // T02：客户端请求错误（服务端未给出 message 时使用）。
    errors: {
      network: '网络错误，请检查连接后重试',
      timeout: '请求超时，请重试',
      cancelled: '请求已取消',
      unexpected: '发生意外错误',
      http: '请求失败（HTTP {status}）',
      // J02：契约冻结的 20 个错误键（M1-CONTRACT-FREEZE.md §3，D-M1-24）。
      // ApiError.errorKey 命中时使用这里的文案；未收录的键退化为服务端 message。
      key: {
        MALFORMED_REQUEST: '请求无法解析，请检查各字段后重试',
        INVALID_CREDENTIALS: '邮箱或密码不正确',
        UNAUTHENTICATED: '登录状态已失效，请重新登录',
        CSRF_TOKEN_INVALID: '页面已过期，请刷新后重试',
        FORBIDDEN: '当前身份无权执行该操作',
        NOT_FOUND: '该记录已不存在',
        STALE_VERSION: '该记录已被他人修改，请刷新后重新提交',
        COMPANY_ARCHIVED: '该公司已归档，需先恢复再编辑',
        CONTACT_ARCHIVED: '该联系人已归档，需先恢复再编辑',
        DUPLICATE_DOMAIN: '该域名已被另一家公司使用',
        DUPLICATE_CONTACT_EMAIL: '该邮箱已被另一位联系人使用',
        STATE_CONFLICT: '当前状态不允许该操作',
        IDEMPOTENCY_CONFLICT: '同一请求此前已用不同内容提交过',
        IDEMPOTENCY_IN_PROGRESS: '相同请求仍在处理中',
        VALIDATION_FAILED: '有字段需要修正',
        PAGE_SIZE_EXCEEDED: '请求的分页条数超过上限',
        UNSUPPORTED_SORT: '不支持按该字段排序',
        UNSUPPORTED_FILTER: '不支持该筛选条件',
        RATE_LIMITED: '请求过于频繁，请稍后再试',
        SERVICE_UNAVAILABLE: '服务暂时不可用，请稍后重试',
        INTERNAL_ERROR: '服务端未能完成该请求'
      },
      /** 由 details.fieldErrors[] 单条拼出的句子。 */
      field: '请检查“{field}”：{message}'
    },
    // T02：Mock 模式持久化提示（T03 的开发横幅显示）。
    mock: {
      banner: '开发模式 — 演示数据。未连接任何真实 API、SMTP/IMAP 或数据源。演示修改会保存在本浏览器中。',
      controls: 'Mock 控制',
      controlsHint: '模拟延迟、失败与空数据',
      controlsTitle: 'Mock 适配器（仅开发环境）',
      latency: '延迟',
      failAll: '全部请求失败（503）',
      emptyData: '空数据集',
      failNext: '仅下一次请求失败',
      applyHint: '改动对下一次请求生效，请点击刷新 / 重试。',
      saved: '演示数据已保存在本浏览器',
      savedAt: '最近保存 {time}',
      notSaved: '演示数据无法保存在本浏览器，刷新后将重置',
      reset: '重置演示数据',
      resetMessage: '放弃本浏览器中的所有修改并恢复初始演示数据？',
      resetDetail: '搜索、导入、清洗结果、去重决定和编辑都会从本浏览器移除，不影响演示以外的任何内容。',
      resetConfirm: '重置',
      cancel: '取消',
      failAllOn: '所有 Mock 请求都将失败',
      failAllOff: '已关闭 Mock 失败',
      emptyOn: 'Mock 数据集已清空',
      emptyOff: 'Mock 数据集已恢复',
      failNextOn: '下一次 Mock 请求将失败',
      storageWarning: '演示数据无法保存到此浏览器（存储已满或被禁用），刷新后改动将丢失'
    },
    // T03：应用外壳（侧栏、头部、全局搜索、通知、用户菜单）。
    layout: {
      skipToContent: '跳到主要内容',
      brandTag: 'B2B 获客与销售自动化',
      sidebarFoot: 'Vue 前端 · 接入 API 前使用演示数据',
      mainNav: '主导航',
      collapseSidebar: '折叠侧栏',
      expandSidebar: '展开侧栏',
      openMenu: '打开导航菜单',
      closeMenu: '关闭导航菜单',
      breadcrumb: '面包屑',
      home: '工作台',
      searchPlaceholder: '搜索企业、页面…',
      searchLabel: '全局搜索（Ctrl+K）',
      searchPages: '页面',
      searchCompanies: '企业',
      searchDemo: '演示数据',
      searchLoading: '正在搜索企业…',
      searchError: '企业搜索失败',
      searchNoResults: '没有与“{term}”匹配的结果',
      quick: '快捷操作',
      quickAddCompany: '新建企业',
      quickGlobalSearch: '新建全局搜索',
      quickCompose: '写邮件',
      quickImport: '导入企业',
      availableIn: '{task} 接入',
      notifications: '通知',
      notificationsWithCount: '通知 {count}',
      notificationsEmpty: '暂无通知',
      notificationsError: '通知加载失败',
      notification: {
        PENDING_REPLIES: '待处理客户回复：{count}',
        SOURCES_UNUSABLE: '不可用的数据源（未配置 / 受阻）：{count}',
        OVERDUE_FOLLOWUPS: '逾期跟进：{count}'
      },
      notificationSub: {
        PENDING_REPLIES: '收件箱',
        SOURCES_UNUSABLE: '数据源',
        OVERDUE_FOLLOWUPS: '跟进'
      },
      language: '语言',
      userMenu: '用户菜单',
      owner: 'Owner · 管理员',
      profile: '个人资料',
      profileTitle: 'Owner 资料',
      profileRole: '角色',
      profileRoleValue: '管理员 / Owner（V1 唯一角色）',
      profileEmail: '邮箱',
      profileSession: '会话',
      profileSessionValue: '演示会话',
      profileAuth: '认证方式',
      profileAuthValue: 'TBD-02 — 登录、会话时长与找回方式尚未确定',
      settings: '设置',
      logout: '退出登录',
      logoutConfirm: '确定结束当前会话？',
      retry: '重试',
      loading: '加载中…'
    },
    // T04：登录（TBD-02）、404 以及尚未实现页面的占位页。
    auth: {
      heroTitle: '发现、筛选并跟进全球 PCB / PCBA 采购商。',
      heroText: '发现 → 采集 → 清洗 → CRM → AI 分析 → 审批后外联 → 回复 → 询价单 → 报价单 → 样品 → 赢单。',
      edition: '单用户 Owner 版 · V1',
      subtitle: '管理员 / Owner 账号',
      email: '邮箱',
      password: '密码',
      passwordMin: '至少 8 个字符',
      signIn: '登录',
      demoNote:
        '使用部署时创建的 Owner 账号登录。访问令牌只保存在内存中，会话由 HttpOnly 刷新 Cookie 恢复。'
    },
    notFound: {
      routePrefix: '路由',
      routeSuffix: '不在页面清单中。',
      hint: '请检查地址，或返回工作台。',
      goHome: '返回工作台'
    },
    comingSoon: {
      planned: '规划中 · {task}',
      notImplemented: '以下为页面清单中的交互规格，Vue 版尚未实现。',
      layout: '布局与内容（自上而下）',
      tabs: '页签（?tab= 会写入地址栏）',
      interactions: '交互',
      api: '接口（API-SPEC.md，/api/v1）',
      method: '方法',
      path: '路径',
      contract: '契约',
      kind: {
        orig: '原稿',
        cand: '候选',
        tbd: '待定'
      },
      flows: '交互流程',
      openItems: '待确认项（REQUIREMENTS-REVIEW）',
      conflicts: '规格与文档冲突（需确认）',
      noSpec: '没有找到该路由的页面规格。'
    },
    // T05：通用组件（状态、表格、对话框、选择器、导入 / 导出）。
    ui: {
      all: '全部',
      search: '搜索',
      reset: '重置',
      retry: '重试',
      close: '关闭',
      cancel: '取消',
      save: '保存',
      confirm: '确认',
      confirmTitle: '请确认',
      loading: '加载中…',
      noData: '暂无数据',
      emptyFiltered: '没有符合当前筛选条件的记录',
      emptyHint: '请调整或重置筛选条件。',
      errorTitle: '数据加载失败',
      errorNoFallback: '不会用缓存或样例数字代替真实数据。',
      requestFailed: '请求失败',
      notApplicable: 'N/A',
      statDeltaUp: '较上期 +{value}%',
      statDeltaDown: '较上期 {value}%',
      statNoBaseline: '— 较上期',
      statNoBaselineHint: '上一期没有基数',
      selectedCount: '已选 {count} 项',
      clearSelection: '清除',
      selectPage: '选择本页所有行',
      selectRow: '选择第 {key} 行',
      sortBy: '按 {column} 排序',
      stale: '刷新失败（{message}），当前显示的是上次成功加载的数据。',
      grade: '等级 {grade}',
      gradeUnknown: '未评级',
      gradeUnknownTitle: '尚未评估等级',
      statusFilter: '按状态筛选',
      timelineEmpty: '暂无事件',
      rawEmpty: '空',
      drawerClose: '关闭面板',
      company: '企业',
      companySearch: '搜索企业…',
      searching: '搜索中…',
      noCompany: '没有找到企业',
      contact: '联系人',
      selectCompanyFirst: '请先选择企业',
      selectContact: '选择联系人…',
      noContacts: '该企业暂无联系人',
      noEmail: '无邮箱',
      loadFailed: '加载失败：{message}',
      dateRange: '日期范围',
      lastDays: '最近 {count} 天',
      allTime: '全部时间',
      custom: '自定义',
      dateFrom: '开始日期',
      dateTo: '结束日期',
      dateOrder: '开始日期必须早于结束日期',
      exportTitle: '导出',
      exportInfo: '导出当前筛选结果。服务端 Excel 导出对应 GET /companies/export（候选接口，TBD-24）。',
      columns: '列',
      format: '格式',
      formatCsv: 'CSV（兼容 Excel，UTF-8 BOM）',
      formatXlsx: 'XLSX — 需要后端导出接口',
      exportButton: '导出',
      exportNoColumn: '请至少选择一列',
      exportDone: '已导出 {count} 行',
      importTitle: '导入',
      importWarning:
        '只导入来源合法的数据。来源与许可依据为必填，并随每一行保存（DATA-SOURCE §10）。模板、大小与行数上限待定 TBD-24（此处上限：{mb} MB、{rows} 行）。',
      importSource: '来源 / 提供方',
      importSourcePlaceholder: '例如：2026 年展会参展商名单',
      importLicense: '许可依据',
      importLicenseSelect: '请选择…',
      license: {
        vendor: '供应商许可',
        exhibitor: '参展商名录条款允许再使用',
        publicPage: '条款允许使用的公开页面',
        own: '自有记录'
      },
      importFile: '文件（{accept}）',
      importFileHint: 'UTF-8 编码的 CSV，逗号或分号分隔',
      importRequiredColumns: '必需列：{columns}',
      importTemplate: '下载模板',
      importTemplateDone: '模板已下载',
      importPrecheck: '预检查',
      importConfirm: '确认导入',
      importRejected: '文件被拒绝，未导入任何数据。',
      importTooLarge: '文件大小 {size} MB，上限 {limit} MB。',
      importUnreadable: '无法读取该文件。',
      importNotUtf8: '文件不是有效的 UTF-8 编码（可能保存为 ANSI / GBK / Windows-1252）。请另存为“CSV UTF-8”后重试。',
      importMissingColumns: '缺少必需列：{missing}。实际列：{found}。',
      importNoRows: '文件只有表头，没有数据行。',
      importTooManyRows: '共 {rows} 行，每个文件上限 {limit} 行。',
      importPrecheckOk: '预检查（仅客户端）',
      importStats: '行数：{rows} · 列数：{columns} · 分隔符“{delimiter}”',
      importFormulaRows: '{count} 行含有类似公式的值',
      importNotConnected: '导入请求将发送到 POST /companies/batch-import（尚未接入）',
      importSourceRequired: '请填写数据来源',
      importLicenseRequired: '请选择许可依据',
      importFileRequired: '请选择文件',
      none: '无'
    },
    // T05：仅开发环境的组件展示页（/dev/components）。
    gallery: {
      charts: '图表（ECharts）',
      country: '国家',
      grade: '等级',
      status: '状态',
      silentRefresh: '静默刷新',
      pageSize: '每页条数',
      tableRegion: '表格区域',
      intro: '展示每个通用组件的所有状态（仅开发构建）。本页数据为本地演示数据。',
      basics: '页头、卡片与标签',
      states: '加载 / 空 / 错误',
      data: '筛选、表格与分页',
      overlays: '对话框、抽屉与选择器',
      tableMode: '表格数据',
      modeData: '有数据',
      modeEmpty: '空数据',
      modeError: '出错',
      openConfirm: '打开确认对话框',
      openDanger: '打开危险操作确认',
      confirmResult: '上次结果：{result}',
      openDrawer: '打开详情抽屉',
      openImport: '打开导入对话框',
      openExport: '打开导出对话框',
      sample: '示例',
      clicked: '已点击：{label}',
      selectedValue: '已选：{value}'
    },
    // T06：图表（无障碍摘要、图例、单位）。复数单位格式 "单数 | 复数"，含 {n}。
    chart: {
      newCompanies: '{n} 家新企业 | {n} 家新企业',
      companies: '企业',
      other: '其他（{count}）',
      legend: '图例',
      summaryLine: '{label}：{days} 天内共 {value}，峰值 {peak}（{date}）',
      summaryList: '{label}：{items}',
      barRow: '{label} {count} · {share}',
      barRowNoShare: '{label} {count}',
      entryStage: '起始阶段',
      overall: '累计 {rate}',
      stepTitle: '环节转化率（相对上一阶段）',
      overallTitle: '相对第一阶段的累计转化率',
      funnelEntry: '{label} {count} 起始阶段',
      funnelRow: '{label} {count} ↓ {step} {overall}'
    },
    validation: {
      required: '此项为必填',
      invalidEmail: '请输入有效的邮箱地址',
      invalidHost: '请输入主机名，例如 smtp.example.com',
      privateHost: '不接受 IP 地址或内网主机（SSRF 防护）',
      invalidUrl: '请输入有效的 URL',
      httpsRequired: 'URL 必须使用 https',
      invalidPort: '端口必须在 1–65535 之间',
      invalidDate: '请输入有效日期',
      dateInPast: '日期不能早于今天'
    },
    enums: {
      leadStatus: {
        NEW: '新线索',
        VERIFIED: '已核实',
        QUALIFIED: '合格',
        CONTACTED: '已联系',
        REPLIED: '已回复',
        INTERESTED: '有意向',
        QUOTATION: '报价中',
        SAMPLE: '样品',
        NEGOTIATION: '谈判中',
        WON: '赢单',
        LOST: '输单',
        NURTURE: '培育',
        DO_NOT_CONTACT: '请勿联系'
      },
      pipeline: {
        newLead: '新线索',
        contacted: '已联系',
        replied: '已回复',
        qualified: '合格',
        disqualified: '不合格'
      },
      emailStatus: {
        VALID: '有效',
        UNVERIFIED: '未验证',
        INVALID: '无效',
        BOUNCED: '已退信',
        UNSUBSCRIBED: '已退订'
      },
      sourceType: {
        GOOGLE: 'Google',
        CUSTOMS: '海关数据',
        LINKEDIN: 'LinkedIn',
        WEBSITE: '公司官网',
        B2B: 'B2B 平台',
        EXHIBITION: '展会网站',
        CSV_IMPORT: 'CSV / Excel 导入',
        MANUAL: '手动录入'
      },
      capability: {
        IMPLEMENTED: '已实现',
        CONFIGURED: '已配置',
        CONNECTED: '已连接',
        VERIFIED: '已验证',
        NOT_CONFIGURED: '未配置',
        BLOCKED: '受阻',
        DISABLED: '已停用'
      },
      crawlStatus: {
        PENDING: '等待中',
        RUNNING: '运行中',
        COMPLETED: '已完成',
        PARTIAL_SUCCESS: '部分成功',
        FAILED: '失败',
        CANCELLED: '已取消'
      },
      // T08：搜索结果候选的导入状态（原型 pages-leadgen.js RES_STATUS）。
      resultStatus: {
        NEW: '新候选',
        IN_CRM: '已在 CRM 中',
        SUSPECTED: '疑似重复',
        IMPORTED: '已导入',
        LINKED: '已关联现有公司',
        IN_REVIEW: '重复审核中',
        REJECTED: '数据中心已拒绝'
      },
      processingStatus: {
        RAW: '未处理',
        NORMALIZED: '已标准化',
        FAILED: '标准化失败',
        IN_REVIEW: '去重审核中',
        IMPORTED: '已导入 CRM',
        LINKED: '已关联现有公司',
        REJECTED: '已拒绝'
      },
      connection: {
        NOT_TESTED: '未测试',
        CONNECTED: '已连接',
        AUTH_FAILED: '认证失败',
        TLS_ERROR: 'TLS 错误'
      },
      sendJob: {
        QUEUED: '排队中',
        SENDING: '发送中',
        ACCEPTED: '已接受（SMTP）',
        FAILED: '失败',
        UNKNOWN: '结果未知 — 需核对',
        BLOCKED: '已拦截',
        PAUSED: '已暂停',
        CANCELLED: '已取消'
      },
      smtpStatus: {
        ACCEPTED: '已接受（SMTP）',
        FAILED: '失败'
      },
      bounceStatus: {
        NONE: '无',
        BOUNCED: '已退信',
        UNKNOWN: '未知'
      },
      campaignStatus: {
        DRAFT: '草稿',
        SCHEDULED: '已计划',
        RUNNING: '进行中',
        COMPLETED: '已完成',
        PAUSED: '已暂停',
        CANCELLED: '已取消'
      },
      templateCategory: {
        firstOutreach: '首次开发',
        followUp: '跟进',
        productIntroduction: '产品介绍',
        pcbCapabilityIntroduction: 'PCB 能力介绍',
        quotation: '报价',
        customerReply: '客户回复'
      },
      suppressionReason: {
        UNSUBSCRIBED: '已退订',
        BOUNCED: '已退信',
        INVALID: '无效邮箱',
        MANUAL: '手动抑制'
      },
      suppressionType: {
        EMAIL: '邮箱地址',
        DOMAIN: '域名'
      },
      inboundKind: {
        REPLY: '回复',
        AUTO_REPLY: '自动回复',
        BOUNCE: '退信'
      },
      association: {
        MATCHED: '已匹配',
        MANUAL: '人工关联',
        UNMATCHED: '未匹配'
      },
      followupState: {
        PENDING: '待办',
        PAUSED: '已暂停',
        COMPLETED: '已完成',
        CANCELLED: '已取消'
      },
      followupDisplay: {
        DUE: '今日到期',
        OVERDUE: '已逾期',
        UPCOMING: '即将到期',
        PAUSED: '已暂停',
        COMPLETED: '已完成',
        CANCELLED: '已取消'
      },
      followupKind: {
        EMAIL: '邮件',
        CALL: '电话',
        TASK: '任务'
      },
      followupOutcome: {
        EMAIL_SENT: '邮件已被 SMTP 接受',
        CALLED: '已电话联系',
        HANDLED_OUTSIDE: '已在系统外处理',
        OTHER: '其他'
      },
      aiEmailType: {
        firstOutreach: '首次开发',
        shortFollowUp: '简短跟进',
        productProcessIntroduction: '产品 / 工艺介绍',
        caseStudyAdvantages: '案例 / 优势',
        quotationCover: '报价说明',
        replyToCustomer: '回复客户'
      },
      aiTone: {
        professional: '专业',
        friendly: '友好',
        concise: '简洁'
      },
      opportunityStage: {
        NEW_LEAD: '新线索',
        CONTACTED: '已联系',
        REPLIED: '已回复',
        QUALIFIED: '合格',
        RFQ_RECEIVED: '收到询价单',
        QUOTATION_SENT: '已发报价单',
        SAMPLE_REQUESTED: '申请样品',
        SAMPLE_SENT: '已寄样品',
        NEGOTIATION: '谈判中',
        WON: '赢单',
        LOST: '输单'
      },
      rfqStatus: {
        NEW: '新建',
        REVIEWING: '评审中',
        QUOTED: '已报价',
        WON: '赢单',
        LOST: '输单',
        CANCELLED: '已取消'
      },
      quotationStatus: {
        DRAFT: '草稿',
        SENT: '已发送',
        ACCEPTED: '已接受',
        REJECTED: '已拒绝',
        EXPIRED: '已过期',
        CANCELLED: '已取消'
      }
    }
  }
}
