import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { Unsubscribe } from 'firebase/firestore';
import {
  Equipment,
  MaintenancePlan,
  MaintenanceHistory,
  Ticket,
  SparePart,
  StockTransaction,
  Power10Days,
  CostRecord,
  WaterMonthly,
  Employee,
  MeterReading,
  AuditLog,
  EmailConfig,
  EmailLog,
  EnergyTariffConfig,
  DEFAULT_ENERGY_TARIFF_CONFIG,
  FacilityDocument,
  FacilityProject,
  SafetyInspectionItem,
  InspectionHistoryEntry,
  ToolItem,
  ToolBorrowLog,
  ToolCondition,
  PendingEmailDispatch,
  EmailSendResult,
  AutoEmailServerStatus,
  WebNotificationItem,
  DailyAreaCheck,
  DailyAreaCheckResult,
  DailyAreaCheckStatus,
  DailyAreaDayReport,
  DailyInspectionArea,
  MorningCheckAreaTemplate,
  MorningCheckTemplatesMap,
  MonthlyBoardReportRecord,
  MonthlyBoardReportsStore,
  PurchaseRequest,
  PurchaseRequestStatus,
  APP_VIEW_OPTIONS,
  OnlineUserPresence,
  UtilityConnectivityItem,
  CompressorConsumableType,
  CompressorMonthlyLog,
  CompressorReplacementEvent,
  CompressorRuntimeStore,
  CompressorUnitSpec,
} from '../types/cmms';
import {
  INITIAL_UTILITY_CONNECTIVITY,
  INITIAL_COMPRESSOR_RUNTIME,
} from '../data/utilityAndCompressorData';
import { CONSUMABLE_META } from '../utils/utilityCompressorCsv';
import { buildProfessionalEmailHtml } from '../utils/emailTemplates';
import {
  INITIAL_EQUIPMENT,
  INITIAL_MAINTENANCE_PLANS,
  INITIAL_MAINTENANCE_HISTORY,
  INITIAL_TICKETS,
  INITIAL_SPARE_PARTS,
  INITIAL_STOCK_TRANSACTIONS,
  INITIAL_POWER_10DAYS,
  INITIAL_COST_RECORDS,
  INITIAL_WATER_MONTHLY,
  INITIAL_EMPLOYEES,
  INITIAL_METER_READINGS,
  INITIAL_AUDIT_LOGS,
  INITIAL_EMAIL_CONFIG,
  INITIAL_EMAIL_LOGS,
  INITIAL_DOCUMENTS,
  INITIAL_PROJECTS,
  INITIAL_SAFETY_INSPECTIONS,
  INITIAL_TOOLS,
  INITIAL_TOOL_LOGS,
  INITIAL_DAILY_AREA_CHECKS,
  INITIAL_PURCHASE_REQUESTS,
} from '../data/initialData';
import {
  calculateNextMaintenanceDate,
  getMaintenanceStatus,
  getTodayISODate,
  generateMonthlyTicketCode,
  applyStockTransaction,
  calculateMeterConsumption,
  syncPlansWithHistory,
  syncEquipmentDatesWithPlansAndHistory,
  getLatestMaintenanceForEquipment,
  getHistoryWorkType,
  parseAssigneeNames,
  formatAssigneeNames,
  resolveAssigneeEmails,
  getInspectionStatus,
  calculateNextInspectionDate,
  getInspectionDaysRemaining,
  isPlaceholderEmail,
  isValidEmailFormat,
  isAdminLevel,
  canAccessBackup,
  canDeleteRecords,
  canManageMaintenancePlans,
  canViewCosts,
  canAssignWork,
  canApprovePurchaseRequests,
  DEFAULT_MORNING_CHECK_TEMPLATES,
  getScheduledDatesForAreaCheck,
  getDailyAreaCheckProgress,
  reconcileDailyAreaCheckStatus,
  matchesAssignee,
  formatDateVN,
} from '../utils/cmmsLogic';
import {
  GmailAccountInfo,
  clearGmailAccessToken,
  getGmailAccessToken,
  initGmailAuth,
  sendViaGmailApi,
  signInWithGmail,
  signInWithGoogleAccount,
  signOutGmail,
} from '../utils/gmailAuth';
import { auth } from '../utils/firebaseClient';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  PulledCloudWorkspaceData,
  WorkspaceSnapshotData,
  buildAllowedEmails,
  checkEmailMembershipInFirestore,
  deleteCloudDoc,
  formatFirestoreSyncError,
  isPermissionDeniedError,
  isQuotaExceededError,
  propagateAllowedEmails,
  pullEquipmentAndMaintenanceFromFirestore,
  pullLatestWorkspaceFromFirestore,
  sanitizeAuditLog,
  sanitizeCostRecord,
  sanitizeDocument,
  sanitizeEmailLog,
  sanitizeEmployeePrivate,
  sanitizeEmployeePublic,
  sanitizeEmployeeSelfPrivate,
  sanitizeEmployeeSelfPublic,
  sanitizeEquipment,
  sanitizeMaintenanceHistory,
  sanitizeMaintenancePlan,
  sanitizeMeterReading,
  sanitizePower10Days,
  sanitizeProject,
  sanitizeSafetyInspection,
  sanitizeSparePart,
  sanitizeStockTx,
  sanitizeTicket,
  sanitizeToolItem,
  sanitizeToolLog,
  sanitizeWaterMonthly,
  sanitizeDailyAreaCheck,
  sanitizePurchaseRequest,
  WATER_MONTHLY_SEED_VERSION,
  seedOrPushWorkspaceToFirestore,
  subscribeCloudCollection,
  syncAllowedEmailsIfNeeded,
  syncWaterMonthlySeedToFirestoreIfNeeded,
  upsertCloudDoc,
} from '../utils/firestoreSync';

export type CloudSyncStatus = 'offline' | 'connecting' | 'syncing' | 'synced' | 'error';
export type ServerSyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

export interface CloudAccountInfo {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
}

interface CMMSContextType {
  // Data
  equipment: Equipment[];
  maintenancePlans: MaintenancePlan[];
  maintenanceHistory: MaintenanceHistory[];
  tickets: Ticket[];
  spareParts: SparePart[];
  stockTransactions: StockTransaction[];
  power10Days: Power10Days[];
  costRecords: CostRecord[];
  waterMonthly: WaterMonthly[];
  employees: Employee[];
  meterReadings: MeterReading[];
  auditLogs: AuditLog[];
  documents: FacilityDocument[];
  projects: FacilityProject[];
  safetyInspections: SafetyInspectionItem[];
  tools: ToolItem[];
  toolLogs: ToolBorrowLog[];
  dailyAreaChecks: DailyAreaCheck[];
  morningCheckTemplates: MorningCheckTemplatesMap;
  monthlyBoardReports: MonthlyBoardReportsStore;
  purchaseRequests: PurchaseRequest[];
  utilityConnectivity: UtilityConnectivityItem[];
  compressorRuntime: CompressorRuntimeStore;
  currentUser: Employee;

  // Equipment Actions
  addEquipment: (item: Equipment) => void;
  updateEquipment: (item: Equipment) => void;
  deleteEquipment: (maThietBi: string) => void;

  // Maintenance Actions
  addMaintenancePlan: (plan: MaintenancePlan) => void;
  updateMaintenancePlan: (plan: MaintenancePlan) => void;
  rescheduleMaintenancePlan: (planId: string, newDate: string) => void;
  completeMaintenance: (
    record: Omit<MaintenanceHistory, 'id'>,
    options?: { userConfirmedEmail?: boolean }
  ) => void;
  updateMaintenanceHistory: (record: MaintenanceHistory) => void;
  deleteMaintenanceHistory: (id: string) => void;

  // Safety Inspection & Calibration Actions
  addSafetyInspection: (item: Omit<SafetyInspectionItem, 'id' | 'trangThai'>) => void;
  updateSafetyInspection: (item: SafetyInspectionItem) => void;
  deleteSafetyInspection: (id: string) => void;
  completeSafetyInspection: (params: {
    id: string;
    ngayThucHien: string;
    donViThucHien: string;
    soTemChungNhan: string;
    ketQua: InspectionHistoryEntry['ketQua'];
    ghiChu?: string;
  }) => void;
  triggerInspectionDueAlerts: (
    isAuto?: boolean,
    options?: { userConfirmed?: boolean }
  ) => Promise<{ sentCount: number; dueCount: number; result?: EmailSendResult }>;

  // Tooling & Equipment Kit Actions
  addTool: (tool: Omit<ToolItem, 'id'>) => void;
  updateTool: (tool: ToolItem) => void;
  deleteTool: (id: string) => void;
  recordToolTransaction: (params: {
    toolId: string;
    loaiGiaoDich: ToolBorrowLog['loaiGiaoDich'];
    soLuong: number;
    nguoiMuon: string;
    ngayGiaoDich: string;
    hanTra?: string;
    tinhTrangKhiTra?: ToolCondition;
    ghiChu?: string;
  }) => { success: boolean; message?: string };

  // Purchase Request Actions ("Yêu Cầu Mua Dụng Cụ & Vật Tư")
  addPurchaseRequest: (
    req: Omit<PurchaseRequest, 'id' | 'maPhieu' | 'trangThai' | 'ngayYeuCau' | 'nguoiYeuCau'> & {
      maPhieu?: string;
      ngayYeuCau?: string;
      nguoiYeuCau?: string;
    }
  ) => PurchaseRequest;
  updatePurchaseRequest: (req: PurchaseRequest) => void;
  updatePurchaseRequestStatus: (params: {
    id: string;
    trangThai: PurchaseRequestStatus;
    ghiChuDuyet?: string;
    autoReceiveToInventory?: boolean;
  }) => { success: boolean; message?: string };
  deletePurchaseRequest: (id: string) => void;

  // Ticket Actions
  addTicket: (
    ticket: Omit<Ticket, 'maTicket' | 'ngayTao'>,
    options?: { userConfirmedEmail?: boolean }
  ) => void;
  updateTicket: (ticket: Ticket, options?: { userConfirmedEmail?: boolean }) => void;
  deleteTicket: (maTicket: string) => void;

  // Spare Parts Actions
  addSparePart: (part: SparePart) => void;
  updateSparePart: (part: SparePart) => void;
  deleteSparePart: (maVatTu: string) => void;

  // Stock Actions
  createStockTransaction: (tx: Omit<StockTransaction, 'transId'>) => void;

  // Power & Water Actions
  addPower10DaysRecord: (record: Omit<Power10Days, 'id'>) => void;
  updatePower10DaysRecord: (record: Power10Days) => void;
  deletePower10DaysRecord: (id: string) => void;
  addWaterMonthlyRecord: (record: WaterMonthly) => void;
  updateWaterMonthlyRecord: (record: WaterMonthly) => void;
  deleteWaterMonthlyRecord: (month: string) => void;
  addMeterReading: (reading: Omit<MeterReading, 'id' | 'tieuThu'>) => void;
  addBatchMeterReadings: (readings: Omit<MeterReading, 'id' | 'tieuThu'>[]) => void;
  updateMeterReading: (reading: MeterReading) => void;
  deleteMeterReading: (id: string) => void;

  // Energy Tariff & Exchange Rates
  tariffConfig: EnergyTariffConfig;
  updateTariffConfig: (cfg: Partial<EnergyTariffConfig>) => void;

  // Cost Actions
  addCostRecord: (cost: Omit<CostRecord, 'idChiPhi'>) => void;
  updateCostRecord: (cost: CostRecord) => void;
  deleteCostRecord: (idChiPhi: string) => void;

  // Employee & RBAC Actions
  setCurrentUser: (emp: Employee) => void;
  addEmployee: (emp: Employee) => void;
  updateEmployee: (emp: Employee) => void;

  // Documents / SOPs / Checklists Actions
  addDocument: (doc: Omit<FacilityDocument, 'id'>) => void;
  updateDocument: (doc: FacilityDocument) => void;
  deleteDocument: (id: string) => void;

  // Project Management Actions
  addProject: (project: Omit<FacilityProject, 'id'>) => void;
  updateProject: (project: FacilityProject) => void;
  deleteProject: (id: string) => void;

  // Daily Start-Of-Day Area Checks ("Công Việc Đầu Ngày")
  updateMorningCheckTemplate: (
    area: DailyInspectionArea,
    template: MorningCheckAreaTemplate,
    applyToPendingChecks?: boolean
  ) => void;
  resetMorningCheckTemplates: () => void;
  addDailyAreaCheck: (check: Omit<DailyAreaCheck, 'id'>) => DailyAreaCheck | null;
  updateDailyAreaCheck: (check: DailyAreaCheck) => void;
  submitDailyAreaCheckReport: (params: {
    id: string;
    ngayBaoCao?: string;
    trangThai: DailyAreaCheckStatus;
    ketQua: DailyAreaCheckResult;
    baoCaoThucTe: string;
    anhHienTruong?: string;
    anhDinhKem?: string[];
  }) => void;
  deleteDailyAreaCheck: (id: string) => void;

  // Monthly Executive Board Reports ("Báo Cáo Tháng")
  saveMonthlyBoardReport: (
    record: MonthlyBoardReportRecord,
    defaults?: {
      defaultBoardRecipients?: string;
      defaultCcRecipients?: string;
      defaultReportConfig?: MonthlyBoardReportsStore['defaultReportConfig'];
    }
  ) => void;
  deleteMonthlyBoardReport: (month: string) => void;

  // Utility Connectivity ("Đấu Nối Utility")
  addUtilityConnectivity: (item: Omit<UtilityConnectivityItem, 'id'>) => UtilityConnectivityItem;
  updateUtilityConnectivity: (item: UtilityConnectivityItem) => void;
  deleteUtilityConnectivity: (id: string) => void;
  replaceUtilityConnectivity: (items: UtilityConnectivityItem[], sourceLabel?: string) => void;

  // Compressor Runtime & Consumables ("Giờ Chạy MNK")
  upsertCompressorMonthlyLog: (log: CompressorMonthlyLog) => void;
  deleteCompressorMonthlyLog: (id: string) => void;
  recordCompressorReplacement: (params: {
    machineKey: string;
    date: string;
    consumable: CompressorConsumableType;
    runningHoursAtChange?: number | null;
    newIntervalH?: number;
    sparePartCode?: string;
    quantityUsed?: number;
    deductStock?: boolean;
    createMaintenanceHistory?: boolean;
    note?: string;
  }) => void;
  deleteCompressorReplacementEvent: (id: string) => void;
  updateCompressorUnitSpec: (spec: CompressorUnitSpec) => void;
  updateCompressorThresholds: (params: { warningThresholdH?: number; readingDayOfMonth?: number }) => void;
  replaceCompressorRuntimeStore: (store: CompressorRuntimeStore, sourceLabel?: string) => void;

  // Email & Alert Service
  emailConfig: EmailConfig;
  emailLogs: EmailLog[];
  autoEmailServerStatus: AutoEmailServerStatus;
  refreshAutoEmailStatus: () => Promise<void>;
  gmailUser: GmailAccountInfo | null;
  isGmailConnected: boolean;
  connectGmail: (forceConsent?: boolean) => Promise<{
    success: boolean;
    email?: string;
    message: string;
  }>;
  disconnectGmail: () => Promise<void>;
  pendingEmailDispatch: PendingEmailDispatch | null;
  openEmailDispatchModal: (draft: PendingEmailDispatch) => void;
  closeEmailDispatchModal: () => void;
  markEmailDispatchStatus: (
    logId: string,
    status: EmailLog['status'],
    updatedFields?: { to?: string; cc?: string; subject?: string; body?: string }
  ) => void;
  updateEmailConfig: (cfg: Partial<EmailConfig>) => void;
  sendEmailNotification: (params: {
    type: EmailLog['type'];
    subject: string;
    body: string;
    recipient?: string;
    cc?: string;
    relatedId?: string;
    interactiveFallback?: boolean;
    webhookUrlOverride?: string;
    userConfirmed?: boolean;
    allowDuplicate?: boolean;
  }) => Promise<EmailSendResult>;
  triggerMaintenanceDueAlerts: (options?: { userConfirmed?: boolean }) => Promise<{
    sentCount: number;
    dueCount: number;
    result?: EmailSendResult;
  }>;
  deleteEmailLog: (id: string) => void;
  clearEmailLogs: () => void;

  // Free Web Notification Service (0đ)
  webNotifications: WebNotificationItem[];
  activeWebToast: WebNotificationItem | null;
  browserNotificationPermission: NotificationPermission | 'unsupported';
  requestBrowserNotificationPermission: () => Promise<NotificationPermission | 'unsupported'>;
  triggerWebNotification: (params: {
    type: EmailLog['type'];
    title: string;
    message: string;
    relatedId?: string;
    targetTab?: string;
  }) => WebNotificationItem;
  markWebNotificationRead: (id: string) => void;
  markAllWebNotificationsRead: () => void;
  clearWebNotifications: () => void;
  dismissActiveWebToast: () => void;
  morningCheckPopupEnabled: boolean;
  setMorningCheckPopupEnabled: (enabled: boolean) => void;
  triggerMorningCheckPopupReminder: (options?: {
    force?: boolean;
    mode?: 'assigned_today' | 'all_pending_today';
  }) => { count: number; message: string };

  // Theme & Appearance
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  setTheme: (theme: 'dark' | 'light') => void;

  // Authentication & Login
  isAuthenticated: boolean;
  login: (username: string, password?: string) => Promise<{ success: boolean; message?: string }>;
  changePassword: (
    username: string,
    currentPassword: string,
    newPassword: string
  ) => Promise<{ success: boolean; message: string }>;
  adminResetEmployeePassword: (
    employeeCode: string,
    newPassword: string
  ) => Promise<{ success: boolean; message: string }>;
  fetchEmployeePasswordStatuses: () => Promise<
    Record<
      string,
      {
        userModified: boolean;
        resetByAdmin?: boolean;
        resetBy?: string | null;
        updatedAt: string | null;
      }
    >
  >;
  logout: () => void;

  // Work Assignment & Completion Reporting
  assignWorkAndNotify: (params: {
    module: 'THIET_BI' | 'KE_HOACH_BAO_TRI' | 'TICKET';
    targetId: string;
    targetName: string;
    assigneeName: string;
    assigneeNames?: string[];
    assignerName: string;
    note?: string;
    sendEmail?: boolean;
    recipientEmailOverride?: string;
    saveEmailToProfile?: boolean;
  }) => Promise<EmailSendResult | null>;
  notifyCompletionReport: (params: {
    module: 'BAO_TRI' | 'TICKET';
    targetId: string;
    targetName: string;
    reporterName: string;
    assignerName?: string;
    result: string;
    details?: string;
    userConfirmed?: boolean;
  }) => Promise<void>;

  // Cloud & Server Real-Time Synchronization
  cloudSyncStatus: CloudSyncStatus;
  cloudUser: CloudAccountInfo | null;
  cloudSyncError: string | null;
  lastSyncedAt: string | null;
  serverSyncStatus: ServerSyncStatus;
  lastServerSyncedAt: string | null;
  hasServerSyncSession: boolean;
  isRealtimeStreamConnected: boolean;
  serverRevision: number;
  serverCloudHydrated: boolean;
  pendingCloudOpsCount: number;
  connectCloudWithGoogle: () => Promise<{ success: boolean; message: string }>;
  disconnectCloud: () => Promise<void>;
  forceSyncLocalToCloud: () => Promise<{ success: boolean; message: string }>;
  pullLatestFromCloud: () => Promise<{ success: boolean; message: string }>;
  pullLatestFromServer: () => Promise<{ success: boolean; message: string }>;
  isRefreshingData: boolean;
  lastForceRefreshedAt: string | null;
  dataCacheVersion: number;
  forceRefreshData: (options?: {
    scope?: 'equipment_maintenance' | 'all';
    manual?: boolean;
    reason?: string;
  }) => Promise<{ success: boolean; updated: boolean; message: string }>;

  // Live Online Users Presence
  onlineUsers: OnlineUserPresence[];
  activeViewId: string;
  setActiveViewId: (tabId: string) => void;
  refreshOnlineUsers: () => Promise<void>;

  // System Actions
  addAuditLog: (
    action: AuditLog['hanhDong'],
    chucNang: string,
    doiTuong: string,
    details: string,
    actorOverride?: Employee
  ) => void;
  resetToDefaultData: () => void;
  exportDatabaseJSON: () => void;
  restoreFullBackup: (data: any) => boolean;
  getServerAuthHeaders: (includeJson?: boolean) => Record<string, string>;
}

const CMMSContext = createContext<CMMSContextType | undefined>(undefined);

const CMMS_DATA_VERSION = 'v18_calendar_dnd_inspection_tools';

let uniqueIdCounter = 0;

function nextUniqueId(prefix: string): string {
  uniqueIdCounter += 1;
  return `${prefix}-${Date.now()}-${uniqueIdCounter}-${Math.random().toString(36).slice(2, 6)}`;
}

function deduplicateById<T extends { id: string }>(items: T[], prefix: string): T[] {
  const seen = new Set<string>();
  return items.map((item) => {
    const rawId = item.id || nextUniqueId(prefix);
    if (!seen.has(rawId)) {
      seen.add(rawId);
      return item.id ? item : { ...item, id: rawId };
    }
    const fixedId = nextUniqueId(prefix);
    seen.add(fixedId);
    return { ...item, id: fixedId };
  });
}

function loadStorage<T>(key: string, fallback: T): T {
  try {
    const currentVer = localStorage.getItem('cmms_data_version');
    if (currentVer !== CMMS_DATA_VERSION) {
      return fallback;
    }
    const item = localStorage.getItem(`cmms_${key}`);
    return item ? JSON.parse(item) : fallback;
  } catch {
    return fallback;
  }
}

function saveStorage<T>(key: string, data: T) {
  try {
    localStorage.setItem(`cmms_${key}`, JSON.stringify(data));
  } catch (e) {
    console.error(`Failed to save ${key} to localStorage`, e);
  }
}

export const CMMSProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Theme state
  const [theme, setThemeState] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('cmms_theme');
    return saved === 'light' ? 'light' : 'dark';
  });

  useEffect(() => {
    localStorage.setItem('cmms_theme', theme);
    if (theme === 'light') {
      document.documentElement.classList.add('light');
      document.documentElement.classList.remove('dark');
      document.body.classList.add('light-theme');
      document.body.classList.remove('dark-theme');
    } else {
      document.documentElement.classList.add('dark');
      document.documentElement.classList.remove('light');
      document.body.classList.add('dark-theme');
      document.body.classList.remove('light-theme');
    }
  }, [theme]);

  const toggleTheme = () => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const setTheme = (newTheme: 'dark' | 'light') => {
    setThemeState(newTheme);
  };

  const [equipment, setEquipment] = useState<Equipment[]>(() => loadStorage('equipment', INITIAL_EQUIPMENT));
  const [maintenancePlans, setMaintenancePlans] = useState<MaintenancePlan[]>(() => {
    const loaded = loadStorage('plans', INITIAL_MAINTENANCE_PLANS);
    const todayIso = getTodayISODate();
    return loaded.map((p) => ({
      ...p,
      trangThai: getMaintenanceStatus(p.ngayBaoTriTiepTheo, todayIso),
    }));
  });
  const [maintenanceHistory, setMaintenanceHistory] = useState<MaintenanceHistory[]>(() => loadStorage('history', INITIAL_MAINTENANCE_HISTORY));
  const [tickets, setTickets] = useState<Ticket[]>(() => loadStorage('tickets', INITIAL_TICKETS));
  const ticketsRef = useRef<Ticket[]>(tickets);
  ticketsRef.current = tickets;
  const [spareParts, setSpareParts] = useState<SparePart[]>(() => loadStorage('spareParts', INITIAL_SPARE_PARTS));
  const [stockTransactions, setStockTransactions] = useState<StockTransaction[]>(() => loadStorage('stockTransactions', INITIAL_STOCK_TRANSACTIONS));
  const [power10Days, setPower10Days] = useState<Power10Days[]>(() => loadStorage('power10Days', INITIAL_POWER_10DAYS));
  const [costRecords, setCostRecords] = useState<CostRecord[]>(() => loadStorage('costRecords', INITIAL_COST_RECORDS));
  const [waterMonthly, setWaterMonthly] = useState<WaterMonthly[]>(() => {
    try {
      const seedVer = localStorage.getItem('cmms_water_monthly_seed_version');
      if (seedVer !== WATER_MONTHLY_SEED_VERSION) {
        localStorage.setItem('cmms_water_monthly_seed_version', WATER_MONTHLY_SEED_VERSION);
        return INITIAL_WATER_MONTHLY;
      }
    } catch {
      // ignore localStorage access error
    }
    return loadStorage('waterMonthly', INITIAL_WATER_MONTHLY);
  });
  const [employees, setEmployees] = useState<Employee[]>(() => {
    const loaded = loadStorage('employees', INITIAL_EMPLOYEES);
    const initByCode = new Map(
      INITIAL_EMPLOYEES.map((e) => [e.maNhanVien.trim().toUpperCase(), e])
    );
    const hydrated = loaded.map((emp) => {
      const initEmp = initByCode.get(emp.maNhanVien.trim().toUpperCase());
      if (!initEmp) return emp;
      return {
        ...initEmp,
        ...emp,
        ngayNghiPhepNam: emp.ngayNghiPhepNam ?? initEmp.ngayNghiPhepNam,
        ngayNghiPhepDaDung: emp.ngayNghiPhepDaDung ?? initEmp.ngayNghiPhepDaDung,
      };
    });
    const missing = INITIAL_EMPLOYEES.filter(
      (initEmp) =>
        !hydrated.some(
          (e) => e.maNhanVien.trim().toUpperCase() === initEmp.maNhanVien.trim().toUpperCase()
        )
    );
    return missing.length > 0 ? [...hydrated, ...missing] : hydrated;
  });
  const [meterReadings, setMeterReadings] = useState<MeterReading[]>(() => loadStorage('meterReadings', INITIAL_METER_READINGS));
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(() =>
    deduplicateById(loadStorage('auditLogs', INITIAL_AUDIT_LOGS), 'LOG')
  );
  const [emailConfig, setEmailConfig] = useState<EmailConfig>(() => {
    const loaded = loadStorage('emailConfig', INITIAL_EMAIL_CONFIG);
    const merged: EmailConfig = {
      ...INITIAL_EMAIL_CONFIG,
      ...loaded,
    };
    if (merged.senderName === 'Hệ Thống Quản Lý Bảo Trì CMMS PRO') {
      merged.senderName = 'Hệ Thống Quản Lý FACILITY SYSTEM MANAGEMENT';
    }
    return merged;
  });
  const [emailLogs, setEmailLogs] = useState<EmailLog[]>(() =>
    deduplicateById(loadStorage('emailLogs', INITIAL_EMAIL_LOGS), 'EML')
  );
  const [webNotifications, setWebNotifications] = useState<WebNotificationItem[]>(() =>
    deduplicateById(loadStorage('webNotifications', [] as WebNotificationItem[]), 'WNF')
  );
  const [activeWebToast, setActiveWebToast] = useState<WebNotificationItem | null>(null);
  const [browserNotificationPermission, setBrowserNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    return window.Notification.permission;
  });
  const [pendingEmailDispatch, setPendingEmailDispatch] = useState<PendingEmailDispatch | null>(null);
  const [gmailUser, setGmailUser] = useState<GmailAccountInfo | null>(null);
  const [isGmailConnected, setIsGmailConnected] = useState(false);
  const [autoEmailServerStatus, setAutoEmailServerStatus] = useState<AutoEmailServerStatus>({
    smtpConfigured: false,
    resendConfigured: false,
    envWebhookConfigured: false,
    smtpUser: '',
    activeChannels: [],
    loaded: false,
  });

  const refreshAutoEmailStatus = async () => {
    try {
      const res = await fetch('/api/email-status');
      if (res.ok) {
        const data = (await res.json()) as Omit<AutoEmailServerStatus, 'loaded'>;
        setAutoEmailServerStatus({ ...data, loaded: true });
        return;
      }
    } catch {
      // Static fallback or server starting
    }
    setAutoEmailServerStatus((prev) => ({ ...prev, loaded: true }));
  };

  useEffect(() => {
    void refreshAutoEmailStatus();
    const unsub = initGmailAuth(
      (user, token) => {
        setGmailUser({
          email: user.email || '',
          displayName: user.displayName || user.email || 'Google User',
          photoURL: user.photoURL || undefined,
        });
        setIsGmailConnected(Boolean(token));
      },
      (user) => {
        const emailLower = (user?.email || '').trim().toLowerCase();
        if (user && emailLower === BOOTSTRAPPED_ADMIN_EMAIL) {
          setGmailUser({
            email: user.email || '',
            displayName: user.displayName || user.email || 'Google User',
            photoURL: user.photoURL || undefined,
          });
        } else {
          setGmailUser(null);
        }
        setIsGmailConnected(false);
      }
    );
    return () => unsub();
  }, []);

  const connectGmail = async (
    forceConsent: boolean = false
  ): Promise<{
    success: boolean;
    email?: string;
    message: string;
  }> => {
    if (!isAdminLevel(currentUserRef.current)) {
      return {
        success: false,
        message: `Hệ thống chỉ dùng 1 tài khoản Admin (${BOOTSTRAPPED_ADMIN_EMAIL}) để gửi email & sao lưu Cloud. Nhân viên không cần đăng nhập Gmail cá nhân; vui lòng nhờ Admin bật SMTP hoặc Webhook dùng chung.`,
      };
    }
    try {
      const { user, accessToken } = await signInWithGmail(forceConsent);
      const email = (user.email || '').trim();
      if (email.toLowerCase() !== BOOTSTRAPPED_ADMIN_EMAIL) {
        await signOutGmail();
        setGmailUser(null);
        setIsGmailConnected(false);
        return {
          success: false,
          message: `Hệ thống chỉ cho phép dùng 1 tài khoản Admin (${BOOTSTRAPPED_ADMIN_EMAIL}) để gửi email & sao lưu dữ liệu (tài khoản vừa chọn: ${email || 'Không rõ'}).`,
        };
      }
      setGmailUser({
        email,
        displayName: user.displayName || email || 'Google User',
        photoURL: user.photoURL || undefined,
      });
      setIsGmailConnected(Boolean(accessToken));
      return {
        success: true,
        email,
        message: `Đã kết nối Gmail Admin (${email}) sẵn sàng gửi email tự động!`,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể kết nối Gmail.';
      return { success: false, message: msg };
    }
  };

  const disconnectGmail = async (): Promise<void> => {
    await signOutGmail();
    setGmailUser(null);
    setIsGmailConnected(false);
  };
  const [tariffConfig, setTariffConfig] = useState<EnergyTariffConfig>(() => ({
    ...DEFAULT_ENERGY_TARIFF_CONFIG,
    ...loadStorage<Partial<EnergyTariffConfig>>('tariffConfig', DEFAULT_ENERGY_TARIFF_CONFIG),
  }));
  const [documents, setDocuments] = useState<FacilityDocument[]>(() => loadStorage('documents', INITIAL_DOCUMENTS));
  const [projects, setProjects] = useState<FacilityProject[]>(() => loadStorage('projects', INITIAL_PROJECTS));
  const [safetyInspections, setSafetyInspections] = useState<SafetyInspectionItem[]>(() =>
    loadStorage('safetyInspections', INITIAL_SAFETY_INSPECTIONS).map((item) => ({
      ...item,
      trangThai: getInspectionStatus(
        item.ngayHetHan,
        item.nhacTruocNgay ?? 30,
        item.trangThai === 'Đang kiểm định'
      ),
    }))
  );
  const [tools, setTools] = useState<ToolItem[]>(() => loadStorage('tools', INITIAL_TOOLS));
  const [toolLogs, setToolLogs] = useState<ToolBorrowLog[]>(() => loadStorage('toolLogs', INITIAL_TOOL_LOGS));
  const [dailyAreaChecks, setDailyAreaChecks] = useState<DailyAreaCheck[]>(() =>
    loadStorage('dailyAreaChecks', INITIAL_DAILY_AREA_CHECKS).map(reconcileDailyAreaCheckStatus)
  );
  const [morningCheckPopupEnabled, setMorningCheckPopupEnabledState] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('cmms_morning_popup_enabled');
      return saved === null ? true : saved !== 'false';
    } catch {
      return true;
    }
  });
  const setMorningCheckPopupEnabled = (enabled: boolean) => {
    setMorningCheckPopupEnabledState(enabled);
    try {
      localStorage.setItem('cmms_morning_popup_enabled', String(enabled));
    } catch {
      // ignore storage errors
    }
  };
  const [morningCheckTemplates, setMorningCheckTemplates] = useState<MorningCheckTemplatesMap>(() => ({
    ...DEFAULT_MORNING_CHECK_TEMPLATES,
    ...loadStorage<Partial<MorningCheckTemplatesMap>>('morningCheckTemplates', {}),
  }));
  const [monthlyBoardReports, setMonthlyBoardReports] = useState<MonthlyBoardReportsStore>(() => {
    const saved = loadStorage<Partial<MonthlyBoardReportsStore>>('monthlyBoardReports', {});
    return {
      defaultBoardRecipients: typeof saved.defaultBoardRecipients === 'string' ? saved.defaultBoardRecipients : '',
      defaultCcRecipients: typeof saved.defaultCcRecipients === 'string' ? saved.defaultCcRecipients : '',
      defaultReportConfig:
        saved.defaultReportConfig && typeof saved.defaultReportConfig === 'object'
          ? saved.defaultReportConfig
          : undefined,
      reportsByMonth:
        saved.reportsByMonth && typeof saved.reportsByMonth === 'object' ? saved.reportsByMonth : {},
    };
  });
  const [purchaseRequests, setPurchaseRequests] = useState<PurchaseRequest[]>(() =>
    deduplicateById(loadStorage('purchaseRequests', INITIAL_PURCHASE_REQUESTS), 'PR')
  );
  const [utilityConnectivity, setUtilityConnectivity] = useState<UtilityConnectivityItem[]>(() => {
    const saved = loadStorage<UtilityConnectivityItem[]>('utilityConnectivity', []);
    return Array.isArray(saved) && saved.length > 0 ? saved : INITIAL_UTILITY_CONNECTIVITY;
  });
  const [compressorRuntime, setCompressorRuntime] = useState<CompressorRuntimeStore>(() => {
    const saved = loadStorage<Partial<CompressorRuntimeStore> | null>('compressorRuntime', null);
    if (saved && Array.isArray(saved.monthlyLogs) && saved.monthlyLogs.length > 0) {
      return {
        warningThresholdH:
          typeof saved.warningThresholdH === 'number'
            ? saved.warningThresholdH
            : INITIAL_COMPRESSOR_RUNTIME.warningThresholdH,
        readingDayOfMonth:
          typeof saved.readingDayOfMonth === 'number'
            ? saved.readingDayOfMonth
            : INITIAL_COMPRESSOR_RUNTIME.readingDayOfMonth,
        unitSpecs:
          Array.isArray(saved.unitSpecs) && saved.unitSpecs.length > 0
            ? saved.unitSpecs
            : INITIAL_COMPRESSOR_RUNTIME.unitSpecs,
        monthlyLogs: saved.monthlyLogs,
        replacementEvents: Array.isArray(saved.replacementEvents)
          ? saved.replacementEvents
          : INITIAL_COMPRESSOR_RUNTIME.replacementEvents,
        updatedAt: saved.updatedAt,
      };
    }
    return INITIAL_COMPRESSOR_RUNTIME;
  });

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return sessionStorage.getItem('cmms_authenticated') === 'true';
  });

  const [currentUser, setCurrentUserState] = useState<Employee>(() => {
    try {
      const tabUserRaw =
        typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('cmms_session_user') : null;
      if (tabUserRaw) {
        const parsed = JSON.parse(tabUserRaw) as Partial<Employee>;
        if (parsed && typeof parsed.maNhanVien === 'string' && parsed.maNhanVien.trim()) {
          const empList = loadStorage<Employee[]>('employees', INITIAL_EMPLOYEES);
          const matched =
            empList.find(
              (e) => e.maNhanVien.trim().toUpperCase() === parsed.maNhanVien!.trim().toUpperCase()
            ) ||
            INITIAL_EMPLOYEES.find(
              (e) => e.maNhanVien.trim().toUpperCase() === parsed.maNhanVien!.trim().toUpperCase()
            );
          return matched ? { ...matched, ...parsed } : (parsed as Employee);
        }
      }
      const authCode =
        typeof sessionStorage !== 'undefined'
          ? sessionStorage.getItem('cmms_auth_user')?.trim().toUpperCase()
          : '';
      if (authCode) {
        const empList = loadStorage<Employee[]>('employees', INITIAL_EMPLOYEES);
        const matched =
          empList.find((e) => e.maNhanVien.trim().toUpperCase() === authCode) ||
          INITIAL_EMPLOYEES.find((e) => e.maNhanVien.trim().toUpperCase() === authCode);
        if (matched) return matched;
      }
    } catch {
      // ignore sessionStorage parse errors
    }
    return INITIAL_EMPLOYEES[0];
  });

  // Cloud & Shared Server Sync State & Refs
  const [cloudSyncStatus, setCloudSyncStatus] = useState<CloudSyncStatus>('offline');
  const [cloudUser, setCloudUser] = useState<CloudAccountInfo | null>(null);
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [serverSyncStatus, setServerSyncStatus] = useState<ServerSyncStatus>('idle');
  const [lastServerSyncedAt, setLastServerSyncedAt] = useState<string | null>(null);
  const [hasServerSyncSession, setHasServerSyncSession] = useState<boolean>(false);
  const [isRealtimeStreamConnected, setIsRealtimeStreamConnected] = useState<boolean>(false);
  const [serverRevision, setServerRevision] = useState<number>(0);
  const [serverCloudHydrated, setServerCloudHydrated] = useState<boolean>(false);
  const [pendingCloudOpsCount, setPendingCloudOpsCount] = useState<number>(0);
  const [sseReconnectNonce, setSseReconnectNonce] = useState<number>(0);
  const [isRefreshingData, setIsRefreshingData] = useState<boolean>(false);
  const [lastForceRefreshedAt, setLastForceRefreshedAt] = useState<string | null>(null);
  const [dataCacheVersion, setDataCacheVersion] = useState<number>(0);

  const cloudUserRef = useRef<CloudAccountInfo | null>(null);
  const pendingCloudFbUserRef = useRef<User | null>(null);
  const knownCloudIdsRef = useRef<Set<string>>(new Set());
  const employeesRef = useRef<Employee[]>(employees);
  const currentUserRef = useRef<Employee>(currentUser);
  const cloudEmpPublicRef = useRef<Record<string, Partial<Employee>>>({});
  const cloudEmpPrivateRef = useRef<Record<string, Partial<Employee>>>({});
  const workspaceReadyRef = useRef<boolean>(false);
  const inFlightEmailSignaturesRef = useRef<Set<string>>(new Set());
  const autoInspectionCheckedDateRef = useRef<string>('');
  const pendingGoogleLoginAuditRef = useRef<boolean>(false);
  const explicitGoogleConnectRef = useRef<boolean>(false);
  const firestoreQuotaExhaustedRef = useRef<boolean>(false);
  // Bearer session token kept strictly in JS memory (never persisted to localStorage/sessionStorage)
  const serverSessionTokenRef = useRef<string | null>(null);
  const serverRevisionRef = useRef<number>(0);
  const serverCloudHydratedRef = useRef<boolean>(false);
  const applyingRemoteSnapshotRef = useRef<boolean>(false);
  const initialServerSyncDoneRef = useRef<boolean>(false);
  const localServerPushTimerRef = useRef<number | null>(null);
  const cloudMirrorTimerRef = useRef<number | null>(null);
  const hasMountedSyncWatcherRef = useRef<boolean>(false);
  const flushingCloudOpsRef = useRef<boolean>(false);
  const hydratingServerFromCloudRef = useRef<boolean>(false);
  const inFlightForceRefreshRef = useRef<Promise<{
    success: boolean;
    updated: boolean;
    message: string;
  }> | null>(null);
  const lastAutoRefreshAtRef = useRef<number>(0);
  const lastAutoRefreshTabRef = useRef<string>('');
  const dailyAreaChecksRef = useRef<DailyAreaCheck[]>(dailyAreaChecks);
  const recentLocalDailyCheckMutationsRef = useRef<
    Map<string, { item: DailyAreaCheck | null; ts: number }>
  >(new Map());
  const inFlightPendingOpsCountRef = useRef<number>(0);
  const deferredSsePullTimerRef = useRef<number | null>(null);

  const LOCAL_DAILY_CHECK_GUARD_MS = 20_000;

  const mergeDayReportsArrays = (
    existingReports?: DailyAreaDayReport[],
    incomingReports?: DailyAreaDayReport[]
  ): DailyAreaDayReport[] | undefined => {
    const a = Array.isArray(existingReports) ? existingReports : [];
    const b = Array.isArray(incomingReports) ? incomingReports : [];
    if (a.length === 0 && b.length === 0) return incomingReports ?? existingReports;
    const byDay = new Map<string, DailyAreaDayReport>();
    for (const r of a) {
      if (r?.ngay) byDay.set(r.ngay, r);
    }
    for (const r of b) {
      if (!r?.ngay) continue;
      const prev = byDay.get(r.ngay);
      if (!prev) {
        byDay.set(r.ngay, r);
      } else {
        const prevTime = prev.thoiGianBaoCao || '';
        const nextTime = r.thoiGianBaoCao || '';
        const prevText = (prev.baoCaoThucTe || '').trim();
        const nextText = (r.baoCaoThucTe || '').trim();
        if (
          nextTime > prevTime ||
          (nextTime === prevTime &&
            (nextText.length >= prevText.length || r.trangThai === 'Đã hoàn thành'))
        ) {
          byDay.set(r.ngay, { ...prev, ...r });
        }
      }
    }
    return Array.from(byDay.values()).sort((x, y) => x.ngay.localeCompare(y.ngay));
  };

  const mergeDailyAreaChecksWithLocalGuards = (incoming: DailyAreaCheck[]): DailyAreaCheck[] => {
    const now = Date.now();
    // Prune expired local mutation guards
    for (const [id, entry] of recentLocalDailyCheckMutationsRef.current.entries()) {
      if (now - entry.ts > LOCAL_DAILY_CHECK_GUARD_MS) {
        recentLocalDailyCheckMutationsRef.current.delete(id);
      }
    }

    const byId = new Map<string, DailyAreaCheck>();
    for (const item of incoming) {
      if (!item || !item.id) continue;
      byId.set(item.id, item);
    }

    for (const [id, entry] of recentLocalDailyCheckMutationsRef.current.entries()) {
      if (entry.item === null) {
        byId.delete(id);
      } else {
        const remote = byId.get(id);
        if (!remote) {
          byId.set(id, entry.item);
        } else {
          byId.set(id, {
            ...remote,
            ...entry.item,
            baoCaoTheoNgay: mergeDayReportsArrays(remote.baoCaoTheoNgay, entry.item.baoCaoTheoNgay),
          });
        }
      }
    }

    return Array.from(byId.values())
      .map(reconcileDailyAreaCheckStatus)
      .sort((a, b) => {
        const endCmp = (b.ngayKetThuc || b.ngayKiemTra || '').localeCompare(
          a.ngayKetThuc || a.ngayKiemTra || ''
        );
        if (endCmp !== 0) return endCmp;
        return (b.ngayKiemTra || '').localeCompare(a.ngayKiemTra || '');
      });
  };

  const buildSyncFetchHeaders = (includeJson = true): Record<string, string> => {
    const headers: Record<string, string> = {
      'X-Requested-With': 'XMLHttpRequest',
    };
    if (includeJson) {
      headers['Content-Type'] = 'application/json';
    }
    if (serverSessionTokenRef.current) {
      headers.Authorization = `Bearer ${serverSessionTokenRef.current}`;
    }
    return headers;
  };

  const LOCAL_RETRY_OPS_KEY = 'cmms_local_pending_ops_v1';
  const flushingLocalRetryOpsRef = useRef(false);

  const saveLocalRetryOp = (entry: {
    colName: string;
    docId: string;
    action: 'upsert' | 'delete';
    sanitizedData?: Record<string, unknown>;
    alreadySyncedToCloud?: boolean;
  }) => {
    try {
      const raw = localStorage.getItem(LOCAL_RETRY_OPS_KEY);
      const parsed: Record<
        string,
        {
          colName: string;
          docId: string;
          action: 'upsert' | 'delete';
          sanitizedData?: Record<string, unknown>;
          alreadySyncedToCloud?: boolean;
          queuedAt: number;
        }
      > = raw ? JSON.parse(raw) : {};
      const key = `${entry.colName}/${entry.docId}`;
      parsed[key] = { ...entry, queuedAt: Date.now() };
      const keys = Object.keys(parsed);
      if (keys.length > 120) {
        keys
          .sort((a, b) => (parsed[a]?.queuedAt || 0) - (parsed[b]?.queuedAt || 0))
          .slice(0, keys.length - 120)
          .forEach((k) => {
            delete parsed[k];
          });
      }
      localStorage.setItem(LOCAL_RETRY_OPS_KEY, JSON.stringify(parsed));
    } catch {
      // ignore localStorage quota errors
    }
  };

  const removeLocalRetryOp = (colName: string, docId: string) => {
    try {
      const raw = localStorage.getItem(LOCAL_RETRY_OPS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const key = `${colName}/${docId}`;
      if (key in parsed) {
        delete parsed[key];
        if (Object.keys(parsed).length === 0) {
          localStorage.removeItem(LOCAL_RETRY_OPS_KEY);
        } else {
          localStorage.setItem(LOCAL_RETRY_OPS_KEY, JSON.stringify(parsed));
        }
      }
    } catch {
      // ignore
    }
  };

  const sendPendingCloudOpRequest = async (
    colName: string,
    docId: string,
    action: 'upsert' | 'delete',
    sanitizedData?: Record<string, unknown>,
    alreadySyncedToCloud = false,
    allowSessionRetry = true
  ): Promise<boolean> => {
    try {
      const resp = await fetch('/api/workspace/pending-cloud-op', {
        method: 'POST',
        credentials: 'include',
        headers: buildSyncFetchHeaders(true),
        body: JSON.stringify({
          colName,
          docId,
          action,
          sanitizedData,
          alreadySyncedToCloud,
        }),
      });
      if (resp.status === 401 && allowSessionRetry) {
        serverSessionTokenRef.current = null;
        const restored = await restoreServerSessionFromCookie();
        const matchingFb = getMatchingFirebaseUser();
        const reAuthed = restored || (matchingFb ? await establishCloudServerSession(matchingFb, true) : false);
        if (reAuthed) {
          return sendPendingCloudOpRequest(
            colName,
            docId,
            action,
            sanitizedData,
            alreadySyncedToCloud,
            false
          );
        }
        return false;
      }
      if (!resp.ok) return false;
      const data = (await resp.json()) as {
        revision?: number;
        snapshotUpdated?: boolean;
        cloudHydrated?: boolean;
        pendingCloudCount?: number;
      };
      removeLocalRetryOp(colName, docId);
      if (typeof data.pendingCloudCount === 'number') {
        setPendingCloudOpsCount(data.pendingCloudCount);
      }
      if (typeof data.cloudHydrated === 'boolean') {
        setServerCloudHydrated(data.cloudHydrated);
      }
      if (typeof data.revision === 'number' && data.revision > serverRevisionRef.current) {
        serverRevisionRef.current = data.revision;
      }
      if (data.snapshotUpdated) {
        setServerSyncStatus('synced');
        setLastServerSyncedAt(new Date().toLocaleTimeString('vi-VN'));
      }
      return true;
    } catch {
      return false;
    }
  };

  const flushLocalRetryOpsToServer = async (): Promise<void> => {
    if (flushingLocalRetryOpsRef.current || !serverSessionTokenRef.current) return;
    let ops: Array<{
      colName: string;
      docId: string;
      action: 'upsert' | 'delete';
      sanitizedData?: Record<string, unknown>;
      alreadySyncedToCloud?: boolean;
    }> = [];
    try {
      const raw = localStorage.getItem(LOCAL_RETRY_OPS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Record<
        string,
        {
          colName: string;
          docId: string;
          action: 'upsert' | 'delete';
          sanitizedData?: Record<string, unknown>;
          alreadySyncedToCloud?: boolean;
          queuedAt?: number;
        }
      >;
      ops = Object.values(parsed).sort((a, b) => (a.queuedAt || 0) - (b.queuedAt || 0));
    } catch {
      return;
    }
    if (ops.length === 0) return;

    flushingLocalRetryOpsRef.current = true;
    try {
      for (const op of ops) {
        const ok = await sendPendingCloudOpRequest(
          op.colName,
          op.docId,
          op.action,
          op.sanitizedData,
          Boolean(op.alreadySyncedToCloud),
          false
        );
        if (!ok) break;
      }
    } finally {
      flushingLocalRetryOpsRef.current = false;
    }
  };

  const queuePendingCloudOp = (
    colName: string,
    docId: string,
    action: 'upsert' | 'delete',
    sanitizedData?: Record<string, unknown>,
    alreadySyncedToCloud = false
  ) => {
    if (!isAuthenticatedRef.current && !serverSessionTokenRef.current && !hasServerSyncSession) return;
    // Always stage locally first so a Render restart / transient 401 never drops an assignment or email log
    saveLocalRetryOp({ colName, docId, action, sanitizedData, alreadySyncedToCloud });
    inFlightPendingOpsCountRef.current += 1;
    void sendPendingCloudOpRequest(colName, docId, action, sanitizedData, alreadySyncedToCloud, true).finally(
      () => {
        inFlightPendingOpsCountRef.current = Math.max(0, inFlightPendingOpsCountRef.current - 1);
      }
    );
  };

  const applyCurrentUser = (nextUser: Employee, persistSession = false) => {
    currentUserRef.current = nextUser;
    setCurrentUserState(nextUser);
    try {
      const { password: _removed, ...safeTabUser } = nextUser;
      if (persistSession) {
        sessionStorage.setItem('cmms_authenticated', 'true');
        sessionStorage.setItem('cmms_auth_user', nextUser.maNhanVien);
        sessionStorage.setItem('cmms_session_user', JSON.stringify(safeTabUser));
      } else if (sessionStorage.getItem('cmms_authenticated') === 'true') {
        sessionStorage.setItem('cmms_session_user', JSON.stringify(safeTabUser));
      }
    } catch {
      // ignore sessionStorage write errors
    }
  };

  useEffect(() => {
    employeesRef.current = employees;
  }, [employees]);

  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  useEffect(() => {
    serverCloudHydratedRef.current = serverCloudHydrated;
  }, [serverCloudHydrated]);

  useEffect(() => {
    dailyAreaChecksRef.current = dailyAreaChecks;
  }, [dailyAreaChecks]);

  const latestSnapshotRef = useRef<WorkspaceSnapshotData>({
    equipment,
    maintenancePlans,
    maintenanceHistory,
    tickets,
    spareParts,
    stockTransactions,
    power10Days,
    waterMonthly,
    meterReadings,
    costRecords,
    employees,
    documents,
    projects,
    safetyInspections,
    tools,
    toolLogs,
    dailyAreaChecks,
    morningCheckTemplates,
    monthlyBoardReports,
    utilityConnectivity,
    compressorRuntime,
    purchaseRequests,
    emailLogs,
    auditLogs,
    emailConfig,
    tariffConfig,
  });

  useEffect(() => {
    latestSnapshotRef.current = {
      equipment,
      maintenancePlans,
      maintenanceHistory,
      tickets,
      spareParts,
      stockTransactions,
      power10Days,
      waterMonthly,
      meterReadings,
      costRecords,
      employees,
      documents,
      projects,
      safetyInspections,
      tools,
      toolLogs,
      dailyAreaChecks,
      morningCheckTemplates,
      monthlyBoardReports,
      utilityConnectivity,
      compressorRuntime,
      purchaseRequests,
      emailLogs,
      auditLogs,
      emailConfig,
      tariffConfig,
    };
  }, [
    equipment,
    maintenancePlans,
    maintenanceHistory,
    tickets,
    spareParts,
    stockTransactions,
    power10Days,
    waterMonthly,
    meterReadings,
    costRecords,
    employees,
    documents,
    projects,
    safetyInspections,
    tools,
    toolLogs,
    dailyAreaChecks,
    morningCheckTemplates,
    monthlyBoardReports,
    utilityConnectivity,
    compressorRuntime,
    purchaseRequests,
    emailLogs,
    auditLogs,
    emailConfig,
    tariffConfig,
  ]);

  const syncDoc = (
    colName: string,
    rawId: string,
    sanitizedData: Record<string, unknown>,
    employeesOverride?: Employee[]
  ) => {
    const user = cloudUserRef.current;
    if (!user || firestoreQuotaExhaustedRef.current) {
      // Internal user or Firestore quota reached -> merge directly into server snapshot + queue Cloud bridge op
      queuePendingCloudOp(colName, rawId, 'upsert', sanitizedData, false);
      return;
    }
    const isBootAdmin = user.email.trim().toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;
    // Cloud user -> write directly to Firestore AND broadcast doc op to shared server immediately
    queuePendingCloudOp(colName, rawId, 'upsert', sanitizedData, true);
    const allowed = buildAllowedEmails(employeesOverride || employeesRef.current, user.email);
    void upsertCloudDoc(
      colName,
      rawId,
      sanitizedData,
      user.uid,
      allowed,
      knownCloudIdsRef.current
    )
      .then(() => {
        setLastSyncedAt(new Date().toLocaleTimeString('vi-VN'));
        setCloudSyncError(null);
        setCloudSyncStatus('synced');
      })
      .catch((err) => {
        if (isQuotaExceededError(err)) {
          firestoreQuotaExhaustedRef.current = true;
          queuePendingCloudOp(colName, rawId, 'upsert', sanitizedData, false);
          cloudUserRef.current = null;
          setCloudUser(null);
          setCloudSyncError(formatFirestoreSyncError(err));
          setCloudSyncStatus(serverSessionTokenRef.current ? 'offline' : 'error');
          return;
        }
        if (!isBootAdmin && isPermissionDeniedError(err)) {
          // For collections not directly writable by non-admin Google accounts,
          // queue via server bridge so live SSE syncs immediately and Admin flushes to Cloud seamlessly.
          queuePendingCloudOp(colName, rawId, 'upsert', sanitizedData, false);
          setCloudSyncError(null);
          return;
        }
        // Any Firestore write failure (even transient network/auth error for Admin) MUST queue into
        // server pendingCloudOps so the record is never lost on refresh or overwritten by Cloud pull.
        queuePendingCloudOp(colName, rawId, 'upsert', sanitizedData, false);
        const msg = formatFirestoreSyncError(err);
        setCloudSyncError(msg);
        setCloudSyncStatus('error');
      });
  };

  // --- Real-Time Online Users Presence Engine (Express Server + Cloud + Local Tabs) ---
  const PRESENCE_STALE_MS = 75_000;
  const CLOUD_PRESENCE_THROTTLE_MS = 45_000;
  const [activeViewId, setActiveViewId] = useState<string>('dashboard');
  const [onlineUsers, setOnlineUsers] = useState<OnlineUserPresence[]>([]);

  const presenceSessionIdRef = useRef<string>('');
  if (!presenceSessionIdRef.current) {
    try {
      const existingSid = sessionStorage.getItem('cmms_presence_session_id');
      if (existingSid) {
        presenceSessionIdRef.current = existingSid;
      } else {
        const freshSid = `ses_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
        sessionStorage.setItem('cmms_presence_session_id', freshSid);
        presenceSessionIdRef.current = freshSid;
      }
    } catch {
      presenceSessionIdRef.current = `ses_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
    }
  }

  const serverPresenceRef = useRef<OnlineUserPresence[]>([]);
  const cloudPresenceRef = useRef<Map<string, OnlineUserPresence>>(new Map());
  const localPresenceRef = useRef<Map<string, OnlineUserPresence>>(new Map());
  const lastCloudPresencePushRef = useRef<{ ts: number; tab: string; userCode: string }>({
    ts: 0,
    tab: '',
    userCode: '',
  });
  const activeViewIdRef = useRef<string>(activeViewId);
  const isAuthenticatedRef = useRef<boolean>(isAuthenticated);

  useEffect(() => {
    activeViewIdRef.current = activeViewId;
  }, [activeViewId]);

  useEffect(() => {
    isAuthenticatedRef.current = isAuthenticated;
  }, [isAuthenticated]);

  const getTabLabelById = (tabId: string): string => {
    const found = APP_VIEW_OPTIONS.find((v) => v.id === tabId);
    return found ? found.label : 'Tổng quan';
  };

  const detectDeviceType = (): 'Desktop' | 'Mobile' => {
    if (typeof window === 'undefined') return 'Desktop';
    const ua = navigator.userAgent || '';
    if (/Android|iPhone|iPad|iPod|Mobile|IEMobile|Opera Mini/i.test(ua) || window.innerWidth < 768) {
      return 'Mobile';
    }
    return 'Desktop';
  };

  const recomputeMergedOnlineUsers = () => {
    const now = Date.now();
    const merged = new Map<string, OnlineUserPresence>();

    const ingest = (entry: OnlineUserPresence) => {
      if (!entry?.maNhanVien) return;
      if (now - entry.lastActiveAt > PRESENCE_STALE_MS) return;
      const key = entry.maNhanVien.trim().toUpperCase();
      const prev = merged.get(key);
      if (!prev) {
        merged.set(key, { ...entry });
      } else {
        const freshest = entry.lastActiveAt >= prev.lastActiveAt ? entry : prev;
        merged.set(key, {
          ...freshest,
          sessionCount: Math.max(prev.sessionCount || 1, entry.sessionCount || 1),
        });
      }
    };

    // Prune stale cloud & local entries
    for (const [k, v] of cloudPresenceRef.current.entries()) {
      if (now - v.lastActiveAt > PRESENCE_STALE_MS) {
        cloudPresenceRef.current.delete(k);
      } else {
        ingest(v);
      }
    }
    for (const [k, v] of localPresenceRef.current.entries()) {
      if (now - v.lastActiveAt > PRESENCE_STALE_MS) {
        localPresenceRef.current.delete(k);
      } else {
        ingest(v);
      }
    }
    for (const s of serverPresenceRef.current) {
      ingest(s);
    }

    // Ensure the currently authenticated user is always represented immediately
    if (isAuthenticatedRef.current && currentUserRef.current?.maNhanVien) {
      const me = currentUserRef.current;
      const myKey = me.maNhanVien.trim().toUpperCase();
      const tabId = activeViewIdRef.current || 'dashboard';
      const existing = merged.get(myKey);
      merged.set(myKey, {
        maNhanVien: me.maNhanVien,
        tenNhanVien: me.tenNhanVien,
        chucVu: me.chucVu,
        phongBan: me.phongBan,
        currentTab: tabId,
        currentTabLabel: getTabLabelById(tabId),
        deviceType: detectDeviceType(),
        lastActiveAt: Math.max(now, existing?.lastActiveAt || 0),
        sessionCount: Math.max(1, existing?.sessionCount || 1),
        source: existing?.source || 'local',
      });
    }

    const sorted = Array.from(merged.values()).sort((a, b) => b.lastActiveAt - a.lastActiveAt);
    setOnlineUsers(sorted);
  };

  const leavePresenceSession = (useBeacon = false) => {
    const sid = presenceSessionIdRef.current;
    if (!sid) return;
    const payloadStr = JSON.stringify({ sessionId: sid });
    if (useBeacon && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      try {
        navigator.sendBeacon('/api/presence/leave', new Blob([payloadStr], { type: 'text/plain' }));
        return;
      } catch {
        // fallback below
      }
    }
    void fetch('/api/presence/leave', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payloadStr,
      keepalive: true,
    }).catch(() => {
      // ignore network error on leave
    });
  };

  const pushPresenceHeartbeat = async (forceCloud = false) => {
    if (!isAuthenticatedRef.current || !currentUserRef.current?.maNhanVien) return;
    const me = currentUserRef.current;
    const tabId = activeViewIdRef.current || 'dashboard';
    const tabLabel = getTabLabelById(tabId);
    const deviceType = detectDeviceType();
    const now = Date.now();

    const selfEntry: OnlineUserPresence = {
      maNhanVien: me.maNhanVien,
      tenNhanVien: me.tenNhanVien,
      chucVu: me.chucVu,
      phongBan: me.phongBan,
      currentTab: tabId,
      currentTabLabel: tabLabel,
      deviceType,
      lastActiveAt: now,
      sessionCount: 1,
      source: 'local',
    };
    localPresenceRef.current.set(me.maNhanVien.trim().toUpperCase(), selfEntry);
    recomputeMergedOnlineUsers();

    // Broadcast to other local tabs
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel('cmms_presence_channel');
        ch.postMessage({ type: 'heartbeat', entry: selfEntry });
        ch.close();
      }
    } catch {
      // ignore BroadcastChannel unsupported
    }

    // Push to Express server presence hub
    try {
      const resp = await fetch('/api/presence/heartbeat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: presenceSessionIdRef.current,
          maNhanVien: me.maNhanVien,
          tenNhanVien: me.tenNhanVien,
          chucVu: me.chucVu,
          phongBan: me.phongBan || '',
          currentTab: tabId,
          currentTabLabel: tabLabel,
          deviceType,
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as {
          ok?: boolean;
          onlineUsers?: OnlineUserPresence[];
          cloudHydrated?: boolean;
          workspaceRevision?: number;
          pendingCloudCount?: number;
        };
        if (Array.isArray(data.onlineUsers)) {
          serverPresenceRef.current = data.onlineUsers;
          recomputeMergedOnlineUsers();
        }
        if (typeof data.pendingCloudCount === 'number') {
          setPendingCloudOpsCount(data.pendingCloudCount);
        }
        if (typeof data.cloudHydrated === 'boolean') {
          setServerCloudHydrated(data.cloudHydrated);
          if (data.cloudHydrated === false && getMatchingFirebaseUser()) {
            void hydrateServerFromCloudIfNeeded();
          }
        }
        if (
          typeof data.pendingCloudCount === 'number' &&
          data.pendingCloudCount > 0 &&
          getMatchingFirebaseUser()
        ) {
          void flushPendingCloudOpsToFirestore();
        }
        if (
          typeof data.workspaceRevision === 'number' &&
          data.workspaceRevision > serverRevisionRef.current &&
          serverSessionTokenRef.current
        ) {
          void pullLatestFromServerInternal(false);
        }
      }
    } catch {
      // ignore transient network errors
    }
    // Note: Real-time presence is already handled by Express /api/presence/heartbeat + BroadcastChannel;
    // avoid writing periodic presence heartbeats to Firestore to protect free-tier daily write/read quota.
  };

  const refreshOnlineUsers = async () => {
    try {
      const resp = await fetch('/api/presence/online');
      if (resp.ok) {
        const data = (await resp.json()) as {
          ok?: boolean;
          onlineUsers?: OnlineUserPresence[];
        };
        if (Array.isArray(data.onlineUsers)) {
          serverPresenceRef.current = data.onlineUsers;
        }
      }
    } catch {
      // ignore
    }
    await pushPresenceHeartbeat(false);
    recomputeMergedOnlineUsers();
  };

  // Heartbeat interval & lifecycle hooks
  useEffect(() => {
    if (!isAuthenticated || !currentUser?.maNhanVien) {
      setOnlineUsers([]);
      return;
    }

    void pushPresenceHeartbeat(false);

    const intervalId = window.setInterval(() => {
      void pushPresenceHeartbeat(false);
    }, 15_000);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void pushPresenceHeartbeat(false);
      }
    };

    const handlePageHide = () => {
      leavePresenceSession(true);
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('pagehide', handlePageHide);

    let channel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel('cmms_presence_channel');
        channel.onmessage = (ev: MessageEvent) => {
          const msg = ev.data as { type?: string; entry?: OnlineUserPresence };
          if (msg?.type === 'heartbeat' && msg.entry?.maNhanVien) {
            localPresenceRef.current.set(
              msg.entry.maNhanVien.trim().toUpperCase(),
              msg.entry
            );
            recomputeMergedOnlineUsers();
          }
        };
      }
    } catch {
      channel = null;
    }

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('pagehide', handlePageHide);
      if (channel) {
        try {
          channel.close();
        } catch {
          // ignore
        }
      }
    };
  }, [isAuthenticated, currentUser.maNhanVien, activeViewId]);


  const removeDocCloud = (colName: string, rawId: string) => {
    if (!cloudUserRef.current || firestoreQuotaExhaustedRef.current) {
      queuePendingCloudOp(colName, rawId, 'delete', undefined, false);
      return;
    }
    const isBootAdmin =
      cloudUserRef.current.email.trim().toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;
    queuePendingCloudOp(colName, rawId, 'delete', undefined, true);
    void deleteCloudDoc(colName, rawId, knownCloudIdsRef.current)
      .then(() => {
        setLastSyncedAt(new Date().toLocaleTimeString('vi-VN'));
        setCloudSyncError(null);
        setCloudSyncStatus('synced');
      })
      .catch((err) => {
        if (isQuotaExceededError(err)) {
          firestoreQuotaExhaustedRef.current = true;
          queuePendingCloudOp(colName, rawId, 'delete', undefined, false);
          cloudUserRef.current = null;
          setCloudUser(null);
          setCloudSyncError(formatFirestoreSyncError(err));
          setCloudSyncStatus(serverSessionTokenRef.current ? 'offline' : 'error');
          return;
        }
        if (!isBootAdmin && isPermissionDeniedError(err)) {
          queuePendingCloudOp(colName, rawId, 'delete', undefined, false);
          setCloudSyncError(null);
          return;
        }
        queuePendingCloudOp(colName, rawId, 'delete', undefined, false);
        const msg = formatFirestoreSyncError(err);
        setCloudSyncError(msg);
        setCloudSyncStatus('error');
      });
  };

  const markApplyingRemoteSnapshot = () => {
    applyingRemoteSnapshotRef.current = true;
    window.setTimeout(() => {
      applyingRemoteSnapshotRef.current = false;
    }, 600);
  };

  const mergeAndApplyEmployees = (): Employee[] => {
    const pubEntries = Object.values(cloudEmpPublicRef.current);
    if (pubEntries.length === 0) return employeesRef.current;

    const prevById = new Map(employeesRef.current.map((e) => [e.maNhanVien, e]));
    const initById = new Map(INITIAL_EMPLOYEES.map((e) => [e.maNhanVien, e]));

    const merged = pubEntries.map((pub) => {
      const id = pub.maNhanVien || '';
      const fallback = prevById.get(id) || initById.get(id);
      const priv = cloudEmpPrivateRef.current[id];
      return {
        ...(fallback || {
          maNhanVien: id,
          tenNhanVien: pub.tenNhanVien || id,
          date: '',
          chucVu: pub.chucVu || 'Kỹ thuật viên',
          ngayVao: '',
          soDienThoai: '',
          email: '',
          username: pub.username || id,
        }),
        ...pub,
        ...(priv || {}),
        email: priv?.email !== undefined ? priv.email : fallback?.email || '',
        soDienThoai: priv?.soDienThoai !== undefined ? priv.soDienThoai : fallback?.soDienThoai || '',
        password: fallback?.password,
      } as Employee;
    });

    const sorted = merged.sort((a, b) => a.maNhanVien.localeCompare(b.maNhanVien));
    employeesRef.current = sorted;
    markApplyingRemoteSnapshot();
    setEmployees(sorted);

    const activeCode = currentUserRef.current?.maNhanVien;
    if (activeCode) {
      const refreshedCurrent = sorted.find((e) => e.maNhanVien === activeCode);
      if (refreshedCurrent) {
        applyCurrentUser(refreshedCurrent, false);
      }
    }

    if (pendingCloudFbUserRef.current && !isAuthenticatedRef.current) {
      const matched = matchOrApplyCloudUser(pendingCloudFbUserRef.current, true);
      if (matched) {
        pendingCloudFbUserRef.current = null;
      }
    }

    return sorted;
  };

  const VERIFIED_SYNCED_DATA_KEY = 'cmms_has_verified_synced_data';

  const markHasVerifiedSyncedData = () => {
    try {
      localStorage.setItem(VERIFIED_SYNCED_DATA_KEY, 'true');
    } catch {
      // ignore storage errors
    }
  };

  const hasVerifiedRealLocalData = (snap: WorkspaceSnapshotData): boolean => {
    try {
      if (localStorage.getItem(VERIFIED_SYNCED_DATA_KEY) === 'true') {
        return true;
      }
      // Also recognize pre-existing browsers that already hold real updated maintenance/ticket/equipment data in localStorage
      const hasPersistedEquip =
        localStorage.getItem('cmms_equipment') !== null ||
        localStorage.getItem('cmms_dailyAreaChecks') !== null;
      if (!hasPersistedEquip) return false;
    } catch {
      return false;
    }

    if (snap.maintenanceHistory.length > INITIAL_MAINTENANCE_HISTORY.length) return true;
    if (snap.tickets.length > INITIAL_TICKETS.length) return true;
    if (snap.projects.length > INITIAL_PROJECTS.length) return true;
    if (snap.dailyAreaChecks.length > INITIAL_DAILY_AREA_CHECKS.length) return true;
    if (snap.equipment.length !== INITIAL_EQUIPMENT.length) return true;

    const initEqDueByCode = new Map(
      INITIAL_EQUIPMENT.map((e) => [e.maThietBi, e.hanBaoTriTiepTheo || ''])
    );
    for (const eq of snap.equipment) {
      const seedDue = initEqDueByCode.get(eq.maThietBi);
      if (seedDue === undefined) return true;
      if ((eq.hanBaoTriTiepTheo || '') !== seedDue) return true;
    }
    return false;
  };

  const applyWorkspaceSnapshotToState = (rawSnap: Partial<WorkspaceSnapshotData>) => {
    markApplyingRemoteSnapshot();
    const todayIso = getTodayISODate();

    const nextHistory = Array.isArray(rawSnap.maintenanceHistory)
      ? [...rawSnap.maintenanceHistory].sort((a, b) =>
          (b.ngayThucHien || '').localeCompare(a.ngayThucHien || '')
        )
      : latestSnapshotRef.current.maintenanceHistory;

    const nextPlans = Array.isArray(rawSnap.maintenancePlans)
      ? syncPlansWithHistory(rawSnap.maintenancePlans, nextHistory)
          .map((p) => ({
            ...p,
            trangThai: getMaintenanceStatus(p.ngayBaoTriTiepTheo, todayIso),
          }))
          .sort((a, b) => (a.ngayBaoTriTiepTheo || '').localeCompare(b.ngayBaoTriTiepTheo || ''))
      : latestSnapshotRef.current.maintenancePlans;

    if (Array.isArray(rawSnap.equipment) && rawSnap.equipment.length > 0) {
      const syncedEquipment = syncEquipmentDatesWithPlansAndHistory(
        rawSnap.equipment,
        nextPlans,
        nextHistory
      );
      setEquipment([...syncedEquipment].sort((a, b) => a.maThietBi.localeCompare(b.maThietBi)));
    }
    if (Array.isArray(rawSnap.maintenancePlans)) {
      setMaintenancePlans(nextPlans);
    }
    if (Array.isArray(rawSnap.maintenanceHistory)) {
      setMaintenanceHistory(nextHistory);
    }
    if (Array.isArray(rawSnap.tickets)) {
      setTickets(
        [...rawSnap.tickets].sort((a, b) => (b.ngayTao || '').localeCompare(a.ngayTao || ''))
      );
    }
    if (Array.isArray(rawSnap.spareParts)) {
      setSpareParts([...rawSnap.spareParts].sort((a, b) => a.maVatTu.localeCompare(b.maVatTu)));
    }
    if (Array.isArray(rawSnap.stockTransactions)) {
      setStockTransactions(
        [...rawSnap.stockTransactions].sort((a, b) => (b.ngay || '').localeCompare(a.ngay || ''))
      );
    }
    if (Array.isArray(rawSnap.power10Days)) {
      setPower10Days(
        [...rawSnap.power10Days].sort((a, b) =>
          (b.tuNgay || '').localeCompare(a.tuNgay || '')
        )
      );
    }
    if (Array.isArray(rawSnap.waterMonthly)) {
      setWaterMonthly(
        [...rawSnap.waterMonthly].sort((a, b) => (b.month || '').localeCompare(a.month || ''))
      );
    }
    if (Array.isArray(rawSnap.meterReadings)) {
      setMeterReadings(
        [...rawSnap.meterReadings].sort((a, b) =>
          (b.timestamp || b.ngayChot || '').localeCompare(a.timestamp || a.ngayChot || '')
        )
      );
    }
    if (Array.isArray(rawSnap.costRecords)) {
      setCostRecords(
        [...rawSnap.costRecords].sort((a, b) =>
          (b.ngayGhiNhan || '').localeCompare(a.ngayGhiNhan || '')
        )
      );
    }
    if (Array.isArray(rawSnap.employees) && rawSnap.employees.length > 0) {
      const prevByCode = new Map(
        employeesRef.current.map((e) => [e.maNhanVien.trim().toUpperCase(), e])
      );
      const initByCode = new Map(
        INITIAL_EMPLOYEES.map((e) => [e.maNhanVien.trim().toUpperCase(), e])
      );
      const hydrated = rawSnap.employees
        .map((emp) => {
          const codeKey = (emp.maNhanVien || '').trim().toUpperCase();
          const fallback = prevByCode.get(codeKey) || initByCode.get(codeKey);
          return {
            ...(fallback || {}),
            ...emp,
            password: fallback?.password,
          } as Employee;
        })
        .sort((a, b) => a.maNhanVien.localeCompare(b.maNhanVien));
      employeesRef.current = hydrated;
      setEmployees(hydrated);
      const activeCode = currentUserRef.current?.maNhanVien?.trim().toUpperCase();
      if (activeCode) {
        const refreshed = hydrated.find((e) => e.maNhanVien.trim().toUpperCase() === activeCode);
        if (refreshed) {
          applyCurrentUser(refreshed, false);
        }
      }
    }
    if (Array.isArray(rawSnap.documents)) {
      setDocuments(
        [...rawSnap.documents].sort((a, b) =>
          (b.ngayCapNhat || '').localeCompare(a.ngayCapNhat || '')
        )
      );
    }
    if (Array.isArray(rawSnap.projects)) {
      setProjects(
        [...rawSnap.projects].sort((a, b) =>
          (b.ngayBatDau || '').localeCompare(a.ngayBatDau || '')
        )
      );
    }
    if (Array.isArray(rawSnap.safetyInspections)) {
      setSafetyInspections(
        [...rawSnap.safetyInspections].map((item) => ({
          ...item,
          trangThai: getInspectionStatus(
            item.ngayHetHan,
            item.nhacTruocNgay,
            item.trangThai === 'Đang kiểm định'
          ),
        }))
      );
    }
    if (Array.isArray(rawSnap.tools)) {
      setTools([...rawSnap.tools].sort((a, b) => a.maDungCu.localeCompare(b.maDungCu)));
    }
    if (Array.isArray(rawSnap.toolLogs)) {
      setToolLogs(
        [...rawSnap.toolLogs].sort((a, b) =>
          (b.ngayGiaoDich || '').localeCompare(a.ngayGiaoDich || '')
        )
      );
    }
    if (Array.isArray(rawSnap.dailyAreaChecks)) {
      const mergedChecks = mergeDailyAreaChecksWithLocalGuards(rawSnap.dailyAreaChecks);
      dailyAreaChecksRef.current = mergedChecks;
      setDailyAreaChecks(mergedChecks);
    }
    if (Array.isArray(rawSnap.purchaseRequests)) {
      setPurchaseRequests(
        [...rawSnap.purchaseRequests].sort((a, b) =>
          (b.ngayYeuCau || '').localeCompare(a.ngayYeuCau || '')
        )
      );
    }
    if (Array.isArray(rawSnap.emailLogs)) {
      setEmailLogs(
        deduplicateById(
          [...rawSnap.emailLogs].sort((a, b) =>
            (b.timestamp || '').localeCompare(a.timestamp || '')
          ),
          'EML'
        )
      );
    }
    if (Array.isArray(rawSnap.auditLogs)) {
      setAuditLogs(
        deduplicateById(
          [...rawSnap.auditLogs].sort((a, b) =>
            (b.thoiGian || '').localeCompare(a.thoiGian || '')
          ),
          'LOG'
        )
      );
    }
    if (rawSnap.emailConfig && typeof rawSnap.emailConfig === 'object') {
      setEmailConfig((prev) => ({
        ...INITIAL_EMAIL_CONFIG,
        ...prev,
        ...rawSnap.emailConfig,
      }));
    }
    if (rawSnap.tariffConfig && typeof rawSnap.tariffConfig === 'object') {
      setTariffConfig((prev) => ({
        ...DEFAULT_ENERGY_TARIFF_CONFIG,
        ...prev,
        ...rawSnap.tariffConfig,
      }));
    }
    if (rawSnap.morningCheckTemplates && typeof rawSnap.morningCheckTemplates === 'object') {
      setMorningCheckTemplates((prev) => ({
        ...DEFAULT_MORNING_CHECK_TEMPLATES,
        ...prev,
        ...rawSnap.morningCheckTemplates,
      }));
    }
    if (rawSnap.monthlyBoardReports && typeof rawSnap.monthlyBoardReports === 'object') {
      const incomingStore = rawSnap.monthlyBoardReports;
      setMonthlyBoardReports((prev) => ({
        defaultBoardRecipients:
          typeof incomingStore.defaultBoardRecipients === 'string'
            ? incomingStore.defaultBoardRecipients
            : prev.defaultBoardRecipients,
        defaultCcRecipients:
          typeof incomingStore.defaultCcRecipients === 'string'
            ? incomingStore.defaultCcRecipients
            : prev.defaultCcRecipients,
        defaultReportConfig:
          incomingStore.defaultReportConfig && typeof incomingStore.defaultReportConfig === 'object'
            ? incomingStore.defaultReportConfig
            : prev.defaultReportConfig,
        reportsByMonth:
          incomingStore.reportsByMonth && typeof incomingStore.reportsByMonth === 'object'
            ? incomingStore.reportsByMonth
            : prev.reportsByMonth,
      }));
    }
    if (Array.isArray(rawSnap.utilityConnectivity) && rawSnap.utilityConnectivity.length > 0) {
      setUtilityConnectivity(rawSnap.utilityConnectivity);
    }
    if (
      rawSnap.compressorRuntime &&
      typeof rawSnap.compressorRuntime === 'object' &&
      Array.isArray(rawSnap.compressorRuntime.monthlyLogs) &&
      rawSnap.compressorRuntime.monthlyLogs.length > 0
    ) {
      setCompressorRuntime((prev) => ({
        ...prev,
        ...rawSnap.compressorRuntime,
        unitSpecs:
          Array.isArray(rawSnap.compressorRuntime?.unitSpecs) &&
          rawSnap.compressorRuntime.unitSpecs.length > 0
            ? rawSnap.compressorRuntime.unitSpecs
            : prev.unitSpecs,
      }));
    }
  };

  const applyPendingOpsToState = (
    ops: Array<{
      opId: string;
      colName: string;
      docId: string;
      action: 'upsert' | 'delete';
      sanitizedData?: Record<string, unknown>;
    }>
  ) => {
    if (!Array.isArray(ops) || ops.length === 0) return;
    markApplyingRemoteSnapshot();

    const upsertByKey = <T extends Record<string, unknown>>(
      list: T[],
      keyField: keyof T,
      docId: string,
      data: Record<string, unknown>,
      caseInsensitive = false
    ): T[] => {
      const targetKey = caseInsensitive ? docId.trim().toUpperCase() : docId;
      const idx = list.findIndex((item) => {
        const val = String(item[keyField] ?? '');
        return caseInsensitive ? val.trim().toUpperCase() === targetKey : val === targetKey;
      });
      if (idx >= 0) {
        const next = [...list];
        next[idx] = { ...next[idx], ...(data as Partial<T>) };
        return next;
      }
      return [{ ...(data as T), [keyField]: (data[keyField as string] as string) || docId }, ...list];
    };

    const deleteByKey = <T extends Record<string, unknown>>(
      list: T[],
      keyField: keyof T,
      docId: string,
      caseInsensitive = false
    ): T[] => {
      const targetKey = caseInsensitive ? docId.trim().toUpperCase() : docId;
      return list.filter((item) => {
        const val = String(item[keyField] ?? '');
        return caseInsensitive ? val.trim().toUpperCase() !== targetKey : val !== targetKey;
      });
    };

    for (const op of ops) {
      const data = op.sanitizedData || {};
      const isDel = op.action === 'delete';
      switch (op.colName) {
        case 'equipment':
          setEquipment((prev) =>
            isDel
              ? deleteByKey(prev as unknown as Record<string, unknown>[], 'maThietBi', op.docId) as unknown as Equipment[]
              : upsertByKey(prev as unknown as Record<string, unknown>[], 'maThietBi', op.docId, data) as unknown as Equipment[]
          );
          break;
        case 'maintenance_plans':
          setMaintenancePlans((prev) =>
            isDel
              ? deleteByKey(prev as unknown as Record<string, unknown>[], 'id', op.docId) as unknown as MaintenancePlan[]
              : upsertByKey(prev as unknown as Record<string, unknown>[], 'id', op.docId, data) as unknown as MaintenancePlan[]
          );
          break;
        case 'maintenance_history':
          setMaintenanceHistory((prev) =>
            isDel
              ? deleteByKey(prev as unknown as Record<string, unknown>[], 'id', op.docId) as unknown as MaintenanceHistory[]
              : upsertByKey(prev as unknown as Record<string, unknown>[], 'id', op.docId, data) as unknown as MaintenanceHistory[]
          );
          break;
        case 'tickets':
          setTickets((prev) =>
            isDel
              ? deleteByKey(prev as unknown as Record<string, unknown>[], 'maTicket', op.docId) as unknown as Ticket[]
              : upsertByKey(prev as unknown as Record<string, unknown>[], 'maTicket', op.docId, data) as unknown as Ticket[]
          );
          break;
        case 'spare_parts':
          setSpareParts((prev) =>
            isDel
              ? deleteByKey(prev as unknown as Record<string, unknown>[], 'maVatTu', op.docId) as unknown as SparePart[]
              : upsertByKey(prev as unknown as Record<string, unknown>[], 'maVatTu', op.docId, data) as unknown as SparePart[]
          );
          break;
        case 'stock_transactions':
          setStockTransactions((prev) =>
            isDel
              ? deleteByKey(prev as unknown as Record<string, unknown>[], 'transId', op.docId) as unknown as StockTransaction[]
              : upsertByKey(prev as unknown as Record<string, unknown>[], 'transId', op.docId, data) as unknown as StockTransaction[]
          );
          break;
        case 'power_10days':
          setPower10Days((prev) =>
            isDel
              ? deleteByKey(prev as unknown as Record<string, unknown>[], 'id', op.docId) as unknown as Power10Days[]
              : upsertByKey(prev as unknown as Record<string, unknown>[], 'id', op.docId, data) as unknown as Power10Days[]
          );
          break;
        case 'water_monthly':
          setWaterMonthly((prev) =>
            isDel
              ? deleteByKey(prev as unknown as Record<string, unknown>[], 'month', op.docId) as unknown as WaterMonthly[]
              : upsertByKey(prev as unknown as Record<string, unknown>[], 'month', op.docId, data) as unknown as WaterMonthly[]
          );
          break;
        case 'meter_readings':
          setMeterReadings((prev) =>
            isDel
              ? deleteByKey(prev as unknown as Record<string, unknown>[], 'id', op.docId) as unknown as MeterReading[]
              : upsertByKey(prev as unknown as Record<string, unknown>[], 'id', op.docId, data) as unknown as MeterReading[]
          );
          break;
        case 'cost_records':
          setCostRecords((prev) =>
            isDel
              ? deleteByKey(prev as unknown as Record<string, unknown>[], 'id', op.docId) as unknown as CostRecord[]
              : upsertByKey(prev as unknown as Record<string, unknown>[], 'id', op.docId, data) as unknown as CostRecord[]
          );
          break;
        case 'employees_public':
        case 'employees_private':
          setEmployees((prev) => {
            const next = isDel
              ? (deleteByKey(prev as unknown as Record<string, unknown>[], 'maNhanVien', op.docId, true) as unknown as Employee[])
              : (upsertByKey(prev as unknown as Record<string, unknown>[], 'maNhanVien', op.docId, data, true) as unknown as Employee[]);
            employeesRef.current = next;
            const activeCode = currentUserRef.current?.maNhanVien?.trim().toUpperCase();
            if (activeCode && activeCode === op.docId.trim().toUpperCase()) {
              const refreshed = next.find((e) => e.maNhanVien.trim().toUpperCase() === activeCode);
              if (refreshed) applyCurrentUser(refreshed, false);
            }
            return next;
          });
          break;
        case 'documents':
          setDocuments((prev) =>
            isDel
              ? deleteByKey(prev as unknown as Record<string, unknown>[], 'id', op.docId) as unknown as FacilityDocument[]
              : upsertByKey(prev as unknown as Record<string, unknown>[], 'id', op.docId, data) as unknown as FacilityDocument[]
          );
          break;
        case 'projects':
          setProjects((prev) =>
            isDel
              ? deleteByKey(prev as unknown as Record<string, unknown>[], 'id', op.docId) as unknown as FacilityProject[]
              : upsertByKey(prev as unknown as Record<string, unknown>[], 'id', op.docId, data) as unknown as FacilityProject[]
          );
          break;
        case 'safety_inspections':
          setSafetyInspections((prev) =>
            isDel
              ? deleteByKey(prev as unknown as Record<string, unknown>[], 'id', op.docId) as unknown as SafetyInspectionItem[]
              : upsertByKey(prev as unknown as Record<string, unknown>[], 'id', op.docId, data) as unknown as SafetyInspectionItem[]
          );
          break;
        case 'tools':
          setTools((prev) =>
            isDel
              ? deleteByKey(prev as unknown as Record<string, unknown>[], 'id', op.docId) as unknown as ToolItem[]
              : upsertByKey(prev as unknown as Record<string, unknown>[], 'id', op.docId, data) as unknown as ToolItem[]
          );
          break;
        case 'tool_logs':
          setToolLogs((prev) =>
            isDel
              ? deleteByKey(prev as unknown as Record<string, unknown>[], 'id', op.docId) as unknown as ToolBorrowLog[]
              : upsertByKey(prev as unknown as Record<string, unknown>[], 'id', op.docId, data) as unknown as ToolBorrowLog[]
          );
          break;
        case 'daily_area_checks':
          setDailyAreaChecks((prev) =>
            isDel
              ? deleteByKey(prev as unknown as Record<string, unknown>[], 'id', op.docId) as unknown as DailyAreaCheck[]
              : upsertByKey(prev as unknown as Record<string, unknown>[], 'id', op.docId, data) as unknown as DailyAreaCheck[]
          );
          break;
        case 'purchase_requests':
          setPurchaseRequests((prev) =>
            isDel
              ? deleteByKey(prev as unknown as Record<string, unknown>[], 'id', op.docId) as unknown as PurchaseRequest[]
              : upsertByKey(prev as unknown as Record<string, unknown>[], 'id', op.docId, data) as unknown as PurchaseRequest[]
          );
          break;
        case 'email_logs':
          setEmailLogs((prev) =>
            isDel
              ? deleteByKey(prev as unknown as Record<string, unknown>[], 'id', op.docId) as unknown as EmailLog[]
              : deduplicateById(
                  upsertByKey(prev as unknown as Record<string, unknown>[], 'id', op.docId, data) as unknown as EmailLog[],
                  'EML'
                )
          );
          break;
        case 'audit_logs':
          setAuditLogs((prev) =>
            isDel
              ? deleteByKey(prev as unknown as Record<string, unknown>[], 'id', op.docId) as unknown as AuditLog[]
              : deduplicateById(
                  (upsertByKey(prev as unknown as Record<string, unknown>[], 'id', op.docId, data) as unknown as AuditLog[]).sort(
                    (a, b) => (b.thoiGian || '').localeCompare(a.thoiGian || '')
                  ),
                  'LOG'
                )
          );
          break;
        default:
          break;
      }
    }
  };

  const applyPulledCloudDataToState = (pulled: PulledCloudWorkspaceData): WorkspaceSnapshotData => {
    markApplyingRemoteSnapshot();

    if (pulled.workspaceMetaExists) {
      workspaceReadyRef.current = true;
    }

    let nextEmailConfig = latestSnapshotRef.current.emailConfig;
    let nextTariffConfig = latestSnapshotRef.current.tariffConfig;
    let nextMorningTemplates = latestSnapshotRef.current.morningCheckTemplates;
    let nextMonthlyBoardReports = latestSnapshotRef.current.monthlyBoardReports;
    let nextUtilityConnectivity = latestSnapshotRef.current.utilityConnectivity;
    let nextCompressorRuntime = latestSnapshotRef.current.compressorRuntime;

    for (const s of pulled.settings) {
      if (s.key === 'email_config' && s.payload) {
        nextEmailConfig = {
          ...INITIAL_EMAIL_CONFIG,
          ...nextEmailConfig,
          ...(s.payload as Partial<EmailConfig>),
        };
      } else if (s.key === 'tariff_config' && s.payload) {
        nextTariffConfig = {
          ...DEFAULT_ENERGY_TARIFF_CONFIG,
          ...nextTariffConfig,
          ...(s.payload as Partial<EnergyTariffConfig>),
        };
      } else if (s.key === 'morning_check_templates' && s.payload) {
        nextMorningTemplates = {
          ...DEFAULT_MORNING_CHECK_TEMPLATES,
          ...(nextMorningTemplates || {}),
          ...(s.payload as Partial<MorningCheckTemplatesMap>),
        };
      } else if (s.key === 'monthly_board_reports' && s.payload) {
        const incomingStore = s.payload as Partial<MonthlyBoardReportsStore>;
        nextMonthlyBoardReports = {
          defaultBoardRecipients:
            typeof incomingStore.defaultBoardRecipients === 'string'
              ? incomingStore.defaultBoardRecipients
              : nextMonthlyBoardReports?.defaultBoardRecipients || '',
          defaultCcRecipients:
            typeof incomingStore.defaultCcRecipients === 'string'
              ? incomingStore.defaultCcRecipients
              : nextMonthlyBoardReports?.defaultCcRecipients || '',
          defaultReportConfig:
            incomingStore.defaultReportConfig && typeof incomingStore.defaultReportConfig === 'object'
              ? incomingStore.defaultReportConfig
              : nextMonthlyBoardReports?.defaultReportConfig,
          reportsByMonth:
            incomingStore.reportsByMonth && typeof incomingStore.reportsByMonth === 'object'
              ? incomingStore.reportsByMonth
              : nextMonthlyBoardReports?.reportsByMonth || {},
        };
      } else if (s.key === 'utility_connectivity' && s.payload) {
        const items = (s.payload as { items?: UtilityConnectivityItem[] }).items;
        if (Array.isArray(items) && items.length > 0) {
          nextUtilityConnectivity = items;
        }
      } else if (s.key === 'compressor_runtime' && s.payload) {
        const incomingStore = s.payload as Partial<CompressorRuntimeStore>;
        if (Array.isArray(incomingStore.monthlyLogs) && incomingStore.monthlyLogs.length > 0) {
          nextCompressorRuntime = {
            ...INITIAL_COMPRESSOR_RUNTIME,
            ...(nextCompressorRuntime || {}),
            ...incomingStore,
            unitSpecs:
              Array.isArray(incomingStore.unitSpecs) && incomingStore.unitSpecs.length > 0
                ? incomingStore.unitSpecs
                : nextCompressorRuntime?.unitSpecs || INITIAL_COMPRESSOR_RUNTIME.unitSpecs,
          };
        }
      } else if (s.key && s.key.startsWith('presence_') && s.payload) {
        const p = s.payload as Record<string, unknown>;
        const maNV = typeof p.maNhanVien === 'string' ? p.maNhanVien : '';
        const lastActiveAt = typeof p.lastActiveAt === 'number' ? p.lastActiveAt : 0;
        if (maNV && lastActiveAt > 0) {
          cloudPresenceRef.current.set(maNV.trim().toUpperCase(), {
            maNhanVien: maNV,
            tenNhanVien: typeof p.tenNhanVien === 'string' ? p.tenNhanVien : maNV,
            chucVu: typeof p.chucVu === 'string' ? p.chucVu : 'Nhân viên',
            phongBan: typeof p.phongBan === 'string' ? p.phongBan : undefined,
            currentTab: typeof p.currentTab === 'string' ? p.currentTab : 'dashboard',
            currentTabLabel:
              typeof p.currentTabLabel === 'string' ? p.currentTabLabel : 'Tổng quan',
            deviceType: p.deviceType === 'Mobile' ? 'Mobile' : 'Desktop',
            lastActiveAt,
            sessionCount: 1,
            source: 'cloud',
          });
        }
      }
    }

    if (pulled.employeesPublic.length > 0) {
      const nextPub: Record<string, Partial<Employee>> = {};
      pulled.employeesPublic.forEach((item) => {
        if (item.maNhanVien) nextPub[item.maNhanVien] = item;
      });
      cloudEmpPublicRef.current = nextPub;
    }
    if (pulled.employeesPrivate.length > 0) {
      const nextPriv: Record<string, Partial<Employee>> = { ...cloudEmpPrivateRef.current };
      pulled.employeesPrivate.forEach((item) => {
        if (item.maNhanVien) nextPriv[item.maNhanVien] = item;
      });
      cloudEmpPrivateRef.current = nextPriv;
    }
    const mergedEmployees =
      pulled.employeesPublic.length > 0 ? mergeAndApplyEmployees() : employeesRef.current;

    const currentSnap = latestSnapshotRef.current;
    const ready = pulled.workspaceMetaExists || workspaceReadyRef.current;
    const mergedSnapshot: WorkspaceSnapshotData = {
      equipment:
        pulled.equipment.length > 0 || ready ? pulled.equipment : currentSnap.equipment,
      maintenancePlans:
        pulled.maintenancePlans.length > 0 || ready
          ? pulled.maintenancePlans
          : currentSnap.maintenancePlans,
      maintenanceHistory:
        pulled.maintenanceHistory.length > 0 || ready
          ? pulled.maintenanceHistory
          : currentSnap.maintenanceHistory,
      tickets: pulled.tickets.length > 0 || ready ? pulled.tickets : currentSnap.tickets,
      spareParts:
        pulled.spareParts.length > 0 || ready ? pulled.spareParts : currentSnap.spareParts,
      stockTransactions:
        pulled.stockTransactions.length > 0 || ready
          ? pulled.stockTransactions
          : currentSnap.stockTransactions,
      power10Days:
        pulled.power10Days.length > 0 || ready ? pulled.power10Days : currentSnap.power10Days,
      waterMonthly:
        pulled.waterMonthly.length > 0 || ready ? pulled.waterMonthly : currentSnap.waterMonthly,
      meterReadings:
        pulled.meterReadings.length > 0 || ready
          ? pulled.meterReadings
          : currentSnap.meterReadings,
      costRecords:
        pulled.costRecords.length > 0 || ready ? pulled.costRecords : currentSnap.costRecords,
      employees: mergedEmployees,
      documents: pulled.documents.length > 0 || ready ? pulled.documents : currentSnap.documents,
      projects: pulled.projects.length > 0 || ready ? pulled.projects : currentSnap.projects,
      safetyInspections:
        pulled.safetyInspections.length > 0 || ready
          ? pulled.safetyInspections
          : currentSnap.safetyInspections,
      tools: pulled.tools.length > 0 || ready ? pulled.tools : currentSnap.tools,
      toolLogs: pulled.toolLogs.length > 0 || ready ? pulled.toolLogs : currentSnap.toolLogs,
      dailyAreaChecks:
        pulled.dailyAreaChecks.length > 0 || ready
          ? mergeDailyAreaChecksWithLocalGuards(pulled.dailyAreaChecks)
          : currentSnap.dailyAreaChecks,
      purchaseRequests:
        pulled.purchaseRequests.length > 0 || ready
          ? pulled.purchaseRequests
          : currentSnap.purchaseRequests,
      emailLogs: pulled.emailLogs.length > 0 || ready ? pulled.emailLogs : currentSnap.emailLogs,
      auditLogs: pulled.auditLogs.length > 0 || ready ? pulled.auditLogs : currentSnap.auditLogs,
      emailConfig: nextEmailConfig,
      tariffConfig: nextTariffConfig,
      morningCheckTemplates: nextMorningTemplates,
      monthlyBoardReports: nextMonthlyBoardReports,
      utilityConnectivity: nextUtilityConnectivity,
      compressorRuntime: nextCompressorRuntime,
    };

    if (pulled.workspaceMetaExists || pulled.totalLoaded > 0) {
      markHasVerifiedSyncedData();
    }
    applyWorkspaceSnapshotToState(mergedSnapshot);
    latestSnapshotRef.current = mergedSnapshot;
    recomputeMergedOnlineUsers();
    return mergedSnapshot;
  };

  const getMatchingFirebaseUser = (): User | null => {
    const fbUser = auth.currentUser;
    if (!fbUser || !fbUser.email || !cloudUserRef.current) return null;
    const fbEmail = fbUser.email.trim().toLowerCase();
    const cloudEmail = cloudUserRef.current.email.trim().toLowerCase();
    if (fbEmail !== cloudEmail) return null;
    const activeEmail = (currentUserRef.current?.email || '').trim().toLowerCase();
    if (isAuthenticatedRef.current && activeEmail && fbEmail !== activeEmail) {
      return null;
    }
    return fbUser;
  };

  const establishCloudServerSession = async (
    fbUser: User,
    forceRefreshToken = false
  ): Promise<boolean> => {
    try {
      // Never allow a background Google account to overwrite a different logged-in employee's server session
      const fbEmail = (fbUser.email || '').trim().toLowerCase();
      const activeEmail = (currentUserRef.current?.email || '').trim().toLowerCase();
      if (
        isAuthenticatedRef.current &&
        !explicitGoogleConnectRef.current &&
        activeEmail &&
        fbEmail &&
        fbEmail !== activeEmail
      ) {
        return false;
      }
      const idToken = await fbUser.getIdToken(forceRefreshToken);
      const resp = await fetch('/api/auth/cloud-session', {
        method: 'POST',
        credentials: 'include',
        headers: buildSyncFetchHeaders(true),
        body: JSON.stringify({ idToken }),
      });
      if (resp.status === 401 && !forceRefreshToken) {
        return establishCloudServerSession(fbUser, true);
      }
      if (!resp.ok) return false;
      const data = (await resp.json()) as {
        ok?: boolean;
        token?: string;
        employee?: Partial<Employee>;
        workspaceRevision?: number;
        cloudHydrated?: boolean;
        pendingCloudCount?: number;
      };
      if (data.ok && data.token) {
        serverSessionTokenRef.current = data.token;
        setHasServerSyncSession(true);
        if (typeof data.cloudHydrated === 'boolean') {
          setServerCloudHydrated(data.cloudHydrated);
        }
        if (typeof data.pendingCloudCount === 'number') {
          setPendingCloudOpsCount(data.pendingCloudCount);
        }
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const restoreServerSessionFromCookie = async (): Promise<boolean> => {
    try {
      const resp = await fetch('/api/auth/session', {
        credentials: 'include',
        headers: buildSyncFetchHeaders(false),
      });
      if (!resp.ok) {
        if (resp.status === 401) {
          serverSessionTokenRef.current = null;
          setHasServerSyncSession(false);
        }
        return false;
      }
      const data = (await resp.json()) as {
        ok?: boolean;
        authenticated?: boolean;
        token?: string;
        employee?: {
          maNhanVien?: string;
          tenNhanVien?: string;
          chucVu?: string;
          email?: string;
        };
        cloudHydrated?: boolean;
        pendingCloudCount?: number;
      };
      if (data.ok && data.authenticated && data.token) {
        // Guard against cross-tab cookie contamination: if this tab is authenticated as a specific
        // employee, never adopt another user's shared browser cookie session!
        const tabAuthCode =
          typeof sessionStorage !== 'undefined'
            ? sessionStorage.getItem('cmms_auth_user')?.trim().toUpperCase() || ''
            : '';
        const cookieEmpCode = (data.employee?.maNhanVien || '').trim().toUpperCase();
        if (
          sessionStorage.getItem('cmms_authenticated') === 'true' &&
          tabAuthCode &&
          cookieEmpCode &&
          tabAuthCode !== cookieEmpCode
        ) {
          serverSessionTokenRef.current = null;
          setHasServerSyncSession(false);
          return false;
        }
        serverSessionTokenRef.current = data.token;
        setHasServerSyncSession(true);
        if (typeof data.cloudHydrated === 'boolean') {
          setServerCloudHydrated(data.cloudHydrated);
        }
        if (typeof data.pendingCloudCount === 'number') {
          setPendingCloudOpsCount(data.pendingCloudCount);
        }
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const flushPendingCloudOpsToFirestore = async (): Promise<number> => {
    const user = cloudUserRef.current;
    if (!user || flushingCloudOpsRef.current || firestoreQuotaExhaustedRef.current) return 0;
    if (!serverSessionTokenRef.current) {
      const restored = await restoreServerSessionFromCookie();
      const matchingFb = getMatchingFirebaseUser();
      if (!restored && matchingFb) {
        await establishCloudServerSession(matchingFb);
      }
    }
    if (!serverSessionTokenRef.current) return 0;

    flushingCloudOpsRef.current = true;
    try {
      const resp = await fetch('/api/workspace/pending-cloud-ops', {
        credentials: 'include',
        headers: buildSyncFetchHeaders(false),
      });
      if (!resp.ok) return 0;
      const data = (await resp.json()) as {
        ok?: boolean;
        ops?: Array<{
          opId: string;
          colName: string;
          docId: string;
          action: 'upsert' | 'delete';
          sanitizedData?: Record<string, unknown>;
        }>;
      };
      const ops = Array.isArray(data.ops) ? data.ops : [];
      if (ops.length === 0) {
        setPendingCloudOpsCount(0);
        return 0;
      }

      const allowed = buildAllowedEmails(employeesRef.current, user.email);
      const isBootAdmin = user.email.trim().toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;
      const succeededIds: string[] = [];

      for (const op of ops) {
        try {
          if (op.action === 'delete') {
            if (!isBootAdmin) continue;
            await deleteCloudDoc(op.colName, op.docId, knownCloudIdsRef.current);
            succeededIds.push(op.opId);
          } else if (op.sanitizedData) {
            let payloadToSync = op.sanitizedData;
            if (isBootAdmin && (op.colName === 'employees_public' || op.colName === 'employees_private')) {
              const targetCode = op.docId.trim().toUpperCase();
              const existingEmp = employeesRef.current.find(
                (e) => e.maNhanVien.trim().toUpperCase() === targetCode
              );
              if (existingEmp) {
                const mergedEmp: Employee = {
                  ...existingEmp,
                  ...(op.sanitizedData as Partial<Employee>),
                  maNhanVien: existingEmp.maNhanVien,
                };
                payloadToSync =
                  op.colName === 'employees_public'
                    ? sanitizeEmployeePublic(mergedEmp)
                    : sanitizeEmployeePrivate(mergedEmp);
              }
            }
            await upsertCloudDoc(
              op.colName,
              op.docId,
              payloadToSync,
              user.uid,
              allowed,
              knownCloudIdsRef.current
            );
            succeededIds.push(op.opId);
          }
        } catch (opErr) {
          if (isQuotaExceededError(opErr)) {
            firestoreQuotaExhaustedRef.current = true;
            cloudUserRef.current = null;
            setCloudUser(null);
            setCloudSyncError(formatFirestoreSyncError(opErr));
            setCloudSyncStatus(serverSessionTokenRef.current ? 'offline' : 'error');
            break;
          }
          // If a non-admin Cloud user cannot write an Admin-only doc, leave it queued for Admin
        }
      }

      if (succeededIds.length > 0) {
        const ackResp = await fetch('/api/workspace/pending-cloud-ops/ack', {
          method: 'POST',
          credentials: 'include',
          headers: buildSyncFetchHeaders(true),
          body: JSON.stringify({ opIds: succeededIds }),
        });
        if (ackResp.ok) {
          const ackData = (await ackResp.json()) as { pendingCloudCount?: number };
          if (typeof ackData.pendingCloudCount === 'number') {
            setPendingCloudOpsCount(ackData.pendingCloudCount);
          }
        }
        setLastSyncedAt(new Date().toLocaleTimeString('vi-VN'));
        setCloudSyncStatus('synced');
      }
      return succeededIds.length;
    } catch {
      return 0;
    } finally {
      flushingCloudOpsRef.current = false;
    }
  };

  const buildSanitizedServerPayload = (snap: WorkspaceSnapshotData): Record<string, unknown> => {
    const cleanEmployees = snap.employees.map((emp) => {
      const { password: _removed, ...rest } = emp;
      return rest;
    });
    return {
      ...snap,
      employees: cleanEmployees,
    };
  };

  const buildAdminCredentialSeeds = (
    empList: Employee[]
  ): Array<{ maNhanVien: string; password: string }> => {
    const initByCode = new Map(
      INITIAL_EMPLOYEES.map((e) => [e.maNhanVien.trim().toUpperCase(), e])
    );
    const seeds: Array<{ maNhanVien: string; password: string }> = [];
    for (const emp of empList) {
      const code = emp.maNhanVien?.trim();
      if (!code) continue;
      const initMatch = initByCode.get(code.toUpperCase());
      const pass = (emp.password || initMatch?.password || '123456').trim();
      if (pass.length >= 4) {
        seeds.push({ maNhanVien: code, password: pass });
      }
    }
    return seeds;
  };

  const pullLatestFromServerInternal = async (
    forceFull = false
  ): Promise<{ success: boolean; updated: boolean; message: string }> => {
    if (!serverSessionTokenRef.current) {
      const restored = await restoreServerSessionFromCookie();
      const matchingFb = getMatchingFirebaseUser();
      if (!restored && matchingFb) {
        await establishCloudServerSession(matchingFb);
      }
    }
    const token = serverSessionTokenRef.current;
    if (!token) {
      setHasServerSyncSession(false);
      return {
        success: false,
        updated: false,
        message: 'Phiên đồng bộ trực tiếp cần xác nhận mật khẩu 1 lần hoặc kết nối Google Cloud.',
      };
    }

    if (!initialServerSyncDoneRef.current) {
      setServerSyncStatus('syncing');
    }
    try {
      const sinceParam = forceFull ? 0 : serverRevisionRef.current;
      const cacheBuster = forceFull ? `&_t=${Date.now()}` : '';
      const resp = await fetch(`/api/workspace/state?since=${sinceParam}${cacheBuster}`, {
        credentials: 'include',
        cache: 'no-store',
        headers: {
          ...buildSyncFetchHeaders(false),
          'Cache-Control': 'no-cache',
          Pragma: 'no-cache',
        },
      });

      if (resp.status === 401) {
        serverSessionTokenRef.current = null;
        setHasServerSyncSession(false);
        const matchingFb = getMatchingFirebaseUser();
        if (matchingFb) {
          const refreshed = await establishCloudServerSession(matchingFb);
          if (refreshed) {
            return pullLatestFromServerInternal(forceFull);
          }
        }
        setServerSyncStatus('idle');
        return {
          success: false,
          updated: false,
          message: 'Phiên đồng bộ đã hết hạn. Hãy xác nhận mật khẩu 1 lần để tiếp tục đồng bộ trực tiếp.',
        };
      }

      if (!resp.ok) {
        setServerSyncStatus('error');
        return {
          success: false,
          updated: false,
          message: `Không thể tải dữ liệu từ máy chủ (HTTP ${resp.status}).`,
        };
      }

      const data = (await resp.json()) as {
        ok?: boolean;
        updated?: boolean;
        revision?: number;
        updatedAt?: string | null;
        updatedBy?: string | null;
        cloudHydrated?: boolean;
        pendingCloudCount?: number;
        snapshot?: Partial<WorkspaceSnapshotData>;
        pendingOps?: Array<{
          opId: string;
          colName: string;
          docId: string;
          action: 'upsert' | 'delete';
          sanitizedData?: Record<string, unknown>;
        }>;
      };

      const prevRev = serverRevisionRef.current;
      if (typeof data.revision === 'number') {
        if (data.revision > 0) {
          serverRevisionRef.current = data.revision;
          setServerRevision(data.revision);
        } else if (prevRev > 0) {
          serverRevisionRef.current = 0;
          setServerRevision(0);
        } else {
          setServerRevision(0);
        }
      }
      if (typeof data.pendingCloudCount === 'number') {
        setPendingCloudOpsCount(data.pendingCloudCount);
      }
      if (typeof data.cloudHydrated === 'boolean') {
        serverCloudHydratedRef.current = data.cloudHydrated;
        setServerCloudHydrated(data.cloudHydrated);
      }
      setHasServerSyncSession(true);
      initialServerSyncDoneRef.current = true;
      setServerSyncStatus('synced');
      setLastServerSyncedAt(new Date().toLocaleTimeString('vi-VN'));
      void flushLocalRetryOpsToServer();

      if (typeof data.pendingCloudCount === 'number' && data.pendingCloudCount > 0 && cloudUserRef.current) {
        void flushPendingCloudOpsToFirestore();
      }
      // If server just restarted (cloudHydrated === false) and THIS browser is connected to Google Cloud,
      // auto-rehydrate the server with fresh Cloud Firestore data immediately so all internal users receive it!
      if (data.cloudHydrated === false && cloudUserRef.current) {
        void hydrateServerFromCloudIfNeeded();
      } else if (
        (data.revision || 0) === 0 &&
        !data.updated &&
        !cloudUserRef.current &&
        hasVerifiedRealLocalData(latestSnapshotRef.current)
      ) {
        // Server just restarted empty (revision 0) and no Google Cloud browser is online yet:
        // temporarily share this device's verified real synced dataset so newly logged-in browsers
        // receive up-to-date maintenance dates instead of stale seed defaults.
        void pushSnapshotToServer('local', latestSnapshotRef.current);
      }

      if (data.updated && data.snapshot) {
        markHasVerifiedSyncedData();
        applyWorkspaceSnapshotToState(data.snapshot);
        // Delta mutations from internal users are already queued individually in pendingCloudOps
        // and flushed per-document via flushPendingCloudOpsToFirestore(); NEVER re-push all 22 collections
        // with forcePushAll on every revision bump (which burns thousands of Firestore writes per day).
        if (
          !forceFull &&
          !firestoreQuotaExhaustedRef.current &&
          cloudUserRef.current &&
          typeof data.pendingCloudCount === 'number' &&
          data.pendingCloudCount > 0
        ) {
          void flushPendingCloudOpsToFirestore();
        }
        return {
          success: true,
          updated: true,
          message: `Đã tải dữ liệu mới nhất thành công (phiên bản #${data.revision || 1}${
            data.updatedBy ? ` • cập nhật bởi ${data.updatedBy}` : ''
          }).`,
        };
      }

      if (data.updated && Array.isArray(data.pendingOps) && data.pendingOps.length > 0) {
        applyPendingOpsToState(data.pendingOps);
        return {
          success: true,
          updated: true,
          message: `Đã cập nhật trực tiếp ${data.pendingOps.length} thay đổi mới nhất (phiên bản #${data.revision || 1}).`,
        };
      }

      return {
        success: true,
        updated: false,
        message:
          data.cloudHydrated === false
            ? 'Máy chủ vừa khởi động lại và chưa nhận bản dữ liệu mới nhất từ Cloud. Hãy nhấn Liên kết Google Cloud trực tiếp hoặc đợi tài khoản Google mở ứng dụng.'
            : (data.revision || 0) === 0
            ? 'Đã kết nối đồng bộ trực tiếp. Mọi dữ liệu nhập mới sẽ tự động đồng bộ ngay.'
            : `Dữ liệu hiện tại đã là phiên bản mới nhất (#${data.revision}).`,
      };
    } catch {
      setServerSyncStatus('error');
      return {
        success: false,
        updated: false,
        message: 'Không thể kết nối máy chủ đồng bộ. Vui lòng kiểm tra kết nối mạng.',
      };
    }
  };

  const pushSnapshotToServer = async (
    source: 'cloud' | 'local',
    overrideSnapshot?: WorkspaceSnapshotData
  ): Promise<boolean> => {
    if (!serverSessionTokenRef.current) {
      const restored = await restoreServerSessionFromCookie();
      const matchingFb = getMatchingFirebaseUser();
      if (!restored && matchingFb) {
        await establishCloudServerSession(matchingFb);
      }
    }
    const token = serverSessionTokenRef.current;
    if (!token) return false;

    const snap = overrideSnapshot || latestSnapshotRef.current;
    const isAdminActor =
      cloudUserRef.current?.email.trim().toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL ||
      canAccessBackup(currentUserRef.current) ||
      isAdminLevel(currentUserRef.current);

    const payload: Record<string, unknown> = {
      snapshot: buildSanitizedServerPayload(snap),
      baseRevision: serverRevisionRef.current,
      source,
      hasVerifiedRealData: source === 'cloud' || hasVerifiedRealLocalData(snap),
    };

    if (isAdminActor && (source === 'cloud' || serverRevisionRef.current === 0)) {
      payload.credentialSeeds = buildAdminCredentialSeeds(snap.employees);
    }

    if (!initialServerSyncDoneRef.current) {
      setServerSyncStatus('syncing');
    }
    try {
      const resp = await fetch('/api/workspace/sync', {
        method: 'POST',
        credentials: 'include',
        headers: buildSyncFetchHeaders(true),
        body: JSON.stringify(payload),
      });

      if (resp.status === 409) {
        // Server has newer edits from another computer -> pull first instead of clobbering
        await pullLatestFromServerInternal(true);
        return false;
      }

      if (resp.status === 401) {
        serverSessionTokenRef.current = null;
        setHasServerSyncSession(false);
        const matchingFb = getMatchingFirebaseUser();
        if (matchingFb) {
          const refreshed = await establishCloudServerSession(matchingFb);
          if (refreshed) {
            return pushSnapshotToServer(source, overrideSnapshot);
          }
        }
        setServerSyncStatus('idle');
        return false;
      }

      if (!resp.ok) {
        setServerSyncStatus('error');
        return false;
      }

      const data = (await resp.json()) as {
        ok?: boolean;
        skipped?: boolean;
        revision?: number;
        cloudHydrated?: boolean;
        pendingCloudCount?: number;
      };
      if (data.ok && !data.skipped && typeof data.revision === 'number') {
        serverRevisionRef.current = data.revision;
        setServerRevision(data.revision);
      }
      if (typeof data.cloudHydrated === 'boolean') {
        serverCloudHydratedRef.current = data.cloudHydrated;
        setServerCloudHydrated(data.cloudHydrated);
      }
      if (typeof data.pendingCloudCount === 'number') {
        setPendingCloudOpsCount(data.pendingCloudCount);
      }
      setHasServerSyncSession(true);
      initialServerSyncDoneRef.current = true;
      setServerSyncStatus('synced');
      setLastServerSyncedAt(new Date().toLocaleTimeString('vi-VN'));
      return !data.skipped;
    } catch {
      setServerSyncStatus('error');
      return false;
    }
  };

  const hydrateServerFromCloudIfNeeded = async (): Promise<void> => {
    if (firestoreQuotaExhaustedRef.current) return;
    const fbUser = getMatchingFirebaseUser();
    const cloudInfo =
      cloudUserRef.current && fbUser
        ? cloudUserRef.current
        : null;
    if (!cloudInfo || !fbUser || hydratingServerFromCloudRef.current) return;
    hydratingServerFromCloudRef.current = true;
    try {
      if (!serverSessionTokenRef.current && fbUser) {
        await establishCloudServerSession(fbUser, false);
      }
      if (!serverSessionTokenRef.current) return;
      await flushPendingCloudOpsToFirestore();
      let snapshotToPush = latestSnapshotRef.current;
      let canPush = workspaceReadyRef.current;
      // Only perform a full Firestore pull if this tab has NOT already loaded Cloud state
      if (!canPush && !firestoreQuotaExhaustedRef.current) {
        try {
          const pulled = await pullLatestWorkspaceFromFirestore(
            cloudInfo.email,
            cloudInfo.uid,
            knownCloudIdsRef.current
          );
          snapshotToPush = applyPulledCloudDataToState(pulled);
          canPush = pulled.workspaceMetaExists || pulled.totalLoaded > 0 || canPush;
        } catch (err) {
          if (isQuotaExceededError(err)) {
            firestoreQuotaExhaustedRef.current = true;
            cloudUserRef.current = null;
            setCloudUser(null);
            setCloudSyncError(formatFirestoreSyncError(err));
            setCloudSyncStatus(serverSessionTokenRef.current ? 'offline' : 'error');
            return;
          }
          // Fallback to already-synced in-memory Cloud snapshot if Firestore pull hits a transient blip
        }
      }
      if (canPush) {
        let pushed = await pushSnapshotToServer('cloud', snapshotToPush);
        if (!pushed && fbUser) {
          serverSessionTokenRef.current = null;
          const reAuthed = await establishCloudServerSession(fbUser, true);
          if (reAuthed) {
            pushed = await pushSnapshotToServer('cloud', snapshotToPush);
          }
        }
        if (pushed) {
          setSseReconnectNonce((n) => n + 1);
        }
      }
    } catch {
      // Non-fatal; retried on next heartbeat, poll, or SSE reconnect
    } finally {
      hydratingServerFromCloudRef.current = false;
    }
  };

  const scheduleCloudMirrorToServer = () => {
    if (cloudMirrorTimerRef.current) {
      window.clearTimeout(cloudMirrorTimerRef.current);
    }
    cloudMirrorTimerRef.current = window.setTimeout(() => {
      cloudMirrorTimerRef.current = null;
      if (cloudUserRef.current && serverSessionTokenRef.current) {
        void pushSnapshotToServer('cloud');
      }
    }, 600);
  };

  const matchOrApplyCloudUser = (fbUser: User, recordLoginAudit = false): boolean => {
    const emailLower = (fbUser.email || '').trim().toLowerCase();
    if (!emailLower) return false;

    const list = employeesRef.current;
    const matched =
      list.find((e) => (e.email || '').trim().toLowerCase() === emailLower) ||
      INITIAL_EMPLOYEES.find((e) => (e.email || '').trim().toLowerCase() === emailLower) ||
      (emailLower === BOOTSTRAPPED_ADMIN_EMAIL
        ? list.find((e) => e.maNhanVien === 'ID1460' || e.chucVu === 'Admin') || INITIAL_EMPLOYEES[0]
        : undefined);

    if (!matched) {
      return false;
    }

    const prevCode = currentUserRef.current?.maNhanVien;
    const wasAuthed = sessionStorage.getItem('cmms_authenticated') === 'true';
    if (wasAuthed && prevCode && prevCode.trim().toUpperCase() !== matched.maNhanVien.trim().toUpperCase()) {
      leavePresenceSession(false);
      localPresenceRef.current.delete(prevCode.trim().toUpperCase());
      const freshSid = `ses_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
      presenceSessionIdRef.current = freshSid;
      try {
        sessionStorage.setItem('cmms_presence_session_id', freshSid);
      } catch {
        // ignore
      }
    }
    applyCurrentUser(matched, true);
    setIsAuthenticated(true);
    if (recordLoginAudit && (!wasAuthed || prevCode !== matched.maNhanVien)) {
      addAuditLog(
        'Đăng nhập',
        'Hệ thống',
        matched.maNhanVien,
        `Người dùng ${matched.tenNhanVien} (${matched.maNhanVien} - ${matched.chucVu}) đăng nhập bằng Google thành công`,
        matched
      );
    }
    return true;
  };

  useEffect(() => {
    let unsubs: Unsubscribe[] = [];
    let cancelled = false;

    const cleanupListeners = () => {
      unsubs.forEach((u) => {
        try {
          u();
        } catch {
          // ignore
        }
      });
      unsubs = [];
    };

    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      cleanupListeners();

      if (!fbUser || !fbUser.email) {
        cloudUserRef.current = null;
        pendingCloudFbUserRef.current = null;
        workspaceReadyRef.current = false;
        setCloudUser(null);
        setCloudSyncStatus('offline');
        setCloudSyncError(null);
        return;
      }

      const emailLower = fbUser.email.trim().toLowerCase();
      const isBootAdmin = emailLower === BOOTSTRAPPED_ADMIN_EMAIL;
      const wasAuthed = sessionStorage.getItem('cmms_authenticated') === 'true';
      const isExplicitConnect = explicitGoogleConnectRef.current;

      // CRITICAL BUGFIX: If this tab is already logged in as a specific employee (e.g. via ID/Password)
      // and the user did NOT click "Connect Google", never allow a stale cached Firebase Google session
      // from another account (including Admin) to hijack currentUser or overwrite the server sync session!
      if (wasAuthed && !isExplicitConnect) {
        const activeTabEmail = (currentUserRef.current?.email || '').trim().toLowerCase();
        if (!activeTabEmail || activeTabEmail !== emailLower) {
          cloudUserRef.current = null;
          pendingCloudFbUserRef.current = null;
          workspaceReadyRef.current = false;
          setCloudUser(null);
          setCloudSyncStatus('offline');
          setCloudSyncError(null);
          return;
        }
      }

      let isAuthorizedInList =
        isBootAdmin ||
        employeesRef.current.some((e) => (e.email || '').trim().toLowerCase() === emailLower) ||
        INITIAL_EMPLOYEES.some((e) => (e.email || '').trim().toLowerCase() === emailLower);

      // Verify against live Cloud Firestore if not in local cache (e.g. fresh computer / newly added employee)
      if (!isAuthorizedInList) {
        const cloudCheck = await checkEmailMembershipInFirestore(emailLower);
        if (cancelled) return;
        isAuthorizedInList = cloudCheck.authorized;
      }

      if (!isAuthorizedInList) {
        explicitGoogleConnectRef.current = false;
        cloudUserRef.current = null;
        pendingCloudFbUserRef.current = null;
        workspaceReadyRef.current = false;
        setCloudUser(null);
        void signOutGmail();
        if (sessionStorage.getItem('cmms_authenticated') === 'true') {
          setCloudSyncStatus('offline');
          setCloudSyncError(null);
        } else {
          setCloudSyncStatus('error');
          setCloudSyncError(
            `Tài khoản Google (${fbUser.email}) chưa có trong danh sách nhân viên được cấp quyền Cloud. Vui lòng nhờ Admin cập nhật Gmail của bạn trong mục Nhân sự hoặc đăng nhập bằng Mã nhân viên & Mật khẩu bên dưới.`
          );
        }
        return;
      }

      const info: CloudAccountInfo = {
        uid: fbUser.uid,
        email: fbUser.email,
        displayName: fbUser.displayName || fbUser.email,
        photoURL: fbUser.photoURL || undefined,
      };
      cloudUserRef.current = info;
      pendingCloudFbUserRef.current = fbUser;
      setCloudUser(info);
      setCloudSyncStatus('syncing');
      setCloudSyncError(null);

      const shouldAuditGoogleLogin = pendingGoogleLoginAuditRef.current || !wasAuthed;
      pendingGoogleLoginAuditRef.current = false;
      explicitGoogleConnectRef.current = false;
      if (!wasAuthed || isExplicitConnect) {
        const matchedNow = matchOrApplyCloudUser(fbUser, shouldAuditGoogleLogin);
        if (matchedNow) {
          pendingCloudFbUserRef.current = null;
        }
      }

      // Establish authenticated server sync session FIRST so ALL employees immediately connect to live SSE real-time sync
      const hasServerSession = await establishCloudServerSession(fbUser);
      if (cancelled) return;

      const handleQuotaFallback = async (err: unknown) => {
        firestoreQuotaExhaustedRef.current = true;
        cleanupListeners();
        cloudUserRef.current = null;
        pendingCloudFbUserRef.current = null;
        setCloudUser(null);
        const quotaMsg = formatFirestoreSyncError(err);
        if (hasServerSession || serverSessionTokenRef.current) {
          await pullLatestFromServerInternal(true);
          if (cancelled) return;
          setCloudSyncStatus('offline');
          setCloudSyncError(quotaMsg);
        } else {
          setCloudSyncStatus('error');
          setCloudSyncError(quotaMsg);
        }
      };

      if (firestoreQuotaExhaustedRef.current) {
        if (hasServerSession || serverSessionTokenRef.current) {
          await pullLatestFromServerInternal(true);
        }
        cloudUserRef.current = null;
        pendingCloudFbUserRef.current = null;
        setCloudUser(null);
        setCloudSyncStatus('offline');
        return;
      }

      if (isBootAdmin) {
        try {
          await seedOrPushWorkspaceToFirestore(
            fbUser.uid,
            fbUser.email,
            latestSnapshotRef.current,
            { knownCloudIds: knownCloudIdsRef.current }
          );
          if (cancelled) return;
          workspaceReadyRef.current = true;
        } catch (err) {
          if (cancelled) return;
          if (isQuotaExceededError(err)) {
            await handleQuotaFallback(err);
            return;
          }
          setCloudSyncError(formatFirestoreSyncError(err));
          setCloudSyncStatus('error');
        }
      }

      // CRITICAL: Flush queued edits submitted by internal users directly into Cloud Firestore BEFORE pulling
      // so internal user entries are persisted to Cloud and NEVER overwritten!
      if (hasServerSession && !firestoreQuotaExhaustedRef.current) {
        await flushPendingCloudOpsToFirestore();
        if (cancelled) return;
      }

      if (firestoreQuotaExhaustedRef.current) {
        if (hasServerSession || serverSessionTokenRef.current) {
          await pullLatestFromServerInternal(true);
        }
        return;
      }

      // Force a server-first pull from Firestore immediately so new computers bypass stale cache
      // and NEVER overwrite Cloud with stale local seed data
      try {
        const pulled = await pullLatestWorkspaceFromFirestore(
          fbUser.email,
          fbUser.uid,
          knownCloudIdsRef.current
        );
        if (cancelled) return;

        // If a non-admin employee's Gmail has not yet been propagated to Cloud Firestore docs
        // (0 docs readable directly), seamlessly fall back to the live real-time Server SSE channel
        // with ZERO error banners!
        if (!isBootAdmin && !pulled.workspaceMetaExists && pulled.totalLoaded === 0) {
          if (hasServerSession || serverSessionTokenRef.current) {
            await pullLatestFromServerInternal(true);
            if (cancelled) return;
          }
          cloudUserRef.current = null;
          pendingCloudFbUserRef.current = null;
          setCloudUser(null);
          setCloudSyncStatus('offline');
          setCloudSyncError(null);
          return;
        }

        const freshSnapshot = applyPulledCloudDataToState(pulled);
        setLastSyncedAt(new Date().toLocaleTimeString('vi-VN'));
        setCloudSyncStatus('synced');
        setCloudSyncError(null);

        // If a non-admin had partial collection denials on Firestore, also pull live server state to fill any gaps
        if (
          !isBootAdmin &&
          Array.isArray(pulled.deniedCollections) &&
          pulled.deniedCollections.length > 0 &&
          (hasServerSession || serverSessionTokenRef.current)
        ) {
          void pullLatestFromServerInternal(true);
        }

        if (pendingCloudFbUserRef.current && (!wasAuthed || !isAuthenticatedRef.current)) {
          const matchedAfterPull = matchOrApplyCloudUser(
            pendingCloudFbUserRef.current,
            shouldAuditGoogleLogin
          );
          if (matchedAfterPull) {
            pendingCloudFbUserRef.current = null;
          }
        }

        // Now that Cloud employees are freshly downloaded, safely ensure allowedEmails & water seed are up to date
        if (isBootAdmin) {
          void syncAllowedEmailsIfNeeded(
            fbUser.uid,
            fbUser.email,
            freshSnapshot.employees,
            knownCloudIdsRef.current
          ).catch(() => {});

          void syncWaterMonthlySeedToFirestoreIfNeeded(
            fbUser.uid,
            fbUser.email,
            INITIAL_WATER_MONTHLY,
            freshSnapshot.employees,
            knownCloudIdsRef.current
          )
            .then((waterSeedUpdated) => {
              if (waterSeedUpdated && !cancelled) {
                setWaterMonthly(
                  [...INITIAL_WATER_MONTHLY].sort((a, b) => b.month.localeCompare(a.month))
                );
              }
            })
            .catch(() => {});
        }

        // Mirror fresh Cloud data to Express server so all internal users on other devices receive it immediately
        if (!cancelled && (pulled.workspaceMetaExists || pulled.totalLoaded > 0)) {
          let sessionReady = hasServerSession || Boolean(serverSessionTokenRef.current);
          if (!sessionReady) {
            sessionReady = await establishCloudServerSession(fbUser, true);
          }
          if (!cancelled && sessionReady) {
            await pushSnapshotToServer('cloud', freshSnapshot);
          }
        }
      } catch (err) {
        if (cancelled) return;
        if (isQuotaExceededError(err)) {
          await handleQuotaFallback(err);
          return;
        }
        if (!isBootAdmin && isPermissionDeniedError(err)) {
          // Non-admin user whose Gmail isn't yet propagated to all Firestore docs:
          // fall back cleanly to live server SSE sync without showing any error banner.
          if (hasServerSession || serverSessionTokenRef.current) {
            await pullLatestFromServerInternal(true);
            if (cancelled) return;
          }
          cloudUserRef.current = null;
          pendingCloudFbUserRef.current = null;
          setCloudUser(null);
          setCloudSyncStatus('offline');
          setCloudSyncError(null);
          return;
        }
        const msg = formatFirestoreSyncError(err);
        setCloudSyncError(msg);
        setCloudSyncStatus('error');
      }

      if (cancelled || firestoreQuotaExhaustedRef.current) return;

      const onSnapError = (err: Error) => {
        if (isQuotaExceededError(err)) {
          void handleQuotaFallback(err);
          return;
        }
        if (!isBootAdmin && isPermissionDeniedError(err)) {
          cleanupListeners();
          cloudUserRef.current = null;
          pendingCloudFbUserRef.current = null;
          setCloudUser(null);
          setCloudSyncStatus('offline');
          setCloudSyncError(null);
          if (serverSessionTokenRef.current) {
            void pullLatestFromServerInternal(true);
          }
          return;
        }
        const msg = formatFirestoreSyncError(err);
        setCloudSyncError(msg);
        setCloudSyncStatus('error');
      };

      const markSynced = (paths: string[]) => {
        markApplyingRemoteSnapshot();
        paths.forEach((p) => knownCloudIdsRef.current.add(p));
        setLastSyncedAt(new Date().toLocaleTimeString('vi-VN'));
        setCloudSyncStatus('synced');
        setCloudSyncError(null);
        scheduleCloudMirrorToServer();
      };

      unsubs = [
        subscribeCloudCollection<{ key: string; payload: Record<string, unknown> }>(
          'settings',
          fbUser.email,
          fbUser.uid,
          (items, paths) => {
            markSynced(paths);
            for (const s of items) {
              if (s.key === 'workspace_meta') {
                workspaceReadyRef.current = true;
              } else if (s.key === 'email_config' && s.payload) {
                setEmailConfig((prev) => ({
                  ...INITIAL_EMAIL_CONFIG,
                  ...prev,
                  ...(s.payload as Partial<EmailConfig>),
                }));
              } else if (s.key === 'tariff_config' && s.payload) {
                setTariffConfig((prev) => ({
                  ...DEFAULT_ENERGY_TARIFF_CONFIG,
                  ...prev,
                  ...(s.payload as Partial<EnergyTariffConfig>),
                }));
              } else if (s.key === 'morning_check_templates' && s.payload) {
                setMorningCheckTemplates((prev) => ({
                  ...DEFAULT_MORNING_CHECK_TEMPLATES,
                  ...prev,
                  ...(s.payload as Partial<MorningCheckTemplatesMap>),
                }));
              } else if (s.key === 'monthly_board_reports' && s.payload) {
                const incomingStore = s.payload as Partial<MonthlyBoardReportsStore>;
                setMonthlyBoardReports((prev) => ({
                  defaultBoardRecipients:
                    typeof incomingStore.defaultBoardRecipients === 'string'
                      ? incomingStore.defaultBoardRecipients
                      : prev.defaultBoardRecipients,
                  defaultCcRecipients:
                    typeof incomingStore.defaultCcRecipients === 'string'
                      ? incomingStore.defaultCcRecipients
                      : prev.defaultCcRecipients,
                  defaultReportConfig:
                    incomingStore.defaultReportConfig && typeof incomingStore.defaultReportConfig === 'object'
                      ? incomingStore.defaultReportConfig
                      : prev.defaultReportConfig,
                  reportsByMonth:
                    incomingStore.reportsByMonth && typeof incomingStore.reportsByMonth === 'object'
                      ? incomingStore.reportsByMonth
                      : prev.reportsByMonth,
                }));
              } else if (s.key === 'utility_connectivity' && s.payload) {
                const incomingItems = (s.payload as { items?: UtilityConnectivityItem[] }).items;
                if (Array.isArray(incomingItems) && incomingItems.length > 0) {
                  setUtilityConnectivity(incomingItems);
                }
              } else if (s.key === 'compressor_runtime' && s.payload) {
                const incomingStore = s.payload as Partial<CompressorRuntimeStore>;
                if (Array.isArray(incomingStore.monthlyLogs) && incomingStore.monthlyLogs.length > 0) {
                  setCompressorRuntime((prev) => ({
                    ...prev,
                    ...incomingStore,
                    unitSpecs:
                      Array.isArray(incomingStore.unitSpecs) && incomingStore.unitSpecs.length > 0
                        ? incomingStore.unitSpecs
                        : prev.unitSpecs,
                  }));
                }
              } else if (s.key && s.key.startsWith('presence_') && s.payload) {
                const p = s.payload as Record<string, unknown>;
                const maNV = typeof p.maNhanVien === 'string' ? p.maNhanVien : '';
                const lastActiveAt = typeof p.lastActiveAt === 'number' ? p.lastActiveAt : 0;
                if (maNV && lastActiveAt > 0) {
                  cloudPresenceRef.current.set(maNV.trim().toUpperCase(), {
                    maNhanVien: maNV,
                    tenNhanVien: typeof p.tenNhanVien === 'string' ? p.tenNhanVien : maNV,
                    chucVu: typeof p.chucVu === 'string' ? p.chucVu : 'Nhân viên',
                    phongBan: typeof p.phongBan === 'string' ? p.phongBan : undefined,
                    currentTab: typeof p.currentTab === 'string' ? p.currentTab : 'dashboard',
                    currentTabLabel:
                      typeof p.currentTabLabel === 'string' ? p.currentTabLabel : 'Tổng quan',
                    deviceType: p.deviceType === 'Mobile' ? 'Mobile' : 'Desktop',
                    lastActiveAt,
                    sessionCount: 1,
                    source: 'cloud',
                  });
                }
              }
            }
            recomputeMergedOnlineUsers();
          },
          onSnapError
        ),
        subscribeCloudCollection<Equipment>(
          'equipment',
          fbUser.email,
          fbUser.uid,
          (items, paths) => {
            markSynced(paths);
            if (items.length > 0 || workspaceReadyRef.current) {
              setEquipment([...items].sort((a, b) => a.maThietBi.localeCompare(b.maThietBi)));
            }
          },
          onSnapError
        ),
        subscribeCloudCollection<MaintenancePlan>(
          'maintenance_plans',
          fbUser.email,
          fbUser.uid,
          (items, paths) => {
            markSynced(paths);
            if (items.length > 0 || workspaceReadyRef.current) {
              const todayIso = getTodayISODate();
              setMaintenancePlans(
                [...items]
                  .map((p) => ({
                    ...p,
                    trangThai: getMaintenanceStatus(p.ngayBaoTriTiepTheo, todayIso),
                  }))
                  .sort((a, b) =>
                    (a.ngayBaoTriTiepTheo || '').localeCompare(b.ngayBaoTriTiepTheo || '')
                  )
              );
            }
          },
          onSnapError
        ),
        subscribeCloudCollection<MaintenanceHistory>(
          'maintenance_history',
          fbUser.email,
          fbUser.uid,
          (items, paths) => {
            markSynced(paths);
            if (items.length > 0 || workspaceReadyRef.current) {
              setMaintenanceHistory(
                [...items].sort((a, b) => (b.ngayThucHien || '').localeCompare(a.ngayThucHien || ''))
              );
            }
          },
          onSnapError
        ),
        subscribeCloudCollection<Ticket>(
          'tickets',
          fbUser.email,
          fbUser.uid,
          (items, paths) => {
            markSynced(paths);
            if (items.length > 0 || workspaceReadyRef.current) {
              setTickets(
                [...items].sort((a, b) => (b.ngayTao || '').localeCompare(a.ngayTao || ''))
              );
            }
          },
          onSnapError
        ),
        subscribeCloudCollection<SparePart>(
          'spare_parts',
          fbUser.email,
          fbUser.uid,
          (items, paths) => {
            markSynced(paths);
            if (items.length > 0 || workspaceReadyRef.current) {
              setSpareParts([...items].sort((a, b) => a.maVatTu.localeCompare(b.maVatTu)));
            }
          },
          onSnapError
        ),
        subscribeCloudCollection<StockTransaction>(
          'stock_transactions',
          fbUser.email,
          fbUser.uid,
          (items, paths) => {
            markSynced(paths);
            if (items.length > 0 || workspaceReadyRef.current) {
              setStockTransactions(
                [...items].sort((a, b) => (b.ngay || '').localeCompare(a.ngay || ''))
              );
            }
          },
          onSnapError
        ),
        subscribeCloudCollection<Power10Days>(
          'power_10days',
          fbUser.email,
          fbUser.uid,
          (items, paths) => {
            markSynced(paths);
            if (items.length > 0 || workspaceReadyRef.current) {
              setPower10Days(
                [...items].sort((a, b) => (b.tuNgay || '').localeCompare(a.tuNgay || ''))
              );
            }
          },
          onSnapError
        ),
        subscribeCloudCollection<WaterMonthly>(
          'water_monthly',
          fbUser.email,
          fbUser.uid,
          (items, paths) => {
            markSynced(paths);
            if (items.length > 0 || workspaceReadyRef.current) {
              setWaterMonthly([...items].sort((a, b) => b.month.localeCompare(a.month)));
            }
          },
          onSnapError
        ),
        subscribeCloudCollection<MeterReading>(
          'meter_readings',
          fbUser.email,
          fbUser.uid,
          (items, paths) => {
            markSynced(paths);
            if (items.length > 0 || workspaceReadyRef.current) {
              setMeterReadings(
                [...items].sort((a, b) => (b.ngayChot || '').localeCompare(a.ngayChot || ''))
              );
            }
          },
          onSnapError
        ),
        subscribeCloudCollection<CostRecord>(
          'cost_records',
          fbUser.email,
          fbUser.uid,
          (items, paths) => {
            markSynced(paths);
            if (items.length > 0 || workspaceReadyRef.current) {
              setCostRecords(
                [...items].sort((a, b) => (b.ngayGhiNhan || '').localeCompare(a.ngayGhiNhan || ''))
              );
            }
          },
          onSnapError
        ),
        subscribeCloudCollection<Partial<Employee>>(
          'employees_public',
          fbUser.email,
          fbUser.uid,
          (items, paths) => {
            markSynced(paths);
            const map: Record<string, Partial<Employee>> = {};
            items.forEach((emp) => {
              if (emp.maNhanVien) map[emp.maNhanVien] = emp;
            });
            cloudEmpPublicRef.current = map;
            mergeAndApplyEmployees();
          },
          onSnapError
        ),
        subscribeCloudCollection<Partial<Employee>>(
          'employees_private',
          fbUser.email,
          fbUser.uid,
          (items, paths) => {
            markSynced(paths);
            const map: Record<string, Partial<Employee>> = {};
            items.forEach((emp) => {
              if (emp.maNhanVien) map[emp.maNhanVien] = emp;
            });
            cloudEmpPrivateRef.current = map;
            mergeAndApplyEmployees();
          },
          onSnapError,
          'private_employee'
        ),
        subscribeCloudCollection<FacilityDocument>(
          'documents',
          fbUser.email,
          fbUser.uid,
          (items, paths) => {
            markSynced(paths);
            if (items.length > 0 || workspaceReadyRef.current) {
              setDocuments([...items].sort((a, b) => a.maTaiLieu.localeCompare(b.maTaiLieu)));
            }
          },
          onSnapError
        ),
        subscribeCloudCollection<FacilityProject>(
          'projects',
          fbUser.email,
          fbUser.uid,
          (items, paths) => {
            markSynced(paths);
            if (items.length > 0 || workspaceReadyRef.current) {
              setProjects(
                [...items].sort((a, b) => (b.ngayCapNhat || '').localeCompare(a.ngayCapNhat || ''))
              );
            }
          },
          onSnapError
        ),
        subscribeCloudCollection<SafetyInspectionItem>(
          'safety_inspections',
          fbUser.email,
          fbUser.uid,
          (items, paths) => {
            markSynced(paths);
            if (items.length > 0 || workspaceReadyRef.current) {
              setSafetyInspections(
                items.map((item) => ({
                  ...item,
                  trangThai: getInspectionStatus(
                    item.ngayHetHan,
                    item.nhacTruocNgay ?? 30,
                    item.trangThai === 'Đang kiểm định'
                  ),
                }))
              );
            }
          },
          onSnapError
        ),
        subscribeCloudCollection<ToolItem>(
          'tools',
          fbUser.email,
          fbUser.uid,
          (items, paths) => {
            markSynced(paths);
            if (items.length > 0 || workspaceReadyRef.current) {
              setTools([...items].sort((a, b) => a.maDungCu.localeCompare(b.maDungCu)));
            }
          },
          onSnapError
        ),
        subscribeCloudCollection<ToolBorrowLog>(
          'tool_logs',
          fbUser.email,
          fbUser.uid,
          (items, paths) => {
            markSynced(paths);
            if (items.length > 0 || workspaceReadyRef.current) {
              setToolLogs(
                [...items].sort((a, b) =>
                  (b.ngayGiaoDich || '').localeCompare(a.ngayGiaoDich || '')
                )
              );
            }
          },
          onSnapError
        ),
        subscribeCloudCollection<DailyAreaCheck>(
          'daily_area_checks',
          fbUser.email,
          fbUser.uid,
          (items, paths) => {
            markSynced(paths);
            if (items.length > 0 || workspaceReadyRef.current) {
              const mergedChecks = mergeDailyAreaChecksWithLocalGuards(items);
              dailyAreaChecksRef.current = mergedChecks;
              setDailyAreaChecks(mergedChecks);
            }
          },
          onSnapError
        ),
        subscribeCloudCollection<PurchaseRequest>(
          'purchase_requests',
          fbUser.email,
          fbUser.uid,
          (items, paths) => {
            markSynced(paths);
            if (items.length > 0 || workspaceReadyRef.current) {
              setPurchaseRequests(
                [...items].sort((a, b) =>
                  (b.ngayYeuCau || '').localeCompare(a.ngayYeuCau || '')
                )
              );
            }
          },
          onSnapError
        ),
        subscribeCloudCollection<EmailLog>(
          'email_logs',
          fbUser.email,
          fbUser.uid,
          (items, paths) => {
            markSynced(paths);
            if (items.length > 0 || workspaceReadyRef.current) {
              setEmailLogs(
                deduplicateById(
                  [...items].sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || '')),
                  'EML'
                )
              );
            }
          },
          onSnapError,
          'email_log'
        ),
        subscribeCloudCollection<AuditLog>(
          'audit_logs',
          fbUser.email,
          fbUser.uid,
          (items, paths) => {
            markSynced(paths);
            if (items.length > 0 || workspaceReadyRef.current) {
              setAuditLogs(
                deduplicateById(
                  [...items].sort((a, b) => (b.thoiGian || '').localeCompare(a.thoiGian || '')),
                  'LOG'
                )
              );
            }
          },
          onSnapError
        ),
      ];
    });

    return () => {
      cancelled = true;
      unsubAuth();
      cleanupListeners();
    };
  }, []);

  const connectCloudWithGoogle = async (): Promise<{ success: boolean; message: string }> => {
    firestoreQuotaExhaustedRef.current = false;
    setCloudSyncStatus('connecting');
    setCloudSyncError(null);
    pendingGoogleLoginAuditRef.current = true;
    explicitGoogleConnectRef.current = true;
    try {
      const { user } = await signInWithGoogleAccount();
      const emailLower = (user.email || '').trim().toLowerCase();
      let isAuthorized =
        emailLower === BOOTSTRAPPED_ADMIN_EMAIL ||
        employeesRef.current.some((e) => (e.email || '').trim().toLowerCase() === emailLower) ||
        INITIAL_EMPLOYEES.some((e) => (e.email || '').trim().toLowerCase() === emailLower);

      if (!isAuthorized) {
        const cloudCheck = await checkEmailMembershipInFirestore(emailLower);
        isAuthorized = cloudCheck.authorized;
      }

      if (!isAuthorized) {
        pendingGoogleLoginAuditRef.current = false;
        explicitGoogleConnectRef.current = false;
        await signOutGmail();
        const msg = `Tài khoản Google (${user.email || ''}) chưa có trong danh sách nhân viên được cấp quyền Cloud. Vui lòng nhờ Admin cập nhật Gmail trong mục Nhân sự hoặc đăng nhập bằng Mã nhân viên & Mật khẩu.`;
        setCloudSyncStatus('error');
        setCloudSyncError(msg);
        return { success: false, message: msg };
      }
      return {
        success: true,
        message: `Đã kết nối đồng bộ trực tiếp (${user.email}) và đang tải dữ liệu mới nhất!`,
      };
    } catch (err) {
      pendingGoogleLoginAuditRef.current = false;
      explicitGoogleConnectRef.current = false;
      const msg = formatFirestoreSyncError(err);
      setCloudSyncError(msg);
      setCloudSyncStatus(cloudUserRef.current ? 'error' : 'offline');
      return { success: false, message: msg };
    }
  };

  const disconnectCloud = async (): Promise<void> => {
    await signOutGmail();
    cloudUserRef.current = null;
    pendingCloudFbUserRef.current = null;
    workspaceReadyRef.current = false;
    setCloudUser(null);
    setCloudSyncStatus('offline');
    setCloudSyncError(null);
  };

  const pullLatestFromCloud = async (): Promise<{ success: boolean; message: string }> => {
    const user = cloudUserRef.current;
    if (!user) {
      return {
        success: false,
        message: 'Vui lòng kết nối tài khoản Google trước khi tải dữ liệu từ Cloud.',
      };
    }
    setCloudSyncStatus('syncing');
    setCloudSyncError(null);
    try {
      const pulled = await pullLatestWorkspaceFromFirestore(
        user.email,
        user.uid,
        knownCloudIdsRef.current
      );
      const freshSnapshot = applyPulledCloudDataToState(pulled);
      setCloudSyncStatus('synced');
      setLastSyncedAt(new Date().toLocaleTimeString('vi-VN'));

      // Also mirror freshly pulled Cloud data to Express server so all internal users receive it
      const matchingFb = getMatchingFirebaseUser();
      if (matchingFb && !serverSessionTokenRef.current) {
        await establishCloudServerSession(matchingFb);
      }
      if (serverSessionTokenRef.current && (pulled.workspaceMetaExists || pulled.totalLoaded > 0)) {
        await pushSnapshotToServer('cloud', freshSnapshot);
      }

      return {
        success: true,
        message: `Đã tải dữ liệu mới nhất từ Cloud thành công (${pulled.totalLoaded} bản ghi)!`,
      };
    } catch (err) {
      const msg = formatFirestoreSyncError(err);
      setCloudSyncError(msg);
      setCloudSyncStatus('error');
      return { success: false, message: msg };
    }
  };

  const pullLatestFromServer = async (): Promise<{ success: boolean; message: string }> => {
    const res = await pullLatestFromServerInternal(true);
    return { success: res.success, message: res.message };
  };

  /**
   * Force Refresh & Cache Invalidation mechanism:
   * Bypasses client/Firestore/HTTP caches to re-fetch the latest Equipment & Maintenance records
   * (or full workspace) from Cloud Firestore and/or the shared server without requiring a full page reload.
   */
  const forceRefreshData = async (options?: {
    scope?: 'equipment_maintenance' | 'all';
    manual?: boolean;
    reason?: string;
  }): Promise<{ success: boolean; updated: boolean; message: string }> => {
    const scope = options?.scope || 'equipment_maintenance';
    const isManual = options?.manual === true;
    const reason = options?.reason || 'manual';

    if (!isAuthenticated) {
      return { success: false, updated: false, message: 'Chưa đăng nhập phiên làm việc.' };
    }

    // Deduplicate concurrent in-flight refreshes
    if (inFlightForceRefreshRef.current) {
      return inFlightForceRefreshRef.current;
    }

    // Brief cooldown for automatic tab-entry refreshes to protect Firestore quota on rapid tab clicks
    const now = Date.now();
    if (
      !isManual &&
      now - lastAutoRefreshAtRef.current < 2500 &&
      lastAutoRefreshTabRef.current === reason
    ) {
      return {
        success: true,
        updated: false,
        message: 'Dữ liệu vừa được làm mới.',
      };
    }

    const runRefresh = async (): Promise<{
      success: boolean;
      updated: boolean;
      message: string;
    }> => {
      if (isManual) {
        setIsRefreshingData(true);
      }
      if (!isManual) {
        lastAutoRefreshAtRef.current = Date.now();
        lastAutoRefreshTabRef.current = reason;
      }

      try {
        const cloudUserNow = cloudUserRef.current;
        if (cloudUserNow && !firestoreQuotaExhaustedRef.current) {
          // Automatic tab-switch refresh: live onSnapshot listeners are ALREADY pushing changes in real time,
          // so avoid burning hundreds of extra Firestore reads on every tab click!
          if (!isManual && workspaceReadyRef.current) {
            if (serverSessionTokenRef.current || hasServerSyncSession) {
              await flushPendingCloudOpsToFirestore();
            }
            return {
              success: true,
              updated: false,
              message: 'Dữ liệu đang được cập nhật trực tiếp theo thời gian thực.',
            };
          }

          // Ensure any queued internal-user mutations are flushed to Cloud before reading fresh state
          if (serverSessionTokenRef.current || hasServerSyncSession) {
            await flushPendingCloudOpsToFirestore();
          }

          if (scope === 'all') {
            const pulled = await pullLatestWorkspaceFromFirestore(
              cloudUserNow.email,
              cloudUserNow.uid,
              knownCloudIdsRef.current
            );
            const freshSnapshot = applyPulledCloudDataToState(pulled);
            setLastSyncedAt(new Date().toLocaleTimeString('vi-VN'));
            setCloudSyncStatus('synced');
            setLastForceRefreshedAt(new Date().toLocaleTimeString('vi-VN'));
            setDataCacheVersion((v) => v + 1);

            if (
              serverSessionTokenRef.current &&
              (pulled.workspaceMetaExists || pulled.totalLoaded > 0)
            ) {
              void pushSnapshotToServer('cloud', freshSnapshot);
            }

            return {
              success: true,
              updated: true,
              message: `Đã làm mới toàn bộ dữ liệu từ Cloud (${pulled.totalLoaded} bản ghi).`,
            };
          }

          // Targeted server-first cache invalidation for Equipment, Maintenance Plans, History, Tickets & Inspections
          const pulledCore = await pullEquipmentAndMaintenanceFromFirestore(
            cloudUserNow.email,
            cloudUserNow.uid,
            knownCloudIdsRef.current
          );
          const ready = workspaceReadyRef.current;
          const prevSnap = latestSnapshotRef.current;

          const nextHistory =
            pulledCore.maintenanceHistory.length > 0 || ready
              ? [...pulledCore.maintenanceHistory].sort((a, b) =>
                  (b.ngayThucHien || '').localeCompare(a.ngayThucHien || '')
                )
              : prevSnap.maintenanceHistory;
          const rawPlans =
            pulledCore.maintenancePlans.length > 0 || ready
              ? pulledCore.maintenancePlans
              : prevSnap.maintenancePlans;
          const nextPlans = syncPlansWithHistory(rawPlans, nextHistory);
          const rawEquipment =
            pulledCore.equipment.length > 0 || ready
              ? pulledCore.equipment
              : prevSnap.equipment;
          const nextEquipment = syncEquipmentDatesWithPlansAndHistory(
            rawEquipment,
            nextPlans,
            nextHistory
          ).sort((a, b) => a.maThietBi.localeCompare(b.maThietBi));
          const nextTickets =
            pulledCore.tickets.length > 0 || ready
              ? [...pulledCore.tickets].sort((a, b) =>
                  (b.ngayTao || '').localeCompare(a.ngayTao || '')
                )
              : prevSnap.tickets;
          const nextInspections =
            pulledCore.safetyInspections.length > 0 || ready
              ? pulledCore.safetyInspections.map((item) => ({
                  ...item,
                  trangThai: getInspectionStatus(
                    item.ngayHetHan,
                    item.nhacTruocNgay ?? 30,
                    item.trangThai === 'Đang kiểm định'
                  ),
                }))
              : prevSnap.safetyInspections;

          markApplyingRemoteSnapshot();
          setEquipment(nextEquipment);
          setMaintenanceHistory(nextHistory);
          setMaintenancePlans(nextPlans);
          setTickets(nextTickets);
          setSafetyInspections(nextInspections);

          latestSnapshotRef.current = {
            ...prevSnap,
            equipment: nextEquipment,
            maintenanceHistory: nextHistory,
            maintenancePlans: nextPlans,
            tickets: nextTickets,
            safetyInspections: nextInspections,
          };

          const nowLabel = new Date().toLocaleTimeString('vi-VN');
          setLastSyncedAt(nowLabel);
          setLastForceRefreshedAt(nowLabel);
          setDataCacheVersion((v) => v + 1);

          return {
            success: true,
            updated: true,
            message: `Đã làm mới ${nextEquipment.length} thiết bị, ${nextPlans.length} kế hoạch & ${nextHistory.length} lịch sử bảo trì từ Cloud.`,
          };
        }

        // Non-Cloud (internal session) path: invalidate local revision cache and force full cache-busted fetch from shared server
        serverRevisionRef.current = 0;
        const serverRes = await pullLatestFromServerInternal(true);
        if (serverRes.success) {
          setLastForceRefreshedAt(new Date().toLocaleTimeString('vi-VN'));
          setDataCacheVersion((v) => v + 1);
        }
        return serverRes;
      } catch (err) {
        if (isQuotaExceededError(err)) {
          firestoreQuotaExhaustedRef.current = true;
          cloudUserRef.current = null;
          setCloudUser(null);
          const quotaMsg = formatFirestoreSyncError(err);
          setCloudSyncError(quotaMsg);
          setCloudSyncStatus(serverSessionTokenRef.current ? 'offline' : 'error');
          if (serverSessionTokenRef.current) {
            const fallbackRes = await pullLatestFromServerInternal(true);
            return {
              success: fallbackRes.success,
              updated: fallbackRes.updated,
              message: fallbackRes.success ? quotaMsg : fallbackRes.message,
            };
          }
          return { success: false, updated: false, message: quotaMsg };
        }
        const msg = formatFirestoreSyncError(err);
        return {
          success: false,
          updated: false,
          message: msg || 'Không thể làm mới dữ liệu lúc này.',
        };
      } finally {
        if (isManual) {
          setIsRefreshingData(false);
        }
        inFlightForceRefreshRef.current = null;
      }
    };

    const promise = runRefresh();
    inFlightForceRefreshRef.current = promise;
    return promise;
  };

  const forceSyncLocalToCloud = async (): Promise<{ success: boolean; message: string }> => {
    const user = cloudUserRef.current;
    if (!user) {
      return {
        success: false,
        message: 'Vui lòng kết nối tài khoản Google trước khi đồng bộ lên Cloud.',
      };
    }
    setCloudSyncStatus('syncing');
    setCloudSyncError(null);
    try {
      const res = await seedOrPushWorkspaceToFirestore(
        user.uid,
        user.email,
        latestSnapshotRef.current,
        { forcePushAll: true, knownCloudIds: knownCloudIdsRef.current }
      );
      setCloudSyncStatus('synced');
      setLastSyncedAt(new Date().toLocaleTimeString('vi-VN'));

      const matchingFb = getMatchingFirebaseUser();
      if (matchingFb && !serverSessionTokenRef.current) {
        await establishCloudServerSession(matchingFb);
      }
      if (serverSessionTokenRef.current) {
        await pushSnapshotToServer('cloud', latestSnapshotRef.current);
      }

      return {
        success: true,
        message: `Đã đẩy thành công ${res.totalWritten} bản ghi từ máy này lên Cloud và máy chủ!`,
      };
    } catch (err) {
      const msg = formatFirestoreSyncError(err);
      setCloudSyncError(msg);
      setCloudSyncStatus('error');
      return { success: false, message: msg };
    }
  };

  // Automatically restore persistent HttpOnly server sync session on mount / page refresh (F5)
  useEffect(() => {
    if (!isAuthenticated) {
      setHasServerSyncSession(false);
      setIsRealtimeStreamConnected(false);
      return;
    }

    let cancelled = false;
    const initSession = async () => {
      if (serverSessionTokenRef.current) {
        setHasServerSyncSession(true);
        if (!initialServerSyncDoneRef.current) {
          await pullLatestFromServerInternal(true);
        }
        return;
      }

      const restored = await restoreServerSessionFromCookie();
      if (cancelled) return;
      if (restored) {
        await pullLatestFromServerInternal(true);
        return;
      }

      const matchingFb = getMatchingFirebaseUser();
      if (matchingFb) {
        const established = await establishCloudServerSession(matchingFb);
        if (!cancelled && established) {
          await pullLatestFromServerInternal(true);
        }
      }
    };

    void initSession();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  // Real-time Server-Sent Events (SSE) stream for instant cross-device & Cloud bridge updates
  useEffect(() => {
    if (!isAuthenticated || !hasServerSyncSession || typeof EventSource === 'undefined') {
      setIsRealtimeStreamConnected(false);
      return;
    }

    let reconnectTimer: number | null = null;
    const es = new EventSource('/api/workspace/stream', { withCredentials: true });

    es.onopen = () => {
      setIsRealtimeStreamConnected(true);
    };

    es.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as {
          type?: string;
          revision?: number;
          cloudHydrated?: boolean;
          pendingCloudCount?: number;
        };
        if (typeof msg.pendingCloudCount === 'number') {
          setPendingCloudOpsCount(msg.pendingCloudCount);
        }
        if (typeof msg.cloudHydrated === 'boolean') {
          setServerCloudHydrated(msg.cloudHydrated);
          if (msg.cloudHydrated === false && getMatchingFirebaseUser()) {
            void hydrateServerFromCloudIfNeeded();
          }
        }
        if (typeof msg.revision === 'number' && msg.revision > serverRevisionRef.current) {
          if (inFlightPendingOpsCountRef.current > 0) {
            if (deferredSsePullTimerRef.current !== null) {
              window.clearTimeout(deferredSsePullTimerRef.current);
            }
            deferredSsePullTimerRef.current = window.setTimeout(() => {
              deferredSsePullTimerRef.current = null;
              if (msg.revision && msg.revision > serverRevisionRef.current) {
                void pullLatestFromServerInternal(false);
              }
            }, 450);
          } else {
            void pullLatestFromServerInternal(false);
          }
        }
        if (
          typeof msg.pendingCloudCount === 'number' &&
          msg.pendingCloudCount > 0 &&
          getMatchingFirebaseUser()
        ) {
          void flushPendingCloudOpsToFirestore();
        }
      } catch {
        // ignore keepalive or malformed frames
      }
    };

    es.onerror = () => {
      setIsRealtimeStreamConnected(false);
      if (reconnectTimer === null) {
        reconnectTimer = window.setTimeout(async () => {
          reconnectTimer = null;
          const matchingFb = getMatchingFirebaseUser();
          if (matchingFb) {
            const ok = await establishCloudServerSession(matchingFb, false);
            if (ok) {
              setSseReconnectNonce((n) => n + 1);
            }
          } else {
            const restored = await restoreServerSessionFromCookie();
            if (restored) {
              setSseReconnectNonce((n) => n + 1);
            }
          }
        }, 4500);
      }
    };

    return () => {
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
      if (deferredSsePullTimerRef.current !== null) {
        window.clearTimeout(deferredSsePullTimerRef.current);
        deferredSsePullTimerRef.current = null;
      }
      es.close();
      setIsRealtimeStreamConnected(false);
    };
  }, [isAuthenticated, hasServerSyncSession, sseReconnectNonce]);

  // Lightweight fallback polling (20s interval + focus/visibility) alongside real-time SSE
  useEffect(() => {
    if (!isAuthenticated) return;

    const pollNow = async () => {
      if (!serverSessionTokenRef.current) {
        const matchingFb = getMatchingFirebaseUser();
        if (matchingFb) {
          const established = await establishCloudServerSession(matchingFb, false);
          if (established) {
            await pullLatestFromServerInternal(false);
            await flushPendingCloudOpsToFirestore();
          }
          return;
        }
        const restored = await restoreServerSessionFromCookie();
        if (!restored) return;
      }
      await pullLatestFromServerInternal(false);
      if (getMatchingFirebaseUser()) {
        await flushPendingCloudOpsToFirestore();
      }
    };

    const intervalId = window.setInterval(() => {
      void pollNow();
    }, 20_000);
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void pollNow();
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [isAuthenticated]);

  // Automatic Force Refresh & Cache Invalidation when entering main tabs
  const forceRefreshDataRef = useRef(forceRefreshData);
  forceRefreshDataRef.current = forceRefreshData;

  useEffect(() => {
    if (!isAuthenticated) return;
    const MAIN_REFRESH_TABS = new Set([
      'dashboard',
      'admin_dashboard',
      'my_tasks',
      'equipment',
      'maintenance',
      'safety_inspection',
      'tickets',
      'monthly_report',
    ]);
    if (!MAIN_REFRESH_TABS.has(activeViewId)) return;

    void forceRefreshDataRef.current({
      scope: 'equipment_maintenance',
      manual: false,
      reason: `tab:${activeViewId}`,
    });
  }, [isAuthenticated, activeViewId]);

  // Real-time debounced auto-push (350ms) of user edits to shared Server Workspace (guarded against echo loops)
  useEffect(() => {
    if (!hasMountedSyncWatcherRef.current) {
      hasMountedSyncWatcherRef.current = true;
      return;
    }
    if (!isAuthenticated || !serverSessionTokenRef.current || !initialServerSyncDoneRef.current) {
      return;
    }
    if (applyingRemoteSnapshotRef.current) {
      return;
    }
    // Never let a brand-new / seed-only device seed a freshly restarted server with default seed data.
    // Verified devices that already carry real synced data CAN temporarily bridge a restarted server.
    if (
      !cloudUserRef.current &&
      !serverCloudHydratedRef.current &&
      serverRevisionRef.current === 0 &&
      !hasVerifiedRealLocalData(latestSnapshotRef.current)
    ) {
      return;
    }

    if (localServerPushTimerRef.current) {
      window.clearTimeout(localServerPushTimerRef.current);
    }
    localServerPushTimerRef.current = window.setTimeout(() => {
      localServerPushTimerRef.current = null;
      if (inFlightPendingOpsCountRef.current > 0) {
        localServerPushTimerRef.current = window.setTimeout(() => {
          localServerPushTimerRef.current = null;
          if (
            !applyingRemoteSnapshotRef.current &&
            serverSessionTokenRef.current &&
            (cloudUserRef.current ||
              serverCloudHydratedRef.current ||
              serverRevisionRef.current > 0 ||
              hasVerifiedRealLocalData(latestSnapshotRef.current))
          ) {
            void pushSnapshotToServer('local');
          }
        }, 500);
        return;
      }
      if (
        !applyingRemoteSnapshotRef.current &&
        serverSessionTokenRef.current &&
        (cloudUserRef.current ||
          serverCloudHydratedRef.current ||
          serverRevisionRef.current > 0 ||
          hasVerifiedRealLocalData(latestSnapshotRef.current))
      ) {
        void pushSnapshotToServer('local');
      }
    }, 350);

    return () => {
      if (localServerPushTimerRef.current) {
        window.clearTimeout(localServerPushTimerRef.current);
      }
    };
  }, [
    isAuthenticated,
    equipment,
    maintenancePlans,
    maintenanceHistory,
    tickets,
    spareParts,
    stockTransactions,
    power10Days,
    waterMonthly,
    meterReadings,
    costRecords,
    employees,
    documents,
    projects,
    safetyInspections,
    tools,
    toolLogs,
    dailyAreaChecks,
    morningCheckTemplates,
    monthlyBoardReports,
    utilityConnectivity,
    compressorRuntime,
    purchaseRequests,
    emailLogs,
    auditLogs,
    emailConfig,
    tariffConfig,
  ]);

  // Sync state to localStorage
  useEffect(() => {
    localStorage.setItem('cmms_data_version', CMMS_DATA_VERSION);
  }, []);
  useEffect(() => saveStorage('equipment', equipment), [equipment]);
  useEffect(() => saveStorage('plans', maintenancePlans), [maintenancePlans]);
  useEffect(() => saveStorage('history', maintenanceHistory), [maintenanceHistory]);
  useEffect(() => saveStorage('tickets', tickets), [tickets]);
  useEffect(() => saveStorage('spareParts', spareParts), [spareParts]);
  useEffect(() => saveStorage('stockTransactions', stockTransactions), [stockTransactions]);
  useEffect(() => saveStorage('power10Days', power10Days), [power10Days]);
  useEffect(() => saveStorage('costRecords', costRecords), [costRecords]);
  useEffect(() => saveStorage('waterMonthly', waterMonthly), [waterMonthly]);
  useEffect(() => saveStorage('employees', employees), [employees]);
  useEffect(() => saveStorage('meterReadings', meterReadings), [meterReadings]);
  useEffect(() => saveStorage('auditLogs', auditLogs), [auditLogs]);
  useEffect(() => saveStorage('emailConfig', emailConfig), [emailConfig]);
  useEffect(() => saveStorage('emailLogs', emailLogs), [emailLogs]);
  useEffect(() => saveStorage('tariffConfig', tariffConfig), [tariffConfig]);
  useEffect(() => saveStorage('documents', documents), [documents]);
  useEffect(() => saveStorage('projects', projects), [projects]);
  useEffect(() => saveStorage('safetyInspections', safetyInspections), [safetyInspections]);
  useEffect(() => saveStorage('tools', tools), [tools]);
  useEffect(() => saveStorage('toolLogs', toolLogs), [toolLogs]);
  useEffect(() => saveStorage('dailyAreaChecks', dailyAreaChecks), [dailyAreaChecks]);
  useEffect(() => saveStorage('morningCheckTemplates', morningCheckTemplates), [morningCheckTemplates]);
  useEffect(() => saveStorage('monthlyBoardReports', monthlyBoardReports), [monthlyBoardReports]);
  useEffect(() => saveStorage('utilityConnectivity', utilityConnectivity), [utilityConnectivity]);
  useEffect(() => saveStorage('compressorRuntime', compressorRuntime), [compressorRuntime]);
  useEffect(() => saveStorage('purchaseRequests', purchaseRequests), [purchaseRequests]);
  useEffect(() => saveStorage('webNotifications', webNotifications), [webNotifications]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    const syncPermission = () => {
      setBrowserNotificationPermission(window.Notification.permission);
    };
    window.addEventListener('focus', syncPermission);
    return () => window.removeEventListener('focus', syncPermission);
  }, []);

  useEffect(() => {
    if (!activeWebToast) return;
    const timer = window.setTimeout(() => {
      setActiveWebToast((prev) => (prev?.id === activeWebToast.id ? null : prev));
    }, 10000);
    return () => window.clearTimeout(timer);
  }, [activeWebToast]);

  // Automatic Web Popup Reminders for Công Việc Đầu Ngày (assigned today + deadline alerts + realtime sync)
  useEffect(() => {
    if (!isAuthenticated || !morningCheckPopupEnabled) return;

    const SEEN_STORAGE_KEY = 'cmms_morning_popup_seen_v1';
    const readSeenMap = (): Record<string, number> => {
      try {
        const raw = localStorage.getItem(SEEN_STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return parsed && typeof parsed === 'object' ? parsed : {};
      } catch {
        return {};
      }
    };
    const markSeenKey = (key: string) => {
      try {
        const map = readSeenMap();
        const nowTs = Date.now();
        map[key] = nowTs;
        // Prune keys older than 7 days
        for (const k of Object.keys(map)) {
          if (nowTs - (map[k] || 0) > 7 * 24 * 60 * 60 * 1000) {
            delete map[k];
          }
        }
        localStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify(map));
      } catch {
        // ignore storage errors
      }
    };

    const parseDeadlineMinutes = (hhmm?: string): number | null => {
      const m = /^(\d{1,2}):(\d{2})$/.exec((hhmm || '').trim());
      if (!m) return null;
      const h = Number(m[1]);
      const min = Number(m[2]);
      if (!Number.isFinite(h) || !Number.isFinite(min) || h < 0 || h > 23 || min < 0 || min > 59) {
        return null;
      }
      return h * 60 + min;
    };

    const runCheck = (isIntervalTick: boolean) => {
      const user = currentUserRef.current;
      if (!user) return;
      const todayYmd = getTodayISODate();
      const userKey = (user.maNhanVien || user.tenNhanVien || 'USER').trim().toUpperCase();

      const pendingTodayForMe = dailyAreaChecksRef.current.filter((check) => {
        if (!matchesAssignee(check.nguoiDuocGiao, user)) return false;
        const progress = getDailyAreaCheckProgress(check, todayYmd);
        return !progress.isFullyCompleted && progress.isTodayScheduled && !progress.isTodayCompleted;
      });

      if (pendingTodayForMe.length === 0) return;

      const seenMap = readSeenMap();

      // 1. Initial / newly-assigned reminder for today's pending morning checks
      const sigIds = pendingTodayForMe
        .map((c) => c.id)
        .sort()
        .join(',');
      const assignSeenKey = `assign|${userKey}|${todayYmd}|${sigIds}`;
      if (!seenMap[assignSeenKey]) {
        markSeenKey(assignSeenKey);
        const areaSummary = pendingTodayForMe
          .map((c) => `${c.khuVuc}${c.hanHoanThanh ? ` (hạn ${c.hanHoanThanh})` : ''}`)
          .join(', ');
        triggerWebNotification({
          type: 'GIAO_VIEC',
          title: `[Công Việc Đầu Ngày] ${pendingTodayForMe.length} khu vực cần kiểm tra hôm nay (${formatDateVN(todayYmd)})`,
          message: `Bạn được phân công kiểm tra: ${areaSummary}. Nhấn "Xem chi tiết" để cập nhật báo cáo hiện trường.`,
          relatedId: pendingTodayForMe[0].id,
          targetTab: 'morning_checks',
        });
        return;
      }

      // 2. Deadline reminder when current time reaches/passes hanHoanThanh
      if (isIntervalTick || true) {
        const now = new Date();
        const nowMins = now.getHours() * 60 + now.getMinutes();
        for (const check of pendingTodayForMe) {
          const dueMins = parseDeadlineMinutes(check.hanHoanThanh);
          if (dueMins === null || nowMins < dueMins) continue;
          const deadlineKey = `deadline|${userKey}|${todayYmd}|${check.id}`;
          if (!seenMap[deadlineKey]) {
            markSeenKey(deadlineKey);
            triggerWebNotification({
              type: 'BAO_TRI_DEN_HAN',
              title: `[Nhắc Hạn Đầu Ngày] Chưa báo cáo ${check.khuVuc} (Hạn ${check.hanHoanThanh})`,
              message: `Công việc đầu ngày khu vực ${check.khuVuc} (${check.caLamViec} · ${formatDateVN(todayYmd)}) đã đến hạn báo cáo. Vui lòng kiểm tra và cập nhật kết quả.`,
              relatedId: check.id,
              targetTab: 'morning_checks',
            });
            break;
          }
        }
      }
    };

    const initialTimer = window.setTimeout(() => runCheck(false), 1200);
    const intervalId = window.setInterval(() => runCheck(true), 60_000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
    };
  }, [isAuthenticated, morningCheckPopupEnabled, currentUser.maNhanVien, dailyAreaChecks]);

  const addAuditLog = (
    hanhDong: AuditLog['hanhDong'],
    chucNang: string,
    doiTuong: string,
    details: string,
    actorOverride?: Employee
  ) => {
    const actor = actorOverride || currentUserRef.current || currentUser;
    const actorLabel = actor?.maNhanVien
      ? `${actor.tenNhanVien} (${actor.maNhanVien})`
      : actor?.tenNhanVien || 'Hệ thống';
    const now = new Date();
    const timeStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    const newLog: AuditLog = {
      id: nextUniqueId('LOG'),
      thoiGian: timeStr,
      nguoiThaoTac: actorLabel,
      hanhDong,
      chucNang,
      doiTuong,
      chiTietNoiDung: details,
    };
    setAuditLogs((prev) => {
      const next = [newLog, ...prev];
      latestSnapshotRef.current = { ...latestSnapshotRef.current, auditLogs: next };
      return next;
    });
    syncDoc('audit_logs', newLog.id, sanitizeAuditLog(newLog));
  };

  // Equipment Actions
  const addEquipment = (item: Equipment) => {
    setEquipment((prev) => [item, ...prev]);
    // Also create initial maintenance plan if not exists
    const todayIso = getTodayISODate();
    const nextDue = item.hanBaoTriTiepTheo || calculateNextMaintenanceDate(todayIso, item.tanSuat);
    const newPlan: MaintenancePlan = {
      id: nextUniqueId('PLAN'),
      maThietBi: item.maThietBi,
      tenThietBi: item.tenThietBi,
      loaiBaoTri: 'Định kỳ',
      tanSuat: item.tanSuat,
      ngayBaoTriGanNhat: todayIso,
      ngayBaoTriTiepTheo: nextDue,
      nguoiPhuTrach: item.nguoiPhuTrach,
      trangThai: getMaintenanceStatus(nextDue, todayIso),
      ghiChu: `Tạo tự động cho thiết bị ${item.tenThietBi}`,
    };
    setMaintenancePlans((prev) => [newPlan, ...prev]);
    syncDoc('equipment', item.maThietBi, sanitizeEquipment(item));
    syncDoc('maintenance_plans', newPlan.id, sanitizeMaintenancePlan(newPlan));
    addAuditLog('Thêm', 'Danh sách thiết bị', item.maThietBi, `Thêm thiết bị mới: ${item.tenThietBi} (${item.heThong})`);
  };

  const updateEquipment = (item: Equipment) => {
    const prevEq = latestSnapshotRef.current.equipment.find((e) => e.maThietBi === item.maThietBi);
    const assigneeChangedOnEq =
      Boolean(prevEq) &&
      (prevEq?.nguoiPhuTrach || '').trim() !== (item.nguoiPhuTrach || '').trim();
    const nextEquipment = latestSnapshotRef.current.equipment.map((e) =>
      e.maThietBi === item.maThietBi ? item : e
    );
    latestSnapshotRef.current = { ...latestSnapshotRef.current, equipment: nextEquipment };
    setEquipment(nextEquipment);
    syncDoc('equipment', item.maThietBi, sanitizeEquipment(item));

    // Also sync linked plan metadata without clobbering specific maintenance plan assignments
    const plansToSync: MaintenancePlan[] = [];
    const nextPlans = latestSnapshotRef.current.maintenancePlans.map((p) => {
      if (p.maThietBi !== item.maThietBi) return p;
      const updatedPlan: MaintenancePlan = {
        ...p,
        tenThietBi: item.tenThietBi,
        tanSuat: item.tanSuat,
        nguoiPhuTrach: assigneeChangedOnEq ? item.nguoiPhuTrach : p.nguoiPhuTrach || item.nguoiPhuTrach,
        trangThai: getMaintenanceStatus(p.ngayBaoTriTiepTheo),
      };
      plansToSync.push(updatedPlan);
      return updatedPlan;
    });
    if (plansToSync.length > 0) {
      latestSnapshotRef.current = { ...latestSnapshotRef.current, maintenancePlans: nextPlans };
      setMaintenancePlans(nextPlans);
      plansToSync.forEach((plan) => {
        syncDoc('maintenance_plans', plan.id, sanitizeMaintenancePlan(plan));
      });
    }
    addAuditLog('Sửa', 'Danh sách thiết bị', item.maThietBi, `Cập nhật thông tin thiết bị: ${item.tenThietBi}`);
  };

  const deleteEquipment = (maThietBi: string) => {
    if (!canDeleteRecords(currentUserRef.current)) return;
    const item = equipment.find((e) => e.maThietBi === maThietBi);
    const plansToDelete = maintenancePlans.filter((p) => p.maThietBi === maThietBi);
    setEquipment((prev) => prev.filter((e) => e.maThietBi !== maThietBi));
    setMaintenancePlans((prev) => prev.filter((p) => p.maThietBi !== maThietBi));
    removeDocCloud('equipment', maThietBi);
    plansToDelete.forEach((p) => removeDocCloud('maintenance_plans', p.id));
    addAuditLog('Xóa', 'Danh sách thiết bị', maThietBi, `Xóa thiết bị: ${item?.tenThietBi || maThietBi}`);
  };

  // Maintenance Actions
  const addMaintenancePlan = (plan: MaintenancePlan) => {
    if (!canManageMaintenancePlans(currentUserRef.current)) return;
    setMaintenancePlans((prev) => [plan, ...prev]);
    syncDoc('maintenance_plans', plan.id, sanitizeMaintenancePlan(plan));
    addAuditLog('Thêm', 'Kế hoạch bảo trì', plan.maThietBi, `Thêm kế hoạch bảo trì: ${plan.tenThietBi}`);
  };

  const updateMaintenancePlan = (plan: MaintenancePlan) => {
    if (!canManageMaintenancePlans(currentUserRef.current)) return;
    setMaintenancePlans((prev) => prev.map((p) => (p.id === plan.id ? plan : p)));
    syncDoc('maintenance_plans', plan.id, sanitizeMaintenancePlan(plan));
    addAuditLog('Sửa', 'Kế hoạch bảo trì', plan.maThietBi, `Cập nhật kế hoạch bảo trì: ${plan.tenThietBi}`);
  };

  const rescheduleMaintenancePlan = (planId: string, newDate: string) => {
    if (!canManageMaintenancePlans(currentUserRef.current)) return;
    const target = maintenancePlans.find((p) => p.id === planId);
    if (!target || !newDate || target.ngayBaoTriTiepTheo === newDate) return;

    const oldDate = target.ngayBaoTriTiepTheo;
    const nextStatus = getMaintenanceStatus(newDate);
    const updatedPlan: MaintenancePlan = {
      ...target,
      ngayBaoTriTiepTheo: newDate,
      trangThai: nextStatus,
    };

    setMaintenancePlans((prev) =>
      prev.map((p) => (p.id === planId ? updatedPlan : p))
    );
    syncDoc('maintenance_plans', updatedPlan.id, sanitizeMaintenancePlan(updatedPlan));

    const matchingEq = equipment.find((eq) => eq.maThietBi === target.maThietBi);
    if (matchingEq) {
      const updatedEq: Equipment = { ...matchingEq, hanBaoTriTiepTheo: newDate };
      setEquipment((prev) =>
        prev.map((eq) => (eq.maThietBi === target.maThietBi ? updatedEq : eq))
      );
      syncDoc('equipment', updatedEq.maThietBi, sanitizeEquipment(updatedEq));
    }

    addAuditLog(
      'Sửa',
      'Lịch bảo trì',
      target.maThietBi,
      `Dời lịch bảo trì ${target.tenThietBi} từ ${oldDate} sang ${newDate} (Trạng thái mới: ${nextStatus})`
    );
  };

  // COMPLETE MAINTENANCE / REPAIR: Differentiate Planned Maintenance vs Repair
  const completeMaintenance = (
    recordData: Omit<MaintenanceHistory, 'id'>,
    options?: { userConfirmedEmail?: boolean }
  ) => {
    const newId = nextUniqueId('HIST');
    const workType = recordData.loaiCongViec || 'Bảo trì theo kế hoạch';
    const reporterUser = (recordData.nguoiLapBaoCao || '').trim() || currentUserRef.current.tenNhanVien;
    const newRecord: MaintenanceHistory = {
      ...recordData,
      loaiCongViec: workType,
      nguoiLapBaoCao: reporterUser,
      id: newId,
    };
    const matchingPlan = maintenancePlans.find((p) => p.maThietBi === recordData.maThietBi);
    const matchingEq = equipment.find((e) => e.maThietBi === recordData.maThietBi);
    const assignerName = matchingPlan?.nguoiGiaoViec || matchingEq?.nguoiGiaoViec;

    const nextHistory = [newRecord, ...maintenanceHistory];
    setMaintenanceHistory(nextHistory);
    syncDoc('maintenance_history', newRecord.id, sanitizeMaintenanceHistory(newRecord));

    if (workType === 'Bảo trì theo kế hoạch') {
      const freq = matchingPlan?.tanSuat || matchingEq?.tanSuat || 'Monthly';
      const nextDate = calculateNextMaintenanceDate(recordData.ngayThucHien, freq);

      const synced = syncPlansWithHistory(maintenancePlans, nextHistory);
      const hasPlanForEq = synced.some((p) => p.maThietBi === recordData.maThietBi);
      let finalPlans = synced;
      if (!hasPlanForEq) {
        const autoNextPlan: MaintenancePlan = {
          id: nextUniqueId('PLAN'),
          maThietBi: recordData.maThietBi,
          tenThietBi: recordData.tenThietBi,
          loaiBaoTri: 'Định kỳ',
          tanSuat: freq,
          ngayBaoTriGanNhat: recordData.ngayThucHien,
          ngayBaoTriTiepTheo: nextDate,
          nguoiPhuTrach: recordData.nguoiThucHien || matchingEq?.nguoiPhuTrach || '',
          nguoiGiaoViec: recordData.nguoiGiaoViec || matchingEq?.nguoiGiaoViec,
          trangThai: getMaintenanceStatus(nextDate),
          ghiChu: `Tạo tự động sau bảo trì ngày ${recordData.ngayThucHien}`,
        };
        finalPlans = [autoNextPlan, ...synced];
      }
      setMaintenancePlans(finalPlans);
      finalPlans
        .filter((p) => p.maThietBi === recordData.maThietBi)
        .forEach((p) => syncDoc('maintenance_plans', p.id, sanitizeMaintenancePlan(p)));

      if (matchingEq) {
        const eqNextDate = calculateNextMaintenanceDate(recordData.ngayThucHien, matchingEq.tanSuat);
        const updatedEq: Equipment = {
          ...matchingEq,
          hanBaoTriTiepTheo: eqNextDate,
          trangThai: recordData.ketQua === 'Chưa đạt' ? 'Đang sửa chữa' : 'Hoạt động',
        };
        setEquipment((prev) =>
          prev.map((eq) => (eq.maThietBi === recordData.maThietBi ? updatedEq : eq))
        );
        syncDoc('equipment', updatedEq.maThietBi, sanitizeEquipment(updatedEq));
      }

      addAuditLog(
        'Hoàn thành',
        'Lịch sử bảo trì',
        recordData.maThietBi,
        `Hoàn tất bảo trì theo kế hoạch cho ${recordData.tenThietBi} (${recordData.ngayThucHien}). Đã lưu lịch sử và tự động tạo kế hoạch bảo trì tiếp theo (${nextDate}).`
      );
    } else {
      // Sửa chữa: Chỉ ghi nhận vào lịch sử thiết bị, KHÔNG tự tạo hay dịch chuyển kế hoạch bảo trì định kỳ
      if (matchingEq) {
        const updatedEq: Equipment = {
          ...matchingEq,
          trangThai: recordData.ketQua === 'Chưa đạt' ? 'Đang sửa chữa' : 'Hoạt động',
        };
        setEquipment((prev) =>
          prev.map((eq) => (eq.maThietBi === recordData.maThietBi ? updatedEq : eq))
        );
        syncDoc('equipment', updatedEq.maThietBi, sanitizeEquipment(updatedEq));
      }

      addAuditLog(
        'Hoàn thành',
        'Lịch sử sửa chữa',
        recordData.maThietBi,
        `Ghi nhận sửa chữa thiết bị ${recordData.tenThietBi} (${recordData.ngayThucHien}) bởi ${reporterUser} vào lịch sử thiết bị (giữ nguyên chu kỳ bảo trì định kỳ).`
      );
    }

    if (emailConfig.enabled && options?.userConfirmedEmail !== false) {
      void notifyCompletionReport({
        module: 'BAO_TRI',
        targetId: recordData.maThietBi,
        targetName: recordData.tenThietBi,
        reporterName: reporterUser,
        assignerName: recordData.nguoiGiaoViec || assignerName,
        result: recordData.ketQua,
        details: `[${workType}] ${recordData.ngayThucHien} • Thực hiện: ${recordData.nguoiThucHien} • Báo cáo bởi: ${reporterUser} • ${recordData.moTaCongViec}`,
        userConfirmed: Boolean(options?.userConfirmedEmail),
      });
    }
  };

  const updateMaintenanceHistory = (updatedRecord: MaintenanceHistory) => {
    const nextHistory = maintenanceHistory.map((h) =>
      h.id === updatedRecord.id ? updatedRecord : h
    );
    const nextPlans = syncPlansWithHistory(maintenancePlans, nextHistory);
    setMaintenanceHistory(nextHistory);
    setMaintenancePlans(nextPlans);
    syncDoc('maintenance_history', updatedRecord.id, sanitizeMaintenanceHistory(updatedRecord));
    nextPlans
      .filter((p) => p.maThietBi === updatedRecord.maThietBi)
      .forEach((p) => syncDoc('maintenance_plans', p.id, sanitizeMaintenancePlan(p)));

    const plannedForEq = nextHistory.filter(
      (h) => h.maThietBi === updatedRecord.maThietBi && getHistoryWorkType(h) === 'Bảo trì theo kế hoạch'
    );
    const latestPlanned = getLatestMaintenanceForEquipment(updatedRecord.maThietBi, plannedForEq);
    if (latestPlanned) {
      const targetEq = equipment.find((eq) => eq.maThietBi === updatedRecord.maThietBi);
      if (targetEq) {
        const updatedEq: Equipment = {
          ...targetEq,
          hanBaoTriTiepTheo: calculateNextMaintenanceDate(
            latestPlanned.ngayThucHien,
            targetEq.tanSuat
          ),
        };
        setEquipment((prevEq) =>
          prevEq.map((eq) => (eq.maThietBi === updatedRecord.maThietBi ? updatedEq : eq))
        );
        syncDoc('equipment', updatedEq.maThietBi, sanitizeEquipment(updatedEq));
      }
    }

    addAuditLog(
      'Sửa',
      'Lịch sử bảo trì',
      updatedRecord.maThietBi,
      `Cập nhật biên bản [${getHistoryWorkType(updatedRecord)}] ${updatedRecord.id} của ${updatedRecord.tenThietBi}`
    );
  };

  const deleteMaintenanceHistory = (id: string) => {
    if (!canDeleteRecords(currentUserRef.current)) return;
    const target = maintenanceHistory.find((h) => h.id === id);
    if (!target) return;

    const nextHistory = maintenanceHistory.filter((h) => h.id !== id);
    const nextPlans = syncPlansWithHistory(maintenancePlans, nextHistory);
    setMaintenanceHistory(nextHistory);
    setMaintenancePlans(nextPlans);
    removeDocCloud('maintenance_history', id);
    nextPlans
      .filter((p) => p.maThietBi === target.maThietBi)
      .forEach((p) => syncDoc('maintenance_plans', p.id, sanitizeMaintenancePlan(p)));

    addAuditLog(
      'Xóa',
      'Lịch sử bảo trì',
      target.maThietBi,
      `Xóa biên bản bảo trì ${id} của ${target.tenThietBi}`
    );
  };

  // Ticket Actions
  const formatNowDateTime = () => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
  };

  const addTicket = (
    ticketData: Omit<Ticket, 'maTicket' | 'ngayTao'>,
    options?: { userConfirmedEmail?: boolean }
  ) => {
    const actor = currentUserRef.current;
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const isCompleted = ticketData.trangThai === 'Hoàn thành';
    const newTicket: Ticket = {
      ...ticketData,
      nguoiPhuTrach: (ticketData.nguoiPhuTrach || '').trim() || actor.tenNhanVien,
      nguoiGiaoViec: (ticketData.nguoiGiaoViec || '').trim() || actor.tenNhanVien,
      nguoiLap: (ticketData.nguoiLap || '').trim() || actor.tenNhanVien,
      ngayHoanThanh: isCompleted ? ticketData.ngayHoanThanh || today : ticketData.ngayHoanThanh,
      nguoiHoanThanh: isCompleted
        ? (ticketData.nguoiHoanThanh || '').trim() || actor.tenNhanVien
        : ticketData.nguoiHoanThanh,
      thoiGianHoanThanh: isCompleted
        ? ticketData.thoiGianHoanThanh || formatNowDateTime()
        : ticketData.thoiGianHoanThanh,
      maTicket: generateMonthlyTicketCode(ticketsRef.current, today),
      ngayTao: today,
    };
    const nextTickets = [newTicket, ...ticketsRef.current];
    ticketsRef.current = nextTickets;
    setTickets(nextTickets);
    syncDoc('tickets', newTicket.maTicket, sanitizeTicket(newTicket));
    addAuditLog('Thêm', 'Tickets', newTicket.maTicket, `Tạo ticket mới: ${newTicket.tieuDe} (Ưu tiên: ${newTicket.mucDoUuTien})`);

    const assigneeEmails = resolveAssigneeEmails(newTicket.nguoiPhuTrach, employees);
    const recipientList = Array.from(
      new Set([...assigneeEmails, emailConfig.primaryRecipient].filter((x): x is string => Boolean(x && x.trim())))
    ).join(', ');

    // Tự động gửi thông báo Email khi có ticket mới (nếu bật hoặc người dùng chọn gửi)
    if (
      options?.userConfirmedEmail === true ||
      (options?.userConfirmedEmail !== false && emailConfig.enabled && emailConfig.notifyOnNewTicket)
    ) {
      const equipInfo = newTicket.maThietBi ? ` [${newTicket.maThietBi}]` : '';
      const subj = `[FACILITY SYSTEM MANAGEMENT - Ticket Mới] ${newTicket.tieuDe} (Ưu tiên: ${newTicket.mucDoUuTien})${equipInfo}`;
      const body = `Kính gửi Trưởng phòng Kỹ thuật & Kỹ sư Phụ trách,\n\nHệ thống FACILITY SYSTEM MANAGEMENT vừa ghi nhận phiếu yêu cầu sự cố / công việc mới tại nhà máy:\n- Mã Ticket: ${newTicket.maTicket}\n- Tiêu đề: ${newTicket.tieuDe}\n- Mức độ ưu tiên: ${newTicket.mucDoUuTien}\n- Thiết bị liên quan: ${newTicket.maThietBi || 'Chung'}\n- Người lập phiếu / Giao việc: ${newTicket.nguoiGiaoViec || newTicket.nguoiLap}\n- Người phụ trách: ${newTicket.nguoiPhuTrach}\n- Ngày tạo: ${today}\n- Mô tả chi tiết: ${newTicket.moTaChiTiet}\n\nVui lòng đăng nhập hệ thống FACILITY SYSTEM MANAGEMENT để điều phối và xử lý kịp thời.\n\nTrân trọng,\n${emailConfig.senderName}`;

      void sendEmailNotification({
        type: 'TICKET_MOI',
        subject: subj,
        body,
        recipient: recipientList || emailConfig.primaryRecipient,
        relatedId: newTicket.maTicket,
        userConfirmed: Boolean(options?.userConfirmedEmail),
      });
    }

    if (
      (options?.userConfirmedEmail === true || (options?.userConfirmedEmail !== false && emailConfig.enabled)) &&
      newTicket.trangThai === 'Hoàn thành'
    ) {
      void notifyCompletionReport({
        module: 'TICKET',
        targetId: newTicket.maTicket,
        targetName: newTicket.tieuDe,
        reporterName: newTicket.nguoiHoanThanh || actor.tenNhanVien,
        assignerName: newTicket.nguoiGiaoViec || newTicket.nguoiLap,
        result: newTicket.ketQua || 'Đã xử lý xong',
        details: newTicket.moTaChiTiet,
        userConfirmed: Boolean(options?.userConfirmedEmail),
      });
    }
  };

  const updateTicket = (ticket: Ticket, options?: { userConfirmedEmail?: boolean }) => {
    const actor = currentUserRef.current;
    const prevTicket = tickets.find((t) => t.maTicket === ticket.maTicket);
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const transitioningToDone =
      ticket.trangThai === 'Hoàn thành' && prevTicket?.trangThai !== 'Hoàn thành';

    const finalizedTicket: Ticket =
      ticket.trangThai === 'Hoàn thành'
        ? {
            ...ticket,
            ngayHoanThanh: ticket.ngayHoanThanh || today,
            nguoiHoanThanh: transitioningToDone
              ? actor.tenNhanVien
              : (ticket.nguoiHoanThanh || '').trim() ||
                prevTicket?.nguoiHoanThanh ||
                actor.tenNhanVien,
            thoiGianHoanThanh: transitioningToDone
              ? formatNowDateTime()
              : ticket.thoiGianHoanThanh || prevTicket?.thoiGianHoanThanh || formatNowDateTime(),
          }
        : ticket;

    setTickets((prev) => prev.map((t) => (t.maTicket === finalizedTicket.maTicket ? finalizedTicket : t)));
    syncDoc('tickets', finalizedTicket.maTicket, sanitizeTicket(finalizedTicket));
    addAuditLog(
      transitioningToDone ? 'Hoàn thành' : 'Sửa',
      'Tickets',
      finalizedTicket.maTicket,
      transitioningToDone
        ? `Hoàn thành ticket ${finalizedTicket.maTicket} (${finalizedTicket.tieuDe}) — Báo cáo bởi ${finalizedTicket.nguoiHoanThanh}`
        : `Cập nhật trạng thái ticket: ${finalizedTicket.trangThai}`
    );

    const canSend =
      options?.userConfirmedEmail === true ||
      (options?.userConfirmedEmail !== false && emailConfig.enabled);

    if (
      canSend &&
      prevTicket &&
      prevTicket.nguoiPhuTrach !== finalizedTicket.nguoiPhuTrach &&
      finalizedTicket.nguoiPhuTrach
    ) {
      const targetEmails = resolveAssigneeEmails(
        finalizedTicket.nguoiPhuTrach,
        employees,
        emailConfig.primaryRecipient
      );
      const targetEmail = targetEmails.join(', ') || emailConfig.primaryRecipient;
      void sendEmailNotification({
        type: 'GIAO_VIEC',
        subject: `[FACILITY SYSTEM MANAGEMENT - Giao Việc Ticket] ${finalizedTicket.maTicket}: ${finalizedTicket.tieuDe}`,
        body: `Kính gửi ${finalizedTicket.nguoiPhuTrach},\n\nBạn vừa được phân công phụ trách xử lý Ticket trên hệ thống FACILITY SYSTEM MANAGEMENT:\n- Mã Ticket: ${finalizedTicket.maTicket}\n- Tiêu đề: ${finalizedTicket.tieuDe}\n- Mức độ ưu tiên: ${finalizedTicket.mucDoUuTien}\n- Người giao việc: ${finalizedTicket.nguoiGiaoViec || actor.tenNhanVien}\n- Nội dung: ${finalizedTicket.moTaChiTiet}\n\nTrân trọng,\n${emailConfig.senderName}`,
        recipient: targetEmail,
        relatedId: finalizedTicket.maTicket,
        userConfirmed: Boolean(options?.userConfirmedEmail),
      });
    }

    if (canSend && transitioningToDone) {
      void notifyCompletionReport({
        module: 'TICKET',
        targetId: finalizedTicket.maTicket,
        targetName: finalizedTicket.tieuDe,
        reporterName: finalizedTicket.nguoiHoanThanh || actor.tenNhanVien,
        assignerName: finalizedTicket.nguoiGiaoViec || finalizedTicket.nguoiLap,
        result: finalizedTicket.ketQua || 'Hoàn thành xử lý sự cố',
        details: finalizedTicket.moTaChiTiet,
        userConfirmed: Boolean(options?.userConfirmedEmail),
      });
    }
  };

  const deleteTicket = (maTicket: string) => {
    if (!canDeleteRecords(currentUserRef.current)) return;
    setTickets((prev) => prev.filter((t) => t.maTicket !== maTicket));
    removeDocCloud('tickets', maTicket);
    addAuditLog('Xóa', 'Tickets', maTicket, `Xóa ticket: ${maTicket}`);
  };

  // Spare Parts Actions
  const addSparePart = (part: SparePart) => {
    setSpareParts((prev) => [part, ...prev]);
    syncDoc('spare_parts', part.maVatTu, sanitizeSparePart(part));
    addAuditLog('Thêm', 'Kho vật tư', part.maVatTu, `Thêm vật tư mới: ${part.tenVatTu} (Tồn: ${part.tonThucTe})`);
  };

  const updateSparePart = (part: SparePart) => {
    setSpareParts((prev) => prev.map((p) => (p.maVatTu === part.maVatTu ? part : p)));
    syncDoc('spare_parts', part.maVatTu, sanitizeSparePart(part));
    addAuditLog('Sửa', 'Kho vật tư', part.maVatTu, `Cập nhật thông tin vật tư: ${part.tenVatTu}`);
  };

  const deleteSparePart = (maVatTu: string) => {
    if (!canDeleteRecords(currentUserRef.current)) return;
    setSpareParts((prev) => prev.filter((p) => p.maVatTu !== maVatTu));
    removeDocCloud('spare_parts', maVatTu);
    addAuditLog('Xóa', 'Kho vật tư', maVatTu, `Xóa vật tư: ${maVatTu}`);
  };

  // Stock In / Out Actions: Auto deduct / add to spare parts inventory!
  const createStockTransaction = (txData: Omit<StockTransaction, 'transId'>) => {
    const newId = nextUniqueId('TR');
    const newTx: StockTransaction = {
      ...txData,
      transId: newId,
    };
    setStockTransactions((prev) => [newTx, ...prev]);
    syncDoc('stock_transactions', newTx.transId, sanitizeStockTx(newTx));

    const targetPart = spareParts.find((sp) => sp.maVatTu === txData.maVatTu);
    if (targetPart) {
      const updatedPart: SparePart = {
        ...targetPart,
        tonThucTe: applyStockTransaction(targetPart.tonThucTe, txData.loaiGD, txData.soLuong),
      };
      setSpareParts((prev) => prev.map((sp) => (sp.maVatTu === txData.maVatTu ? updatedPart : sp)));
      syncDoc('spare_parts', updatedPart.maVatTu, sanitizeSparePart(updatedPart));
    }

    const actionType = txData.loaiGD === 'Xuất kho sử dụng' ? 'Xuất kho' : 'Nhập kho';
    addAuditLog(
      actionType,
      'Kho xuất nhập',
      txData.maVatTu,
      `${txData.loaiGD} ${txData.soLuong} cái cho thiết bị: ${txData.thietBiSuDung || 'Kho chung'}`
    );
  };

  // Power 10 Days Actions
  const addPower10DaysRecord = (record: Omit<Power10Days, 'id'>) => {
    const newRec: Power10Days = {
      ...record,
      id: nextUniqueId('POW'),
    };
    setPower10Days((prev) => [newRec, ...prev]);
    syncDoc('power_10days', newRec.id, sanitizePower10Days(newRec));
    addAuditLog('Chốt số', 'Điện 10 Ngày', newRec.chuKy, `Ghi nhận dữ liệu điện 10 ngày chu kỳ: ${newRec.chuKy}`);
  };

  const updatePower10DaysRecord = (record: Power10Days) => {
    if (!isAdminLevel(currentUserRef.current)) return;
    setPower10Days((prev) => prev.map((r) => (r.id === record.id ? record : r)));
    syncDoc('power_10days', record.id, sanitizePower10Days(record));
    addAuditLog('Sửa', 'Điện 10 Ngày', record.chuKy, `Cập nhật số liệu điện chu kỳ: ${record.chuKy}`);
  };

  const deletePower10DaysRecord = (id: string) => {
    if (!isAdminLevel(currentUserRef.current)) return;
    const target = power10Days.find((r) => r.id === id);
    setPower10Days((prev) => prev.filter((r) => r.id !== id));
    removeDocCloud('power_10days', id);
    addAuditLog('Xóa', 'Điện 10 Ngày', target?.chuKy || id, `Xóa bản ghi chu kỳ điện 10 ngày: ${target?.chuKy || id}`);
  };

  // Water Monthly Actions
  const addWaterMonthlyRecord = (record: WaterMonthly) => {
    setWaterMonthly((prev) => [record, ...prev]);
    syncDoc('water_monthly', record.month, sanitizeWaterMonthly(record));
    addAuditLog('Chốt số', 'Nước Tháng', record.month, `Ghi nhận số liệu nước tháng: ${record.month}`);
  };

  const updateWaterMonthlyRecord = (record: WaterMonthly) => {
    if (!isAdminLevel(currentUserRef.current)) return;
    setWaterMonthly((prev) => prev.map((r) => (r.month === record.month ? record : r)));
    syncDoc('water_monthly', record.month, sanitizeWaterMonthly(record));
    addAuditLog('Sửa', 'Nước Tháng', record.month, `Cập nhật số liệu nước tháng: ${record.month}`);
  };

  const deleteWaterMonthlyRecord = (month: string) => {
    if (!isAdminLevel(currentUserRef.current)) return;
    setWaterMonthly((prev) => prev.filter((r) => r.month !== month));
    removeDocCloud('water_monthly', month);
    addAuditLog('Xóa', 'Nước Tháng', month, `Xóa bản ghi nước tháng: ${month}`);
  };

  // Meter Reading Actions (auto consumption calculation)
  const addMeterReading = (readingData: Omit<MeterReading, 'id' | 'tieuThu'>) => {
    const consumption = calculateMeterConsumption(readingData.chiSoCu, readingData.chiSoMoi);
    const newReading: MeterReading = {
      ...readingData,
      id: nextUniqueId('MET'),
      tieuThu: consumption,
    };
    setMeterReadings((prev) => [newReading, ...prev]);
    syncDoc('meter_readings', newReading.id, sanitizeMeterReading(newReading));
    addAuditLog(
      'Chốt số',
      'Chốt Điện Nước',
      readingData.tenDongHo,
      `Chốt số đồng hồ ${readingData.tenDongHo}: Tiêu thụ ${consumption} ${readingData.donVi}`
    );
  };

  const addBatchMeterReadings = (readingsData: Omit<MeterReading, 'id' | 'tieuThu'>[]) => {
    if (!readingsData.length) return;
    const newItems: MeterReading[] = readingsData.map((item) => {
      const consumption = calculateMeterConsumption(item.chiSoCu, item.chiSoMoi);
      return {
        ...item,
        id: nextUniqueId('MET'),
        tieuThu: consumption,
      };
    });
    setMeterReadings((prev) => [...newItems, ...prev]);
    newItems.forEach((item) => syncDoc('meter_readings', item.id, sanitizeMeterReading(item)));
    addAuditLog(
      'Chốt số',
      'Chốt Điện Nước',
      `${readingsData.length} đồng hồ`,
      `Chốt số đồng loạt ${readingsData.length} đồng hồ cho ngày ${readingsData[0]?.ngayChot || 'hôm nay'}`
    );
  };

  const updateMeterReading = (reading: MeterReading) => {
    if (!isAdminLevel(currentUserRef.current)) return;
    const consumption = calculateMeterConsumption(reading.chiSoCu, reading.chiSoMoi);
    const normalized: MeterReading = {
      ...reading,
      tieuThu: consumption,
    };
    setMeterReadings((prev) => prev.map((r) => (r.id === normalized.id ? normalized : r)));
    syncDoc('meter_readings', normalized.id, sanitizeMeterReading(normalized));
    addAuditLog(
      'Sửa',
      'Chốt Điện Nước',
      normalized.tenDongHo,
      `Admin cập nhật chỉ số ${normalized.tenDongHo} (${normalized.ngayChot}): Cũ ${normalized.chiSoCu} -> Mới ${normalized.chiSoMoi} (Tiêu thụ ${consumption} ${normalized.donVi})`
    );
  };

  const deleteMeterReading = (id: string) => {
    if (!isAdminLevel(currentUserRef.current)) return;
    const target = meterReadings.find((r) => r.id === id);
    setMeterReadings((prev) => prev.filter((r) => r.id !== id));
    removeDocCloud('meter_readings', id);
    addAuditLog(
      'Xóa',
      'Chốt Điện Nước',
      target?.tenDongHo || id,
      `Admin xóa bản ghi chỉ số ${target?.tenDongHo || id} (${target?.ngayChot || ''})`
    );
  };

  const updateTariffConfig = (cfg: Partial<EnergyTariffConfig>) => {
    const nextCfg: EnergyTariffConfig = {
      ...DEFAULT_ENERGY_TARIFF_CONFIG,
      ...tariffConfig,
      ...cfg,
    };
    setTariffConfig(nextCfg);
    syncDoc('settings', 'tariff_config', {
      key: 'tariff_config',
      payload: nextCfg as unknown as Record<string, unknown>,
    });
    addAuditLog(
      'Sửa',
      'Cấu hình Đơn Giá',
      'Biểu giá Điện - Nước',
      'Cập nhật biểu giá năng lượng hoặc tỷ giá USD/VNĐ'
    );
  };

  // Cost Actions
  const addCostRecord = (costData: Omit<CostRecord, 'idChiPhi'>) => {
    const newCost: CostRecord = {
      ...costData,
      idChiPhi: nextUniqueId('CP'),
    };
    setCostRecords((prev) => [newCost, ...prev]);
    syncDoc('cost_records', newCost.idChiPhi, sanitizeCostRecord(newCost));
    addAuditLog('Thêm', 'Quản lý chi phí', newCost.idChiPhi, `Ghi nhận chi phí: ${newCost.phanLoai} (${newCost.soTienVND.toLocaleString()} đ)`);
  };

  const updateCostRecord = (cost: CostRecord) => {
    setCostRecords((prev) => prev.map((c) => (c.idChiPhi === cost.idChiPhi ? cost : c)));
    syncDoc('cost_records', cost.idChiPhi, sanitizeCostRecord(cost));
    addAuditLog('Sửa', 'Quản lý chi phí', cost.idChiPhi, `Cập nhật chi phí ${cost.idChiPhi}: Trạng thái ${cost.trangThai}`);
  };

  const deleteCostRecord = (idChiPhi: string) => {
    setCostRecords((prev) => prev.filter((c) => c.idChiPhi !== idChiPhi));
    removeDocCloud('cost_records', idChiPhi);
    addAuditLog('Xóa', 'Quản lý chi phí', idChiPhi, `Xóa chi phí: ${idChiPhi}`);
  };

  // Employees & Current User
  const setCurrentUser = (emp: Employee) => {
    applyCurrentUser(emp, true);
    addAuditLog(
      'Đăng nhập',
      'Hệ thống',
      emp.maNhanVien,
      `Người dùng ${emp.tenNhanVien} (${emp.maNhanVien} - ${emp.chucVu}) đăng nhập vào hệ thống`,
      emp
    );
  };

  const addEmployee = (emp: Employee) => {
    const nextEmployees = [...employeesRef.current, emp];
    setEmployees(nextEmployees);
    syncDoc('employees_public', emp.maNhanVien, sanitizeEmployeePublic(emp), nextEmployees);
    syncDoc('employees_private', emp.maNhanVien, sanitizeEmployeePrivate(emp), nextEmployees);
    const mail = (emp.email || '').trim().toLowerCase();
    if (
      cloudUserRef.current?.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL &&
      mail &&
      isValidEmailFormat(mail) &&
      !isPlaceholderEmail(mail)
    ) {
      void propagateAllowedEmails(buildAllowedEmails(nextEmployees, cloudUserRef.current.email));
    }
    addAuditLog('Thêm', 'Nhân viên', emp.maNhanVien, `Thêm nhân sự mới: ${emp.tenNhanVien} (${emp.chucVu})`);
  };

  const updateEmployee = (emp: Employee) => {
    const actor = currentUserRef.current;
    const actorIsAdmin = isAdminLevel(actor);
    const targetCode = emp.maNhanVien.trim().toUpperCase();
    const isSelf = targetCode === actor.maNhanVien.trim().toUpperCase();
    if (!actorIsAdmin && !isSelf) {
      return;
    }

    const prevEmp = employeesRef.current.find(
      (e) => e.maNhanVien.trim().toUpperCase() === targetCode
    );
    const effectiveEmp: Employee = actorIsAdmin
      ? emp
      : {
          ...(prevEmp || actor),
          tenNhanVien: (emp.tenNhanVien || (prevEmp || actor).tenNhanVien).trim(),
          anhDaiDien: emp.anhDaiDien,
          gioiTinh: emp.gioiTinh,
          ngaySinh: emp.ngaySinh,
          queQuan: emp.queQuan,
          diaChiThuongTru: emp.diaChiThuongTru,
          soDienThoai: emp.soDienThoai,
          soCCCD: emp.soCCCD,
          ngayCapCCCD: emp.ngayCapCCCD,
          noiCapCCCD: emp.noiCapCCCD,
          trinhDoHocVan: emp.trinhDoHocVan,
          tinhTrangHonNhan: emp.tinhTrangHonNhan,
          chuyenMon: emp.chuyenMon,
          nguoiLienHeKhanCap: emp.nguoiLienHeKhanCap,
          sdtKhanCap: emp.sdtKhanCap,
          ghiChuHoSo: emp.ghiChuHoSo,
        };

    const nextEmployees = employeesRef.current.map((e) =>
      e.maNhanVien.trim().toUpperCase() === targetCode ? effectiveEmp : e
    );
    employeesRef.current = nextEmployees;
    setEmployees(nextEmployees);
    saveStorage('employees', nextEmployees);
    if (isSelf) {
      applyCurrentUser(effectiveEmp, false);
    }

    const isBootAdmin =
      (cloudUserRef.current?.email || '').trim().toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;
    if (actorIsAdmin && (!cloudUserRef.current || isBootAdmin)) {
      syncDoc('employees_public', effectiveEmp.maNhanVien, sanitizeEmployeePublic(effectiveEmp), nextEmployees);
      syncDoc('employees_private', effectiveEmp.maNhanVien, sanitizeEmployeePrivate(effectiveEmp), nextEmployees);
    } else if (isSelf) {
      syncDoc('employees_public', effectiveEmp.maNhanVien, sanitizeEmployeeSelfPublic(effectiveEmp), nextEmployees);
      syncDoc('employees_private', effectiveEmp.maNhanVien, sanitizeEmployeeSelfPrivate(effectiveEmp), nextEmployees);
    }

    const oldMail = (prevEmp?.email || '').trim().toLowerCase();
    const newMail = (effectiveEmp.email || '').trim().toLowerCase();
    if (
      actorIsAdmin &&
      isBootAdmin &&
      oldMail !== newMail &&
      newMail &&
      isValidEmailFormat(newMail) &&
      !isPlaceholderEmail(newMail)
    ) {
      void propagateAllowedEmails(buildAllowedEmails(nextEmployees, cloudUserRef.current?.email));
    }
    addAuditLog('Sửa', 'Nhân viên', effectiveEmp.maNhanVien, `Cập nhật hồ sơ nhân viên: ${effectiveEmp.tenNhanVien}`);
  };

  // Documents / SOPs / Checklists Actions
  const addDocument = (docData: Omit<FacilityDocument, 'id'>) => {
    const newDoc: FacilityDocument = {
      ...docData,
      id: nextUniqueId('DOC'),
    };
    setDocuments((prev) => [newDoc, ...prev]);
    syncDoc('documents', newDoc.id, sanitizeDocument(newDoc));
    addAuditLog('Thêm', 'Tài liệu & SOP', newDoc.maTaiLieu, `Thêm tài liệu mới: ${newDoc.tieuDe}`);
  };

  const updateDocument = (docItem: FacilityDocument) => {
    setDocuments((prev) => prev.map((d) => (d.id === docItem.id ? docItem : d)));
    syncDoc('documents', docItem.id, sanitizeDocument(docItem));
    addAuditLog('Sửa', 'Tài liệu & SOP', docItem.maTaiLieu, `Cập nhật tài liệu: ${docItem.tieuDe}`);
  };

  const deleteDocument = (id: string) => {
    if (!canDeleteRecords(currentUserRef.current)) return;
    const target = documents.find((d) => d.id === id);
    setDocuments((prev) => prev.filter((d) => d.id !== id));
    removeDocCloud('documents', id);
    addAuditLog('Xóa', 'Tài liệu & SOP', target?.maTaiLieu || id, `Xóa tài liệu: ${target?.tieuDe || id}`);
  };

  // Project Management Actions
  const addProject = (projectData: Omit<FacilityProject, 'id'>) => {
    const newProject: FacilityProject = {
      ...projectData,
      id: nextUniqueId('PRJ'),
    };
    setProjects((prev) => [newProject, ...prev]);
    syncDoc('projects', newProject.id, sanitizeProject(newProject));
    addAuditLog('Thêm', 'Quản Lý Dự Án', newProject.maDuAn, `Tạo dự án mới: ${newProject.tenDuAn}`);
  };

  const updateProject = (project: FacilityProject) => {
    setProjects((prev) => prev.map((p) => (p.id === project.id ? project : p)));
    syncDoc('projects', project.id, sanitizeProject(project));
    addAuditLog('Sửa', 'Quản Lý Dự Án', project.maDuAn, `Cập nhật dự án: ${project.tenDuAn} (${project.trangThai})`);
  };

  const deleteProject = (id: string) => {
    if (!canDeleteRecords(currentUserRef.current)) return;
    const target = projects.find((p) => p.id === id);
    setProjects((prev) => prev.filter((p) => p.id !== id));
    removeDocCloud('projects', id);
    addAuditLog('Xóa', 'Quản Lý Dự Án', target?.maDuAn || id, `Xóa dự án: ${target?.tenDuAn || id}`);
  };

  // Daily Start-Of-Day Area Checks ("Công Việc Đầu Ngày")
  const updateMorningCheckTemplate = (
    area: DailyInspectionArea,
    template: MorningCheckAreaTemplate,
    applyToPendingChecks = false
  ) => {
    if (!canManageMaintenancePlans(currentUserRef.current)) return;
    const normalized: MorningCheckAreaTemplate = {
      khuVuc: area,
      tieuDe: template.tieuDe.trim() || DEFAULT_MORNING_CHECK_TEMPLATES[area].tieuDe,
      moTaCongViec: template.moTaCongViec.trim() || DEFAULT_MORNING_CHECK_TEMPLATES[area].moTaCongViec,
      hanHoanThanh: template.hanHoanThanh.trim() || DEFAULT_MORNING_CHECK_TEMPLATES[area].hanHoanThanh,
      nguoiMacDinh: (template.nguoiMacDinh || '').trim(),
    };
    const nextTemplates: MorningCheckTemplatesMap = {
      ...morningCheckTemplates,
      [area]: normalized,
    };
    setMorningCheckTemplates(nextTemplates);
    syncDoc('settings', 'morning_check_templates', {
      key: 'morning_check_templates',
      payload: nextTemplates as unknown as Record<string, unknown>,
    });

    if (applyToPendingChecks) {
      const updatedDocs: DailyAreaCheck[] = [];
      const nextList = dailyAreaChecksRef.current.map((c) => {
        if (c.khuVuc === area && c.trangThai !== 'Đã hoàn thành') {
          const nextItem: DailyAreaCheck = {
            ...c,
            tieuDe: normalized.tieuDe,
            moTaCongViec: normalized.moTaCongViec,
            hanHoanThanh: normalized.hanHoanThanh,
          };
          updatedDocs.push(nextItem);
          recentLocalDailyCheckMutationsRef.current.set(nextItem.id, {
            item: nextItem,
            ts: Date.now(),
          });
          return nextItem;
        }
        return c;
      });
      dailyAreaChecksRef.current = nextList;
      setDailyAreaChecks(nextList);
      updatedDocs.forEach((docItem) => {
        syncDoc('daily_area_checks', docItem.id, sanitizeDailyAreaCheck(docItem));
      });
    }

    addAuditLog(
      'Sửa',
      'Công Việc Đầu Ngày',
      `Mẫu ${area}`,
      `Cập nhật công việc mẫu khu vực ${area}${applyToPendingChecks ? ' và đồng bộ vào các phiếu đang chờ' : ''}`
    );
  };

  const resetMorningCheckTemplates = () => {
    if (!canManageMaintenancePlans(currentUserRef.current)) return;
    setMorningCheckTemplates(DEFAULT_MORNING_CHECK_TEMPLATES);
    syncDoc('settings', 'morning_check_templates', {
      key: 'morning_check_templates',
      payload: DEFAULT_MORNING_CHECK_TEMPLATES as unknown as Record<string, unknown>,
    });
    addAuditLog(
      'Cập nhật',
      'Công Việc Đầu Ngày',
      'Công việc mẫu',
      'Khôi phục 3 mẫu công việc đầu ngày về thiết lập mặc định'
    );
  };

  const saveMonthlyBoardReport = (
    record: MonthlyBoardReportRecord,
    defaults?: {
      defaultBoardRecipients?: string;
      defaultCcRecipients?: string;
      defaultReportConfig?: MonthlyBoardReportsStore['defaultReportConfig'];
    }
  ) => {
    if (!canViewCosts(currentUserRef.current)) return;
    const cleanedRecord: MonthlyBoardReportRecord = {
      ...record,
      month: record.month.trim(),
      reportTitle: record.reportTitle.trim(),
      preparedBy: record.preparedBy.trim() || currentUserRef.current.tenNhanVien,
      reviewerName: record.reviewerName?.trim() || undefined,
      boardRecipients: record.boardRecipients.trim(),
      ccRecipients: record.ccRecipients?.trim() || undefined,
      highlights: record.highlights.slice(0, 6000),
      risksAndIssues: record.risksAndIssues.slice(0, 6000),
      nextMonthPlan: record.nextMonthPlan.slice(0, 6000),
      directorFeedback: record.directorFeedback?.slice(0, 3000) || undefined,
      customNotesTitle: record.customNotesTitle?.trim().slice(0, 200) || undefined,
      customNotesContent: record.customNotesContent?.slice(0, 6000) || undefined,
      updatedAt: record.updatedAt || new Date().toISOString(),
    };

    setMonthlyBoardReports((prev) => {
      const nextStore: MonthlyBoardReportsStore = {
        defaultBoardRecipients:
          defaults?.defaultBoardRecipients !== undefined
            ? defaults.defaultBoardRecipients.trim()
            : prev.defaultBoardRecipients,
        defaultCcRecipients:
          defaults?.defaultCcRecipients !== undefined
            ? defaults.defaultCcRecipients.trim()
            : prev.defaultCcRecipients,
        defaultReportConfig:
          defaults?.defaultReportConfig !== undefined
            ? defaults.defaultReportConfig
            : prev.defaultReportConfig,
        reportsByMonth: {
          ...prev.reportsByMonth,
          [cleanedRecord.month]: cleanedRecord,
        },
      };
      syncDoc('settings', 'monthly_board_reports', {
        key: 'monthly_board_reports',
        payload: nextStore as unknown as Record<string, unknown>,
      });
      return nextStore;
    });

    addAuditLog(
      'Cập nhật',
      'Báo Cáo Tháng',
      `Kỳ ${cleanedRecord.month}`,
      `Lưu báo cáo tháng ${cleanedRecord.month} (${cleanedRecord.status})`
    );
  };

  const deleteMonthlyBoardReport = (month: string) => {
    if (!isAdminLevel(currentUserRef.current)) return;
    setMonthlyBoardReports((prev) => {
      const nextReports = { ...prev.reportsByMonth };
      delete nextReports[month];
      const nextStore: MonthlyBoardReportsStore = {
        ...prev,
        reportsByMonth: nextReports,
      };
      syncDoc('settings', 'monthly_board_reports', {
        key: 'monthly_board_reports',
        payload: nextStore as unknown as Record<string, unknown>,
      });
      return nextStore;
    });
    addAuditLog(
      'Xóa',
      'Báo Cáo Tháng',
      `Kỳ ${month}`,
      `Xóa bản lưu báo cáo tháng ${month} khỏi lịch sử`
    );
  };

  // --- UTILITY CONNECTIVITY ACTIONS ---
  const syncUtilityConnectivityToCloud = (items: UtilityConnectivityItem[]) => {
    syncDoc('settings', 'utility_connectivity', {
      key: 'utility_connectivity',
      payload: {
        items,
        updatedAt: new Date().toISOString(),
      },
    });
  };

  const addUtilityConnectivity = (
    item: Omit<UtilityConnectivityItem, 'id'>
  ): UtilityConnectivityItem => {
    const newItem: UtilityConnectivityItem = {
      ...item,
      id: nextUniqueId('CONN'),
    };
    setUtilityConnectivity((prev) => {
      const next = [newItem, ...prev];
      syncUtilityConnectivityToCloud(next);
      return next;
    });
    addAuditLog(
      'Thêm',
      'Đấu Nối Utility',
      newItem.tenMay,
      `Thêm sơ đồ đấu nối ${newItem.tenMay} (Tủ: ${newItem.dbPanel}, ${newItem.voltages.join('/') || 'N/A'})`
    );
    return newItem;
  };

  const updateUtilityConnectivity = (item: UtilityConnectivityItem) => {
    setUtilityConnectivity((prev) => {
      const next = prev.map((existing) => (existing.id === item.id ? item : existing));
      syncUtilityConnectivityToCloud(next);
      return next;
    });
    addAuditLog(
      'Sửa',
      'Đấu Nối Utility',
      item.tenMay,
      `Cập nhật thông số đấu nối ${item.tenMay} (Tủ: ${item.dbPanel}, Trạng thái: ${item.trangThai})`
    );
  };

  const deleteUtilityConnectivity = (id: string) => {
    if (!canDeleteRecords(currentUserRef.current)) return;
    let removedName = id;
    setUtilityConnectivity((prev) => {
      const found = prev.find((x) => x.id === id);
      if (found) removedName = found.tenMay;
      const next = prev.filter((x) => x.id !== id);
      syncUtilityConnectivityToCloud(next);
      return next;
    });
    addAuditLog('Xóa', 'Đấu Nối Utility', removedName, `Xóa bản ghi đấu nối Utility ${removedName}`);
  };

  const replaceUtilityConnectivity = (items: UtilityConnectivityItem[], sourceLabel = 'Import CSV') => {
    setUtilityConnectivity(items);
    syncUtilityConnectivityToCloud(items);
    addAuditLog(
      'Cập nhật',
      'Đấu Nối Utility',
      `${items.length} thiết bị`,
      `Nạp mới danh sách đấu nối Utility (${items.length} thiết bị) từ ${sourceLabel}`
    );
  };

  // --- COMPRESSOR RUNTIME & CONSUMABLE REPLACEMENT ACTIONS ---
  const syncCompressorRuntimeToCloud = (store: CompressorRuntimeStore) => {
    syncDoc('settings', 'compressor_runtime', {
      key: 'compressor_runtime',
      payload: store as unknown as Record<string, unknown>,
    });
  };

  const upsertCompressorMonthlyLog = (log: CompressorMonthlyLog) => {
    const normalizedLog: CompressorMonthlyLog = {
      ...log,
      id: log.id || `MNK-LOG-${log.month}`,
      recordedBy: log.recordedBy || currentUserRef.current.tenNhanVien,
    };
    setCompressorRuntime((prev) => {
      const existsIdx = prev.monthlyLogs.findIndex(
        (l) => l.id === normalizedLog.id || l.month === normalizedLog.month
      );
      const nextLogs =
        existsIdx >= 0
          ? prev.monthlyLogs.map((l, idx) => (idx === existsIdx ? normalizedLog : l))
          : [...prev.monthlyLogs, normalizedLog];
      nextLogs.sort((a, b) => a.month.localeCompare(b.month));
      const nextStore: CompressorRuntimeStore = {
        ...prev,
        monthlyLogs: nextLogs,
        updatedAt: new Date().toISOString(),
      };
      syncCompressorRuntimeToCloud(nextStore);
      return nextStore;
    });
    addAuditLog(
      'Chốt số',
      'Giờ Chạy MNK',
      `Kỳ ${normalizedLog.month}`,
      `Ghi nhận chỉ số giờ chạy hệ thống máy nén khí tháng ${normalizedLog.month}`
    );
  };

  const deleteCompressorMonthlyLog = (id: string) => {
    if (!canDeleteRecords(currentUserRef.current)) return;
    setCompressorRuntime((prev) => {
      const nextStore: CompressorRuntimeStore = {
        ...prev,
        monthlyLogs: prev.monthlyLogs.filter((l) => l.id !== id),
        updatedAt: new Date().toISOString(),
      };
      syncCompressorRuntimeToCloud(nextStore);
      return nextStore;
    });
    addAuditLog('Xóa', 'Giờ Chạy MNK', id, `Xóa bản ghi giờ chạy MNK ${id}`);
  };

  const recordCompressorReplacement = (params: {
    machineKey: string;
    date: string;
    consumable: CompressorConsumableType;
    runningHoursAtChange?: number | null;
    newIntervalH?: number;
    sparePartCode?: string;
    quantityUsed?: number;
    deductStock?: boolean;
    createMaintenanceHistory?: boolean;
    note?: string;
  }) => {
    const consumableMeta = CONSUMABLE_META[params.consumable];
    const intervalH = params.newIntervalH || consumableMeta.defaultIntervalH;
    const newEvent: CompressorReplacementEvent = {
      id: nextUniqueId('MNK-REP'),
      machineKey: params.machineKey,
      date: params.date || getTodayISODate(),
      consumable: params.consumable,
      runningHoursAtChange: params.runningHoursAtChange ?? null,
      newIntervalH: intervalH,
      sparePartCode: params.sparePartCode || undefined,
      quantityUsed: params.quantityUsed || 1,
      note: params.note?.trim() || undefined,
      performedBy: currentUserRef.current.tenNhanVien,
    };

    const spec = compressorRuntime.unitSpecs.find((u) => u.machineKey === params.machineKey);

    setCompressorRuntime((prev) => {
      const sortedLogs = [...prev.monthlyLogs].sort((a, b) => a.month.localeCompare(b.month));
      if (sortedLogs.length > 0 && params.consumable !== 'thermostatValve') {
        const lastIdx = sortedLogs.length - 1;
        const lastLog = sortedLogs[lastIdx];
        const prevReading = lastLog.readings[params.machineKey] || {
          runningHours: params.runningHoursAtChange ?? null,
          loadHours: null,
        };
        const updatedReading = { ...prevReading };
        if (
          typeof params.runningHoursAtChange === 'number' &&
          (updatedReading.runningHours === null ||
            params.runningHoursAtChange > updatedReading.runningHours)
        ) {
          updatedReading.runningHours = params.runningHoursAtChange;
        }
        if (params.consumable === 'oil') updatedReading.oilRemainingH = intervalH;
        if (params.consumable === 'airFilter') updatedReading.airFilterRemainingH = intervalH;
        if (params.consumable === 'oilFilter') updatedReading.oilFilterRemainingH = intervalH;
        if (params.consumable === 'oilSeparator') updatedReading.oilSeparatorRemainingH = intervalH;

        sortedLogs[lastIdx] = {
          ...lastLog,
          readings: {
            ...lastLog.readings,
            [params.machineKey]: updatedReading,
          },
        };
      }

      const nextEvents = [newEvent, ...prev.replacementEvents].sort((a, b) =>
        b.date.localeCompare(a.date)
      );
      const nextStore: CompressorRuntimeStore = {
        ...prev,
        monthlyLogs: sortedLogs,
        replacementEvents: nextEvents,
        updatedAt: new Date().toISOString(),
      };
      syncCompressorRuntimeToCloud(nextStore);
      return nextStore;
    });

    // Optional: deduct linked spare part from Kho Phụ Tùng
    if (params.deductStock && params.sparePartCode && (params.quantityUsed || 1) > 0) {
      createStockTransaction({
        ngay: newEvent.date,
        loaiGD: 'Xuất kho sử dụng',
        maVatTu: params.sparePartCode,
        thietBiSuDung: spec ? `${spec.equipmentCode} (${spec.machineKey})` : params.machineKey,
        soLuong: params.quantityUsed || 1,
        nguoiThucHien: currentUserRef.current.tenNhanVien,
        ghiChu: `Thay ${consumableMeta.label} cho ${params.machineKey} (chu kỳ ${intervalH}h)${params.note ? ` - ${params.note}` : ''}`,
      });
    }

    // Optional: log into Maintenance History
    if (params.createMaintenanceHistory && spec) {
      const historyRecord: MaintenanceHistory = {
        id: nextUniqueId('MH'),
        maThietBi: spec.equipmentCode,
        tenThietBi: spec.displayName,
        loaiCongViec: 'Bảo trì theo kế hoạch',
        ngayThucHien: newEvent.date,
        nguoiThucHien: currentUserRef.current.tenNhanVien,
        moTaCongViec: `Thay thế ${consumableMeta.label} (${params.machineKey}) — chu kỳ mới ${intervalH.toLocaleString('vi-VN')}h${params.runningHoursAtChange ? ` tại mốc ${params.runningHoursAtChange.toLocaleString('vi-VN')}h` : ''}${params.sparePartCode ? `, mã kho: ${params.sparePartCode}` : ''}${params.note ? `. Ghi chú: ${params.note}` : ''}`,
        thoiGianDungMay: 30,
        ketQua: 'Đạt',
        nguoiLapBaoCao: currentUserRef.current.tenNhanVien,
      };
      setMaintenanceHistory((prev) => [historyRecord, ...prev]);
      syncDoc('maintenance_history', historyRecord.id, sanitizeMaintenanceHistory(historyRecord));
    }

    addAuditLog(
      'Hoàn thành',
      'Giờ Chạy MNK',
      params.machineKey,
      `Xác nhận thay ${consumableMeta.label} cho ${params.machineKey} (đặt lại ${intervalH}h)${params.deductStock && params.sparePartCode ? `, xuất kho ${params.sparePartCode}` : ''}`
    );
  };

  const deleteCompressorReplacementEvent = (id: string) => {
    if (!canDeleteRecords(currentUserRef.current)) return;
    setCompressorRuntime((prev) => {
      const nextStore: CompressorRuntimeStore = {
        ...prev,
        replacementEvents: prev.replacementEvents.filter((e) => e.id !== id),
        updatedAt: new Date().toISOString(),
      };
      syncCompressorRuntimeToCloud(nextStore);
      return nextStore;
    });
    addAuditLog('Xóa', 'Giờ Chạy MNK', id, `Xóa lịch sử thay vật tư MNK ${id}`);
  };

  const updateCompressorUnitSpec = (spec: CompressorUnitSpec) => {
    setCompressorRuntime((prev) => {
      const nextStore: CompressorRuntimeStore = {
        ...prev,
        unitSpecs: prev.unitSpecs.map((u) => (u.machineKey === spec.machineKey ? spec : u)),
        updatedAt: new Date().toISOString(),
      };
      syncCompressorRuntimeToCloud(nextStore);
      return nextStore;
    });
    addAuditLog(
      'Cập nhật',
      'Giờ Chạy MNK',
      spec.machineKey,
      `Cập nhật định mức chu kỳ vật tư & liên kết kho cho ${spec.machineKey}`
    );
  };

  const updateCompressorThresholds = (params: {
    warningThresholdH?: number;
    readingDayOfMonth?: number;
  }) => {
    setCompressorRuntime((prev) => {
      const nextStore: CompressorRuntimeStore = {
        ...prev,
        warningThresholdH:
          typeof params.warningThresholdH === 'number' && params.warningThresholdH > 0
            ? params.warningThresholdH
            : prev.warningThresholdH,
        readingDayOfMonth:
          typeof params.readingDayOfMonth === 'number' &&
          params.readingDayOfMonth >= 1 &&
          params.readingDayOfMonth <= 28
            ? params.readingDayOfMonth
            : prev.readingDayOfMonth,
        updatedAt: new Date().toISOString(),
      };
      syncCompressorRuntimeToCloud(nextStore);
      return nextStore;
    });
  };

  const replaceCompressorRuntimeStore = (
    store: CompressorRuntimeStore,
    sourceLabel = 'Import CSV'
  ) => {
    const nextStore: CompressorRuntimeStore = {
      ...store,
      updatedAt: new Date().toISOString(),
    };
    setCompressorRuntime(nextStore);
    syncCompressorRuntimeToCloud(nextStore);
    addAuditLog(
      'Cập nhật',
      'Giờ Chạy MNK',
      `${nextStore.monthlyLogs.length} kỳ`,
      `Nạp mới dữ liệu giờ chạy MNK (${nextStore.monthlyLogs.length} tháng, ${nextStore.replacementEvents.length} lịch sử thay vật tư) từ ${sourceLabel}`
    );
  };

  const addDailyAreaCheck = (checkData: Omit<DailyAreaCheck, 'id'>): DailyAreaCheck | null => {
    if (!canManageMaintenancePlans(currentUserRef.current)) return null;
    const newCheck: DailyAreaCheck = {
      ...checkData,
      id: nextUniqueId('DAC'),
      nguoiPhanQuyen: checkData.nguoiPhanQuyen || currentUserRef.current.tenNhanVien,
    };
    recentLocalDailyCheckMutationsRef.current.set(newCheck.id, {
      item: newCheck,
      ts: Date.now(),
    });
    const nextChecks = [newCheck, ...dailyAreaChecksRef.current.filter((c) => c.id !== newCheck.id)];
    dailyAreaChecksRef.current = nextChecks;
    setDailyAreaChecks(nextChecks);
    syncDoc('daily_area_checks', newCheck.id, sanitizeDailyAreaCheck(newCheck));
    const rangeLabel =
      newCheck.ngayKetThuc && newCheck.ngayKetThuc !== newCheck.ngayKiemTra
        ? `${newCheck.ngayKiemTra} → ${newCheck.ngayKetThuc}`
        : newCheck.ngayKiemTra;
    addAuditLog(
      'Thêm',
      'Công Việc Đầu Ngày',
      newCheck.khuVuc,
      `Phân công kiểm tra ${newCheck.khuVuc} (${rangeLabel} - ${newCheck.caLamViec}) cho ${newCheck.nguoiDuocGiao || 'Chưa phân công'}`
    );
    return newCheck;
  };

  const updateDailyAreaCheck = (check: DailyAreaCheck) => {
    const latestExisting = dailyAreaChecksRef.current.find((item) => item.id === check.id);
    const mergedRaw: DailyAreaCheck = latestExisting
      ? {
          ...latestExisting,
          ...check,
          baoCaoTheoNgay: mergeDayReportsArrays(
            latestExisting.baoCaoTheoNgay,
            check.baoCaoTheoNgay
          ),
        }
      : check;
    const mergedCheck = reconcileDailyAreaCheckStatus(mergedRaw);
    recentLocalDailyCheckMutationsRef.current.set(mergedCheck.id, {
      item: mergedCheck,
      ts: Date.now(),
    });
    const nextChecks = dailyAreaChecksRef.current.some((item) => item.id === mergedCheck.id)
      ? dailyAreaChecksRef.current.map((item) => (item.id === mergedCheck.id ? mergedCheck : item))
      : [mergedCheck, ...dailyAreaChecksRef.current];
    dailyAreaChecksRef.current = nextChecks;
    setDailyAreaChecks(nextChecks);
    syncDoc('daily_area_checks', mergedCheck.id, sanitizeDailyAreaCheck(mergedCheck));
    const rangeLabel =
      mergedCheck.ngayKetThuc && mergedCheck.ngayKetThuc !== mergedCheck.ngayKiemTra
        ? `${mergedCheck.ngayKiemTra} → ${mergedCheck.ngayKetThuc}`
        : mergedCheck.ngayKiemTra;
    addAuditLog(
      'Sửa',
      'Công Việc Đầu Ngày',
      mergedCheck.khuVuc,
      `Cập nhật công việc đầu ngày ${mergedCheck.khuVuc} (${rangeLabel}): ${mergedCheck.trangThai} - ${mergedCheck.ketQua}`
    );
  };

  const submitDailyAreaCheckReport = (params: {
    id: string;
    ngayBaoCao?: string;
    trangThai: DailyAreaCheckStatus;
    ketQua: DailyAreaCheckResult;
    baoCaoThucTe: string;
    anhHienTruong?: string;
    anhDinhKem?: string[];
  }) => {
    const existing = dailyAreaChecksRef.current.find((c) => c.id === params.id);
    if (!existing) return;
    const actor = currentUserRef.current;
    const now = new Date();
    const nowYmd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
    const formattedTime = `${nowYmd} ${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;

    const scheduledDates = getScheduledDatesForAreaCheck(existing);
    const targetDate = (params.ngayBaoCao || existing.ngayKiemTra || scheduledDates[0] || nowYmd).trim();

    const baseReports: DailyAreaDayReport[] = Array.isArray(existing.baoCaoTheoNgay)
      ? existing.baoCaoTheoNgay.map((r) => ({ ...r }))
      : [];

    // Preserve legacy single-day report under existing.ngayKiemTra if needed
    if (
      baseReports.length === 0 &&
      existing.baoCaoThucTe &&
      existing.ngayKiemTra &&
      targetDate !== existing.ngayKiemTra
    ) {
      baseReports.push({
        ngay: existing.ngayKiemTra,
        trangThai: existing.trangThai,
        ketQua: existing.ketQua,
        baoCaoThucTe: existing.baoCaoThucTe,
        nguoiBaoCao: existing.nguoiBaoCao,
        thoiGianBaoCao: existing.thoiGianBaoCao,
        anhHienTruong: existing.anhHienTruong,
        anhDinhKem: existing.anhHienTruong ? [existing.anhHienTruong] : undefined,
      });
    }

    const existingDayIdx = baseReports.findIndex((r) => r.ngay === targetDate);
    const existingDay = existingDayIdx >= 0 ? baseReports[existingDayIdx] : undefined;

    const hasExplicitPhotos =
      params.anhDinhKem !== undefined || params.anhHienTruong !== undefined;

    let resolvedPhotos: string[] = [];
    if (hasExplicitPhotos) {
      const combined = [
        ...(Array.isArray(params.anhDinhKem) ? params.anhDinhKem : []),
        ...(params.anhHienTruong ? [params.anhHienTruong] : []),
      ]
        .map((u) => (typeof u === 'string' ? u.trim() : ''))
        .filter(Boolean);
      resolvedPhotos = Array.from(new Set(combined)).slice(0, 4);
    } else {
      const prevCombined = [
        ...(Array.isArray(existingDay?.anhDinhKem) ? existingDay.anhDinhKem : []),
        ...(existingDay?.anhHienTruong ? [existingDay.anhHienTruong] : []),
      ]
        .map((u) => (typeof u === 'string' ? u.trim() : ''))
        .filter(Boolean);
      resolvedPhotos = Array.from(new Set(prevCombined)).slice(0, 4);
    }

    const newDayReport: DailyAreaDayReport = {
      ngay: targetDate,
      trangThai: params.trangThai,
      ketQua: params.ketQua,
      baoCaoThucTe: params.baoCaoThucTe.trim(),
      nguoiBaoCao: actor.tenNhanVien,
      thoiGianBaoCao: formattedTime,
      anhHienTruong: resolvedPhotos[0] || undefined,
      anhDinhKem: resolvedPhotos.length > 0 ? resolvedPhotos : undefined,
    };

    if (existingDayIdx >= 0) {
      baseReports[existingDayIdx] = newDayReport;
    } else {
      baseReports.push(newDayReport);
    }
    baseReports.sort((a, b) => a.ngay.localeCompare(b.ngay));

    const prevProgress = getDailyAreaCheckProgress(existing);

    const updated = reconcileDailyAreaCheckStatus({
      ...existing,
      baoCaoThucTe: newDayReport.baoCaoThucTe,
      nguoiBaoCao: actor.tenNhanVien,
      thoiGianBaoCao: formattedTime,
      anhHienTruong: hasExplicitPhotos ? newDayReport.anhHienTruong : existing.anhHienTruong,
      baoCaoTheoNgay: baseReports,
    });
    const nextProgress = getDailyAreaCheckProgress(updated);

    recentLocalDailyCheckMutationsRef.current.set(updated.id, {
      item: updated,
      ts: Date.now(),
    });
    const nextChecks = dailyAreaChecksRef.current.map((c) => (c.id === updated.id ? updated : c));
    dailyAreaChecksRef.current = nextChecks;
    setDailyAreaChecks(nextChecks);
    syncDoc('daily_area_checks', updated.id, sanitizeDailyAreaCheck(updated));
    addAuditLog(
      nextProgress.isFullyCompleted || params.trangThai === 'Đã hoàn thành'
        ? 'Hoàn thành'
        : 'Cập nhật',
      'Công Việc Đầu Ngày',
      updated.khuVuc,
      nextProgress.isFullyCompleted
        ? `${actor.tenNhanVien} hoàn tất đủ ${nextProgress.completedDaysCount}/${nextProgress.totalDays} ngày kiểm tra ${updated.khuVuc} đến ngày cuối ${formatDateVN(nextProgress.lastScheduledDate)} — chuyển sang Hoàn thành công việc.`
        : `${actor.tenNhanVien} ghi nhận báo cáo ${updated.khuVuc} ngày ${targetDate}: ${params.ketQua} — ${newDayReport.baoCaoThucTe || 'Không có ghi chú'}`
    );

    if (!prevProgress.isFullyCompleted && nextProgress.isFullyCompleted) {
      triggerWebNotification({
        type: 'BAO_CAO_HOAN_THANH',
        title: `[Hoàn Thành Đầu Ngày] ${updated.khuVuc} (${nextProgress.completedDaysCount}/${nextProgress.totalDays} ngày)`,
        message: `${actor.tenNhanVien} đã cập nhật đủ báo cáo đến ngày cuối ${formatDateVN(nextProgress.lastScheduledDate)}. Công việc đã tự động chuyển sang mục Hoàn thành công việc.`,
        relatedId: updated.id,
        targetTab: 'morning_checks',
      });
    } else if (params.ketQua === 'Có sự cố' || params.ketQua === 'Cần theo dõi') {
      triggerWebNotification({
        type: 'BAO_CAO_HOAN_THANH',
        title: `[Cảnh Báo Đầu Ngày] ${updated.khuVuc} (${formatDateVN(targetDate)}) — ${params.ketQua}`,
        message: `${actor.tenNhanVien} vừa báo cáo ${updated.khuVuc} (${formatDateVN(targetDate)} · ${updated.caLamViec}): ${newDayReport.baoCaoThucTe || params.ketQua}`,
        relatedId: updated.id,
        targetTab: 'morning_checks',
      });
    } else {
      triggerWebNotification({
        type: 'BAO_CAO_HOAN_THANH',
        title: `[Báo Cáo Đầu Ngày] ${updated.khuVuc} (${formatDateVN(targetDate)})`,
        message: `${actor.tenNhanVien} đã cập nhật báo cáo (${nextProgress.completedDaysCount}/${nextProgress.totalDays} ngày xong · ${params.ketQua}).`,
        relatedId: updated.id,
        targetTab: 'morning_checks',
      });
    }
  };

  const deleteDailyAreaCheck = (id: string) => {
    if (!canDeleteRecords(currentUserRef.current)) return;
    const target = dailyAreaChecksRef.current.find((c) => c.id === id);
    recentLocalDailyCheckMutationsRef.current.set(id, {
      item: null,
      ts: Date.now(),
    });
    const nextChecks = dailyAreaChecksRef.current.filter((c) => c.id !== id);
    dailyAreaChecksRef.current = nextChecks;
    setDailyAreaChecks(nextChecks);
    removeDocCloud('daily_area_checks', id);
    addAuditLog(
      'Xóa',
      'Công Việc Đầu Ngày',
      target?.khuVuc || id,
      `Xóa phiếu kiểm tra đầu ngày ${target?.khuVuc || id} (${target?.ngayKiemTra || ''})`
    );
  };

  // Safety Inspection & Calibration Actions
  const addSafetyInspection = (itemData: Omit<SafetyInspectionItem, 'id' | 'trangThai'>) => {
    const computedStatus = getInspectionStatus(itemData.ngayHetHan, itemData.nhacTruocNgay ?? 30, false);
    const newItem: SafetyInspectionItem = {
      ...itemData,
      id: nextUniqueId('INS'),
      trangThai: computedStatus,
    };
    setSafetyInspections((prev) => [newItem, ...prev]);
    syncDoc('safety_inspections', newItem.id, sanitizeSafetyInspection(newItem));
    addAuditLog(
      'Thêm',
      'Kiểm định & Hiệu chuẩn',
      newItem.maHoSo,
      `Thêm hồ sơ ${newItem.phanLoai}: ${newItem.tenThietBi} (Hết hạn: ${newItem.ngayHetHan})`
    );
  };

  const updateSafetyInspection = (item: SafetyInspectionItem) => {
    const computedStatus = getInspectionStatus(
      item.ngayHetHan,
      item.nhacTruocNgay ?? 30,
      item.trangThai === 'Đang kiểm định'
    );
    const normalized: SafetyInspectionItem = { ...item, trangThai: computedStatus };
    setSafetyInspections((prev) => prev.map((x) => (x.id === item.id ? normalized : x)));
    syncDoc('safety_inspections', normalized.id, sanitizeSafetyInspection(normalized));
    addAuditLog(
      'Sửa',
      'Kiểm định & Hiệu chuẩn',
      item.maHoSo,
      `Cập nhật hồ sơ kiểm định ${item.tenThietBi} (Hết hạn: ${item.ngayHetHan}, Trạng thái: ${computedStatus})`
    );
  };

  const deleteSafetyInspection = (id: string) => {
    const target = safetyInspections.find((x) => x.id === id);
    setSafetyInspections((prev) => prev.filter((x) => x.id !== id));
    removeDocCloud('safety_inspections', id);
    addAuditLog(
      'Xóa',
      'Kiểm định & Hiệu chuẩn',
      target?.maHoSo || id,
      `Xóa hồ sơ kiểm định: ${target?.tenThietBi || id}`
    );
  };

  const completeSafetyInspection = (params: {
    id: string;
    ngayThucHien: string;
    donViThucHien: string;
    soTemChungNhan: string;
    ketQua: InspectionHistoryEntry['ketQua'];
    ghiChu?: string;
  }) => {
    const target = safetyInspections.find((x) => x.id === params.id);
    if (!target) return;

    const nextDue =
      params.ketQua === 'Đạt'
        ? calculateNextInspectionDate(params.ngayThucHien, target.chuKy)
        : target.ngayHetHan;
    const nextStatus = getInspectionStatus(nextDue, target.nhacTruocNgay ?? 30, false);

    const historyEntry: InspectionHistoryEntry = {
      id: nextUniqueId('IH'),
      ngayThucHien: params.ngayThucHien,
      donViThucHien: params.donViThucHien,
      soTemChungNhan: params.soTemChungNhan,
      ketQua: params.ketQua,
      ghiChu: params.ghiChu,
      nguoiCapNhat: currentUserRef.current.tenNhanVien,
    };

    const updated: SafetyInspectionItem = {
      ...target,
      ngayKiemDinhGanNhat: params.ngayThucHien,
      ngayHetHan: nextDue,
      donViKiemDinh: params.donViThucHien || target.donViKiemDinh,
      soTemGiayChungNhan: params.soTemChungNhan || target.soTemGiayChungNhan,
      trangThai: nextStatus,
      lichSu: [historyEntry, ...(target.lichSu || [])],
    };

    setSafetyInspections((prev) => prev.map((x) => (x.id === params.id ? updated : x)));
    syncDoc('safety_inspections', updated.id, sanitizeSafetyInspection(updated));
    addAuditLog(
      'Hoàn thành',
      'Kiểm định & Hiệu chuẩn',
      target.maHoSo,
      `Ghi nhận ${target.phanLoai} (${params.ketQua}) cho ${target.tenThietBi}. Tem/CN: ${params.soTemChungNhan}. Hạn tiếp theo: ${nextDue}.`
    );
  };

  // Tooling & Maintenance Kit Actions
  const addTool = (toolData: Omit<ToolItem, 'id'>) => {
    const newTool: ToolItem = {
      ...toolData,
      id: nextUniqueId('TL'),
    };
    setTools((prev) => [newTool, ...prev]);
    syncDoc('tools', newTool.id, sanitizeToolItem(newTool));
    addAuditLog(
      'Thêm',
      'Dụng cụ & Đồ nghề',
      newTool.maDungCu,
      `Thêm dụng cụ mới: ${newTool.tenDungCu} (SL: ${newTool.soLuongTong} ${newTool.donViTinh})`
    );
  };

  const updateTool = (tool: ToolItem) => {
    setTools((prev) => prev.map((t) => (t.id === tool.id ? tool : t)));
    syncDoc('tools', tool.id, sanitizeToolItem(tool));
    addAuditLog('Sửa', 'Dụng cụ & Đồ nghề', tool.maDungCu, `Cập nhật dụng cụ: ${tool.tenDungCu}`);
  };

  const deleteTool = (id: string) => {
    if (!canDeleteRecords(currentUserRef.current)) return;
    const target = tools.find((t) => t.id === id);
    setTools((prev) => prev.filter((t) => t.id !== id));
    removeDocCloud('tools', id);
    addAuditLog(
      'Xóa',
      'Dụng cụ & Đồ nghề',
      target?.maDungCu || id,
      `Xóa dụng cụ: ${target?.tenDungCu || id}`
    );
  };

  const recordToolTransaction = (params: {
    toolId: string;
    loaiGiaoDich: ToolBorrowLog['loaiGiaoDich'];
    soLuong: number;
    nguoiMuon: string;
    ngayGiaoDich: string;
    hanTra?: string;
    tinhTrangKhiTra?: ToolCondition;
    ghiChu?: string;
  }): { success: boolean; message?: string } => {
    const target = tools.find((t) => t.id === params.toolId);
    if (!target) return { success: false, message: 'Không tìm thấy dụng cụ.' };
    const qty = Math.max(1, Number(params.soLuong) || 1);

    let nextAvail = target.soLuongKhaDung;
    let nextBorrowed = target.soLuongDangMuon;
    let nextCondition: ToolCondition = target.tinhTrang;
    let nextHolder = target.nguoiDangGiu || '';
    let nextDue = target.hanTraDuKien;
    let nextBorrowDate = target.ngayMuonGanNhat;

    if (params.loaiGiaoDich === 'Mượn') {
      if (qty > target.soLuongKhaDung) {
        return {
          success: false,
          message: `Số lượng khả dụng chỉ còn ${target.soLuongKhaDung} ${target.donViTinh}.`,
        };
      }
      nextAvail = target.soLuongKhaDung - qty;
      nextBorrowed = target.soLuongDangMuon + qty;
      const existingHolders = parseAssigneeNames(target.nguoiDangGiu);
      nextHolder = formatAssigneeNames([...existingHolders, params.nguoiMuon]);
      nextBorrowDate = params.ngayGiaoDich;
      nextDue = params.hanTra || target.hanTraDuKien;
      nextCondition = 'Đang sử dụng';
    } else if (params.loaiGiaoDich === 'Trả') {
      if (qty > target.soLuongDangMuon) {
        return {
          success: false,
          message: `Hiện chỉ đang cho mượn ${target.soLuongDangMuon} ${target.donViTinh}.`,
        };
      }
      nextBorrowed = target.soLuongDangMuon - qty;
      nextAvail = Math.min(target.soLuongTong, target.soLuongKhaDung + qty);
      if (nextBorrowed === 0) {
        nextHolder = '';
        nextDue = undefined;
        nextCondition = params.tinhTrangKhiTra || 'Tốt';
      } else {
        const remaining = parseAssigneeNames(target.nguoiDangGiu).filter(
          (name) => name.toLowerCase() !== params.nguoiMuon.trim().toLowerCase()
        );
        nextHolder = formatAssigneeNames(remaining);
        if (params.tinhTrangKhiTra && params.tinhTrangKhiTra !== 'Tốt') {
          nextCondition = params.tinhTrangKhiTra;
        }
      }
    } else if (params.loaiGiaoDich === 'Bảo dưỡng') {
      nextCondition = params.tinhTrangKhiTra || 'Cần bảo dưỡng';
    } else if (params.loaiGiaoDich === 'Kiểm kê') {
      nextCondition = params.tinhTrangKhiTra || target.tinhTrang;
    }

    const updatedTool: ToolItem = {
      ...target,
      soLuongKhaDung: nextAvail,
      soLuongDangMuon: nextBorrowed,
      tinhTrang: nextCondition,
      nguoiDangGiu: nextHolder || undefined,
      ngayMuonGanNhat: nextBorrowDate,
      hanTraDuKien: nextDue,
    };

    const newLog: ToolBorrowLog = {
      id: nextUniqueId('TLG'),
      maDungCu: target.maDungCu,
      tenDungCu: target.tenDungCu,
      loaiGiaoDich: params.loaiGiaoDich,
      soLuong: qty,
      nguoiMuon: params.nguoiMuon,
      nguoiBanGiao: currentUserRef.current.tenNhanVien,
      ngayGiaoDich: params.ngayGiaoDich,
      hanTra: params.hanTra,
      tinhTrangKhiTra: params.tinhTrangKhiTra,
      ghiChu: params.ghiChu,
    };

    setTools((prev) => prev.map((t) => (t.id === params.toolId ? updatedTool : t)));
    setToolLogs((prev) => [newLog, ...prev]);
    syncDoc('tools', updatedTool.id, sanitizeToolItem(updatedTool));
    syncDoc('tool_logs', newLog.id, sanitizeToolLog(newLog));

    addAuditLog(
      params.loaiGiaoDich === 'Mượn' ? 'Xuất kho' : params.loaiGiaoDich === 'Trả' ? 'Nhập kho' : 'Cập nhật',
      'Dụng cụ & Đồ nghề',
      target.maDungCu,
      `${params.loaiGiaoDich} ${qty} ${target.donViTinh} ${target.tenDungCu} (${params.nguoiMuon})`
    );
    return { success: true };
  };

  // Purchase Request Actions ("Yêu Cầu Mua Dụng Cụ & Vật Tư")
  const addPurchaseRequest = (
    reqData: Omit<PurchaseRequest, 'id' | 'maPhieu' | 'trangThai' | 'ngayYeuCau' | 'nguoiYeuCau'> & {
      maPhieu?: string;
      ngayYeuCau?: string;
      nguoiYeuCau?: string;
    }
  ): PurchaseRequest => {
    const actor = currentUserRef.current;
    const prefix = reqData.loaiYeuCau === 'DUNG_CU' ? 'PR-DC' : 'PR-VT';
    const existingCount = purchaseRequests.filter((r) => r.loaiYeuCau === reqData.loaiYeuCau).length;
    let candidateCode = (reqData.maPhieu || '').trim();
    if (!candidateCode) {
      let seq = existingCount + 1;
      candidateCode = `${prefix}-${String(seq).padStart(3, '0')}`;
      const usedCodes = new Set(purchaseRequests.map((r) => r.maPhieu.toUpperCase()));
      while (usedCodes.has(candidateCode.toUpperCase())) {
        seq += 1;
        candidateCode = `${prefix}-${String(seq).padStart(3, '0')}`;
      }
    }
    const allowCostField = canViewCosts(actor);
    const parsedPrice =
      allowCostField && typeof reqData.donGiaDuKien === 'number' && Number.isFinite(reqData.donGiaDuKien)
        ? Math.max(0, reqData.donGiaDuKien)
        : undefined;

    const newReq: PurchaseRequest = {
      id: nextUniqueId('PR'),
      maPhieu: candidateCode,
      loaiYeuCau: reqData.loaiYeuCau,
      maMatHang: reqData.maMatHang?.trim() || undefined,
      tenMatHang: reqData.tenMatHang.trim(),
      danhMuc: reqData.danhMuc?.trim() || undefined,
      quyCachThongSo: reqData.quyCachThongSo?.trim() || undefined,
      soLuong: Math.max(1, Number(reqData.soLuong) || 1),
      donViTinh: reqData.donViTinh.trim() || 'Cái',
      donGiaDuKien: parsedPrice,
      nhaCungCapDeXuat: reqData.nhaCungCapDeXuat?.trim() || undefined,
      mucDoUuTien: reqData.mucDoUuTien || 'Bình thường',
      trangThai: 'Chờ duyệt',
      ngayYeuCau: reqData.ngayYeuCau || getVietnamTodayYMD(),
      ngayCanHang: reqData.ngayCanHang?.trim() || undefined,
      nguoiYeuCau: reqData.nguoiYeuCau || actor.tenNhanVien,
      boPhan: reqData.boPhan?.trim() || actor.phongBan || 'Kỹ Thuật & Bảo Trì (O&M)',
      maThietBiLienQuan: reqData.maThietBiLienQuan?.trim() || undefined,
      lyDoYeuCau: reqData.lyDoYeuCau.trim(),
      ghiChu: reqData.ghiChu?.trim() || undefined,
    };

    setPurchaseRequests((prev) => [newReq, ...prev]);
    syncDoc('purchase_requests', newReq.id, sanitizePurchaseRequest(newReq));
    const moduleLabel =
      newReq.loaiYeuCau === 'DUNG_CU' ? 'Yêu cầu mua dụng cụ' : 'Yêu cầu mua vật tư';
    addAuditLog(
      'Thêm',
      moduleLabel,
      newReq.maPhieu,
      `Tạo phiếu ${newReq.maPhieu}: ${newReq.tenMatHang} (${newReq.soLuong} ${newReq.donViTinh}) • Ưu tiên: ${newReq.mucDoUuTien}`
    );
    triggerWebNotification({
      type: 'TICKET_MOI',
      title: `[${moduleLabel}] ${newReq.maPhieu}: ${newReq.tenMatHang}`,
      message: `${newReq.nguoiYeuCau} đề xuất mua ${newReq.soLuong} ${newReq.donViTinh} ${newReq.tenMatHang} (${newReq.mucDoUuTien}). Lý do: ${newReq.lyDoYeuCau}`,
      relatedId: newReq.maPhieu,
      targetTab: newReq.loaiYeuCau === 'DUNG_CU' ? 'tools' : 'spare_parts',
    });
    return newReq;
  };

  const updatePurchaseRequest = (req: PurchaseRequest) => {
    const existing = purchaseRequests.find((r) => r.id === req.id);
    if (!existing) return;
    const actor = currentUserRef.current;
    const allowCostField = canViewCosts(actor);
    const nextPrice = allowCostField
      ? typeof req.donGiaDuKien === 'number' && Number.isFinite(req.donGiaDuKien)
        ? Math.max(0, req.donGiaDuKien)
        : undefined
      : existing.donGiaDuKien;

    const updated: PurchaseRequest = {
      ...existing,
      ...req,
      // Keep immutable metadata untouched for Firestore security rules consistency
      id: existing.id,
      maPhieu: existing.maPhieu,
      loaiYeuCau: existing.loaiYeuCau,
      nguoiYeuCau: existing.nguoiYeuCau,
      ngayYeuCau: existing.ngayYeuCau,
      soLuong: Math.max(1, Number(req.soLuong) || 1),
      donGiaDuKien: nextPrice,
    };

    setPurchaseRequests((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    syncDoc('purchase_requests', updated.id, sanitizePurchaseRequest(updated));
    const moduleLabel =
      updated.loaiYeuCau === 'DUNG_CU' ? 'Yêu cầu mua dụng cụ' : 'Yêu cầu mua vật tư';
    addAuditLog(
      'Sửa',
      moduleLabel,
      updated.maPhieu,
      `Cập nhật phiếu ${updated.maPhieu}: ${updated.tenMatHang} (SL: ${updated.soLuong} ${updated.donViTinh})`
    );
  };

  const updatePurchaseRequestStatus = (params: {
    id: string;
    trangThai: PurchaseRequestStatus;
    ghiChuDuyet?: string;
    autoReceiveToInventory?: boolean;
  }): { success: boolean; message?: string } => {
    const actor = currentUserRef.current;
    if (!canApprovePurchaseRequests(actor)) {
      return {
        success: false,
        message: 'Tài khoản Kỹ thuật viên không có quyền phê duyệt hoặc đổi trạng thái mua hàng.',
      };
    }
    const existing = purchaseRequests.find((r) => r.id === params.id);
    if (!existing) {
      return { success: false, message: 'Không tìm thấy phiếu yêu cầu mua hàng.' };
    }

    const today = getVietnamTodayYMD();
    let stockedInventory = existing.daNhapKho || false;

    if (
      params.trangThai === 'Đã nhận hàng' &&
      params.autoReceiveToInventory &&
      !existing.daNhapKho &&
      existing.maMatHang
    ) {
      const codeLower = existing.maMatHang.trim().toLowerCase();
      if (existing.loaiYeuCau === 'VAT_TU') {
        const matchedPart = spareParts.find((p) => p.maVatTu.trim().toLowerCase() === codeLower);
        if (matchedPart) {
          const newTx: StockTransaction = {
            transId: nextUniqueId('TR'),
            ngay: today,
            loaiGD: 'Nhập kho',
            maVatTu: matchedPart.maVatTu,
            thietBiSuDung: existing.maThietBiLienQuan || matchedPart.tenThietBiSuDung || 'Kho chung',
            soLuong: existing.soLuong,
            nguoiThucHien: actor.tenNhanVien,
            ghiChu: `Nhập kho từ phiếu mua vật tư ${existing.maPhieu}`,
          };
          const updatedPart: SparePart = {
            ...matchedPart,
            tonThucTe: applyStockTransaction(matchedPart.tonThucTe, 'Nhập kho', existing.soLuong),
          };
          setStockTransactions((prev) => [newTx, ...prev]);
          setSpareParts((prev) =>
            prev.map((sp) => (sp.maVatTu === updatedPart.maVatTu ? updatedPart : sp))
          );
          syncDoc('stock_transactions', newTx.transId, sanitizeStockTx(newTx));
          syncDoc('spare_parts', updatedPart.maVatTu, sanitizeSparePart(updatedPart));
          stockedInventory = true;
        }
      } else {
        const matchedTool = tools.find((t) => t.maDungCu.trim().toLowerCase() === codeLower);
        if (matchedTool) {
          const updatedTool: ToolItem = {
            ...matchedTool,
            soLuongTong: matchedTool.soLuongTong + existing.soLuong,
            soLuongKhaDung: matchedTool.soLuongKhaDung + existing.soLuong,
          };
          const newToolLog: ToolBorrowLog = {
            id: nextUniqueId('TLG'),
            maDungCu: matchedTool.maDungCu,
            tenDungCu: matchedTool.tenDungCu,
            loaiGiaoDich: 'Kiểm kê',
            soLuong: existing.soLuong,
            nguoiMuon: existing.nguoiYeuCau,
            nguoiBanGiao: actor.tenNhanVien,
            ngayGiaoDich: today,
            ghiChu: `Bổ sung tồn kho từ phiếu mua dụng cụ ${existing.maPhieu}`,
          };
          setTools((prev) => prev.map((t) => (t.id === updatedTool.id ? updatedTool : t)));
          setToolLogs((prev) => [newToolLog, ...prev]);
          syncDoc('tools', updatedTool.id, sanitizeToolItem(updatedTool));
          syncDoc('tool_logs', newToolLog.id, sanitizeToolLog(newToolLog));
          stockedInventory = true;
        }
      }
    }

    const isApprovalStep =
      params.trangThai === 'Đã duyệt' ||
      params.trangThai === 'Đang đặt hàng' ||
      params.trangThai === 'Từ chối' ||
      params.trangThai === 'Đã nhận hàng';

    const updated: PurchaseRequest = {
      ...existing,
      trangThai: params.trangThai,
      ghiChuDuyet:
        params.ghiChuDuyet !== undefined ? params.ghiChuDuyet.trim() || undefined : existing.ghiChuDuyet,
      nguoiDuyet: isApprovalStep ? existing.nguoiDuyet || actor.tenNhanVien : existing.nguoiDuyet,
      ngayDuyet: isApprovalStep ? existing.ngayDuyet || today : existing.ngayDuyet,
      nguoiNhanHang: params.trangThai === 'Đã nhận hàng' ? actor.tenNhanVien : existing.nguoiNhanHang,
      ngayNhanHang: params.trangThai === 'Đã nhận hàng' ? today : existing.ngayNhanHang,
      daNhapKho: stockedInventory,
    };

    setPurchaseRequests((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    syncDoc('purchase_requests', updated.id, sanitizePurchaseRequest(updated));
    const moduleLabel =
      updated.loaiYeuCau === 'DUNG_CU' ? 'Yêu cầu mua dụng cụ' : 'Yêu cầu mua vật tư';
    addAuditLog(
      params.trangThai === 'Đã nhận hàng' ? 'Hoàn thành' : 'Cập nhật',
      moduleLabel,
      updated.maPhieu,
      `${actor.tenNhanVien} chuyển trạng thái ${updated.maPhieu} (${updated.tenMatHang}) -> ${params.trangThai}${
        stockedInventory ? ' (Đã cộng tồn kho)' : ''
      }`
    );
    triggerWebNotification({
      type: 'BAO_CAO_HOAN_THANH',
      title: `[${moduleLabel}] ${updated.maPhieu} — ${params.trangThai}`,
      message: `${updated.tenMatHang} (${updated.soLuong} ${updated.donViTinh}) đã được ${actor.tenNhanVien} cập nhật trạng thái: ${params.trangThai}.${
        updated.ghiChuDuyet ? ` Ghi chú: ${updated.ghiChuDuyet}` : ''
      }`,
      relatedId: updated.maPhieu,
      targetTab: updated.loaiYeuCau === 'DUNG_CU' ? 'tools' : 'spare_parts',
    });
    return { success: true };
  };

  const deletePurchaseRequest = (id: string) => {
    if (!canDeleteRecords(currentUserRef.current)) return;
    const target = purchaseRequests.find((r) => r.id === id);
    setPurchaseRequests((prev) => prev.filter((r) => r.id !== id));
    removeDocCloud('purchase_requests', id);
    const moduleLabel =
      target?.loaiYeuCau === 'DUNG_CU' ? 'Yêu cầu mua dụng cụ' : 'Yêu cầu mua vật tư';
    addAuditLog(
      'Xóa',
      moduleLabel,
      target?.maPhieu || id,
      `Xóa phiếu yêu cầu mua ${target?.tenMatHang || id}`
    );
  };

  const login = async (
    usernameInput: string,
    passwordInput?: string
  ): Promise<{ success: boolean; message?: string }> => {
    const cleanUser = usernameInput.trim().toLowerCase();
    if (!cleanUser) {
      return { success: false, message: 'Vui lòng nhập mã nhân viên hoặc tên đăng nhập!' };
    }

    if (!passwordInput || passwordInput.trim() === '') {
      return { success: false, message: 'Vui lòng nhập mật khẩu đăng nhập!' };
    }

    const cleanPassword = passwordInput.trim();

    const prepareAccountSwitch = (nextUser: Employee) => {
      const prevCode = currentUserRef.current?.maNhanVien?.trim().toUpperCase() || '';
      const nextCode = nextUser.maNhanVien.trim().toUpperCase();
      if (prevCode && prevCode !== nextCode) {
        leavePresenceSession(false);
        localPresenceRef.current.delete(prevCode);
        const freshSid = `ses_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
        presenceSessionIdRef.current = freshSid;
        try {
          sessionStorage.setItem('cmms_presence_session_id', freshSid);
        } catch {
          // ignore
        }
        serverRevisionRef.current = 0;
        initialServerSyncDoneRef.current = false;
      }

      // Disconnect any mismatched Firebase Google Auth account so background listeners/retries
      // NEVER overwrite this employee's identity or server session cookie!
      const fbEmail = (auth.currentUser?.email || '').trim().toLowerCase();
      const nextEmail = (nextUser.email || '').trim().toLowerCase();
      if (fbEmail && (!nextEmail || fbEmail !== nextEmail)) {
        cloudUserRef.current = null;
        pendingCloudFbUserRef.current = null;
        workspaceReadyRef.current = false;
        setCloudUser(null);
        setCloudSyncStatus('offline');
        setCloudSyncError(null);
        void signOutGmail();
      }
    };

    // 1. Try authenticated Express server login first so new computers immediately receive the latest synced workspace
    try {
      const resp = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: buildSyncFetchHeaders(true),
        body: JSON.stringify({ username: cleanUser, password: cleanPassword }),
      });

      if (resp.ok) {
        const data = (await resp.json()) as {
          ok?: boolean;
          token?: string;
          employee?: Employee;
          workspaceRevision?: number;
          cloudHydrated?: boolean;
          pendingCloudCount?: number;
        };
        if (data.ok && data.token && data.employee) {
          const localMatch = employeesRef.current.find(
            (e) =>
              e.maNhanVien.trim().toUpperCase() === data.employee!.maNhanVien.trim().toUpperCase()
          );
          const hydratedUser: Employee = {
            ...(localMatch || {}),
            ...data.employee,
          };
          prepareAccountSwitch(hydratedUser);
          serverSessionTokenRef.current = data.token;
          setHasServerSyncSession(true);
          if (typeof data.cloudHydrated === 'boolean') {
            setServerCloudHydrated(data.cloudHydrated);
          }
          if (typeof data.pendingCloudCount === 'number') {
            setPendingCloudOpsCount(data.pendingCloudCount);
          }
          applyCurrentUser(hydratedUser, true);
          setIsAuthenticated(true);
          setSseReconnectNonce((n) => n + 1);
          // Immediately pull the latest workspace snapshot from server before user interacts
          await pullLatestFromServerInternal(true);
          if ((data.workspaceRevision || 0) === 0 && hasVerifiedRealLocalData(latestSnapshotRef.current)) {
            await pushSnapshotToServer('local');
          }
          addAuditLog(
            'Đăng nhập',
            'Hệ thống',
            hydratedUser.maNhanVien,
            `Người dùng ${hydratedUser.tenNhanVien} (${hydratedUser.maNhanVien} - ${hydratedUser.chucVu}) đăng nhập và bật đồng bộ trực tiếp thành công`,
            hydratedUser
          );
          return { success: true };
        }
      } else if (resp.status === 401) {
        const errData = (await resp.json().catch(() => ({}))) as { message?: string };
        return {
          success: false,
          message: errData.message || 'Tên đăng nhập hoặc mật khẩu không chính xác!',
        };
      }
      // 404 (serverNotInitialized) or 5xx -> fall through cleanly to local verification
    } catch {
      // Offline / network unavailable -> fall through to local verification
    }

    // 2. Local fallback (offline mode or cold-started server before first Cloud sync)
    const found = employeesRef.current.find(
      (e) =>
        e.maNhanVien.toLowerCase() === cleanUser ||
        (e.username && e.username.toLowerCase() === cleanUser) ||
        e.email.toLowerCase() === cleanUser
    );

    if (!found) {
      return { success: false, message: 'Tên đăng nhập hoặc mật khẩu không chính xác!' };
    }

    const expectedPass = found.password || '123456';
    if (cleanPassword !== expectedPass) {
      return { success: false, message: 'Tên đăng nhập hoặc mật khẩu không chính xác!' };
    }

    prepareAccountSwitch(found);
    applyCurrentUser(found, true);
    setIsAuthenticated(true);
    addAuditLog(
      'Đăng nhập',
      'Hệ thống',
      found.maNhanVien,
      `Người dùng ${found.tenNhanVien} (${found.maNhanVien} - ${found.chucVu}) đăng nhập thành công`,
      found
    );
    return { success: true };
  };

  const changePassword = async (
    usernameInput: string,
    currentPasswordInput: string,
    newPasswordInput: string
  ): Promise<{ success: boolean; message: string }> => {
    const cleanUser = usernameInput.trim().toLowerCase();
    if (!cleanUser) {
      return { success: false, message: 'Vui lòng nhập mã nhân viên hoặc tên đăng nhập!' };
    }
    if (!currentPasswordInput.trim() || !newPasswordInput.trim()) {
      return { success: false, message: 'Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới!' };
    }
    if (newPasswordInput.trim().length < 4) {
      return { success: false, message: 'Mật khẩu mới phải có ít nhất 4 ký tự!' };
    }

    const cleanCurrent = currentPasswordInput.trim();
    const cleanNew = newPasswordInput.trim();
    let serverUpdated = false;

    try {
      const resp = await fetch('/api/auth/change-password', {
        method: 'POST',
        credentials: 'include',
        headers: buildSyncFetchHeaders(true),
        body: JSON.stringify({
          username: cleanUser,
          currentPassword: cleanCurrent,
          newPassword: cleanNew,
        }),
      });
      if (resp.ok) {
        serverUpdated = true;
      } else if (resp.status === 401 || resp.status === 400) {
        const errData = (await resp.json().catch(() => ({}))) as { message?: string };
        return {
          success: false,
          message: errData.message || 'Thông tin tài khoản hoặc mật khẩu hiện tại không chính xác!',
        };
      }
    } catch {
      // Offline fallback below
    }

    const found = employeesRef.current.find(
      (e) =>
        e.maNhanVien.toLowerCase() === cleanUser ||
        (e.username && e.username.toLowerCase() === cleanUser) ||
        e.email.toLowerCase() === cleanUser
    );

    if (!found && !serverUpdated) {
      return { success: false, message: 'Thông tin tài khoản hoặc mật khẩu hiện tại không chính xác!' };
    }

    if (found) {
      if (!serverUpdated) {
        const expectedPass = found.password || '123456';
        if (cleanCurrent !== expectedPass) {
          return {
            success: false,
            message: 'Thông tin tài khoản hoặc mật khẩu hiện tại không chính xác!',
          };
        }
      }

      const updatedEmp: Employee = { ...found, password: cleanNew };
      setEmployees((prev) =>
        prev.map((e) => (e.maNhanVien === found.maNhanVien ? updatedEmp : e))
      );
      if (currentUserRef.current.maNhanVien === found.maNhanVien) {
        applyCurrentUser(updatedEmp, false);
      }

      addAuditLog(
        'Cập nhật',
        'Bảo mật tài khoản',
        found.maNhanVien,
        `Người dùng ${found.tenNhanVien} (${found.maNhanVien}) đã đổi mật khẩu đăng nhập.`,
        found
      );
    }

    return {
      success: true,
      message: serverUpdated
        ? 'Đổi mật khẩu thành công! Mật khẩu mới đã được đồng bộ cho tất cả thiết bị.'
        : 'Đổi mật khẩu thành công! Bạn có thể sử dụng mật khẩu mới ngay.',
    };
  };

  const adminResetEmployeePassword = async (
    employeeCode: string,
    newPasswordInput: string
  ): Promise<{ success: boolean; message: string }> => {
    const actor = currentUserRef.current;
    if (!isAdminLevel(actor)) {
      return { success: false, message: 'Chỉ tài khoản Admin mới có quyền cấp lại mật khẩu nhân viên.' };
    }
    const codeKey = employeeCode.trim().toUpperCase();
    const cleanNew = newPasswordInput.trim();
    if (!codeKey) {
      return { success: false, message: 'Thiếu mã nhân viên cần cấp lại mật khẩu.' };
    }
    if (cleanNew.length < 4 || cleanNew.length > 128) {
      return { success: false, message: 'Mật khẩu mới phải có từ 4 đến 128 ký tự.' };
    }

    if (!serverSessionTokenRef.current) {
      await restoreServerSessionFromCookie();
    }

    let serverUpdated = false;
    try {
      const resp = await fetch('/api/auth/change-password', {
        method: 'POST',
        credentials: 'include',
        headers: buildSyncFetchHeaders(true),
        body: JSON.stringify({
          username: codeKey,
          newPassword: cleanNew,
          adminReset: true,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; message?: string };
      if (resp.ok && data.ok) {
        serverUpdated = true;
      } else {
        return {
          success: false,
          message: data.message || 'Không thể cấp lại mật khẩu trên máy chủ. Vui lòng thử lại.',
        };
      }
    } catch {
      return {
        success: false,
        message: 'Không thể kết nối máy chủ để cấp lại mật khẩu. Vui lòng kiểm tra kết nối mạng.',
      };
    }

    const targetEmp = employeesRef.current.find(
      (e) => e.maNhanVien.trim().toUpperCase() === codeKey
    );
    addAuditLog(
      'Cập nhật',
      'Bảo mật tài khoản',
      codeKey,
      `Admin ${actor.tenNhanVien} (${actor.maNhanVien}) đã đặt lại mật khẩu đăng nhập cho ${targetEmp?.tenNhanVien || codeKey} (${codeKey}) và thu hồi các phiên đăng nhập cũ.`
    );

    return {
      success: serverUpdated,
      message: `Đã đặt lại mật khẩu mới cho ${targetEmp?.tenNhanVien || codeKey} (${codeKey}) thành công! Các phiên đăng nhập cũ đã được thu hồi và nhân viên có thể đăng nhập ngay bằng mật khẩu mới.`,
    };
  };

  const fetchEmployeePasswordStatuses = async (): Promise<
    Record<
      string,
      {
        userModified: boolean;
        resetByAdmin?: boolean;
        resetBy?: string | null;
        updatedAt: string | null;
      }
    >
  > => {
    if (!isAdminLevel(currentUserRef.current)) return {};
    if (!serverSessionTokenRef.current) {
      await restoreServerSessionFromCookie();
    }
    try {
      const resp = await fetch('/api/auth/password-status', {
        credentials: 'include',
        headers: buildSyncFetchHeaders(false),
      });
      if (!resp.ok) return {};
      const data = (await resp.json()) as {
        ok?: boolean;
        statuses?: Record<
          string,
          {
            userModified: boolean;
            resetByAdmin?: boolean;
            resetBy?: string | null;
            updatedAt: string | null;
          }
        >;
      };
      return data.ok && data.statuses ? data.statuses : {};
    } catch {
      return {};
    }
  };

  const logout = () => {
    const actor = currentUserRef.current || currentUser;
    leavePresenceSession(false);
    // Record & send logout audit log BEFORE clearing the server session token
    addAuditLog(
      'Đăng xuất',
      'Hệ thống',
      actor.maNhanVien,
      `Người dùng ${actor.tenNhanVien} (${actor.maNhanVien} - ${actor.chucVu}) đăng xuất khỏi hệ thống`,
      actor
    );
    const activeToken = serverSessionTokenRef.current;
    serverSessionTokenRef.current = null;
    serverRevisionRef.current = 0;
    initialServerSyncDoneRef.current = false;
    setHasServerSyncSession(false);
    setIsRealtimeStreamConnected(false);
    setServerCloudHydrated(false);
    setPendingCloudOpsCount(0);
    setServerSyncStatus('idle');
    void fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: activeToken
        ? {
            'X-Requested-With': 'XMLHttpRequest',
            Authorization: `Bearer ${activeToken}`,
          }
        : { 'X-Requested-With': 'XMLHttpRequest' },
      keepalive: true,
    }).catch(() => {});
    setIsAuthenticated(false);
    explicitGoogleConnectRef.current = false;
    localPresenceRef.current.clear();
    sessionStorage.removeItem('cmms_authenticated');
    sessionStorage.removeItem('cmms_auth_user');
    sessionStorage.removeItem('cmms_session_user');
    void signOutGmail();
  };

  // Email & Alert Service Methods
  const updateEmailConfig = (cfg: Partial<EmailConfig>) => {
    setEmailConfig((prev) => {
      const next = { ...prev, ...cfg };
      syncDoc('settings', 'email_config', {
        key: 'email_config',
        payload: next as unknown as Record<string, unknown>,
      });
      return next;
    });
    addAuditLog('Sửa', 'Cấu hình Email', 'EmailService', 'Cập nhật cài đặt dịch vụ thông báo email');
  };

  const openEmailDispatchModal = (draft: PendingEmailDispatch) => {
    setPendingEmailDispatch(draft);
  };

  const closeEmailDispatchModal = () => {
    setPendingEmailDispatch(null);
  };

  const markEmailDispatchStatus = (
    logId: string,
    status: EmailLog['status'],
    updatedFields?: { to?: string; cc?: string; subject?: string; body?: string }
  ) => {
    setEmailLogs((prev) =>
      prev.map((log) => {
        if (log.id !== logId) return log;
        const nextLog: EmailLog = {
          ...log,
          status,
          recipient: updatedFields?.to !== undefined ? updatedFields.to : log.recipient,
          cc: updatedFields?.cc !== undefined ? updatedFields.cc : log.cc,
          subject: updatedFields?.subject !== undefined ? updatedFields.subject : log.subject,
          fullContent: updatedFields?.body !== undefined ? updatedFields.body : log.fullContent,
          bodySnippet:
            updatedFields?.body !== undefined
              ? updatedFields.body.slice(0, 160) + (updatedFields.body.length > 160 ? '...' : '')
              : log.bodySnippet,
          errorMessage:
            status === 'Đã gửi' || status === 'Đã gửi (Webhook)' || status === 'Đã gửi (Gmail)'
              ? undefined
              : log.errorMessage,
        };
        syncDoc('email_logs', nextLog.id, sanitizeEmailLog(nextLog));
        return nextLog;
      })
    );
  };

  const resolveTargetTabForNotificationType = (
    type: EmailLog['type'],
    relatedId?: string
  ): string => {
    if (type === 'TICKET_MOI') return 'tickets';
    if (type === 'BAO_TRI_DEN_HAN' || type === 'BAO_TRI_QUA_HAN') return 'maintenance';
    if (type === 'KIEM_DINH_DEN_HAN') return 'inspection_calibration';
    if (type === 'GIAO_VIEC' || type === 'BAO_CAO_HOAN_THANH') {
      if (relatedId && relatedId.toUpperCase().startsWith('TK')) return 'tickets';
      return 'my_tasks';
    }
    if (type === 'BAO_CAO_THANG_BGD') return 'monthly_report';
    return 'email_alerts';
  };

  const requestBrowserNotificationPermission = async (): Promise<
    NotificationPermission | 'unsupported'
  > => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setBrowserNotificationPermission('unsupported');
      return 'unsupported';
    }
    try {
      const permission = await window.Notification.requestPermission();
      setBrowserNotificationPermission(permission);
      return permission;
    } catch {
      const current = window.Notification.permission;
      setBrowserNotificationPermission(current);
      return current;
    }
  };

  const triggerWebNotification = (params: {
    type: EmailLog['type'];
    title: string;
    message: string;
    relatedId?: string;
    targetTab?: string;
  }): WebNotificationItem => {
    const now = new Date();
    const timeStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    const item: WebNotificationItem = {
      id: nextUniqueId('WNF'),
      timestamp: timeStr,
      type: params.type,
      title: params.title,
      message: params.message,
      relatedId: params.relatedId,
      targetTab:
        params.targetTab || resolveTargetTabForNotificationType(params.type, params.relatedId),
      read: false,
    };

    setWebNotifications((prev) => [item, ...prev].slice(0, 60));

    if (emailConfig.enableInAppToast !== false) {
      setActiveWebToast(item);
    }

    if (
      emailConfig.enableBrowserNotifications !== false &&
      typeof window !== 'undefined' &&
      'Notification' in window &&
      window.Notification.permission === 'granted'
    ) {
      try {
        const browserNote = new window.Notification(params.title, {
          body: params.message.slice(0, 200),
          tag: item.id,
        });
        browserNote.onclick = () => {
          window.focus();
          if (item.targetTab) {
            window.dispatchEvent(new CustomEvent('fsm:navigate-tab', { detail: item.targetTab }));
          }
          browserNote.close();
        };
      } catch {
        // Ignore browser notification restrictions on certain mobile environments
      }
    }

    return item;
  };

  const markWebNotificationRead = (id: string) => {
    setWebNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  };

  const markAllWebNotificationsRead = () => {
    setWebNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const clearWebNotifications = () => {
    setWebNotifications([]);
  };

  const dismissActiveWebToast = () => {
    setActiveWebToast(null);
  };

  const triggerMorningCheckPopupReminder = (options?: {
    force?: boolean;
    mode?: 'assigned_today' | 'all_pending_today';
  }): { count: number; message: string } => {
    const todayYmd = getTodayISODate();
    const user = currentUserRef.current;
    const mode = options?.mode || 'assigned_today';

    const myPendingToday = dailyAreaChecksRef.current.filter((check) => {
      if (!matchesAssignee(check.nguoiDuocGiao, user)) return false;
      const p = getDailyAreaCheckProgress(check, todayYmd);
      return !p.isFullyCompleted && p.isTodayScheduled && !p.isTodayCompleted;
    });

    const allPendingToday = dailyAreaChecksRef.current.filter((check) => {
      const p = getDailyAreaCheckProgress(check, todayYmd);
      return !p.isFullyCompleted && p.isTodayScheduled && !p.isTodayCompleted;
    });

    const targetList =
      mode === 'all_pending_today'
        ? allPendingToday
        : myPendingToday.length > 0
        ? myPendingToday
        : allPendingToday;

    if (targetList.length > 0) {
      const isMine = mode !== 'all_pending_today' && myPendingToday.length > 0;
      const summary = targetList
        .map(
          (c) =>
            `${c.khuVuc} (${c.nguoiDuocGiao || 'Chưa giao'}${c.hanHoanThanh ? ` · hạn ${c.hanHoanThanh}` : ''})`
        )
        .join('; ');
      const msg = isMine
        ? `Bạn có ${targetList.length} khu vực cần kiểm tra đầu ngày hôm nay (${formatDateVN(todayYmd)}): ${summary}.`
        : `Hôm nay (${formatDateVN(todayYmd)}) còn ${targetList.length} khu vực chưa báo cáo đầu ngày: ${summary}.`;
      triggerWebNotification({
        type: 'GIAO_VIEC',
        title: `[Nhắc Công Việc Đầu Ngày] ${targetList.length} khu vực chưa báo cáo (${formatDateVN(todayYmd)})`,
        message: msg,
        relatedId: targetList[0].id,
        targetTab: 'morning_checks',
      });
      return { count: targetList.length, message: msg };
    }

    const doneMsg = `Tất cả công việc kiểm tra đầu ngày hôm nay (${formatDateVN(todayYmd)}) đã được cập nhật đầy đủ!`;
    if (options?.force) {
      triggerWebNotification({
        type: 'BAO_CAO_HOAN_THANH',
        title: `[Công Việc Đầu Ngày] Popup Web đang hoạt động (${formatDateVN(todayYmd)})`,
        message: doneMsg,
        targetTab: 'morning_checks',
      });
    }
    return { count: 0, message: doneMsg };
  };

  const getVietnamTodayYMD = (): string => {
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date());
    } catch {
      const now = new Date();
      return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    }
  };

  const hashEmailSignature = (str: string): string => {
    let h1 = 0xdeadbeef;
    let h2 = 0x41c6ce57;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
  };

  const normalizeDedupField = (raw: string): string =>
    raw.replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').trim();

  const buildClientEmailDedupSignature = (params: {
    dayYMD: string;
    toList: string[];
    ccList: string[];
    subject: string;
    body: string;
  }): string => {
    const sortedTo = [...params.toList].map((e) => e.toLowerCase()).sort().join(',');
    const sortedCc = [...params.ccList].map((e) => e.toLowerCase()).sort().join(',');
    return `${params.dayYMD}|${sortedTo}|${sortedCc}|${normalizeDedupField(params.subject)}|${normalizeDedupField(params.body)}`;
  };

  const getDailyDedupStorageKey = (dayYMD: string) => `cmms_daily_email_dedup_${dayYMD}`;

  const hasDailyDedupHashInStorage = (dayYMD: string, hash: string): boolean => {
    try {
      const raw = localStorage.getItem(getDailyDedupStorageKey(dayYMD));
      if (!raw) return false;
      const arr = JSON.parse(raw) as unknown;
      return Array.isArray(arr) && arr.includes(hash);
    } catch {
      return false;
    }
  };

  const recordDailyDedupHashInStorage = (dayYMD: string, hash: string) => {
    try {
      const activeKey = getDailyDedupStorageKey(dayYMD);
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && k.startsWith('cmms_daily_email_dedup_') && k !== activeKey) {
          localStorage.removeItem(k);
        }
      }
      const raw = localStorage.getItem(activeKey);
      const parsed = raw ? (JSON.parse(raw) as unknown) : [];
      const arr = Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
      if (!arr.includes(hash)) {
        arr.push(hash);
        localStorage.setItem(activeKey, JSON.stringify(arr.slice(-100)));
      }
    } catch {
      // ignore storage errors
    }
  };

  const sendEmailNotification = async (params: {
    type: EmailLog['type'];
    subject: string;
    body: string;
    recipient?: string;
    cc?: string;
    relatedId?: string;
    interactiveFallback?: boolean;
    webhookUrlOverride?: string;
    userConfirmed?: boolean;
    allowDuplicate?: boolean;
  }): Promise<EmailSendResult> => {
    const rawRecipient = (params.recipient || emailConfig.primaryRecipient || '').trim();
    const rawCc = (params.cc !== undefined ? params.cc : emailConfig.ccRecipients || '').trim();

    const parsedTo = Array.from(
      new Set(
        rawRecipient
          .split(/[,;]+/)
          .map((s) => s.trim())
          .filter((s) => isValidEmailFormat(s))
      )
    );
    const deliverableTo = parsedTo.filter((addr) => !isPlaceholderEmail(addr));
    const deliverableCc = Array.from(
      new Set(
        rawCc
          .split(/[,;]+/)
          .map((s) => s.trim())
          .filter((s) => isValidEmailFormat(s) && !isPlaceholderEmail(s) && !deliverableTo.includes(s))
      )
    );

    const targetRecipient = deliverableTo.join(', ') || rawRecipient;
    const targetCc = deliverableCc.join(', ');
    const now = new Date();
    const todayYMD = getVietnamTodayYMD();
    const timeStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    const logId = nextUniqueId('EML');
    const webhookUrl = (
      params.webhookUrlOverride !== undefined
        ? params.webhookUrlOverride
        : emailConfig.webhookUrl || ''
    ).trim();

    const deliveryMode = emailConfig.notificationMode || 'both';
    const shouldNotifyWeb = deliveryMode === 'web_only' || deliveryMode === 'both';

    const dedupSignature = buildClientEmailDedupSignature({
      dayYMD: todayYMD,
      toList: deliverableTo,
      ccList: deliverableCc,
      subject: params.subject,
      body: params.body,
    });
    const dedupHash = hashEmailSignature(dedupSignature);
    const shouldCheckDedup =
      deliveryMode !== 'web_only' && !params.allowDuplicate && deliverableTo.length > 0;

    if (shouldCheckDedup) {
      const normalizedSubj = normalizeDedupField(params.subject);
      const normalizedBody = normalizeDedupField(params.body);
      const sortedTargetTo = [...deliverableTo].map((e) => e.toLowerCase()).sort().join(',');

      const alreadySentInLogs = latestSnapshotRef.current.emailLogs.some((log) => {
        if (!log.timestamp || !log.timestamp.startsWith(todayYMD)) return false;
        if (
          log.status === 'Thất bại' ||
          log.status === 'Chờ người dùng gửi' ||
          log.status === 'Thông báo Web'
        ) {
          return false;
        }
        if (
          params.relatedId === 'AUTO-INSPECTION-REMINDER' &&
          log.relatedId === 'AUTO-INSPECTION-REMINDER'
        ) {
          return true;
        }
        const logTo = log.recipient
          .split(/[,;]+/)
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean)
          .sort()
          .join(',');
        return (
          logTo === sortedTargetTo &&
          normalizeDedupField(log.subject || '') === normalizedSubj &&
          normalizeDedupField(log.fullContent || '') === normalizedBody
        );
      });

      if (
        inFlightEmailSignaturesRef.current.has(dedupSignature) ||
        hasDailyDedupHashInStorage(todayYMD, dedupHash) ||
        alreadySentInLogs
      ) {
        return {
          success: true,
          method: 'auto',
          deduplicated: true,
          webNotified: false,
          recipient: targetRecipient,
          logId: '',
          message: 'Email cùng nội dung đã được gửi trong ngày hôm nay (hệ thống tự động chặn gửi trùng).',
        };
      }
    }

    // Trigger instant 0đ Web Notification when enabled
    let webNotified = false;
    if (shouldNotifyWeb) {
      const compactSummary = params.body
        .replace(/^Kính gửi[^\n]*\n+/i, '')
        .replace(/\s+/g, ' ')
        .trim();
      triggerWebNotification({
        type: params.type,
        title: params.subject,
        message: compactSummary.slice(0, 180) + (compactSummary.length > 180 ? '...' : ''),
        relatedId: params.relatedId,
        targetTab: resolveTargetTabForNotificationType(params.type, params.relatedId),
      });
      webNotified = true;
    }

    // If user chose Web Only mode (100% free), log and return immediately without requiring email credentials
    if (deliveryMode === 'web_only') {
      const webOnlyLog: EmailLog = {
        id: logId,
        timestamp: timeStr,
        type: params.type,
        recipient: targetRecipient ? `${targetRecipient} (Web)` : 'Thông báo Web (Miễn phí 0đ)',
        cc: targetCc,
        subject: params.subject,
        bodySnippet: params.body.slice(0, 160) + (params.body.length > 160 ? '...' : ''),
        fullContent: params.body,
        status: 'Thông báo Web',
        relatedId: params.relatedId,
      };
      setEmailLogs((prev) => [webOnlyLog, ...prev]);
      syncDoc('email_logs', webOnlyLog.id, sanitizeEmailLog(webOnlyLog));
      addAuditLog('Thêm', 'Thông báo Web', logId, `Đã phát thông báo Web miễn phí: ${params.subject}`);

      return {
        success: true,
        method: 'auto',
        channel: 'web',
        webNotified: true,
        recipient: 'Thông báo Web (Miễn phí 0đ)',
        logId,
        message: 'Đã phát thông báo Web tức thời (miễn phí 100%, không cần SMTP/Email)!',
      };
    }

    const htmlBody = buildProfessionalEmailHtml({
      type: params.type,
      subject: params.subject,
      body: params.body,
      senderName: emailConfig.senderName,
      relatedId: params.relatedId,
      timestamp: timeStr,
    });

    let sentSuccess = false;
    let sentChannel: 'gmail' | 'smtp' | 'resend' | 'webhook' | undefined;
    let serverDeduplicated = false;
    let notConfigured = false;
    let needsGmailAuth = false;
    let errorMessage = '';

    if (shouldCheckDedup) {
      inFlightEmailSignaturesRef.current.add(dedupSignature);
    }

    try {
      if (parsedTo.length === 0) {
        errorMessage = 'Địa chỉ email người nhận đang trống hoặc sai định dạng.';
      } else if (deliverableTo.length === 0) {
        errorMessage = `Địa chỉ người nhận (${parsedTo.join(', ')}) đang là email mẫu (@factory.com). Vui lòng sửa thành Gmail / email thật trước khi gửi.`;
      } else {
        // 1. User-confirmed direct Gmail API dispatch (if signed in with Google)
        const gmailToken = getGmailAccessToken();
        if (params.userConfirmed && gmailToken) {
          try {
            await sendViaGmailApi({
              to: targetRecipient,
              cc: targetCc,
              subject: params.subject,
              body: params.body,
              html: htmlBody,
              senderName: emailConfig.senderName,
              fromEmail: gmailUser?.email,
            });
            sentSuccess = true;
            sentChannel = 'gmail';
          } catch (gmailErr) {
            const gMsg = gmailErr instanceof Error ? gmailErr.message : '';
            if (
              gMsg === '__GMAIL_TOKEN_EXPIRED__' ||
              gMsg === '__GMAIL_NOT_AUTHENTICATED__' ||
              gMsg === '__GMAIL_INSUFFICIENT_SCOPE__'
            ) {
              clearGmailAccessToken();
              setIsGmailConnected(false);
              needsGmailAuth = true;
              errorMessage =
                gMsg === '__GMAIL_INSUFFICIENT_SCOPE__'
                  ? 'Tài khoản Google chưa được cấp quyền gửi Gmail (gmail.send). Hãy bấm "Sign in with Google" và tích chọn ô cấp quyền gửi email.'
                  : 'Phiên kết nối Gmail đã hết hạn. Vui lòng bấm "Sign in with Google" để kết nối lại Gmail.';
            } else if (gMsg.startsWith('__GMAIL_API_DISABLED__:')) {
              errorMessage =
                'Gmail API chưa được bật trên Google Cloud Project của ứng dụng. Bạn vẫn có thể dán Webhook Google Apps Script (miễn phí 30s) hoặc bật Gmail API trong Cloud Console.';
            } else {
              errorMessage = `Lỗi Gmail API: ${gMsg || 'Không thể gửi qua Gmail'}`;
            }
          }
        }

        // 2. Fallback to backend dispatch (Webhook / Server SMTP / Resend) if Gmail API was not used or failed
        if (!sentSuccess) {
          try {
            const apiRes = await fetch('/api/send-email', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                to: targetRecipient,
                cc: targetCc,
                subject: params.subject,
                body: params.body,
                html: htmlBody,
                senderName: emailConfig.senderName,
                webhookUrl,
                type: params.type,
                relatedId: params.relatedId || '',
                timestamp: timeStr,
                allowDuplicate: Boolean(params.allowDuplicate),
              }),
            });

            const contentType = apiRes.headers.get('content-type') || '';
            if (apiRes.status === 404 || !contentType.includes('application/json')) {
              throw new Error('__API_UNAVAILABLE__');
            }

            const data = (await apiRes.json()) as {
              ok?: boolean;
              deduplicated?: boolean;
              channel?: 'smtp' | 'resend' | 'webhook';
              notConfigured?: boolean;
              message?: string;
            };

            if (apiRes.ok && data.ok) {
              sentSuccess = true;
              serverDeduplicated = Boolean(data.deduplicated);
              sentChannel = data.channel || 'smtp';
            } else {
              notConfigured = Boolean(data.notConfigured);
              if (!errorMessage || !data.notConfigured) {
                errorMessage = data.message || `Không thể gửi email (HTTP ${apiRes.status})`;
              }
            }
        } catch (err) {
          const msg = err instanceof Error ? err.message : '';
          if (msg === '__API_UNAVAILABLE__' && webhookUrl && /^https?:\/\//i.test(webhookUrl)) {
            const lowerWebhook = webhookUrl.toLowerCase();
            const isAppsScript = lowerWebhook.includes('script.google.com');
            if (isAppsScript && /\/dev(\?|$)/i.test(webhookUrl)) {
              errorMessage =
                'Link Google Apps Script đang là link thử nghiệm (/dev). Hãy Deploy → Web App và copy link kết thúc bằng /exec.';
            } else {
              const payload = {
                to: targetRecipient,
                cc: targetCc,
                subject: params.subject,
                body: params.body,
                htmlBody,
                timestamp: timeStr,
                sender: emailConfig.senderName,
                type: params.type,
                relatedId: params.relatedId || '',
              };
              try {
                const directRes = await fetch(webhookUrl, {
                  method: 'POST',
                  headers: {
                    'Content-Type': isAppsScript ? 'text/plain;charset=utf-8' : 'application/json',
                  },
                  body: JSON.stringify(payload),
                });
                const directText = await directRes.text().catch(() => '');
                if (!directRes.ok) {
                  throw new Error(`Webhook HTTP ${directRes.status}`);
                }
                if (/<!doctype|<html|accounts\.google\.com|ServiceLogin|Script function not found/i.test(directText)) {
                  throw new Error(
                    'Webhook Apps Script trả về HTML/lỗi (chưa chọn quyền "Anyone / Bất kỳ ai" khi Deploy hoặc thiếu doPost).'
                  );
                }
                if (isAppsScript) {
                  let parsed: { ok?: boolean; error?: string } | null = null;
                  try {
                    parsed = directText ? (JSON.parse(directText) as { ok?: boolean; error?: string }) : null;
                  } catch {
                    throw new Error(
                      'Webhook Apps Script không trả về JSON { "ok": true }. Hãy Deploy lại phiên bản mới hoặc xóa Webhook để gửi qua Gmail.'
                    );
                  }
                  if (!parsed || parsed.ok !== true) {
                    throw new Error(parsed?.error || 'Webhook Apps Script không xác nhận đã gửi mail.');
                  }
                } else if (directText) {
                  try {
                    const parsed = JSON.parse(directText) as { ok?: boolean; error?: string };
                    if (parsed && parsed.ok === false) {
                      throw new Error(parsed.error || 'Webhook trả về lỗi xử lý');
                    }
                  } catch (jsonErr) {
                    if (
                      jsonErr instanceof Error &&
                      !jsonErr.message.includes('JSON') &&
                      !jsonErr.message.includes('Unexpected token')
                    ) {
                      throw jsonErr;
                    }
                  }
                }
                sentSuccess = true;
                sentChannel = 'webhook';
              } catch (directErr) {
                errorMessage =
                  directErr instanceof Error
                    ? directErr.message
                    : 'Không thể xác nhận Webhook gửi email (lỗi CORS/kết nối). Hãy bấm "Sign in with Google" để gửi trực tiếp qua Gmail.';
              }
            }
          } else if (msg === '__API_UNAVAILABLE__') {
            notConfigured = true;
            if (!errorMessage) {
              errorMessage =
                'Bạn chưa kết nối Gmail (Sign in with Google) hoặc chưa dán Webhook gửi mail tự động.';
            }
          } else if (!errorMessage) {
            errorMessage = msg || 'Lỗi kết nối máy chủ gửi email.';
          }
        }
      }
    }

    if (sentSuccess) {
      if (shouldCheckDedup && !params.allowDuplicate) {
        recordDailyDedupHashInStorage(todayYMD, dedupHash);
      }
      if (serverDeduplicated) {
        return {
          success: true,
          method: sentChannel === 'webhook' ? 'webhook' : 'auto',
          channel: sentChannel,
          deduplicated: true,
          webNotified,
          recipient: targetRecipient,
          logId: '',
          message:
            'Email cùng nội dung đã được gửi trong ngày hôm nay (máy chủ tự động chặn gửi trùng).',
        };
      }

      const logStatus: EmailLog['status'] = shouldNotifyWeb
        ? 'Đã gửi Web + Email'
        : sentChannel === 'gmail'
        ? 'Đã gửi (Gmail)'
        : sentChannel === 'webhook'
        ? 'Đã gửi (Webhook)'
        : 'Đã gửi';
      const sentLog: EmailLog = {
        id: logId,
        timestamp: timeStr,
        type: params.type,
        recipient: targetRecipient,
        cc: targetCc,
        subject: params.subject,
        bodySnippet: params.body.slice(0, 160) + (params.body.length > 160 ? '...' : ''),
        fullContent: params.body,
        status: logStatus,
        relatedId: params.relatedId,
      };
      setEmailLogs((prev) => [sentLog, ...prev]);
      syncDoc('email_logs', sentLog.id, sanitizeEmailLog(sentLog));
      addAuditLog(
        'Thêm',
        'Thông báo Email',
        logId,
        `Đã tự động gửi ${shouldNotifyWeb ? 'Web + ' : ''}email (${sentChannel || 'auto'}) tới ${targetRecipient}: ${params.subject}`
      );
      let channelLabel = '';
      if (sentChannel === 'gmail') {
        channelLabel = gmailUser?.email ? ` qua Gmail (${gmailUser.email})` : ' qua Gmail';
      } else if (sentChannel === 'webhook') {
        let host = 'Webhook';
        try {
          if (webhookUrl) host = new URL(webhookUrl).hostname;
        } catch {
          // ignore
        }
        channelLabel = ` qua Webhook (${host})`;
      } else if (sentChannel === 'smtp') {
        channelLabel = ' qua SMTP';
      } else if (sentChannel === 'resend') {
        channelLabel = ' qua Resend';
      }

      return {
        success: true,
        method: sentChannel === 'webhook' ? 'webhook' : 'auto',
        channel: sentChannel,
        webNotified,
        recipient: targetRecipient,
        logId,
        message: `${shouldNotifyWeb ? 'Đã phát thông báo Web (0đ) & ' : 'Đã '}gửi email${channelLabel} tới ${targetRecipient}`,
      };
    }

    // 3. Honest failure / unconfigured log
    const finalErrorMsg = webNotified
      ? `Đã phát thông báo Web (0đ), nhưng Email chưa gửi được: ${errorMessage}`
      : errorMessage;
    const failedLog: EmailLog = {
      id: logId,
      timestamp: timeStr,
      type: params.type,
      recipient: targetRecipient,
      cc: targetCc,
      subject: params.subject,
      bodySnippet: params.body.slice(0, 160) + (params.body.length > 160 ? '...' : ''),
      fullContent: params.body,
      status: 'Thất bại',
      relatedId: params.relatedId,
      errorMessage: finalErrorMsg,
    };

    setEmailLogs((prev) => [failedLog, ...prev]);
    syncDoc('email_logs', failedLog.id, sanitizeEmailLog(failedLog));
    addAuditLog(
      'Thêm',
      'Thông báo Email',
      logId,
      `Gửi email tự động tới ${targetRecipient} chưa thành công: ${errorMessage}`
    );

    return {
      success: false,
      method: 'failed',
      webNotified,
      notConfigured,
      needsGmailAuth,
      recipient: targetRecipient,
      logId,
      message: finalErrorMsg,
    };
    } finally {
      if (shouldCheckDedup) {
        inFlightEmailSignaturesRef.current.delete(dedupSignature);
      }
    }
  };

  const assignWorkAndNotify = async (params: {
    module: 'THIET_BI' | 'KE_HOACH_BAO_TRI' | 'TICKET';
    targetId: string;
    targetName: string;
    assigneeName: string;
    assigneeNames?: string[];
    assignerName: string;
    note?: string;
    sendEmail?: boolean;
    recipientEmailOverride?: string;
    saveEmailToProfile?: boolean;
  }): Promise<EmailSendResult | null> => {
    if (!canAssignWork(currentUserRef.current)) {
      return null;
    }
    const parsedList =
      params.assigneeNames && params.assigneeNames.length > 0
        ? Array.from(new Set(params.assigneeNames.map((n) => n.trim()).filter(Boolean)))
        : parseAssigneeNames(params.assigneeName);
    const formattedAssignee = formatAssigneeNames(parsedList) || params.assigneeName;
    const resolvedEmails = resolveAssigneeEmails(
      parsedList.length > 0 ? parsedList : params.assigneeName,
      employees,
      emailConfig.primaryRecipient
    );
    const overrideEmail = (params.recipientEmailOverride || '').trim();
    const targetEmail = overrideEmail || resolvedEmails.join(', ') || emailConfig.primaryRecipient;

    // Optionally persist updated real email to single assignee's employee profile
    let updatedEmployeesList = employeesRef.current;
    if (overrideEmail && params.saveEmailToProfile && parsedList.length === 1 && !overrideEmail.includes(',')) {
      const targetNameLower = parsedList[0].trim().toLowerCase();
      updatedEmployeesList = employeesRef.current.map((emp) => {
        if (
          emp.tenNhanVien.trim().toLowerCase() === targetNameLower ||
          emp.maNhanVien.trim().toLowerCase() === targetNameLower
        ) {
          const nextEmp = { ...emp, email: overrideEmail };
          syncDoc('employees_private', nextEmp.maNhanVien, sanitizeEmployeePrivate(nextEmp), updatedEmployeesList);
          return nextEmp;
        }
        return emp;
      });
      setEmployees(updatedEmployeesList);
      if (
        currentUserRef.current.tenNhanVien.trim().toLowerCase() === targetNameLower ||
        currentUserRef.current.maNhanVien.trim().toLowerCase() === targetNameLower
      ) {
        applyCurrentUser({ ...currentUserRef.current, email: overrideEmail }, false);
      }
      if (cloudUserRef.current?.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL) {
        void propagateAllowedEmails(buildAllowedEmails(updatedEmployeesList, cloudUserRef.current.email));
      }
    }

    const trimmedNote = (params.note || '').trim();
    const [yr, mo, dy] = getTodayISODate().split('-');
    const todayVN = `${dy}/${mo}/${yr}`;
    const formattedDirective = trimmedNote
      ? `[Giao việc ${todayVN} · ${params.assignerName}]: ${trimmedNote}`
      : '';

    if (params.module === 'THIET_BI') {
      const updatedEquipments: Equipment[] = [];
      const nextEqList = latestSnapshotRef.current.equipment.map((eq) => {
        if (eq.maThietBi !== params.targetId) return eq;
        const nextEq: Equipment = {
          ...eq,
          nguoiPhuTrach: formattedAssignee,
          nguoiGiaoViec: params.assignerName,
          email: targetEmail || eq.email,
        };
        updatedEquipments.push(nextEq);
        return nextEq;
      });
      if (updatedEquipments.length > 0) {
        latestSnapshotRef.current = { ...latestSnapshotRef.current, equipment: nextEqList };
        setEquipment(nextEqList);
        updatedEquipments.forEach((nextEq) => {
          syncDoc('equipment', nextEq.maThietBi, sanitizeEquipment(nextEq), updatedEmployeesList);
        });
      }

      const updatedPlans: MaintenancePlan[] = [];
      const nextPlanList = latestSnapshotRef.current.maintenancePlans.map((p) => {
        if (p.maThietBi !== params.targetId) return p;
        const nextPlan: MaintenancePlan = {
          ...p,
          nguoiPhuTrach: formattedAssignee,
          nguoiGiaoViec: params.assignerName,
          ghiChu: formattedDirective || p.ghiChu,
        };
        updatedPlans.push(nextPlan);
        return nextPlan;
      });
      if (updatedPlans.length > 0) {
        latestSnapshotRef.current = { ...latestSnapshotRef.current, maintenancePlans: nextPlanList };
        setMaintenancePlans(nextPlanList);
        updatedPlans.forEach((nextPlan) => {
          syncDoc('maintenance_plans', nextPlan.id, sanitizeMaintenancePlan(nextPlan), updatedEmployeesList);
        });
      }
    } else if (params.module === 'KE_HOACH_BAO_TRI') {
      const strippedEqCode = params.targetId.startsWith('PLAN-')
        ? params.targetId.slice(5)
        : params.targetId;
      const updatedPlans: MaintenancePlan[] = [];
      const nextPlanList = latestSnapshotRef.current.maintenancePlans.map((p) => {
        if (
          p.id !== params.targetId &&
          p.maThietBi !== params.targetId &&
          p.maThietBi !== strippedEqCode
        ) {
          return p;
        }
        const nextPlan: MaintenancePlan = {
          ...p,
          nguoiPhuTrach: formattedAssignee,
          nguoiGiaoViec: params.assignerName,
          ghiChu: formattedDirective || p.ghiChu,
        };
        updatedPlans.push(nextPlan);
        return nextPlan;
      });
      if (updatedPlans.length > 0) {
        latestSnapshotRef.current = { ...latestSnapshotRef.current, maintenancePlans: nextPlanList };
        setMaintenancePlans(nextPlanList);
        updatedPlans.forEach((nextPlan) => {
          syncDoc('maintenance_plans', nextPlan.id, sanitizeMaintenancePlan(nextPlan), updatedEmployeesList);
        });
      }
    } else if (params.module === 'TICKET') {
      const updatedTickets: Ticket[] = [];
      const nextTicketList = latestSnapshotRef.current.tickets.map((t) => {
        if (t.maTicket !== params.targetId) return t;
        const nextDesc =
          formattedDirective && !(t.moTaChiTiet || '').includes(trimmedNote)
            ? `${(t.moTaChiTiet || '').trim()}\n${formattedDirective}`.trim()
            : t.moTaChiTiet;
        const nextTicket: Ticket = {
          ...t,
          nguoiPhuTrach: formattedAssignee,
          nguoiGiaoViec: params.assignerName,
          moTaChiTiet: nextDesc,
        };
        updatedTickets.push(nextTicket);
        return nextTicket;
      });
      if (updatedTickets.length > 0) {
        latestSnapshotRef.current = { ...latestSnapshotRef.current, tickets: nextTicketList };
        setTickets(nextTicketList);
        updatedTickets.forEach((nextTicket) => {
          syncDoc('tickets', nextTicket.maTicket, sanitizeTicket(nextTicket), updatedEmployeesList);
        });
      }
    }

    const moduleLabel =
      params.module === 'THIET_BI'
        ? 'Danh sách thiết bị'
        : params.module === 'KE_HOACH_BAO_TRI'
        ? 'Kế hoạch bảo trì'
        : 'Quản lý Tickets';

    addAuditLog(
      'Cập nhật',
      moduleLabel,
      params.targetId,
      `Giao việc cho ${formattedAssignee} (Người giao: ${params.assignerName})${params.note ? ` - ${params.note}` : ''}`
    );

    if (params.sendEmail !== false) {
      const subj = `[FACILITY SYSTEM MANAGEMENT - Giao Việc ${moduleLabel}] ${params.targetName} (${params.targetId})`;
      const body = `Kính gửi ${formattedAssignee},\n\nBạn vừa được giao nhiệm vụ trên hệ thống FACILITY SYSTEM MANAGEMENT:\n- Phân hệ: ${moduleLabel}\n- Đối tượng / Mã: ${params.targetName} (${params.targetId})\n- Người giao việc: ${params.assignerName}\n- Người phụ trách thực hiện (${parsedList.length || 1} người): ${formattedAssignee}\n${params.note ? `- Nội dung chỉ đạo: ${params.note}\n` : ''}\nSau khi hoàn tất, vui lòng cập nhật kết quả và ảnh trước/sau trên FACILITY SYSTEM MANAGEMENT để hệ thống tự động gửi báo cáo về Admin và Kỹ sư thiết bị.\n\nTrân trọng,\n${emailConfig.senderName}`;

      return await sendEmailNotification({
        type: 'GIAO_VIEC',
        subject: subj,
        body,
        recipient: targetEmail,
        relatedId: params.targetId,
        interactiveFallback: true,
        userConfirmed: true,
      });
    }

    return null;
  };

  const notifyCompletionReport = async (params: {
    module: 'BAO_TRI' | 'TICKET';
    targetId: string;
    targetName: string;
    reporterName: string;
    assignerName?: string;
    result: string;
    details?: string;
    userConfirmed?: boolean;
  }): Promise<void> => {
    const adminEmails = employees
      .filter(
        (e) =>
          e.chucVu === 'Admin' ||
          e.chucVu === 'Quản trị viên' ||
          e.chucVu === 'Owner' ||
          e.maNhanVien === 'ID1460'
      )
      .map((e) => e.email);

    const engineerEmails = employees
      .filter((e) => e.chucVu === 'Kỹ sư thiết bị')
      .map((e) => e.email);

    const assignerEmp = params.assignerName
      ? employees.find((e) => e.tenNhanVien === params.assignerName)
      : undefined;

    const allRecipients = Array.from(
      new Set(
        [...adminEmails, ...engineerEmails, assignerEmp?.email, emailConfig.primaryRecipient].filter(
          (email): email is string => Boolean(email && email.trim())
        )
      )
    );

    const recipientStr = allRecipients.join(', ') || emailConfig.primaryRecipient;
    const modText = params.module === 'BAO_TRI' ? 'Bảo Trì Thiết Bị' : 'Xử Lý Ticket Sự Cố';
    const subj = `[FACILITY SYSTEM MANAGEMENT - Báo Cáo Hoàn Thành] ${modText}: ${params.targetName} (${params.targetId})`;
    const body = `Kính gửi Admin & Kỹ sư thiết bị (${params.assignerName || 'Kỹ sư phụ trách'}),\n\nNhân sự phụ trách vừa báo cáo hoàn thành công việc trên hệ thống FACILITY SYSTEM MANAGEMENT:\n- Phân hệ: ${modText}\n- Mã / Đối tượng: ${params.targetName} (${params.targetId})\n- Người thực hiện báo cáo: ${params.reporterName}\n- Người giao việc: ${params.assignerName || 'Kỹ sư thiết bị'}\n- Kết quả: ${params.result}\n${params.details ? `- Chi tiết công việc: ${params.details}\n` : ''}\nVui lòng kiểm tra hình ảnh trước/sau xử lý và nghiệm thu trên hệ thống FACILITY SYSTEM MANAGEMENT.\n\nTrân trọng,\n${emailConfig.senderName}`;

    await sendEmailNotification({
      type: 'BAO_CAO_HOAN_THANH',
      subject: subj,
      body,
      recipient: recipientStr,
      relatedId: params.targetId,
      userConfirmed: Boolean(params.userConfirmed),
    });
  };

  const triggerMaintenanceDueAlerts = async (options?: {
    userConfirmed?: boolean;
  }): Promise<{
    sentCount: number;
    dueCount: number;
    result?: EmailSendResult;
  }> => {
    const duePlans = maintenancePlans.filter(
      (p) => p.trangThai === 'Quá hạn' || p.trangThai === 'Tới hạn' || p.trangThai === 'Sắp tới'
    );

    if (duePlans.length === 0) {
      return { sentCount: 0, dueCount: 0 };
    }

    const overdueCount = duePlans.filter((p) => p.trangThai === 'Quá hạn').length;
    const dueTodayCount = duePlans.filter((p) => p.trangThai === 'Tới hạn').length;
    const upcomingCount = duePlans.filter((p) => p.trangThai === 'Sắp tới').length;

    const subj = `[FSM Kế Hoạch] Cảnh báo ${duePlans.length} thiết bị đến hạn bảo trì định kỳ (${overdueCount} quá hạn, ${dueTodayCount} tới hạn, ${upcomingCount} sắp tới)`;

    let body = `Kính gửi Đội ngũ Kỹ thuật & Quản lý Bảo trì Nhà máy,\n\n`;
    body += `Hệ thống FACILITY SYSTEM MANAGEMENT vừa quét kế hoạch bảo dưỡng định kỳ và phát hiện ${duePlans.length} thiết bị máy móc đến hạn bảo trì cần triển khai ngay:\n\n`;

    duePlans.slice(0, 20).forEach((p, i) => {
      body += `${i + 1}. [${p.trangThai.toUpperCase()}] ${p.tenThietBi} (${p.maThietBi})\n`;
      body += `   - Tần suất: ${p.tanSuat} | Ngày đến hạn: ${p.ngayBaoTriTiepTheo} | Người phụ trách: ${p.nguoiPhuTrach}\n`;
    });

    if (duePlans.length > 20) {
      body += `\n... và ${duePlans.length - 20} thiết bị khác đang tới hạn. Vui lòng kiểm tra tab Kế Hoạch Bảo Trì trên hệ thống.\n`;
    }

    body += `\nĐề nghị các kỹ sư phụ trách rà soát tồn kho phụ tùng thay thế và triển khai công việc đúng lịch trình.\n\nTrân trọng,\n${emailConfig.senderName}`;

    const result = await sendEmailNotification({
      type: overdueCount > 0 ? 'BAO_TRI_QUA_HAN' : 'BAO_TRI_DEN_HAN',
      subject: subj,
      body,
      recipient: emailConfig.primaryRecipient,
      relatedId: 'BATCH-DUE-ALERT',
      interactiveFallback: true,
      userConfirmed: Boolean(options?.userConfirmed),
    });

    return { sentCount: 1, dueCount: duePlans.length, result };
  };

  const triggerInspectionDueAlerts = async (
    isAuto: boolean = false,
    options?: { userConfirmed?: boolean }
  ): Promise<{ sentCount: number; dueCount: number; result?: EmailSendResult }> => {
    const liveInspections = latestSnapshotRef.current.safetyInspections;
    const liveEmailConfig = latestSnapshotRef.current.emailConfig;

    const dueItems = liveInspections.filter((item) => {
      const status = getInspectionStatus(
        item.ngayHetHan,
        item.nhacTruocNgay ?? 30,
        item.trangThai === 'Đang kiểm định'
      );
      return status === 'Quá hạn' || status === 'Sắp đến hạn';
    });

    if (dueItems.length === 0) {
      return { sentCount: 0, dueCount: 0 };
    }

    const overdueCount = dueItems.filter(
      (i) => getInspectionStatus(i.ngayHetHan, i.nhacTruocNgay ?? 30) === 'Quá hạn'
    ).length;
    const dueSoonCount = dueItems.length - overdueCount;

    const recipientEmails = Array.from(
      new Set(
        [
          liveEmailConfig.primaryRecipient,
          ...dueItems
            .map((i) => i.emailCanhBao)
            .filter(
              (e): e is string =>
                Boolean(e && e.trim() && !e.trim().toLowerCase().endsWith('@factory.com'))
            ),
        ].filter(Boolean)
      )
    ).join(', ');

    const subj = `[FSM Kiểm Định & Hiệu Chuẩn] ${isAuto ? 'Nhắc lịch tự động: ' : ''}${dueItems.length} thiết bị đến hạn / quá hạn kiểm định (${overdueCount} quá hạn, ${dueSoonCount} sắp đến hạn)`;

    let body = `Kính gửi Đội ngũ An Toàn, Kỹ Thuật & Quản Lý Nhà Máy,\n\n`;
    body += `Hệ thống FACILITY SYSTEM MANAGEMENT tự động rà soát lịch kiểm định an toàn & hiệu chuẩn đo lường và phát hiện ${dueItems.length} hồ sơ cần xử lý:\n\n`;

    dueItems.slice(0, 20).forEach((item, idx) => {
      const daysLeft = getInspectionDaysRemaining(item.ngayHetHan);
      const dayText =
        daysLeft < 0 ? `QUÁ HẠN ${Math.abs(daysLeft)} NGÀY` : daysLeft === 0 ? 'ĐẾN HẠN HÔM NAY' : `Còn ${daysLeft} ngày`;
      body += `${idx + 1}. [${dayText}] ${item.tenThietBi} (${item.maHoSo})\n`;
      body += `   - Phân loại: ${item.phanLoai} | Hạn: ${item.ngayHetHan} | Phụ trách: ${item.nguoiPhuTrach} | Đơn vị: ${item.donViKiemDinh}\n`;
    });

    body += `\nĐề nghị bộ phận kỹ thuật liên hệ đơn vị kiểm định/hiệu chuẩn để thực hiện đúng quy định an toàn và ISO.\n\nTrân trọng,\n${liveEmailConfig.senderName}`;

    const result = await sendEmailNotification({
      type: 'KIEM_DINH_DEN_HAN',
      subject: subj,
      body,
      recipient: recipientEmails || liveEmailConfig.primaryRecipient,
      relatedId: isAuto ? 'AUTO-INSPECTION-REMINDER' : 'MANUAL-INSPECTION-REMINDER',
      interactiveFallback: !isAuto,
      userConfirmed: Boolean(options?.userConfirmed),
    });

    return { sentCount: 1, dueCount: dueItems.length, result };
  };

  // Automatic daily inspection & calibration reminder check — ONLY after authoritative Cloud/Server data is synced
  useEffect(() => {
    if (!isAuthenticated) return;
    if (!emailConfig.enabled || emailConfig.notifyOnInspectionDue === false) return;
    if (cloudSyncStatus === 'syncing' || serverSyncStatus === 'syncing') return;

    const hasAuthoritativeData =
      (cloudSyncStatus === 'synced' && workspaceReadyRef.current) ||
      (serverSyncStatus === 'synced' && serverCloudHydrated && serverRevisionRef.current > 0);
    if (!hasAuthoritativeData) return;

    const todayYMD = getVietnamTodayYMD();
    if (autoInspectionCheckedDateRef.current === todayYMD) return;

    const autoKey = `cmms_auto_inspection_reminder_${todayYMD}`;
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && k.startsWith('cmms_auto_inspection_reminder_') && k !== autoKey) {
          localStorage.removeItem(k);
        }
      }
      if (localStorage.getItem(autoKey) === 'sent') {
        autoInspectionCheckedDateRef.current = todayYMD;
        return;
      }
    } catch {
      // ignore storage errors
    }

    const checkAndTrigger = () => {
      if (autoInspectionCheckedDateRef.current === todayYMD) return;
      const stillAuthoritative =
        (cloudSyncStatus === 'synced' && workspaceReadyRef.current) ||
        (serverSyncStatus === 'synced' && serverCloudHydratedRef.current && serverRevisionRef.current > 0);
      if (!stillAuthoritative) return;

      autoInspectionCheckedDateRef.current = todayYMD;

      const alreadyLoggedAuto = latestSnapshotRef.current.emailLogs.some(
        (log) =>
          log.type === 'KIEM_DINH_DEN_HAN' &&
          log.relatedId === 'AUTO-INSPECTION-REMINDER' &&
          log.timestamp.startsWith(todayYMD) &&
          log.status !== 'Thất bại'
      );
      if (alreadyLoggedAuto) {
        try {
          localStorage.setItem(autoKey, 'sent');
        } catch {
          // ignore
        }
        return;
      }

      const dueItems = latestSnapshotRef.current.safetyInspections.filter((item) => {
        const status = getInspectionStatus(
          item.ngayHetHan,
          item.nhacTruocNgay ?? 30,
          item.trangThai === 'Đang kiểm định'
        );
        return status === 'Quá hạn' || status === 'Sắp đến hạn';
      });

      if (dueItems.length > 0) {
        try {
          localStorage.setItem(autoKey, 'sent');
        } catch {
          // ignore
        }
        void triggerInspectionDueAlerts(true);
      }
    };

    const timer = window.setTimeout(checkAndTrigger, 2000);
    return () => window.clearTimeout(timer);
  }, [
    isAuthenticated,
    emailConfig.enabled,
    emailConfig.notifyOnInspectionDue,
    cloudSyncStatus,
    serverSyncStatus,
    serverCloudHydrated,
  ]);

  const deleteEmailLog = (id: string) => {
    setEmailLogs((prev) => prev.filter((l) => l.id !== id));
    removeDocCloud('email_logs', id);
  };

  const clearEmailLogs = () => {
    const toRemove = [...emailLogs];
    setEmailLogs([]);
    toRemove.forEach((l) => removeDocCloud('email_logs', l.id));
    addAuditLog('Xóa', 'Thông báo Email', 'All', 'Xóa toàn bộ nhật ký gửi email');
  };

  // Reset to default
  const resetToDefaultData = () => {
    setEquipment(INITIAL_EQUIPMENT);
    setMaintenancePlans(INITIAL_MAINTENANCE_PLANS);
    setMaintenanceHistory(INITIAL_MAINTENANCE_HISTORY);
    setTickets(INITIAL_TICKETS);
    setSpareParts(INITIAL_SPARE_PARTS);
    setStockTransactions(INITIAL_STOCK_TRANSACTIONS);
    setPower10Days(INITIAL_POWER_10DAYS);
    setCostRecords(INITIAL_COST_RECORDS);
    setWaterMonthly(INITIAL_WATER_MONTHLY);
    setEmployees(INITIAL_EMPLOYEES);
    setMeterReadings(INITIAL_METER_READINGS);
    setAuditLogs(INITIAL_AUDIT_LOGS);
    setEmailConfig(INITIAL_EMAIL_CONFIG);
    setEmailLogs(INITIAL_EMAIL_LOGS);
    setDocuments(INITIAL_DOCUMENTS);
    setProjects(INITIAL_PROJECTS);
    setSafetyInspections(INITIAL_SAFETY_INSPECTIONS);
    setTools(INITIAL_TOOLS);
    setToolLogs(INITIAL_TOOL_LOGS);
    setDailyAreaChecks(INITIAL_DAILY_AREA_CHECKS);
    setMorningCheckTemplates(DEFAULT_MORNING_CHECK_TEMPLATES);
    setUtilityConnectivity(INITIAL_UTILITY_CONNECTIVITY);
    setCompressorRuntime(INITIAL_COMPRESSOR_RUNTIME);
    setPurchaseRequests(INITIAL_PURCHASE_REQUESTS);
    applyCurrentUser(INITIAL_EMPLOYEES[0], false);
    localStorage.clear();
    if (cloudUserRef.current?.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL) {
      void seedOrPushWorkspaceToFirestore(
        cloudUserRef.current.uid,
        cloudUserRef.current.email,
        {
          equipment: INITIAL_EQUIPMENT,
          maintenancePlans: INITIAL_MAINTENANCE_PLANS,
          maintenanceHistory: INITIAL_MAINTENANCE_HISTORY,
          tickets: INITIAL_TICKETS,
          spareParts: INITIAL_SPARE_PARTS,
          stockTransactions: INITIAL_STOCK_TRANSACTIONS,
          power10Days: INITIAL_POWER_10DAYS,
          waterMonthly: INITIAL_WATER_MONTHLY,
          meterReadings: INITIAL_METER_READINGS,
          costRecords: INITIAL_COST_RECORDS,
          employees: INITIAL_EMPLOYEES,
          documents: INITIAL_DOCUMENTS,
          projects: INITIAL_PROJECTS,
          safetyInspections: INITIAL_SAFETY_INSPECTIONS,
          tools: INITIAL_TOOLS,
          toolLogs: INITIAL_TOOL_LOGS,
          dailyAreaChecks: INITIAL_DAILY_AREA_CHECKS,
          morningCheckTemplates: DEFAULT_MORNING_CHECK_TEMPLATES,
          utilityConnectivity: INITIAL_UTILITY_CONNECTIVITY,
          compressorRuntime: INITIAL_COMPRESSOR_RUNTIME,
          purchaseRequests: INITIAL_PURCHASE_REQUESTS,
          emailLogs: INITIAL_EMAIL_LOGS,
          auditLogs: INITIAL_AUDIT_LOGS,
          emailConfig: INITIAL_EMAIL_CONFIG,
          tariffConfig: DEFAULT_ENERGY_TARIFF_CONFIG,
        },
        { forcePushAll: true, knownCloudIds: knownCloudIdsRef.current }
      );
    }
  };

  // Export full backup
  const exportDatabaseJSON = () => {
    const data = {
      exportedAt: new Date().toISOString(),
      equipment,
      maintenancePlans,
      maintenanceHistory,
      tickets,
      spareParts,
      stockTransactions,
      power10Days,
      costRecords,
      waterMonthly,
      employees,
      meterReadings,
      auditLogs,
      documents,
      projects,
      safetyInspections,
      tools,
      toolLogs,
      dailyAreaChecks,
      morningCheckTemplates,
      monthlyBoardReports,
      utilityConnectivity,
      compressorRuntime,
      purchaseRequests,
      emailConfig,
      emailLogs,
      tariffConfig,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `FSM_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const restoreFullBackup = (data: any): boolean => {
    try {
      if (!data || typeof data !== 'object') return false;
      if (Array.isArray(data.equipment)) setEquipment(data.equipment);
      if (Array.isArray(data.maintenancePlans)) setMaintenancePlans(data.maintenancePlans);
      if (Array.isArray(data.maintenanceHistory)) setMaintenanceHistory(data.maintenanceHistory);
      if (Array.isArray(data.tickets)) setTickets(data.tickets);
      if (Array.isArray(data.spareParts)) setSpareParts(data.spareParts);
      if (Array.isArray(data.stockTransactions)) setStockTransactions(data.stockTransactions);
      if (Array.isArray(data.power10Days)) setPower10Days(data.power10Days);
      if (Array.isArray(data.costRecords)) setCostRecords(data.costRecords);
      if (Array.isArray(data.waterMonthly)) setWaterMonthly(data.waterMonthly);
      if (Array.isArray(data.employees)) setEmployees(data.employees);
      if (Array.isArray(data.meterReadings)) setMeterReadings(data.meterReadings);
      if (Array.isArray(data.documents)) setDocuments(data.documents);
      if (Array.isArray(data.projects)) setProjects(data.projects);
      if (Array.isArray(data.safetyInspections)) setSafetyInspections(data.safetyInspections);
      if (Array.isArray(data.tools)) setTools(data.tools);
      if (Array.isArray(data.toolLogs)) setToolLogs(data.toolLogs);
      if (Array.isArray(data.dailyAreaChecks)) setDailyAreaChecks(data.dailyAreaChecks);
      if (Array.isArray(data.purchaseRequests)) setPurchaseRequests(data.purchaseRequests);
      if (Array.isArray(data.utilityConnectivity)) setUtilityConnectivity(data.utilityConnectivity);
      if (data.compressorRuntime && typeof data.compressorRuntime === 'object') {
        setCompressorRuntime(data.compressorRuntime);
      }
      if (data.morningCheckTemplates && typeof data.morningCheckTemplates === 'object') {
        setMorningCheckTemplates({
          ...DEFAULT_MORNING_CHECK_TEMPLATES,
          ...data.morningCheckTemplates,
        });
      }
      if (data.monthlyBoardReports && typeof data.monthlyBoardReports === 'object') {
        setMonthlyBoardReports({
          defaultBoardRecipients: data.monthlyBoardReports.defaultBoardRecipients || '',
          defaultCcRecipients: data.monthlyBoardReports.defaultCcRecipients || '',
          defaultReportConfig: data.monthlyBoardReports.defaultReportConfig,
          reportsByMonth: data.monthlyBoardReports.reportsByMonth || {},
        });
      }
      if (data.tariffConfig && typeof data.tariffConfig === 'object') {
        setTariffConfig({ ...DEFAULT_ENERGY_TARIFF_CONFIG, ...data.tariffConfig });
      }
      if (data.emailConfig && typeof data.emailConfig === 'object') setEmailConfig(data.emailConfig);
      addAuditLog('Cập nhật', 'Sao Lưu & Khôi Phục', 'Toàn bộ dữ liệu', 'Khôi phục thành công từ file sao lưu');
      if (cloudUserRef.current) {
        const snapToPush: WorkspaceSnapshotData = {
          equipment: Array.isArray(data.equipment) ? data.equipment : equipment,
          maintenancePlans: Array.isArray(data.maintenancePlans) ? data.maintenancePlans : maintenancePlans,
          maintenanceHistory: Array.isArray(data.maintenanceHistory) ? data.maintenanceHistory : maintenanceHistory,
          tickets: Array.isArray(data.tickets) ? data.tickets : tickets,
          spareParts: Array.isArray(data.spareParts) ? data.spareParts : spareParts,
          stockTransactions: Array.isArray(data.stockTransactions) ? data.stockTransactions : stockTransactions,
          power10Days: Array.isArray(data.power10Days) ? data.power10Days : power10Days,
          waterMonthly: Array.isArray(data.waterMonthly) ? data.waterMonthly : waterMonthly,
          meterReadings: Array.isArray(data.meterReadings) ? data.meterReadings : meterReadings,
          costRecords: Array.isArray(data.costRecords) ? data.costRecords : costRecords,
          employees: Array.isArray(data.employees) ? data.employees : employees,
          documents: Array.isArray(data.documents) ? data.documents : documents,
          projects: Array.isArray(data.projects) ? data.projects : projects,
          safetyInspections: Array.isArray(data.safetyInspections) ? data.safetyInspections : safetyInspections,
          tools: Array.isArray(data.tools) ? data.tools : tools,
          toolLogs: Array.isArray(data.toolLogs) ? data.toolLogs : toolLogs,
          dailyAreaChecks: Array.isArray(data.dailyAreaChecks) ? data.dailyAreaChecks : dailyAreaChecks,
          morningCheckTemplates:
            data.morningCheckTemplates && typeof data.morningCheckTemplates === 'object'
              ? { ...DEFAULT_MORNING_CHECK_TEMPLATES, ...data.morningCheckTemplates }
              : morningCheckTemplates,
          monthlyBoardReports:
            data.monthlyBoardReports && typeof data.monthlyBoardReports === 'object'
              ? data.monthlyBoardReports
              : monthlyBoardReports,
          utilityConnectivity: Array.isArray(data.utilityConnectivity)
            ? data.utilityConnectivity
            : utilityConnectivity,
          compressorRuntime:
            data.compressorRuntime && typeof data.compressorRuntime === 'object'
              ? data.compressorRuntime
              : compressorRuntime,
          purchaseRequests: Array.isArray(data.purchaseRequests) ? data.purchaseRequests : purchaseRequests,
          emailLogs: Array.isArray(data.emailLogs) ? data.emailLogs : emailLogs,
          auditLogs,
          emailConfig:
            data.emailConfig && typeof data.emailConfig === 'object' ? data.emailConfig : emailConfig,
          tariffConfig:
            data.tariffConfig && typeof data.tariffConfig === 'object'
              ? { ...DEFAULT_ENERGY_TARIFF_CONFIG, ...data.tariffConfig }
              : tariffConfig,
        };
        void seedOrPushWorkspaceToFirestore(
          cloudUserRef.current.uid,
          cloudUserRef.current.email,
          snapToPush,
          { forcePushAll: true, knownCloudIds: knownCloudIdsRef.current }
        );
      }
      return true;
    } catch (err) {
      console.error('Lỗi khôi phục sao lưu:', err);
      return false;
    }
  };

  return (
    <CMMSContext.Provider
      value={{
        equipment,
        maintenancePlans,
        maintenanceHistory,
        tickets,
        spareParts,
        stockTransactions,
        power10Days,
        costRecords,
        waterMonthly,
        employees,
        meterReadings,
        auditLogs,
        documents,
        projects,
        safetyInspections,
        tools,
        toolLogs,
        dailyAreaChecks,
        morningCheckTemplates,
        monthlyBoardReports,
        utilityConnectivity,
        compressorRuntime,
        purchaseRequests,
        currentUser,
        emailConfig,
        emailLogs,
        autoEmailServerStatus,
        refreshAutoEmailStatus,
        gmailUser,
        isGmailConnected,
        connectGmail,
        disconnectGmail,
        pendingEmailDispatch,
        openEmailDispatchModal,
        closeEmailDispatchModal,
        markEmailDispatchStatus,
        updateEmailConfig,
        sendEmailNotification,
        triggerMaintenanceDueAlerts,
        triggerInspectionDueAlerts,
        deleteEmailLog,
        clearEmailLogs,
        webNotifications,
        activeWebToast,
        browserNotificationPermission,
        requestBrowserNotificationPermission,
        triggerWebNotification,
        markWebNotificationRead,
        markAllWebNotificationsRead,
        clearWebNotifications,
        dismissActiveWebToast,
        morningCheckPopupEnabled,
        setMorningCheckPopupEnabled,
        triggerMorningCheckPopupReminder,
        addEquipment,
        updateEquipment,
        deleteEquipment,
        addMaintenancePlan,
        updateMaintenancePlan,
        rescheduleMaintenancePlan,
        completeMaintenance,
        updateMaintenanceHistory,
        deleteMaintenanceHistory,
        addSafetyInspection,
        updateSafetyInspection,
        deleteSafetyInspection,
        completeSafetyInspection,
        addTool,
        updateTool,
        deleteTool,
        recordToolTransaction,
        addPurchaseRequest,
        updatePurchaseRequest,
        updatePurchaseRequestStatus,
        deletePurchaseRequest,
        addTicket,
        updateTicket,
        deleteTicket,
        addSparePart,
        updateSparePart,
        deleteSparePart,
        createStockTransaction,
        addPower10DaysRecord,
        updatePower10DaysRecord,
        deletePower10DaysRecord,
        addWaterMonthlyRecord,
        updateWaterMonthlyRecord,
        deleteWaterMonthlyRecord,
        addMeterReading,
        addBatchMeterReadings,
        updateMeterReading,
        deleteMeterReading,
        tariffConfig,
        updateTariffConfig,
        addCostRecord,
        updateCostRecord,
        deleteCostRecord,
        setCurrentUser,
        addEmployee,
        updateEmployee,
        addDocument,
        updateDocument,
        deleteDocument,
        addProject,
        updateProject,
        deleteProject,
        updateMorningCheckTemplate,
        resetMorningCheckTemplates,
        addDailyAreaCheck,
        updateDailyAreaCheck,
        submitDailyAreaCheckReport,
        deleteDailyAreaCheck,
        saveMonthlyBoardReport,
        deleteMonthlyBoardReport,
        addUtilityConnectivity,
        updateUtilityConnectivity,
        deleteUtilityConnectivity,
        replaceUtilityConnectivity,
        upsertCompressorMonthlyLog,
        deleteCompressorMonthlyLog,
        recordCompressorReplacement,
        deleteCompressorReplacementEvent,
        updateCompressorUnitSpec,
        updateCompressorThresholds,
        replaceCompressorRuntimeStore,
        isAuthenticated,
        theme,
        toggleTheme,
        setTheme,
        login,
        changePassword,
        adminResetEmployeePassword,
        fetchEmployeePasswordStatuses,
        logout,
        assignWorkAndNotify,
        notifyCompletionReport,
        addAuditLog,
        resetToDefaultData,
        exportDatabaseJSON,
        restoreFullBackup,
        getServerAuthHeaders: buildSyncFetchHeaders,
        cloudSyncStatus,
        cloudUser,
        cloudSyncError,
        lastSyncedAt,
        serverSyncStatus,
        lastServerSyncedAt,
        hasServerSyncSession,
        isRealtimeStreamConnected,
        serverRevision,
        serverCloudHydrated,
        pendingCloudOpsCount,
        connectCloudWithGoogle,
        disconnectCloud,
        forceSyncLocalToCloud,
        pullLatestFromCloud,
        pullLatestFromServer,
        isRefreshingData,
        lastForceRefreshedAt,
        dataCacheVersion,
        forceRefreshData,
        onlineUsers,
        activeViewId,
        setActiveViewId,
        refreshOnlineUsers,
      }}
    >
      {children}
    </CMMSContext.Provider>
  );
};

export const useCMMS = () => {
  const context = useContext(CMMSContext);
  if (!context) {
    throw new Error('useCMMS must be used within a CMMSProvider');
  }
  return context;
};
