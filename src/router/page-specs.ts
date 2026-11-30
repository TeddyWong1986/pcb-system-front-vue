/**
 * Page specifications shown by ComingSoonView until each page is implemented (T04).
 * GENERATED from ui/prototype/assets/routes.js `PCB_PAGES` (itself generated from ui/docs/UI-PAGE-MAP.md);
 * prototype-only pages (Design System, Interaction Flows) are left out. Do not hand-edit: regenerate.
 * DECISION: the spec text is reference documentation copied from the page map and is not translated
 * (like demo data); the labels around it are translated.
 */

export type ApiContractKind = 'orig' | 'cand' | 'tbd'

export interface PageSpecApi {
  method: string
  path: string
  /** orig = original API-SPEC endpoint, cand = candidate (API-SPEC §11), tbd = not yet defined. */
  kind: ApiContractKind
}

export interface PageSpecTab {
  name: string
  items: string[]
}

export interface PageSpec {
  key: string
  path: string
  /** Prototype UI phase. */
  phase: number
  sections: string[]
  tabs?: PageSpecTab[]
  actions: string[]
  api: PageSpecApi[]
  flows: string[]
  tbd: string[]
  conflicts: string[]
}

export const PAGE_SPECS: PageSpec[] = [
  {
    "key": "login",
    "path": "/login",
    "phase": 1,
    "sections": [
      "Owner sign-in (email + password); auth protocol/session TBD-02",
      "After sign-in → /dashboard (default landing page)"
    ],
    "actions": [
      "Sign in → validate → POST /auth/login",
      "Unauthenticated access to any route → redirect here (when auth is implemented)"
    ],
    "api": [
      {
        "method": "POST",
        "path": "/auth/login",
        "kind": "cand"
      },
      {
        "method": "POST",
        "path": "/auth/logout",
        "kind": "cand"
      },
      {
        "method": "GET",
        "path": "/auth/me",
        "kind": "cand"
      }
    ],
    "flows": [
      "F01"
    ],
    "tbd": [
      "TBD-02 认证方式/会话/初始账号"
    ],
    "conflicts": []
  },
  {
    "key": "dashboard",
    "path": "/dashboard",
    "phase": 2,
    "sections": [
      "Header: Dashboard · Welcome back · current date · 7 / 30 / 90-day range · Refresh",
      "Row 1 StatCards: Total Companies, Total Contacts, New Leads, Qualified Leads, Active Opportunities (with change vs previous period)",
      "Row 2 email cards: Emails Sent, Emails Delivered (N/A unless reliable delivery events exist), Emails Replied, Reply Rate ('—' when denominator is 0)",
      "Row 3: Lead Acquisition Trend (7/30/90) · Customer Country Distribution (click country → filtered Companies)",
      "Row 4: Lead Source Performance (6 sources, count + share) · Customer Grade Distribution (A/B/C/D/Unknown)",
      "Row 5: Recent Activities · Upcoming Follow-ups (today / overdue / next 7 days)",
      "Row 6: Sales Funnel New Lead → Contacted → Replied → Qualified → RFQ → Quotation → Sample → Won with stage conversion",
      "Pending-replies alert when unhandled customer replies exist (PRD R-01)"
    ],
    "actions": [
      "Range switch → re-query every widget",
      "Refresh → re-fetch; failure shows ErrorState + Retry, never static fallback numbers",
      "Click country → /crm/companies?country=XX",
      "Click follow-up item → /followup/today",
      "Click funnel stage → Lead Pipeline / Opportunities filtered",
      "Pending replies → /email/inbox?handled=false"
    ],
    "api": [
      {
        "method": "GET",
        "path": "/dashboard/overview",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/dashboard/leads-trend",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/dashboard/source-stats",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/dashboard/email-stats",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/dashboard/conversion",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/dashboard/followup-stats",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/dashboard/country-stats",
        "kind": "cand"
      },
      {
        "method": "GET",
        "path": "/dashboard/grade-stats",
        "kind": "cand"
      },
      {
        "method": "GET",
        "path": "/dashboard/pending-replies",
        "kind": "cand"
      }
    ],
    "flows": [
      "F01",
      "F14"
    ],
    "tbd": [
      "TBD-17 指标口径（回复率分母、cohort、时区、空分母）",
      "TBD-18 漏斗与 Lead Status 映射"
    ],
    "conflicts": [
      "规格要求 5+4 张卡片；PRD R-01 的 Pending / Overdue Follow-ups 指标放在 Upcoming Follow-ups 组件中展示",
      "Emails Delivered 在没有可靠供应商送达事件前显示 N/A（EMAIL-FLOW §7）"
    ]
  },
  {
    "key": "globalSearch",
    "path": "/lead-generation/search",
    "phase": 3,
    "sections": [
      "Search criteria card: Country, Region, Keyword, Industry, Product, Company Type, Data Source (multi), Website Required, Email Required, Search Limit",
      "Defaults: Germany / PCB Manufacturer / Electronics Manufacturing / PCB/PCBA / Manufacturer / Google / 100",
      "Capability badge per source; NOT_CONFIGURED / BLOCKED sources are disabled with the reason and a link to Data Sources",
      "Task status strip: task id, per-source status, Found / Imported / Duplicate / Failed counters",
      "Results table: Checkbox, Company Name, Country, Website, Email, Industry, Company Type, Source, Data Completeness, Collection Time, Actions",
      "Bulk toolbar: Save as Lead, Import to CRM, Export Excel, View Raw Data"
    ],
    "actions": [
      "Search → validate → POST /search (async task; results arrive later)",
      "Reset → restore defaults",
      "Save as Lead (row) / Import to CRM (selected) → duplicate check → result summary",
      "View Raw → DetailDrawer with raw JSON + source URL / time",
      "View Company → /crm/companies/:id when already in CRM",
      "Export → ExportDialog",
      "Zero results = normal empty state, never fabricated rows"
    ],
    "api": [
      {
        "method": "POST",
        "path": "/search",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/sources",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/crawl-tasks/{id}",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/crawl-tasks/{id}/results",
        "kind": "cand"
      },
      {
        "method": "GET",
        "path": "/raw-data/{id}",
        "kind": "orig"
      },
      {
        "method": "POST",
        "path": "/raw-data/{id}/import",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/companies/export",
        "kind": "cand"
      },
      {
        "method": "GET",
        "path": "/searches/{id}",
        "kind": "cand"
      },
      {
        "method": "GET",
        "path": "/searches/{id}/results",
        "kind": "cand"
      }
    ],
    "flows": [
      "F02",
      "F04",
      "F13",
      "F05"
    ],
    "tbd": [
      "TBD-03/07 多来源子任务与聚合状态",
      "TBD-17 数据完整度算法",
      "TBD-21 limit 上限及 region/industry/product 字段映射"
    ],
    "conflicts": [
      "原稿 SearchRequest 缺 region / industry / product / companyType 字段（API-SPEC §4）"
    ]
  },
  {
    "key": "searchHistory",
    "path": "/lead-generation/history",
    "phase": 3,
    "sections": [
      "Filters: keyword, country, source, date range, status",
      "Table: Search Keyword, Country, Source, Search Time, Result Count, Status, Actions"
    ],
    "actions": [
      "Re-run → prefill Global Search and create a NEW task (old results are not reused)",
      "View results",
      "Open task in Crawl Tasks"
    ],
    "api": [
      {
        "method": "GET",
        "path": "/search-history",
        "kind": "cand"
      },
      {
        "method": "POST",
        "path": "/search",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/searches/{id}",
        "kind": "cand"
      }
    ],
    "flows": [
      "F02"
    ],
    "tbd": [
      "TBD-03/07 父搜索任务结构"
    ],
    "conflicts": []
  },
  {
    "key": "crawlTasks",
    "path": "/lead-generation/tasks",
    "phase": 3,
    "sections": [
      "Stat cards: Total Tasks, Running, Completed, Failed, Cancelled (+ Partial Success)",
      "Filters: source, status, date range",
      "Table: Task ID, Source, Keyword, Country, Progress (from real task counters), Collected Records, Start Time, Duration, Status, Actions",
      "Detail drawer: counters, attempts, errors, result references · Logs drawer (masked)"
    ],
    "actions": [
      "View Details",
      "Retry (FAILED / PARTIAL_SUCCESS) → confirm → new attempt, history kept",
      "Cancel (PENDING / RUNNING) → confirm → cooperative cancel accepted",
      "View Logs",
      "Poll running tasks (interval TBD-22)"
    ],
    "api": [
      {
        "method": "GET",
        "path": "/crawl-tasks",
        "kind": "orig"
      },
      {
        "method": "POST",
        "path": "/crawl-tasks",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/crawl-tasks/{id}",
        "kind": "orig"
      },
      {
        "method": "POST",
        "path": "/crawl-tasks/{id}/retry",
        "kind": "orig"
      },
      {
        "method": "POST",
        "path": "/crawl-tasks/{id}/cancel",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/crawl-tasks/{id}/logs",
        "kind": "orig"
      },
      {
        "method": "POST",
        "path": "/crawl-tasks/{id}/pause · /resume",
        "kind": "cand"
      }
    ],
    "flows": [
      "F03"
    ],
    "tbd": [
      "TBD-03 暂停/恢复、PARTIAL 判定",
      "TBD-22 轮询/超时"
    ],
    "conflicts": [
      "来源无法报告总量时进度条显示不确定态 + 计数，不显示伪造百分比"
    ]
  },
  {
    "key": "dataSources",
    "path": "/lead-generation/sources",
    "phase": 3,
    "sections": [
      "6 source cards: Google, Customs Data, LinkedIn, Company Website, B2B Platforms, Exhibition Websites",
      "Each card: name, type, capability status, last run time, last run result, Configure, Test Connection",
      "Compliance note: no bypass of login / CAPTCHA / anti-bot; LinkedIn only via authorized API / vendor / user import"
    ],
    "actions": [
      "Configure → drawer (credential reference, secrets masked)",
      "Test Connection → per-source result",
      "Enable / Disable → confirm"
    ],
    "api": [
      {
        "method": "GET",
        "path": "/sources",
        "kind": "orig"
      },
      {
        "method": "PUT",
        "path": "/sources/{id}/config",
        "kind": "cand"
      },
      {
        "method": "POST",
        "path": "/sources/{id}/test",
        "kind": "cand"
      },
      {
        "method": "PUT",
        "path": "/sources/{id}/enabled",
        "kind": "cand"
      }
    ],
    "flows": [
      "F04",
      "F15"
    ],
    "tbd": [
      "TBD-14 供应商/字段/配额",
      "TBD-20/25 凭据存储"
    ],
    "conflicts": [
      "规格状态 CONNECTED/NOT_CONFIGURED/ERROR/DISABLED 与 DATA-SOURCE.md 六标签 IMPLEMENTED/CONFIGURED/CONNECTED/VERIFIED/NOT_CONFIGURED/BLOCKED 不一致 → 原型采用“能力标签 + 独立启用开关 + 最近执行错误”，需 Owner 确认"
    ]
  },
  {
    "key": "rawData",
    "path": "/data-center/raw",
    "phase": 4,
    "sections": [
      "Filters: source, task, date, processing status",
      "Table: Source, Original Company Name, Website, Email, Country, Collected Time, Processing Status, Actions",
      "Detail: read-only sanitized raw JSON, source URL, provider record id, task id, license basis"
    ],
    "actions": [
      "View JSON → drawer",
      "Import → review / mapping decision → POST /raw-data/{id}/import",
      "Send to Cleaning"
    ],
    "api": [
      {
        "method": "GET",
        "path": "/raw-data",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/raw-data/{id}",
        "kind": "orig"
      },
      {
        "method": "POST",
        "path": "/raw-data/{id}/import",
        "kind": "orig"
      },
      {
        "method": "POST",
        "path": "/data/normalize",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/normalized-data/{id}",
        "kind": "cand"
      },
      {
        "method": "POST",
        "path": "/normalized-data/{id}/review",
        "kind": "cand"
      },
      {
        "method": "POST",
        "path": "/imports",
        "kind": "cand"
      }
    ],
    "flows": [
      "F05",
      "F17"
    ],
    "tbd": [
      "TBD-04 标准化/审核模型"
    ],
    "conflicts": []
  },
  {
    "key": "dataCleaning",
    "path": "/data-center/cleaning",
    "phase": 4,
    "sections": [
      "Stat cards: Total Records, Pending, Cleaned, Failed",
      "Rule toggles: company name, country, URL/domain, email format, completeness",
      "Batch run with progress; before/after diff (raw never overwritten)"
    ],
    "actions": [
      "Run on selected / all pending → confirm",
      "Download failure report",
      "Manual correction of a normalized field"
    ],
    "api": [
      {
        "method": "POST",
        "path": "/data/normalize",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/normalized-data",
        "kind": "cand"
      },
      {
        "method": "GET",
        "path": "/normalized-data/{id}",
        "kind": "cand"
      },
      {
        "method": "PUT",
        "path": "/normalized-data/{id}",
        "kind": "cand"
      },
      {
        "method": "POST",
        "path": "/raw-data/{id}/import",
        "kind": "orig"
      },
      {
        "method": "POST",
        "path": "/imports",
        "kind": "cand"
      }
    ],
    "flows": [
      "F05",
      "F17"
    ],
    "tbd": [
      "TBD-04",
      "TBD-24"
    ],
    "conflicts": []
  },
  {
    "key": "duplicateReview",
    "path": "/data-center/duplicates",
    "phase": 4,
    "sections": [
      "Candidate list with match evidence (domain → name+country → email domain → address/phone)",
      "Side-by-side compare: Company Name, Website Domain, Email, Country, Source (+ contacts, created time)"
    ],
    "actions": [
      "Keep Record A",
      "Keep Record B",
      "Merge → ConfirmDialog listing resulting fields and sources",
      "Mark as Different",
      "Ambiguous records are never auto-merged"
    ],
    "api": [
      {
        "method": "POST",
        "path": "/companies/deduplicate",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/duplicate-reviews",
        "kind": "cand"
      },
      {
        "method": "GET",
        "path": "/duplicate-reviews/{id}",
        "kind": "cand"
      },
      {
        "method": "POST",
        "path": "/duplicate-reviews/{id}/resolve",
        "kind": "cand"
      }
    ],
    "flows": [
      "F05",
      "F16"
    ],
    "tbd": [
      "TBD-08/28 去重算法与合并证据"
    ],
    "conflicts": []
  },
  {
    "key": "importHistory",
    "path": "/data-center/imports",
    "phase": 4,
    "sections": [
      "Table: File Name, Import Type, Total, Success, Failed (+ Duplicates), Import Time, Status",
      "Detail drawer: per-row errors"
    ],
    "actions": [
      "Download error records",
      "View batch detail",
      "New Import → ImportDialog"
    ],
    "api": [
      {
        "method": "GET",
        "path": "/imports",
        "kind": "cand"
      },
      {
        "method": "GET",
        "path": "/imports/{id}",
        "kind": "cand"
      },
      {
        "method": "POST",
        "path": "/imports",
        "kind": "cand"
      },
      {
        "method": "POST",
        "path": "/companies/import-preview",
        "kind": "cand"
      },
      {
        "method": "POST",
        "path": "/companies/batch-import",
        "kind": "orig"
      }
    ],
    "flows": [
      "F13",
      "F16"
    ],
    "tbd": [
      "TBD-24 模板/上限/部分失败回滚"
    ],
    "conflicts": []
  },
  {
    "key": "companies",
    "path": "/crm/companies",
    "phase": 5,
    "sections": [
      "Stat cards: Total Companies, A, B, C, D (+ Unknown)",
      "Filters: Company Name, Country, Industry, Company Type, Lead Grade, Lead Status, Data Source",
      "Table: Company Name, Country, Website, Contacts, Lead Grade, Lead Status, Source, Last Contact, Next Follow-up, Actions",
      "Toolbar: Add Company, Import Excel, Export Excel"
    ],
    "actions": [
      "Add Company → form dialog (validation + domain duplicate check)",
      "Edit → dialog",
      "Archive → confirm (history kept)",
      "View Details → /crm/companies/:id",
      "Filters written to URL (refresh-safe)"
    ],
    "api": [
      {
        "method": "GET",
        "path": "/companies",
        "kind": "orig"
      },
      {
        "method": "POST",
        "path": "/companies",
        "kind": "orig"
      },
      {
        "method": "PUT",
        "path": "/companies/{id}",
        "kind": "orig"
      },
      {
        "method": "DELETE",
        "path": "/companies/{id} (archive)",
        "kind": "orig"
      },
      {
        "method": "POST",
        "path": "/companies/{id}/restore",
        "kind": "cand"
      },
      {
        "method": "POST",
        "path": "/companies/batch-import",
        "kind": "orig"
      },
      {
        "method": "POST",
        "path": "/companies/import-preview",
        "kind": "cand"
      },
      {
        "method": "GET",
        "path": "/companies/export",
        "kind": "cand"
      }
    ],
    "flows": [
      "F06",
      "F13",
      "F14",
      "F18"
    ],
    "tbd": [
      "TBD-05 归档可见性",
      "TBD-16 等级阈值",
      "TBD-21 枚举编码"
    ],
    "conflicts": [
      "规格状态 NEW/CONTACTED/REPLIED/QUALIFIED/DISQUALIFIED/WON/LOST 与 PRD §9 的 13 个状态（含 VERIFIED、INTERESTED、QUOTATION、SAMPLE、NEGOTIATION、NURTURE、DO_NOT_CONTACT，无 DISQUALIFIED）不一致 → TBD-18"
    ]
  },
  {
    "key": "companyDetail",
    "path": "/crm/companies/:id",
    "phase": 5,
    "sections": [
      "Header: Company Name, Country, Website, Lead Grade, Lead Status + Edit, Add Contact, Send Email, Archive",
      "Basic info: Legal Name, Website, Country, Region, City, Address, Industry, Company Type, Products, Description, Employee Size, Annual Revenue (Unknown when missing), Source, Created Time"
    ],
    "actions": [
      "Tab switch writes ?tab= to URL (refresh keeps tab)",
      "Send Email → EmailEditor (pre-send checks + approval)",
      "Add Contact → form bound to this company",
      "Archive → confirm"
    ],
    "api": [
      {
        "method": "GET",
        "path": "/companies/{id}",
        "kind": "orig"
      },
      {
        "method": "PUT",
        "path": "/companies/{id}",
        "kind": "orig"
      },
      {
        "method": "DELETE",
        "path": "/companies/{id} (archive)",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/companies/{id}/contacts",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/companies/{id}/trade-records",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/companies/{id}/emails",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/companies/{id}/sources",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/companies/{id}/timeline",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/followups?companyId=",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/ai/companies/{id}/history",
        "kind": "cand"
      },
      {
        "method": "POST",
        "path": "/emails/send (Phase 6)",
        "kind": "orig"
      }
    ],
    "flows": [
      "F06",
      "F08",
      "F11",
      "F18"
    ],
    "tbd": [
      "TBD-06 DB 缺 state/region 等字段",
      "TBD-16"
    ],
    "conflicts": [],
    "tabs": [
      {
        "name": "Overview",
        "items": [
          "Company introduction",
          "Basic info",
          "PCB business match",
          "Key contacts",
          "Lead grade",
          "Recent activities"
        ]
      },
      {
        "name": "Contacts",
        "items": [
          "Name, Job Title, Email, Phone, LinkedIn, Email Verification Status, Actions",
          "Contactability badge (unsubscribed / bounced / DNC)"
        ]
      },
      {
        "name": "Trade Records",
        "items": [
          "Product, HS Code, Import Country, Export Country, Shipment Date, Quantity, Value, Source",
          "Unknown value stays Unknown (no zero fill)"
        ]
      },
      {
        "name": "Email History",
        "items": [
          "All emails for this company as a thread timeline",
          "SMTP ACCEPTED shown separately from DELIVERED"
        ]
      },
      {
        "name": "Follow-up",
        "items": [
          "Pending and historical follow-up tasks of this company",
          "Stop reasons visible"
        ]
      },
      {
        "name": "Data Sources",
        "items": [
          "Every source that contributed data: provider, URL, record id, collected time, license"
        ]
      },
      {
        "name": "AI Analysis",
        "items": [
          "Business analysis, purchasing evidence, score, confidence, missing information",
          "Each conclusion links to its evidence"
        ]
      },
      {
        "name": "Activity Timeline",
        "items": [
          "Complete business timeline"
        ]
      }
    ]
  },
  {
    "key": "contacts",
    "path": "/crm/contacts",
    "phase": 5,
    "sections": [
      "Filters: name, company, email, job title, verification status",
      "Table: Name, Company, Job Title, Email, Phone, LinkedIn, Email Verification Status, Source, Actions",
      "Contactability badge (suppressed / DNC / bounced)"
    ],
    "actions": [
      "Add (company required via CompanySelector)",
      "Edit",
      "Archive → confirm",
      "Import / Export",
      "Names and emails are never generated"
    ],
    "api": [
      {
        "method": "GET",
        "path": "/contacts",
        "kind": "orig"
      },
      {
        "method": "POST",
        "path": "/contacts",
        "kind": "orig"
      },
      {
        "method": "PUT",
        "path": "/contacts/{id}",
        "kind": "orig"
      },
      {
        "method": "DELETE",
        "path": "/contacts/{id} (archive)",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/contacts/{id}",
        "kind": "cand"
      },
      {
        "method": "POST",
        "path": "/contacts/{id}/restore",
        "kind": "cand"
      },
      {
        "method": "POST",
        "path": "/contacts/import-preview",
        "kind": "cand"
      },
      {
        "method": "POST",
        "path": "/contacts/batch-import",
        "kind": "cand"
      }
    ],
    "flows": [
      "F06",
      "F13"
    ],
    "tbd": [
      "TBD-06",
      "TBD-28 跨企业邮箱重复"
    ],
    "conflicts": []
  },
  {
    "key": "leadPipeline",
    "path": "/crm/pipeline",
    "phase": 5,
    "sections": [
      "Kanban columns: New Lead, Contacted, Replied, Qualified, Disqualified",
      "Card: company, country, grade, last activity"
    ],
    "actions": [
      "Drag card → optimistic move → save to backend → rollback on failure",
      "Click card → Company Detail"
    ],
    "api": [
      {
        "method": "GET",
        "path": "/companies",
        "kind": "orig"
      },
      {
        "method": "PUT",
        "path": "/companies/{id} (leadStatus)",
        "kind": "orig"
      }
    ],
    "flows": [
      "F12",
      "F18"
    ],
    "tbd": [
      "TBD-18 允许的状态转换"
    ],
    "conflicts": [
      "Disqualified 不在 PRD 状态枚举中"
    ]
  },
  {
    "key": "tradeRecords",
    "path": "/crm/trade-records",
    "phase": 5,
    "sections": [
      "Filters: company, HS code, country, date",
      "Table: Importer, Exporter, Product, HS Code, Country, Shipment Date, Quantity (+unit), Trade Value (+currency, Unknown if missing), Data Source"
    ],
    "actions": [
      "View record → drawer with original source",
      "Import customs file → ImportDialog",
      "Link to company (ambiguous stays unlinked)"
    ],
    "api": [
      {
        "method": "GET",
        "path": "/customs/records",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/customs/records/{id}",
        "kind": "orig"
      },
      {
        "method": "POST",
        "path": "/customs/import",
        "kind": "orig"
      },
      {
        "method": "POST",
        "path": "/customs/import-preview",
        "kind": "cand"
      },
      {
        "method": "POST",
        "path": "/customs/records/{id}/link",
        "kind": "cand"
      }
    ],
    "flows": [
      "F13"
    ],
    "tbd": [
      "TBD-14/15 供应商与 HS 映射"
    ],
    "conflicts": []
  },
  {
    "key": "customerTimeline",
    "path": "/crm/timeline",
    "phase": 5,
    "sections": [
      "Company selector",
      "Timeline: discovered → collected → imported → analyzed → emails → replies → follow-ups → RFQ / quotation / sample → won / lost"
    ],
    "actions": [
      "Filter by event type / date",
      "Click event → related object"
    ],
    "api": [
      {
        "method": "GET",
        "path": "/companies/{id}/timeline",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/companies/{id}",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/companies?sort=updatedAt",
        "kind": "orig"
      }
    ],
    "flows": [
      "F06"
    ],
    "tbd": [],
    "conflicts": []
  },
  {
    "key": "emailAccounts",
    "path": "/email/accounts",
    "phase": 6,
    "sections": [
      "Table: Account Name, Email Address, SMTP Host, IMAP Host, Connection Status (SMTP and IMAP separately), Daily Sending Limit, Last Sync Time, Actions"
    ],
    "actions": [
      "Add Account / Edit → form (passwords masked, never echoed)",
      "Test SMTP",
      "Test IMAP",
      "Sync Inbox → sync task progress",
      "Disable → confirm"
    ],
    "api": [
      {
        "method": "GET",
        "path": "/email-accounts",
        "kind": "orig"
      },
      {
        "method": "POST",
        "path": "/email-accounts",
        "kind": "orig"
      },
      {
        "method": "PUT",
        "path": "/email-accounts/{id}",
        "kind": "orig"
      },
      {
        "method": "POST",
        "path": "/email-accounts/{id}/test",
        "kind": "orig"
      },
      {
        "method": "DELETE",
        "path": "/email-accounts/{id} (disable)",
        "kind": "orig"
      },
      {
        "method": "POST",
        "path": "/emails/sync",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/email-sync-tasks/{id}",
        "kind": "cand"
      }
    ],
    "flows": [
      "F07",
      "F15"
    ],
    "tbd": [
      "TBD-20 IMAP 用户名/OAuth/凭据替换"
    ],
    "conflicts": []
  },
  {
    "key": "emailTemplates",
    "path": "/email/templates",
    "phase": 6,
    "sections": [
      "Category filter: First Outreach, Follow-up, Product Introduction, PCB Capability Introduction, Quotation, Customer Reply",
      "List + editor: Template Name, Subject, Body, Language, Category, Variables",
      "Variable chips {{company_name}} {{contact_name}} {{product_name}} {{sender_name}} {{company_website}}",
      "Preview with selected company/contact context"
    ],
    "actions": [
      "Preview",
      "Edit",
      "Duplicate",
      "Delete → confirm (or Disable when referenced)"
    ],
    "api": [
      {
        "method": "GET",
        "path": "/email-templates",
        "kind": "orig"
      },
      {
        "method": "POST",
        "path": "/email-templates",
        "kind": "orig"
      },
      {
        "method": "PUT",
        "path": "/email-templates/{id}",
        "kind": "orig"
      },
      {
        "method": "POST",
        "path": "/emails/preview",
        "kind": "cand"
      }
    ],
    "flows": [
      "F08"
    ],
    "tbd": [
      "TBD-09 变量/版本/审批快照"
    ],
    "conflicts": [
      "API-SPEC 无 DELETE /email-templates → Delete 可能需改为停用"
    ]
  },
  {
    "key": "campaigns",
    "path": "/email/campaigns",
    "phase": 6,
    "sections": [
      "Stat cards: Total, Draft, Scheduled, Running, Completed, Paused",
      "Table: Campaign Name, Target Leads, Email Template, Account, Sent, Replies, Reply Rate, Status, Created Time, Actions",
      "Create wizard: 1 targets → 2 contacts & account → 3 template & per-email preview → 4 human confirmation"
    ],
    "actions": [
      "Create Campaign",
      "Edit (draft only)",
      "Preview",
      "Pause / Resume / Cancel → confirm",
      "AI content must be approved by a human before queueing"
    ],
    "api": [
      {
        "method": "GET",
        "path": "/email-campaigns",
        "kind": "cand"
      },
      {
        "method": "POST",
        "path": "/email-campaigns",
        "kind": "cand"
      },
      {
        "method": "POST",
        "path": "/emails/batch-send",
        "kind": "orig"
      },
      {
        "method": "POST",
        "path": "/email-send-jobs/{id}/approve",
        "kind": "cand"
      },
      {
        "method": "POST",
        "path": "/email-send-jobs/{id}/reject",
        "kind": "cand"
      },
      {
        "method": "POST",
        "path": "/email-send-jobs/{id}/cancel",
        "kind": "cand"
      }
    ],
    "flows": [
      "F08"
    ],
    "tbd": [
      "TBD-09 campaign 模型",
      "TBD-10 发送状态",
      "TBD-17 限额口径"
    ],
    "conflicts": [
      "Campaign 状态 Draft/Scheduled/Running/Completed/Paused 在文档中无正式枚举（TBD-09）"
    ]
  },
  {
    "key": "sentEmails",
    "path": "/email/sent",
    "phase": 6,
    "sections": [
      "Filters: account, company, date, SMTP status, reply, bounce",
      "Table: Recipient, Company, Subject, Account, Sent Time, SMTP Status (ACCEPTED ≠ DELIVERED), Reply Status, Bounce Status",
      "Detail drawer: body, Message-ID, thread, events"
    ],
    "actions": [
      "View detail",
      "Reconcile unknown SMTP result (manual, no blind resend)"
    ],
    "api": [
      {
        "method": "GET",
        "path": "/emails",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/emails/{id}",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/emails/events",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/email-send-jobs",
        "kind": "cand"
      },
      {
        "method": "POST",
        "path": "/email-send-jobs/{id}/reconcile",
        "kind": "cand"
      }
    ],
    "flows": [
      "F08"
    ],
    "tbd": [
      "TBD-10"
    ],
    "conflicts": []
  },
  {
    "key": "inbox",
    "path": "/email/inbox",
    "phase": 6,
    "sections": [
      "Two-pane layout — left: list (sender, subject, time, read state, association badge); right: body, company/contact card, thread history, AI reply analysis, Reply",
      "Filters: unhandled, unmatched, account"
    ],
    "actions": [
      "Reply → EmailEditor (human confirm)",
      "Resolve association (ambiguous match)",
      "Mark as handled",
      "Analyze with AI",
      "Add to suppression on explicit unsubscribe (confirm)",
      "Create RFQ"
    ],
    "api": [
      {
        "method": "GET",
        "path": "/emails?direction=INBOUND",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/emails/{id}",
        "kind": "orig"
      },
      {
        "method": "POST",
        "path": "/emails/sync",
        "kind": "orig"
      },
      {
        "method": "POST",
        "path": "/ai/emails/analyze",
        "kind": "orig"
      },
      {
        "method": "POST",
        "path": "/emails/{id}/resolve-association",
        "kind": "cand"
      },
      {
        "method": "POST",
        "path": "/emails/{id}/mark-handled",
        "kind": "cand"
      }
    ],
    "flows": [
      "F09"
    ],
    "tbd": [
      "TBD-11 回复匹配",
      "TBD-12 停止范围"
    ],
    "conflicts": []
  },
  {
    "key": "suppression",
    "path": "/email/suppressions",
    "phase": 6,
    "sections": [
      "Tabs: Unsubscribed, Bounced, Invalid Email, Manually Suppressed",
      "Table: Email, Reason, Added Time, Source, Actions"
    ],
    "actions": [
      "Add manual suppression (email / domain)",
      "Remove → requires evidence + confirm (never auto-cleared by resuming follow-up)",
      "Export"
    ],
    "api": [
      {
        "method": "GET",
        "path": "/suppressions",
        "kind": "cand"
      },
      {
        "method": "POST",
        "path": "/suppressions",
        "kind": "cand"
      },
      {
        "method": "GET",
        "path": "/do-not-contact",
        "kind": "cand"
      },
      {
        "method": "POST",
        "path": "/do-not-contact",
        "kind": "cand"
      }
    ],
    "flows": [
      "F09",
      "F10"
    ],
    "tbd": [
      "TBD-12/13 范围与解除证据"
    ],
    "conflicts": []
  },
  {
    "key": "todayTasks",
    "path": "/followup/today",
    "phase": 7,
    "sections": [
      "Stat cards: Due Today, Overdue, Completed, Paused",
      "View switch: List | Calendar",
      "Table: Company, Contact, Task Type, Due Date, Related Email, Status, Actions",
      "Next 7 days section"
    ],
    "actions": [
      "Complete",
      "Snooze (date picker)",
      "Pause (reason)",
      "Cancel → confirm",
      "View Company",
      "Send → EmailEditor (approval + pre-send checks)"
    ],
    "api": [
      {
        "method": "GET",
        "path": "/followups/today",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/followups",
        "kind": "orig"
      },
      {
        "method": "PUT",
        "path": "/followups/{id}",
        "kind": "orig"
      },
      {
        "method": "POST",
        "path": "/followups/{id}/complete",
        "kind": "orig"
      },
      {
        "method": "POST",
        "path": "/followups/{id}/pause",
        "kind": "orig"
      },
      {
        "method": "POST",
        "path": "/followups/{id}/cancel",
        "kind": "orig"
      },
      {
        "method": "POST",
        "path": "/followups/{id}/resume",
        "kind": "cand"
      }
    ],
    "flows": [
      "F10"
    ],
    "tbd": [
      "TBD-26 时区、DUE/OVERDUE 是否持久化"
    ],
    "conflicts": []
  },
  {
    "key": "overdueTasks",
    "path": "/followup/overdue",
    "phase": 7,
    "sections": [
      "Filters: overdue duration, lead grade, country",
      "Table as Today's Tasks + Overdue By"
    ],
    "actions": [
      "Same actions as Today's Tasks; backlog is never auto-sent"
    ],
    "api": [
      {
        "method": "GET",
        "path": "/followups/overdue",
        "kind": "orig"
      }
    ],
    "flows": [
      "F10"
    ],
    "tbd": [
      "TBD-26"
    ],
    "conflicts": []
  },
  {
    "key": "followupRules",
    "path": "/followup/rules",
    "phase": 7,
    "sections": [
      "Default plan: Day 0 first outreach · Day 3 short follow-up · Day 7 PCB capability · Day 14 case study / advantages · Day 30 final",
      "Editable: order, delay days, template, enabled",
      "Banner: suggestion only — not auto-send permission; stops on reply / unsubscribe / bounce / won / lost / manual pause"
    ],
    "actions": [
      "Add rule",
      "Edit rule",
      "Disable rule",
      "Reorder"
    ],
    "api": [
      {
        "method": "GET",
        "path": "/followup-rules",
        "kind": "orig"
      },
      {
        "method": "POST",
        "path": "/followup-rules",
        "kind": "orig"
      },
      {
        "method": "PUT",
        "path": "/followup-rules/{id}",
        "kind": "cand"
      }
    ],
    "flows": [
      "F10"
    ],
    "tbd": [
      "TBD-26 Day 0 锚点与重排"
    ],
    "conflicts": []
  },
  {
    "key": "activityHistory",
    "path": "/followup/history",
    "phase": 7,
    "sections": [
      "Filters: company, date range, task type",
      "History list including stop reasons"
    ],
    "actions": [
      "Click → related company / email"
    ],
    "api": [
      {
        "method": "GET",
        "path": "/followups",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/sales-activities",
        "kind": "cand"
      }
    ],
    "flows": [
      "F10"
    ],
    "tbd": [],
    "conflicts": []
  },
  {
    "key": "companyAnalysis",
    "path": "/ai/company-analysis",
    "phase": 8,
    "sections": [
      "AI workspace: left tool nav (Company Analysis, Lead Scoring, Email Generator, Reply Analysis), right work area",
      "Input: Company, Website, Description, Products, Trade Records",
      "Output: Business Overview, PCB Relevance, PCBA Relevance, Potential Products, Purchasing Evidence (linked), Recommended Outreach Angle, Confidence, Missing Information"
    ],
    "actions": [
      "Analyze (loading, cancellable)",
      "Save to company",
      "View history"
    ],
    "api": [
      {
        "method": "POST",
        "path": "/ai/companies/{id}/analyze",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/ai/analysis/{id}",
        "kind": "orig"
      },
      {
        "method": "GET",
        "path": "/ai/companies/{id}/history",
        "kind": "cand"
      }
    ],
    "flows": [
      "F11"
    ],
    "tbd": [
      "TBD-16",
      "TBD-23 AI 数据外传"
    ],
    "conflicts": []
  },
  {
    "key": "leadScoring",
    "path": "/ai/lead-scoring",
    "phase": 8,
    "sections": [
      "Weights: Industry 20 · Purchasing Evidence 20 · Purchase Frequency 15 · Company Size 10 · Contact Position 10 · Email Quality 10 · Recent Purchase 10 · Source Reliability 5",
      "Output: Total Score, Grade, Breakdown (Unknown ≠ full score), Confidence, Reasoning"
    ],
    "actions": [
      "Score",
      "Apply grade to company → confirm"
    ],
    "api": [
      {
        "method": "POST",
        "path": "/ai/companies/{id}/score",
        "kind": "orig"
      }
    ],
    "flows": [
      "F11"
    ],
    "tbd": [
      "TBD-16 分级阈值"
    ],
    "conflicts": []
  },
  {
    "key": "emailGenerator",
    "path": "/ai/email-generator",
    "phase": 8,
    "sections": [
      "Input: Company, Contact, Product, Customer Background, Email Type, Tone",
      "Output: Subject, English Email Body, Chinese Explanation, Personalization Evidence"
    ],
    "actions": [
      "Generate",
      "Regenerate",
      "Edit",
      "Copy",
      "Save as Template",
      "Send for Approval (never auto-send)"
    ],
    "api": [
      {
        "method": "POST",
        "path": "/ai/emails/generate",
        "kind": "orig"
      }
    ],
    "flows": [
      "F11"
    ],
    "tbd": [],
    "conflicts": []
  },
  {
    "key": "replyAnalysis",
    "path": "/ai/reply-analysis",
    "phase": 8,
    "sections": [
      "Input: customer email (pick from Inbox or paste)",
      "Output: Reply Summary, Customer Intent, Product Requirements, RFQ Detected, Positive / Neutral / Negative, Recommended Response, Unsubscribe Intent"
    ],
    "actions": [
      "Analyze",
      "Use recommended response → EmailEditor",
      "Create RFQ",
      "Suppress on explicit unsubscribe (human confirm)"
    ],
    "api": [
      {
        "method": "POST",
        "path": "/ai/emails/analyze",
        "kind": "orig"
      }
    ],
    "flows": [
      "F09",
      "F11"
    ],
    "tbd": [
      "TBD-11/13"
    ],
    "conflicts": [
      "规格 §4 菜单无 Reply Analysis，但 §11 工作台包含 → 作为 AI 工作台内部入口，不加入侧栏"
    ]
  },
  {
    "key": "opportunities",
    "path": "/sales/opportunities",
    "phase": 9,
    "sections": [
      "Kanban: New Lead, Contacted, Replied, Qualified, RFQ Received, Quotation Sent, Sample Requested, Sample Sent, Negotiation, Won, Lost",
      "Card: Company, Opportunity Name, Estimated Value, Currency, Stage, Expected Close Date, Last Activity"
    ],
    "actions": [
      "Create opportunity",
      "Drag stage → save",
      "Edit"
    ],
    "api": [
      {
        "method": "GET",
        "path": "/opportunities",
        "kind": "cand"
      },
      {
        "method": "POST",
        "path": "/opportunities",
        "kind": "cand"
      },
      {
        "method": "GET",
        "path": "/opportunities/{id}",
        "kind": "cand"
      },
      {
        "method": "PUT",
        "path": "/opportunities/{id}",
        "kind": "cand"
      }
    ],
    "flows": [
      "F12"
    ],
    "tbd": [
      "TBD-01 是否纳入 V1",
      "TBD-18"
    ],
    "conflicts": []
  },
  {
    "key": "rfq",
    "path": "/sales/rfq",
    "phase": 9,
    "sections": [
      "Table: RFQ Number, Company, Contact, Product, PCB Specification, Quantity, Delivery Date, Status, Received Date"
    ],
    "actions": [
      "Create RFQ (from Inbox or manual)",
      "Edit",
      "Convert to Quotation"
    ],
    "api": [
      {
        "method": "—",
        "path": "RFQ paths TBD",
        "kind": "tbd"
      }
    ],
    "flows": [
      "F09"
    ],
    "tbd": [
      "TBD-18"
    ],
    "conflicts": []
  },
  {
    "key": "quotation",
    "path": "/sales/quotation",
    "phase": 9,
    "sections": [
      "Table: Quotation Number, Customer, Product, Quantity, Unit Price, Currency, Total Amount, Valid Until, Status",
      "Record keeping only — no PCB cost formula (P2)"
    ],
    "actions": [
      "Create",
      "Edit",
      "Mark Sent / Accepted / Rejected"
    ],
    "api": [
      {
        "method": "—",
        "path": "Quotation paths TBD",
        "kind": "tbd"
      }
    ],
    "flows": [],
    "tbd": [
      "TBD-18",
      "TBD-23"
    ],
    "conflicts": []
  },
  {
    "key": "sourcePerf",
    "path": "/analytics/source",
    "phase": 9,
    "sections": [
      "Filters: date, country",
      "Per source (Google, Customs, LinkedIn, Website, B2B, Exhibition): Leads, Qualified Leads, Contacted, Replied, Opportunities, Won, Conversion Rate"
    ],
    "actions": [
      "Export report"
    ],
    "api": [
      {
        "method": "GET",
        "path": "/analytics/source-performance",
        "kind": "cand"
      },
      {
        "method": "GET",
        "path": "/dashboard/source-stats",
        "kind": "orig"
      }
    ],
    "flows": [],
    "tbd": [
      "TBD-17 多来源归因"
    ],
    "conflicts": []
  },
  {
    "key": "emailPerf",
    "path": "/analytics/email",
    "phase": 9,
    "sections": [
      "Sent, Failed, Bounced, Replies, Reply Rate",
      "Open / Click only when reliable tracking exists"
    ],
    "actions": [
      "Export report"
    ],
    "api": [
      {
        "method": "GET",
        "path": "/analytics/email-performance",
        "kind": "cand"
      },
      {
        "method": "GET",
        "path": "/dashboard/email-stats",
        "kind": "orig"
      }
    ],
    "flows": [],
    "tbd": [
      "TBD-13/14/17"
    ],
    "conflicts": []
  },
  {
    "key": "conversion",
    "path": "/analytics/conversion",
    "phase": 9,
    "sections": [
      "Full sales funnel",
      "Filters: time, country, source, lead grade"
    ],
    "actions": [
      "Export report"
    ],
    "api": [
      {
        "method": "GET",
        "path": "/dashboard/conversion",
        "kind": "orig"
      }
    ],
    "flows": [],
    "tbd": [
      "TBD-17/18"
    ],
    "conflicts": []
  },
  {
    "key": "smtpImap",
    "path": "/settings/mail",
    "phase": 9,
    "sections": [
      "Fields: Email Address, SMTP Host, SMTP Port, SMTP Security, IMAP Host, IMAP Port, IMAP Security, Username, Password (masked)"
    ],
    "actions": [
      "Test SMTP / Test IMAP separately",
      "Replace password (blank keeps existing — TBD-20/21)"
    ],
    "api": [
      {
        "method": "GET",
        "path": "/email-accounts",
        "kind": "orig"
      },
      {
        "method": "PUT",
        "path": "/email-accounts/{id}",
        "kind": "orig"
      },
      {
        "method": "POST",
        "path": "/email-accounts/{id}/test",
        "kind": "orig"
      }
    ],
    "flows": [
      "F07",
      "F15"
    ],
    "tbd": [
      "TBD-20"
    ],
    "conflicts": []
  },
  {
    "key": "aiConfig",
    "path": "/settings/ai",
    "phase": 9,
    "sections": [
      "Fields: Provider, API Base URL, API Key (masked), Model, Temperature, Max Tokens"
    ],
    "actions": [
      "Test API",
      "Save"
    ],
    "api": [
      {
        "method": "GET",
        "path": "/settings",
        "kind": "cand"
      },
      {
        "method": "PUT",
        "path": "/settings",
        "kind": "cand"
      }
    ],
    "flows": [
      "F15"
    ],
    "tbd": [
      "TBD-23"
    ],
    "conflicts": []
  },
  {
    "key": "apiKeys",
    "path": "/settings/api-keys",
    "phase": 9,
    "sections": [
      "Google Search Provider, Customs Data Provider, LinkedIn Authorized Integration, Other B2B Providers — all keys masked"
    ],
    "actions": [
      "Replace key",
      "Test",
      "Disable"
    ],
    "api": [
      {
        "method": "PUT",
        "path": "/sources/{id}/config",
        "kind": "cand"
      },
      {
        "method": "POST",
        "path": "/sources/{id}/test",
        "kind": "cand"
      }
    ],
    "flows": [
      "F04",
      "F15"
    ],
    "tbd": [
      "TBD-14/20/25"
    ],
    "conflicts": []
  },
  {
    "key": "followupSettings",
    "path": "/settings/followup",
    "phase": 9,
    "sections": [
      "Default follow-up interval, daily email limit, working hours, auto-create tasks, human approval requirement"
    ],
    "actions": [
      "Save (validated)"
    ],
    "api": [
      {
        "method": "GET",
        "path": "/settings",
        "kind": "cand"
      },
      {
        "method": "PUT",
        "path": "/settings",
        "kind": "cand"
      }
    ],
    "flows": [
      "F10",
      "F15"
    ],
    "tbd": [
      "TBD-17/26"
    ],
    "conflicts": [
      "“是否需要人工审批”开关不能关闭 AI 邮件的人工审批（PRD §11）→ AI 内容审批为锁定项"
    ]
  },
  {
    "key": "backup",
    "path": "/settings/backup",
    "phase": 9,
    "sections": [
      "Database Backup, Export Data, Backup History, Restore Instructions"
    ],
    "actions": [
      "Start backup → confirm",
      "Download export",
      "View history"
    ],
    "api": [
      {
        "method": "—",
        "path": "Backup/restore paths TBD",
        "kind": "tbd"
      }
    ],
    "flows": [],
    "tbd": [
      "TBD-19 保留与恢复目标"
    ],
    "conflicts": []
  }
]

const BY_KEY = new Map(PAGE_SPECS.map((p) => [p.key, p]))

export function pageSpec(key: string | undefined): PageSpec | undefined {
  return key ? BY_KEY.get(key) : undefined
}
