// Each module file exports an object whose top-level key is the module namespace.
// T01: enum labels (`common.enums.*`) and validation messages (`common.validation.*`).
// Status labels follow the prototype display (`UI.statusTag` prints the value with spaces).
export default {
  common: {
    appName: 'PCB Lead Intelligence',
    placeholder: {
      title: 'Scaffold ready',
      description:
        'Temporary placeholder page. UI tasks T01–T20 will replace it module by module.'
    },
    notEstimated: 'Not estimated',
    notAvailable: 'N/A',
    // T02: client-side request errors (ApiError messages when there is no server message).
    errors: {
      network: 'Network error — check your connection and try again',
      timeout: 'The request timed out — try again',
      cancelled: 'The request was cancelled',
      unexpected: 'Unexpected error',
      http: 'Request failed (HTTP {status})',
      // J02/J05: the 21 frozen contract error keys (`M1-CONTRACT-FREEZE.md` §3 + `CHG-01`, D-M1-24).
      // `ApiError.errorKey` selects one of these; unknown keys fall back to the server message.
      key: {
        MALFORMED_REQUEST: 'The request could not be read — check the fields and try again',
        INVALID_CREDENTIALS: 'Email or password is incorrect',
        UNAUTHENTICATED: 'Your session has ended — sign in again',
        CSRF_TOKEN_INVALID: 'This page is out of date — reload and try again',
        FORBIDDEN: 'You do not have permission for this action',
        NOT_FOUND: 'This record no longer exists',
        STALE_VERSION: 'Someone changed this record first — reload and apply your edit again',
        COMPANY_ARCHIVED: 'This company is archived — restore it before editing',
        CONTACT_ARCHIVED: 'This contact is archived — restore it before editing',
        DUPLICATE_DOMAIN: 'Another company already uses this website domain',
        DUPLICATE_CONTACT_EMAIL: 'Another contact already uses this email address',
        STATE_CONFLICT: 'This record is not in a state that allows the action',
        IDEMPOTENCY_CONFLICT: 'This request was already sent with different content',
        IDEMPOTENCY_IN_PROGRESS: 'An identical request is still running',
        VALIDATION_FAILED: 'Some fields need attention',
        PAGE_SIZE_EXCEEDED: 'The requested page size is too large',
        UNSUPPORTED_SORT: 'Sorting by that field is not supported',
        UNSUPPORTED_FILTER: 'That filter is not supported',
        RATE_LIMITED: 'Too many requests — wait a moment and try again',
        SERVICE_UNAVAILABLE: 'The service is temporarily unavailable — try again shortly',
        INTERNAL_ERROR: 'The server could not complete the request'
      },
      /** Sentence built from one `details.fieldErrors[]` entry. */
      field: 'Check “{field}”: {message}'
    },
    // T02: mock-mode persistence notice (shown by the DevBanner, T03).
    mock: {
      banner:
        'Development Mode — Demo Data. No real API, SMTP/IMAP or data source is connected. Demo changes are kept in this browser.',
      controls: 'Mock controls',
      controlsHint: 'Simulate latency, failures and empty data',
      controlsTitle: 'Mock adapter (development only)',
      latency: 'Latency',
      failAll: 'Fail all requests (503)',
      emptyData: 'Empty dataset',
      failNext: 'Fail next request only',
      applyHint: 'Changes apply to the next request — use Refresh / Retry.',
      saved: 'Demo data is saved in this browser',
      savedAt: 'last saved {time}',
      notSaved: 'Demo data cannot be saved in this browser — a reload resets it',
      reset: 'Reset demo data',
      resetMessage: 'Discard every change made in this browser and reload the original demo data?',
      resetDetail:
        'Searches, imports, cleaning results, duplicate decisions and edits are removed from this browser. Nothing outside the demo is affected.',
      resetConfirm: 'Reset',
      cancel: 'Cancel',
      failAllOn: 'All mock requests will fail',
      failAllOff: 'Mock failures off',
      emptyOn: 'Mock dataset is now empty',
      emptyOff: 'Mock dataset restored',
      failNextOn: 'Next mock request will fail',
      storageWarning:
        'Demo data could not be saved in this browser (storage full or blocked) — changes last until reload'
    },
    // T03: app shell (sidebar, header, global search, notifications, user menu).
    layout: {
      skipToContent: 'Skip to main content',
      brandTag: 'B2B Lead & Sales Automation',
      sidebarFoot: 'Vue front end · mock data until the API is connected',
      mainNav: 'Main navigation',
      collapseSidebar: 'Collapse sidebar',
      expandSidebar: 'Expand sidebar',
      openMenu: 'Open navigation menu',
      closeMenu: 'Close navigation menu',
      breadcrumb: 'Breadcrumb',
      home: 'Dashboard',
      searchPlaceholder: 'Search companies, pages…',
      searchLabel: 'Global search (Ctrl+K)',
      searchPages: 'Pages',
      searchCompanies: 'Companies',
      searchDemo: 'demo data',
      searchLoading: 'Searching companies…',
      searchError: 'Company search failed',
      searchNoResults: 'No results for “{term}”',
      quick: 'Quick actions',
      quickAddCompany: 'Add Company',
      quickGlobalSearch: 'New Global Search',
      quickCompose: 'Compose Email',
      quickImport: 'Import Companies',
      availableIn: 'Available from {task}',
      notifications: 'Notifications',
      notificationsWithCount: 'Notifications {count}',
      notificationsEmpty: 'No notifications',
      notificationsError: 'Notifications could not be loaded',
      notification: {
        PENDING_REPLIES: 'Customer replies pending: {count}',
        SOURCES_UNUSABLE: 'Data sources not usable (not configured / blocked): {count}',
        OVERDUE_FOLLOWUPS: 'Follow-ups overdue: {count}'
      },
      notificationSub: {
        PENDING_REPLIES: 'Inbox',
        SOURCES_UNUSABLE: 'Data Sources',
        OVERDUE_FOLLOWUPS: 'Follow-up'
      },
      language: 'Language',
      userMenu: 'User menu',
      owner: 'Owner · Administrator',
      profile: 'Profile',
      profileTitle: 'Owner profile',
      profileRole: 'Role',
      profileRoleValue: 'Administrator / Owner (only role in V1)',
      profileEmail: 'Email',
      profileSession: 'Session',
      profileSessionValue: 'Demo session',
      profileAuth: 'Auth protocol',
      profileAuthValue: 'TBD-02 — login, session lifetime and recovery are not yet defined',
      settings: 'Settings',
      logout: 'Sign out',
      logoutConfirm: 'End the current session?',
      retry: 'Retry',
      loading: 'Loading…'
    },
    // T04: sign-in (TBD-02), 404 and the placeholder for pages not implemented yet.
    auth: {
      heroTitle: 'Find, qualify and follow up PCB / PCBA buyers worldwide.',
      heroText:
        'Discovery → collection → cleaning → CRM → AI analysis → approved outreach → replies → RFQ → quotation → sample → won.',
      edition: 'Single-user Owner edition · V1',
      subtitle: 'Administrator / Owner account',
      email: 'Email',
      password: 'Password',
      passwordMin: 'At least 8 characters',
      signIn: 'Sign in',
      demoNote:
        'Signed in with the Owner account created by the deployment. The access token is held in memory only; the session is restored from an HttpOnly refresh cookie.'
    },
    notFound: {
      routePrefix: 'Route',
      routeSuffix: 'is not part of the page map.',
      hint: 'Check the address or go back to the dashboard.',
      goHome: 'Go to Dashboard'
    },
    comingSoon: {
      planned: 'Planned · {task}',
      notImplemented: 'Interaction spec from the page map — not implemented in the Vue app yet.',
      layout: 'Layout & content (top → bottom)',
      tabs: 'Tabs (?tab= is kept in the URL)',
      interactions: 'Interactions',
      api: 'API (API-SPEC.md, /api/v1)',
      method: 'Method',
      path: 'Path',
      contract: 'Contract',
      kind: {
        orig: 'Original',
        cand: 'Candidate',
        tbd: 'TBD'
      },
      flows: 'Interaction flows',
      openItems: 'Open items (REQUIREMENTS-REVIEW)',
      conflicts: 'Spec vs docs — needs confirmation',
      noSpec: 'No page spec found for this route.'
    },
    // T05: shared components (states, tables, dialogs, selectors, import / export).
    ui: {
      all: 'All',
      search: 'Search',
      reset: 'Reset',
      retry: 'Retry',
      close: 'Close',
      cancel: 'Cancel',
      save: 'Save',
      confirm: 'Confirm',
      confirmTitle: 'Please confirm',
      loading: 'Loading…',
      noData: 'No data',
      emptyFiltered: 'No records match the current filters',
      emptyHint: 'Adjust filters or reset them.',
      errorTitle: "Couldn't load data",
      errorNoFallback: 'No cached or sample numbers are shown in place of real data.',
      requestFailed: 'Request failed',
      notApplicable: 'N/A',
      statDeltaUp: '+{value}% vs prev. period',
      statDeltaDown: '{value}% vs prev. period',
      statNoBaseline: '— vs prev. period',
      statNoBaselineHint: 'Previous period has no baseline',
      selectedCount: '{count} selected',
      clearSelection: 'Clear',
      selectPage: 'Select all rows on this page',
      selectRow: 'Select row {key}',
      sortBy: 'Sort by {column}',
      stale: 'Refresh failed ({message}). Showing the data from the last successful load.',
      grade: 'Grade {grade}',
      gradeUnknown: 'Unknown',
      gradeUnknownTitle: 'Grade not assessed',
      statusFilter: 'Filter by status',
      timelineEmpty: 'No events yet',
      rawEmpty: 'empty',
      drawerClose: 'Close panel',
      company: 'Company',
      companySearch: 'Search company…',
      searching: 'Searching…',
      noCompany: 'No company found',
      contact: 'Contact',
      selectCompanyFirst: 'Select a company first',
      selectContact: 'Select contact…',
      noContacts: 'No contacts for this company',
      noEmail: 'No email',
      loadFailed: 'Loading failed: {message}',
      dateRange: 'Date range',
      lastDays: 'Last {count} days',
      allTime: 'All time',
      custom: 'Custom',
      dateFrom: 'Start date',
      dateTo: 'End date',
      dateOrder: 'Start date must be before end date',
      exportTitle: 'Export',
      exportInfo:
        'Exports the current filtered result. Server-side Excel export maps to GET /companies/export (candidate, TBD-24).',
      columns: 'Columns',
      format: 'Format',
      formatCsv: 'CSV (Excel compatible, UTF-8 BOM)',
      formatXlsx: 'XLSX — requires backend export API',
      exportButton: 'Export',
      exportNoColumn: 'Select at least one column',
      exportDone: '{count} rows exported',
      importTitle: 'Import',
      importWarning:
        'Only import data with a legal source. Source and licence basis are required and stored with every row (DATA-SOURCE §10). Template, size and row limits are TBD-24 (limit here: {mb} MB, {rows} rows).',
      importSource: 'Source / provider',
      importSourcePlaceholder: 'e.g. Trade show exhibitor list 2026',
      importLicense: 'Licence basis',
      importLicenseSelect: 'Select…',
      license: {
        vendor: 'Vendor licence',
        exhibitor: 'Exhibitor directory terms permit reuse',
        publicPage: 'Public page permitted by terms',
        own: 'Own records'
      },
      importFile: 'File ({accept})',
      importFileHint: 'UTF-8 CSV, comma or semicolon separated',
      importRequiredColumns: 'Required columns: {columns}',
      importTemplate: 'Download template',
      importTemplateDone: 'Template downloaded',
      importPrecheck: 'Pre-check',
      importConfirm: 'Confirm import',
      importRejected: 'File rejected — nothing was imported.',
      importTooLarge: 'File is {size} MB — limit {limit} MB.',
      importUnreadable: 'The file could not be read.',
      importNotUtf8:
        'The file is not valid UTF-8 (it may be saved as ANSI / GBK / Windows-1252). Re-save it as “CSV UTF-8” and try again.',
      importMissingColumns: 'Missing required column(s): {missing}. Found: {found}.',
      importNoRows: 'The file has a header row but no data rows.',
      importTooManyRows: '{rows} rows — limit is {limit} rows per file.',
      importPrecheckOk: 'Pre-check (client side only)',
      importStats: 'Rows: {rows} · Columns: {columns} · Delimiter “{delimiter}”',
      importFormulaRows: '{count} row(s) contain formula-like values',
      importNotConnected: 'Import request would be sent to POST /companies/batch-import (not connected)',
      importSourceRequired: 'Enter where the data comes from',
      importLicenseRequired: 'Select the licence basis',
      importFileRequired: 'Choose a file',
      none: 'none'
    },
    // T05: dev-only component gallery (/dev/components).
    gallery: {
      charts: 'Charts (ECharts)',
      country: 'Country',
      grade: 'Grade',
      status: 'Status',
      silentRefresh: 'Silent refresh',
      pageSize: 'Page size',
      tableRegion: 'Table region',
      intro: 'Every shared component in all its states (development builds only). Data on this page is local demo data.',
      basics: 'Headers, cards and tags',
      states: 'Loading / Empty / Error',
      data: 'Filters, table and pagination',
      overlays: 'Dialogs, drawers and selectors',
      tableMode: 'Table data',
      modeData: 'Data',
      modeEmpty: 'Empty',
      modeError: 'Error',
      openConfirm: 'Open confirm dialog',
      openDanger: 'Open danger confirm',
      confirmResult: 'Last result: {result}',
      openDrawer: 'Open detail drawer',
      openImport: 'Open import dialog',
      openExport: 'Open export dialog',
      sample: 'Sample',
      clicked: 'Clicked: {label}',
      selectedValue: 'Selected: {value}'
    },
    // T06: charts (aria summaries, legends, units). Plural units: "singular | plural" with {n}.
    chart: {
      newCompanies: '{n} new company | {n} new companies',
      companies: 'Companies',
      other: 'Other ({count})',
      legend: 'Legend',
      summaryLine: '{label}: {value} over {days} days, peak {peak} on {date}',
      summaryList: '{label}: {items}',
      barRow: '{label} {count} · {share}',
      barRowNoShare: '{label} {count}',
      entryStage: 'entry stage',
      overall: '{rate} overall',
      stepTitle: 'Step conversion (from previous stage)',
      overallTitle: 'Conversion from the first stage',
      funnelEntry: '{label} {count} entry stage',
      funnelRow: '{label} {count} ↓ {step} {overall}'
    },
    validation: {
      required: 'This field is required',
      invalidEmail: 'Enter a valid email address',
      invalidHost: 'Enter a host name such as smtp.example.com',
      privateHost: 'IP addresses and private hosts are not accepted (SSRF protection)',
      invalidUrl: 'Enter a valid URL',
      httpsRequired: 'The URL must use https',
      invalidPort: 'Port must be 1–65535',
      invalidDate: 'Enter a valid date',
      dateInPast: 'The date cannot be in the past'
    },
    enums: {
      leadStatus: {
        NEW: 'NEW',
        VERIFIED: 'VERIFIED',
        QUALIFIED: 'QUALIFIED',
        CONTACTED: 'CONTACTED',
        REPLIED: 'REPLIED',
        INTERESTED: 'INTERESTED',
        QUOTATION: 'QUOTATION',
        SAMPLE: 'SAMPLE',
        NEGOTIATION: 'NEGOTIATION',
        WON: 'WON',
        LOST: 'LOST',
        NURTURE: 'NURTURE',
        DO_NOT_CONTACT: 'DO NOT CONTACT'
      },
      pipeline: {
        newLead: 'New Lead',
        contacted: 'Contacted',
        replied: 'Replied',
        qualified: 'Qualified',
        disqualified: 'Disqualified'
      },
      emailStatus: {
        VALID: 'VALID',
        UNVERIFIED: 'UNVERIFIED',
        INVALID: 'INVALID',
        BOUNCED: 'BOUNCED',
        UNSUBSCRIBED: 'UNSUBSCRIBED'
      },
      sourceType: {
        GOOGLE: 'Google',
        CUSTOMS: 'Customs Data',
        LINKEDIN: 'LinkedIn',
        WEBSITE: 'Company Website',
        B2B: 'B2B Platforms',
        EXHIBITION: 'Exhibition Websites',
        CSV_IMPORT: 'CSV / Excel Import',
        MANUAL: 'Manual'
      },
      capability: {
        IMPLEMENTED: 'IMPLEMENTED',
        CONFIGURED: 'CONFIGURED',
        CONNECTED: 'CONNECTED',
        VERIFIED: 'VERIFIED',
        NOT_CONFIGURED: 'NOT CONFIGURED',
        BLOCKED: 'BLOCKED',
        DISABLED: 'DISABLED'
      },
      crawlStatus: {
        PENDING: 'PENDING',
        RUNNING: 'RUNNING',
        COMPLETED: 'COMPLETED',
        PARTIAL_SUCCESS: 'PARTIAL SUCCESS',
        FAILED: 'FAILED',
        CANCELLED: 'CANCELLED'
      },
      // T08: import status of a collected search result (prototype pages-leadgen.js RES_STATUS).
      resultStatus: {
        NEW: 'New candidate',
        IN_CRM: 'Already in CRM',
        SUSPECTED: 'Suspected duplicate',
        IMPORTED: 'Imported',
        LINKED: 'Linked to existing',
        IN_REVIEW: 'In duplicate review',
        REJECTED: 'Rejected in Data Center'
      },
      processingStatus: {
        RAW: 'Not processed',
        NORMALIZED: 'Normalized',
        FAILED: 'Normalization failed',
        IN_REVIEW: 'In duplicate review',
        IMPORTED: 'Imported to CRM',
        LINKED: 'Linked to existing',
        REJECTED: 'Rejected'
      },
      connection: {
        NOT_TESTED: 'NOT TESTED',
        CONNECTED: 'CONNECTED',
        AUTH_FAILED: 'AUTH FAILED',
        TLS_ERROR: 'TLS ERROR'
      },
      sendJob: {
        QUEUED: 'Queued',
        SENDING: 'Sending',
        ACCEPTED: 'Accepted (SMTP)',
        FAILED: 'Failed',
        UNKNOWN: 'Unknown — reconcile',
        BLOCKED: 'Blocked',
        PAUSED: 'Paused',
        CANCELLED: 'Cancelled'
      },
      smtpStatus: {
        ACCEPTED: 'Accepted (SMTP)',
        FAILED: 'Failed'
      },
      bounceStatus: {
        NONE: 'None',
        BOUNCED: 'Bounced',
        UNKNOWN: 'Unknown'
      },
      campaignStatus: {
        DRAFT: 'DRAFT',
        SCHEDULED: 'SCHEDULED',
        RUNNING: 'RUNNING',
        COMPLETED: 'COMPLETED',
        PAUSED: 'PAUSED',
        CANCELLED: 'CANCELLED'
      },
      templateCategory: {
        firstOutreach: 'First Outreach',
        followUp: 'Follow-up',
        productIntroduction: 'Product Introduction',
        pcbCapabilityIntroduction: 'PCB Capability Introduction',
        quotation: 'Quotation',
        customerReply: 'Customer Reply'
      },
      suppressionReason: {
        UNSUBSCRIBED: 'Unsubscribed',
        BOUNCED: 'Bounced',
        INVALID: 'Invalid email',
        MANUAL: 'Manually suppressed'
      },
      suppressionType: {
        EMAIL: 'Email address',
        DOMAIN: 'Domain'
      },
      inboundKind: {
        REPLY: 'Reply',
        AUTO_REPLY: 'Auto-reply',
        BOUNCE: 'Bounce'
      },
      association: {
        MATCHED: 'Matched',
        MANUAL: 'Linked manually',
        UNMATCHED: 'Unmatched'
      },
      followupState: {
        PENDING: 'Open',
        PAUSED: 'Paused',
        COMPLETED: 'Completed',
        CANCELLED: 'Cancelled'
      },
      followupDisplay: {
        DUE: 'Due today',
        OVERDUE: 'Overdue',
        UPCOMING: 'Upcoming',
        PAUSED: 'Paused',
        COMPLETED: 'Completed',
        CANCELLED: 'Cancelled'
      },
      followupKind: {
        EMAIL: 'Email',
        CALL: 'Call',
        TASK: 'Task'
      },
      followupOutcome: {
        EMAIL_SENT: 'Email accepted by SMTP',
        CALLED: 'Phone call made',
        HANDLED_OUTSIDE: 'Handled outside the system',
        OTHER: 'Other'
      },
      aiEmailType: {
        firstOutreach: 'First Outreach',
        shortFollowUp: 'Short Follow-up',
        productProcessIntroduction: 'Product / Process Introduction',
        caseStudyAdvantages: 'Case Study / Advantages',
        quotationCover: 'Quotation Cover',
        replyToCustomer: 'Reply to Customer'
      },
      aiTone: {
        professional: 'Professional',
        friendly: 'Friendly',
        concise: 'Concise'
      },
      opportunityStage: {
        NEW_LEAD: 'New Lead',
        CONTACTED: 'Contacted',
        REPLIED: 'Replied',
        QUALIFIED: 'Qualified',
        RFQ_RECEIVED: 'RFQ Received',
        QUOTATION_SENT: 'Quotation Sent',
        SAMPLE_REQUESTED: 'Sample Requested',
        SAMPLE_SENT: 'Sample Sent',
        NEGOTIATION: 'Negotiation',
        WON: 'Won',
        LOST: 'Lost'
      },
      rfqStatus: {
        NEW: 'NEW',
        REVIEWING: 'REVIEWING',
        QUOTED: 'QUOTED',
        WON: 'WON',
        LOST: 'LOST',
        CANCELLED: 'CANCELLED'
      },
      quotationStatus: {
        DRAFT: 'DRAFT',
        SENT: 'SENT',
        ACCEPTED: 'ACCEPTED',
        REJECTED: 'REJECTED',
        EXPIRED: 'EXPIRED',
        CANCELLED: 'CANCELLED'
      }
    }
  }
}
