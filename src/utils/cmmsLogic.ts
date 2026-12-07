import {
  Equipment,
  MaintenanceFrequency,
  StockTransactionType,
  MaintenancePlan,
  MaintenanceHistory,
  MaintenanceWorkType,
  Employee,
  UserRole,
  APP_VIEW_OPTIONS,
  FacilityProject,
  InspectionCycle,
  InspectionStatus,
  DailyAreaCheck,
  MorningCheckTemplatesMap,
  EnergyTariffConfig,
  DEFAULT_ENERGY_TARIFF_CONFIG,
  Power10Days,
  Ticket,
} from '../types/cmms';

/**
 * Calculates the next maintenance date given the base date and maintenance frequency.
 * Preserves ISO YYYY-MM-DD formatting.
 */
export function calculateNextMaintenanceDate(
  baseDateStr: string,
  frequency: MaintenanceFrequency | string
): string {
  if (!baseDateStr) return '';
  const date = new Date(baseDateStr);
  if (isNaN(date.getTime())) return baseDateStr;

  const normalizedFreq = (frequency || '').trim().toLowerCase();

  switch (normalizedFreq) {
    case 'daily':
    case 'hàng ngày':
      date.setDate(date.getDate() + 1);
      break;

    case 'weekly':
    case 'hàng tuần':
      date.setDate(date.getDate() + 7);
      break;

    case 'monthly':
    case 'hàng tháng':
      date.setMonth(date.getMonth() + 1);
      break;

    case 'quarterly':
    case 'hàng quý':
      date.setMonth(date.getMonth() + 3);
      break;

    case 'yearly':
    case 'hàng năm':
      date.setFullYear(date.getFullYear() + 1);
      break;

    default:
      // Default to 30 days if unknown
      date.setDate(date.getDate() + 30);
      break;
  }

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Returns the user's current local date formatted as YYYY-MM-DD.
 */
export function getTodayISODate(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Determines maintenance status relative to a reference date (defaulting to today)
 */
export function getMaintenanceStatus(
  nextDateStr: string,
  referenceDateStr: string = getTodayISODate()
): 'Quá hạn' | 'Tới hạn' | 'Sắp tới' | 'Đúng hạn' {
  if (!nextDateStr) return 'Đúng hạn';

  const next = new Date(nextDateStr);
  const ref = new Date(referenceDateStr);
  if (isNaN(next.getTime()) || isNaN(ref.getTime())) return 'Đúng hạn';

  // Normalize to start of day UTC
  const nextTime = new Date(next.getFullYear(), next.getMonth(), next.getDate()).getTime();
  const refTime = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate()).getTime();

  const diffDays = Math.round((nextTime - refTime) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return 'Quá hạn';
  } else if (diffDays === 0) {
    return 'Tới hạn';
  } else if (diffDays <= 7) {
    return 'Sắp tới';
  } else {
    return 'Đúng hạn';
  }
}

/**
 * Calculates updated stock quantity based on transaction type.
 */
export function applyStockTransaction(
  currentStock: number,
  type: StockTransactionType | string,
  quantity: number
): number {
  const safeQty = Math.max(0, quantity || 0);
  const safeStock = Math.max(0, currentStock || 0);

  if (type === 'Xuất kho sử dụng') {
    return Math.max(0, safeStock - safeQty);
  } else if (type === 'Nhập kho' || type === 'Hoàn kho') {
    return safeStock + safeQty;
  }
  return safeStock;
}

/**
 * Calculates consumption difference from meter readings.
 */
export function calculateMeterConsumption(chiSoCu: number, chiSoMoi: number): number {
  const cu = Number(chiSoCu) || 0;
  const moi = Number(chiSoMoi) || 0;
  return Math.max(0, moi - cu);
}

/**
 * Format currency in VNĐ
 */
export function formatVND(amount: number): string {
  if (isNaN(amount) || amount === null || amount === undefined) return '0 ₫';
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * Format date display DD/MM/YYYY
 */
export function formatDateVN(dateStr: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dateStr;
}

/**
 * Finds the latest maintenance history record for a given equipment code.
 */
export function getLatestMaintenanceForEquipment(
  maThietBi: string,
  history: MaintenanceHistory[]
): MaintenanceHistory | undefined {
  const matches = history.filter((h) => h.maThietBi === maThietBi);
  if (matches.length === 0) return undefined;
  return matches.sort((a, b) => new Date(b.ngayThucHien).getTime() - new Date(a.ngayThucHien).getTime())[0];
}

/**
 * Classifies a maintenance history entry as either Planned Maintenance or Repair.
 */
export function getHistoryWorkType(record: MaintenanceHistory): MaintenanceWorkType {
  if (record.loaiCongViec === 'Sửa chữa' || record.loaiCongViec === 'Bảo trì theo kế hoạch') {
    return record.loaiCongViec;
  }
  const desc = (record.moTaCongViec || '').toLowerCase();
  if (
    record.ketQua === 'Chưa đạt' ||
    /(sửa chữa|\bsửa\b|khắc phục|sự cố|hỏng|rò rỉ|cháy|\bđứt\b|bất thường|thay khẩn|xử lý lỗi)/.test(
      desc
    )
  ) {
    return 'Sửa chữa';
  }
  return 'Bảo trì theo kế hoạch';
}

/**
 * Automatically synchronizes maintenance plans with planned maintenance history (Lich_su_bao_tri).
 * Repair records ('Sửa chữa') only log into equipment history and do NOT shift preventive maintenance schedules.
 */
export function syncPlansWithHistory(
  plans: MaintenancePlan[],
  history: MaintenanceHistory[]
): MaintenancePlan[] {
  // Map of maThietBi -> latest PLANNED maintenance history item
  const latestHistoryMap = new Map<string, MaintenanceHistory>();
  for (const h of history) {
    if (getHistoryWorkType(h) === 'Sửa chữa') continue;
    const existing = latestHistoryMap.get(h.maThietBi);
    if (!existing || new Date(h.ngayThucHien).getTime() > new Date(existing.ngayThucHien).getTime()) {
      latestHistoryMap.set(h.maThietBi, h);
    }
  }

  return plans.map((plan) => {
    const latest = latestHistoryMap.get(plan.maThietBi);
    if (latest) {
      const alreadySyncedToLatest =
        plan.ngayBaoTriGanNhat === latest.ngayThucHien && Boolean(plan.ngayBaoTriTiepTheo);
      const nextDate = alreadySyncedToLatest
        ? plan.ngayBaoTriTiepTheo
        : calculateNextMaintenanceDate(latest.ngayThucHien, plan.tanSuat);
      const newStatus = getMaintenanceStatus(nextDate);
      return {
        ...plan,
        ngayBaoTriGanNhat: latest.ngayThucHien,
        ngayBaoTriTiepTheo: nextDate,
        trangThai: newStatus,
      };
    }
    const status = getMaintenanceStatus(plan.ngayBaoTriTiepTheo);
    return {
      ...plan,
      trangThai: status,
    };
  });
}

/**
 * Keeps each equipment record's hanBaoTriTiepTheo strictly synchronized with
 * the latest maintenance plans and planned maintenance history so EquipmentTab
 * and MaintenanceTab never show conflicting due dates after remote sync.
 */
export function syncEquipmentDatesWithPlansAndHistory(
  equipmentList: Equipment[],
  plans: MaintenancePlan[],
  history: MaintenanceHistory[]
): Equipment[] {
  const planByEq = new Map<string, MaintenancePlan>();
  for (const p of plans) {
    if (!p.maThietBi || !p.ngayBaoTriTiepTheo) continue;
    const prev = planByEq.get(p.maThietBi);
    if (!prev || (p.ngayBaoTriTiepTheo || '') > (prev.ngayBaoTriTiepTheo || '')) {
      planByEq.set(p.maThietBi, p);
    }
  }

  const latestHistoryMap = new Map<string, MaintenanceHistory>();
  for (const h of history) {
    if (getHistoryWorkType(h) === 'Sửa chữa') continue;
    const existing = latestHistoryMap.get(h.maThietBi);
    if (!existing || new Date(h.ngayThucHien).getTime() > new Date(existing.ngayThucHien).getTime()) {
      latestHistoryMap.set(h.maThietBi, h);
    }
  }

  return equipmentList.map((eq) => {
    const matchingPlan = planByEq.get(eq.maThietBi);
    if (matchingPlan?.ngayBaoTriTiepTheo && matchingPlan.ngayBaoTriTiepTheo !== eq.hanBaoTriTiepTheo) {
      return {
        ...eq,
        hanBaoTriTiepTheo: matchingPlan.ngayBaoTriTiepTheo,
      };
    }
    const latestHist = latestHistoryMap.get(eq.maThietBi);
    if (latestHist && eq.tanSuat) {
      const computedNext = calculateNextMaintenanceDate(latestHist.ngayThucHien, eq.tanSuat);
      if (computedNext && (!eq.hanBaoTriTiepTheo || computedNext > eq.hanBaoTriTiepTheo)) {
        return {
          ...eq,
          hanBaoTriTiepTheo: computedNext,
        };
      }
    }
    return eq;
  });
}

/**
 * Only ID1460 or Owner role is allowed to access data backup / export / reset features.
 */
export function canAccessBackup(user?: Employee | null): boolean {
  if (!user) return false;
  return (
    user.maNhanVien?.trim().toUpperCase() === 'ID1460' ||
    user.username?.trim().toUpperCase() === 'ID1460' ||
    user.chucVu === 'Owner'
  );
}

export const ADMIN_ONLY_VIEWS = ['admin_dashboard', 'admin_work_control', 'employee_performance'] as const;
export const COST_RESTRICTED_VIEWS = ['costs', 'monthly_report'] as const;

/**
 * Only Admin-level users (Owner, Admin, Quản trị viên, ID1460) can access admin-only views.
 */
export function isAdminLevel(user?: Employee | null): boolean {
  if (!user) return false;
  return (
    user.chucVu === 'Owner' ||
    user.chucVu === 'Admin' ||
    user.chucVu === 'Quản trị viên' ||
    user.maNhanVien?.trim().toUpperCase() === 'ID1460' ||
    user.username?.trim().toUpperCase() === 'ID1460'
  );
}

/**
 * Technicians ('Kỹ thuật viên') and Operators ('Nhân viên vận hành') cannot view or export any cost-related data.
 */
export function canViewCosts(user?: Employee | null): boolean {
  if (!user) return false;
  if (isAdminLevel(user)) return true;
  if (user.chucVu === 'Kỹ thuật viên' || user.chucVu === 'Nhân viên vận hành') {
    return false;
  }
  return true;
}

/**
 * Technicians ('Kỹ thuật viên') and Operators ('Nhân viên vận hành') can edit operational records
 * (equipment, tickets, tools, spare parts, maintenance history) but cannot delete them.
 */
export function canDeleteRecords(user?: Employee | null): boolean {
  if (!user) return false;
  if (isAdminLevel(user)) return true;
  if (user.chucVu === 'Kỹ thuật viên' || user.chucVu === 'Nhân viên vận hành') {
    return false;
  }
  return true;
}

/**
 * Technicians ('Kỹ thuật viên') and Operators ('Nhân viên vận hành') have read-only access
 * to maintenance plans (cannot edit, reschedule, assign, or delete plans).
 */
export function canManageMaintenancePlans(user?: Employee | null): boolean {
  if (!user) return false;
  if (isAdminLevel(user)) return true;
  if (user.chucVu === 'Kỹ thuật viên' || user.chucVu === 'Nhân viên vận hành') {
    return false;
  }
  return true;
}

/**
 * Technicians ('Kỹ thuật viên') and Operators ('Nhân viên vận hành') cannot export CSV reports on Dashboard.
 */
export function canExportCSV(user?: Employee | null): boolean {
  if (!user) return false;
  if (isAdminLevel(user)) return true;
  if (user.chucVu === 'Kỹ thuật viên' || user.chucVu === 'Nhân viên vận hành') {
    return false;
  }
  return true;
}

/**
 * Work Assignment ("Giao Việc") permission:
 * - Admin-level users always have it.
 * - Explicitly denied if 'DENY_ASSIGN_WORK' rule is set.
 * - Technicians ('Kỹ thuật viên') & Operators ('Nhân viên vận hành') have it OFF by default,
 *   unless explicitly granted 'ASSIGN_WORK' by Admin in EmployeesTab.
 * - Engineers / Managers / Directors have it ON by default unless explicitly revoked.
 */
export function canAssignWork(user?: Employee | null): boolean {
  if (!user) return false;
  if (isAdminLevel(user)) return true;
  if (Array.isArray(user.quyenHan) && user.quyenHan.includes('DENY_ASSIGN_WORK')) {
    return false;
  }
  if (Array.isArray(user.quyenHan) && user.quyenHan.includes('ASSIGN_WORK')) {
    return true;
  }
  if (user.chucVu === 'Kỹ thuật viên' || user.chucVu === 'Nhân viên vận hành') {
    return false;
  }
  return true;
}

/**
 * Only Admin/Owner/Director/Manager/Chief Engineer/Equipment Engineer can approve, reject,
 * place orders, or confirm receipt on Purchase Requests.
 */
export function canApprovePurchaseRequests(user?: Employee | null): boolean {
  if (!user) return false;
  if (isAdminLevel(user)) return true;
  if (user.chucVu === 'Kỹ thuật viên' || user.chucVu === 'Nhân viên vận hành') {
    return false;
  }
  return true;
}

export const DEFAULT_ENGINEER_VIEWS = [
  'dashboard',
  'my_tasks',
  'morning_checks',
  'profile',
  'equipment',
  'utility_connectivity',
  'compressor_runtime',
  'maintenance',
  'inspection_calibration',
  'tools',
  'tickets',
  'projects',
  'spare_parts',
  'documents',
  'energy',
  'costs',
  'logs',
] as const;

export const DEFAULT_ENGINEER_RULES = [
  'ASSIGN_WORK',
  'MANAGE_EQUIPMENT',
  'MANAGE_PLANS',
  'MANAGE_TICKETS',
  'MANAGE_SPARE_PARTS',
  'MANAGE_WAREHOUSE',
  'MANAGE_ENERGY',
  'MANAGE_COSTS',
] as const;

export const DEFAULT_TECHNICIAN_VIEWS = [
  'dashboard',
  'my_tasks',
  'morning_checks',
  'profile',
  'equipment',
  'utility_connectivity',
  'compressor_runtime',
  'maintenance',
  'inspection_calibration',
  'tools',
  'spare_parts',
  'documents',
  'energy',
] as const;

export const DEFAULT_TECHNICIAN_RULES = [
  'EXECUTE_PLANS',
  'PROCESS_TICKETS',
  'REQUEST_SPARE_PARTS',
] as const;

export const ALL_PERMISSION_RULES = [
  'ALL',
  'ASSIGN_WORK',
  'MANAGE_EQUIPMENT',
  'MANAGE_PLANS',
  'MANAGE_TICKETS',
  'MANAGE_SPARE_PARTS',
  'MANAGE_WAREHOUSE',
  'MANAGE_ENERGY',
  'MANAGE_COSTS',
  'MANAGE_EMPLOYEES',
  'EXECUTE_PLANS',
  'PROCESS_TICKETS',
  'REQUEST_SPARE_PARTS',
] as const;

/**
 * Returns the default allowed view IDs for a role before any Admin-level overrides.
 * - Admin / Owner / Quản trị viên / ID1460: 22/22 views
 * - Director / Người quản lý / Trưởng phòng Kỹ thuật: all non-admin views (20/22)
 * - Kỹ sư thiết bị: 17/22 views (baseline)
 * - Kỹ thuật viên / Nhân viên vận hành: 13/22 views (baseline)
 */
export function getDefaultAllowedViewsForRole(role: UserRole, empCode?: string): string[] {
  const isRoleAdmin =
    role === 'Owner' ||
    role === 'Admin' ||
    role === 'Quản trị viên' ||
    empCode?.trim().toUpperCase() === 'ID1460';
  if (isRoleAdmin) {
    return APP_VIEW_OPTIONS.map((v) => v.id);
  }
  if (
    role === 'Director' ||
    role === 'Người quản lý' ||
    role === 'Trưởng phòng Kỹ thuật'
  ) {
    return APP_VIEW_OPTIONS.filter(
      (v) => !(ADMIN_ONLY_VIEWS as readonly string[]).includes(v.id)
    ).map((v) => v.id);
  }
  if (role === 'Kỹ sư thiết bị') {
    return [...DEFAULT_ENGINEER_VIEWS];
  }
  return [...DEFAULT_TECHNICIAN_VIEWS];
}

/**
 * Returns the default action permission rules for a role before any Admin-level overrides.
 */
export function getDefaultRulesForRole(role: UserRole, empCode?: string): string[] {
  const isRoleAdmin =
    role === 'Owner' ||
    role === 'Admin' ||
    role === 'Quản trị viên' ||
    empCode?.trim().toUpperCase() === 'ID1460';
  if (isRoleAdmin) {
    return [
      'ALL',
      'ASSIGN_WORK',
      'MANAGE_EQUIPMENT',
      'MANAGE_PLANS',
      'MANAGE_TICKETS',
      'MANAGE_SPARE_PARTS',
      'MANAGE_WAREHOUSE',
      'MANAGE_ENERGY',
      'MANAGE_COSTS',
      'MANAGE_EMPLOYEES',
    ];
  }
  if (
    role === 'Director' ||
    role === 'Người quản lý' ||
    role === 'Trưởng phòng Kỹ thuật'
  ) {
    return [
      'ASSIGN_WORK',
      'MANAGE_EQUIPMENT',
      'MANAGE_PLANS',
      'MANAGE_TICKETS',
      'MANAGE_SPARE_PARTS',
      'MANAGE_WAREHOUSE',
      'MANAGE_ENERGY',
      'MANAGE_COSTS',
      'MANAGE_EMPLOYEES',
    ];
  }
  if (role === 'Kỹ sư thiết bị') {
    return [...DEFAULT_ENGINEER_RULES];
  }
  return [...DEFAULT_TECHNICIAN_RULES];
}

/**
 * Returns the effective list of tab/view IDs an employee is authorized to see.
 * Respects Admin-saved allowedViews & explicit DENY_* overrides.
 */
export function getEffectiveAllowedViews(user?: Employee | null): string[] {
  const allViewIds = APP_VIEW_OPTIONS.map((v) => v.id);
  const adminAccess = isAdminLevel(user);
  const costAccess = canViewCosts(user);
  const filterRestrictedViews = (views: string[]) =>
    Array.from(
      new Set(
        views.filter(
          (id) =>
            (adminAccess || !(ADMIN_ONLY_VIEWS as readonly string[]).includes(id)) &&
            (costAccess || !(COST_RESTRICTED_VIEWS as readonly string[]).includes(id))
        )
      )
    );

  if (!user) return ['dashboard'];
  if (adminAccess) {
    return allViewIds;
  }
  if (Array.isArray(user.allowedViews) && user.allowedViews.length > 0) {
    const rules = user.quyenHan || [];
    const resolved = [...user.allowedViews];
    if (!resolved.includes('profile') && !rules.includes('DENY_PROFILE')) {
      resolved.push('profile');
    }
    if (!resolved.includes('morning_checks') && !rules.includes('DENY_MORNING_CHECKS')) {
      resolved.push('morning_checks');
    }
    if (!resolved.includes('utility_connectivity') && !rules.includes('DENY_UTILITY_CONNECTIVITY')) {
      resolved.push('utility_connectivity');
    }
    if (!resolved.includes('compressor_runtime') && !rules.includes('DENY_COMPRESSOR_RUNTIME')) {
      resolved.push('compressor_runtime');
    }
    const isManagementRole =
      user.chucVu === 'Director' ||
      user.chucVu === 'Người quản lý' ||
      user.chucVu === 'Trưởng phòng Kỹ thuật';
    if (
      isManagementRole &&
      costAccess &&
      !resolved.includes('monthly_report') &&
      !rules.includes('DENY_MONTHLY_REPORT')
    ) {
      resolved.push('monthly_report');
    }
    return filterRestrictedViews(resolved);
  }
  if (user.chucVu === 'Kỹ sư thiết bị') {
    return filterRestrictedViews([...DEFAULT_ENGINEER_VIEWS]);
  }
  if (
    user.chucVu === 'Director' ||
    user.chucVu === 'Người quản lý' ||
    user.chucVu === 'Trưởng phòng Kỹ thuật' ||
    user.quyenHan?.includes('ALL')
  ) {
    return filterRestrictedViews(allViewIds);
  }
  return filterRestrictedViews([...DEFAULT_TECHNICIAN_VIEWS]);
}

/**
 * Computes overall progress percentage (0-100) for a project from its WBS tasks or manual override.
 */
export function calculateProjectProgress(project: FacilityProject): number {
  if (project.trangThai === 'Hoàn thành') return 100;
  if (Array.isArray(project.congViec) && project.congViec.length > 0) {
    const total = project.congViec.reduce((sum, task) => {
      const pct = task.trangThai === 'Hoàn thành' ? 100 : Math.min(100, Math.max(0, Number(task.tienDo) || 0));
      return sum + pct;
    }, 0);
    return Math.round(total / project.congViec.length);
  }
  return Math.min(100, Math.max(0, Number(project.tienDoThuCong) || 0));
}

/**
 * Splits a multi-assignee string (e.g. "Nguyễn Văn A, Trần Văn B") into clean unique names.
 */
export function parseAssigneeNames(raw?: string | null): string[] {
  if (!raw || typeof raw !== 'string') return [];
  const parts = raw
    .split(/[,;/]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return Array.from(new Set(parts));
}

/**
 * Formats an array of assignee names into a canonical comma-separated string.
 */
export function formatAssigneeNames(names: string[]): string {
  return Array.from(new Set(names.map((n) => n.trim()).filter(Boolean))).join(', ');
}

const PLACEHOLDER_EMAIL_DOMAINS = ['@factory.com', '@example.com', '@test.com', '@demo.com'];

/**
 * Checks whether an email address looks valid in basic syntax.
 */
export function isValidEmailFormat(email?: string | null): boolean {
  if (!email) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/**
 * Checks whether an email is a non-deliverable demo/placeholder address (e.g. @factory.com).
 */
export function isPlaceholderEmail(email?: string | null): boolean {
  if (!email || !email.trim()) return true;
  const lower = email.trim().toLowerCase();
  if (!isValidEmailFormat(lower)) return true;
  return PLACEHOLDER_EMAIL_DOMAINS.some((domain) => lower.endsWith(domain));
}

/**
 * Resolves all email addresses for one or multiple assignees.
 */
export function resolveAssigneeEmails(
  rawOrNames: string | string[],
  employees: Employee[],
  fallbackEmail?: string
): string[] {
  const names = Array.isArray(rawOrNames)
    ? Array.from(new Set(rawOrNames.map((n) => n.trim()).filter(Boolean)))
    : parseAssigneeNames(rawOrNames);

  const emails: string[] = [];
  names.forEach((name) => {
    const match = employees.find((e) => matchesAssignee(name, e));
    if (match?.email && match.email.trim()) {
      emails.push(match.email.trim());
    }
  });

  if (emails.length === 0 && fallbackEmail && fallbackEmail.trim()) {
    emails.push(fallbackEmail.trim());
  }

  return Array.from(new Set(emails));
}

/**
 * Returns detailed email resolution metadata including missing or placeholder (@factory.com) addresses.
 */
export function resolveAssigneeEmailDetails(
  rawOrNames: string | string[],
  employees: Employee[],
  fallbackEmail?: string
): {
  emails: string[];
  resolvedPairs: { name: string; email: string; isPlaceholder: boolean; employeeCode?: string }[];
  missingEmployees: string[];
  placeholderEmployees: { name: string; email: string; employeeCode?: string }[];
  usedFallback: boolean;
} {
  const names = Array.isArray(rawOrNames)
    ? Array.from(new Set(rawOrNames.map((n) => n.trim()).filter(Boolean)))
    : parseAssigneeNames(rawOrNames);

  const emails: string[] = [];
  const resolvedPairs: { name: string; email: string; isPlaceholder: boolean; employeeCode?: string }[] = [];
  const missingEmployees: string[] = [];
  const placeholderEmployees: { name: string; email: string; employeeCode?: string }[] = [];

  names.forEach((name) => {
    const match = employees.find((e) => matchesAssignee(name, e));
    const email = match?.email?.trim() || '';
    if (email) {
      emails.push(email);
      const placeholder = isPlaceholderEmail(email);
      resolvedPairs.push({
        name: match?.tenNhanVien || name,
        email,
        isPlaceholder: placeholder,
        employeeCode: match?.maNhanVien,
      });
      if (placeholder) {
        placeholderEmployees.push({
          name: match?.tenNhanVien || name,
          email,
          employeeCode: match?.maNhanVien,
        });
      }
    } else {
      missingEmployees.push(match?.tenNhanVien || name);
    }
  });

  let usedFallback = false;
  if (emails.length === 0 && fallbackEmail && fallbackEmail.trim()) {
    emails.push(fallbackEmail.trim());
    usedFallback = true;
  }

  return {
    emails: Array.from(new Set(emails)),
    resolvedPairs,
    missingEmployees,
    placeholderEmployees,
    usedFallback,
  };
}

/**
 * Builds a pre-filled Gmail Web compose URL (safe in iframes via direct <a target="_blank"> click).
 */
export function buildGmailComposeUrl(params: {
  to: string;
  cc?: string;
  subject: string;
  body: string;
}): string {
  const query = new URLSearchParams({
    view: 'cm',
    fs: '1',
    to: params.to.trim(),
    su: params.subject,
    body: params.body,
  });
  if (params.cc && params.cc.trim()) {
    query.set('cc', params.cc.trim());
  }
  return `https://mail.google.com/mail/?${query.toString()}`;
}

/**
 * Builds a standard mailto: URI for native desktop/mobile email clients.
 */
export function buildMailtoUrl(params: {
  to: string;
  cc?: string;
  subject: string;
  body: string;
}): string {
  const cleanTo = params.to
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .join(',');
  const queryParts: string[] = [];
  if (params.cc && params.cc.trim()) {
    queryParts.push(`cc=${encodeURIComponent(params.cc.trim())}`);
  }
  queryParts.push(`subject=${encodeURIComponent(params.subject)}`);
  queryParts.push(`body=${encodeURIComponent(params.body)}`);
  return `mailto:${encodeURIComponent(cleanTo).replace(/%2C/g, ',')}?${queryParts.join('&')}`;
}

function normalizeVietnameseText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9@.\s_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractNameTokens(normalized: string): string[] {
  return normalized
    .split(/[\s._-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

function matchesSingleAssigneeCandidate(candidate: string, user: Employee): boolean {
  const candNorm = normalizeVietnameseText(candidate);
  if (!candNorm) return false;

  const empNameNorm = normalizeVietnameseText(user.tenNhanVien || '');
  const empCodeNorm = normalizeVietnameseText(user.maNhanVien || '');
  const empUsernameNorm = normalizeVietnameseText(user.username || '');
  const empEmailNorm = (user.email || '').trim().toLowerCase();

  if (
    (empNameNorm && candNorm === empNameNorm) ||
    (empCodeNorm && candNorm === empCodeNorm) ||
    (empUsernameNorm && candNorm === empUsernameNorm) ||
    (empEmailNorm && candNorm === empEmailNorm)
  ) {
    return true;
  }

  // Handle Facility Lead / Admin role aliases (e.g. "FCLead")
  if ((candNorm === 'fclead' || candNorm === 'facility lead') && isAdminLevel(user)) {
    return true;
  }

  // Substring match on normalized name (e.g. "Khiem Huynh (ID1460)")
  if (empNameNorm.length >= 4 && candNorm.includes(empNameNorm)) {
    return true;
  }
  if (empCodeNorm.length >= 3 && candNorm.includes(empCodeNorm)) {
    return true;
  }

  // Vietnamese full name vs English / shortened name match (accent-insensitive, word-order tolerant)
  // e.g. "Huỳnh Thiện Khiêm" <-> "Khiem Huynh", "Lê Văn Tuấn" <-> "Tuấn Lê"
  const candTokens = extractNameTokens(candNorm);
  const empTokens = extractNameTokens(empNameNorm);
  if (candTokens.length >= 2 && empTokens.length >= 2) {
    const [smaller, larger] =
      candTokens.length <= empTokens.length ? [candTokens, empTokens] : [empTokens, candTokens];
    const largerSet = new Set(larger);
    if (smaller.every((token) => largerSet.has(token))) {
      return true;
    }
  }

  return false;
}

/**
 * Checks whether a single or comma-separated assignee field includes the given employee.
 * Supports accent-insensitive Vietnamese names, reversed/middle-name variants, employee codes, emails, and role aliases.
 */
export function matchesAssignee(rawField?: string | null, user?: Employee | null): boolean {
  if (!rawField || !user) return false;
  const names = parseAssigneeNames(rawField);
  if (names.length > 0) {
    return names.some((n) => matchesSingleAssigneeCandidate(n, user));
  }
  return matchesSingleAssigneeCandidate(rawField, user);
}

/**
 * Calculates the remaining days until an inspection/calibration due date (negative = overdue).
 */
export function getInspectionDaysRemaining(
  dueDateStr: string,
  referenceDateStr: string = getTodayISODate()
): number {
  if (!dueDateStr) return 999;
  const due = new Date(dueDateStr);
  const ref = new Date(referenceDateStr);
  if (isNaN(due.getTime()) || isNaN(ref.getTime())) return 999;
  const dueMs = new Date(due.getFullYear(), due.getMonth(), due.getDate()).getTime();
  const refMs = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate()).getTime();
  return Math.round((dueMs - refMs) / (1000 * 60 * 60 * 24));
}

/**
 * Computes safety inspection / calibration status from expiration date & reminder lead days.
 */
export function getInspectionStatus(
  dueDateStr: string,
  leadDays: number = 30,
  isInProgress: boolean = false,
  referenceDateStr: string = getTodayISODate()
): InspectionStatus {
  if (isInProgress) return 'Đang kiểm định';
  const diff = getInspectionDaysRemaining(dueDateStr, referenceDateStr);
  if (diff < 0) return 'Quá hạn';
  if (diff <= Math.max(1, leadDays)) return 'Sắp đến hạn';
  return 'Còn hạn';
}

/**
 * Calculates next inspection / calibration due date from completion date and cycle.
 */
export function calculateNextInspectionDate(
  baseDateStr: string,
  cycle: InspectionCycle | string
): string {
  if (!baseDateStr) return '';
  const dt = new Date(baseDateStr);
  if (isNaN(dt.getTime())) return baseDateStr;
  const monthsMap: Record<string, number> = {
    '3 tháng': 3,
    '6 tháng': 6,
    '12 tháng': 12,
    '24 tháng': 24,
    '36 tháng': 36,
  };
  const monthsToAdd = monthsMap[cycle] ?? 12;
  dt.setMonth(dt.getMonth() + monthsToAdd);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const DEFAULT_MORNING_CHECK_TEMPLATES: MorningCheckTemplatesMap = {
  'Vòng trong': {
    khuVuc: 'Vòng trong',
    tieuDe: 'Kiểm tra đầu ngày khu vực sản xuất & văn phòng (Vòng trong)',
    moTaCongViec:
      '1. Kiểm tra nhiệt độ & độ ẩm khu vực xưởng sản xuất, kho nguyên liệu và phòng sạch qua màn hình AHU/BMS.\n2. Kiểm tra áp suất chênh áp phòng Coating, phòng IQC và trạng thái hoạt động quạt hút/quạt cấp.\n3. Kiểm tra chiếu sáng nhà xưởng, văn phòng tầng 1–2, đèn Exit & cửa thoát hiểm không bị che chắn.\n4. Kiểm tra rò rỉ nước/dầu sàn nhà xưởng, khu vực FCU và nhà vệ sinh sản xuất.',
    hanHoanThanh: '08:30',
    nguoiMacDinh: 'Trương Quang Sơn',
  },
  'Vòng Ngoài': {
    khuVuc: 'Vòng Ngoài',
    tieuDe: 'Kiểm tra đầu ngày khuôn viên ngoài xưởng & trạm phụ (Vòng Ngoài)',
    moTaCongViec:
      '1. Kiểm tra hệ thống bơm nước sinh hoạt (WAT-DBV-01/02), mực nước bể ngầm 200m³ và rò rỉ đường ống cấp thoát nước ngoài trời.\n2. Kiểm tra khu vực trạm xử lý nước thải, đầu ra nước thải DI và hệ thống cống rãnh xung quanh nhà máy.\n3. Kiểm tra tủ điện chiếu sáng ngoài trời, hàng rào an toàn, cổng bảo vệ 1 & 2, hệ thống điều hòa nhà bảo vệ.\n4. Kiểm tra khu vực kho hóa chất, mái che, bảng cảnh báo an toàn & bình chữa cháy vòng ngoài.',
    hanHoanThanh: '08:45',
    nguoiMacDinh: 'Lê Văn Thắng',
  },
  'Phòng Utility': {
    khuVuc: 'Phòng Utility',
    tieuDe: 'Kiểm tra đầu ngày Phòng Utility',
    moTaCongViec:
      '1. Kiểm tra thông số vận hành Chiller 01, Chiller 02, Mini Chiller: nhiệt độ nước cấp/hồi, áp suất gas, độ rung và tiếng ồn bất thường.\n2. Kiểm tra cụm bơm nước lạnh (CHWP), bơm giải nhiệt (CLWP) và tháp giải nhiệt Cooling Tower 01–02.\n3. Kiểm tra cụm máy nén khí GA90-1/2, GA75-1, máy sấy khí FD220 và áp suất khí nén đường ống chính.\n4. Kiểm tra tủ điện phân phối MSB1–MSB5, nhiệt độ thanh cái, điện áp 3 pha, máy phát điện dự phòng & hệ thống nước DI.',
    hanHoanThanh: '08:30',
    nguoiMacDinh: 'Đỗ Hữu Thịnh, Trương Quang Sơn',
  },
};

export const WEEK_DAYS_MON_SAT = [1, 2, 3, 4, 5, 6] as const;

function parseYmdUtc(ymd: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((ymd || '').trim());
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatUtcYmd(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getWeekdayLabelVN(ymd: string): string {
  const d = parseYmdUtc(ymd);
  if (!d) return '';
  const day = d.getUTCDay();
  return day === 0 ? 'CN' : `T${day + 1}`;
}

export function getWeekMonToSatRange(
  offsetWeeks: number = 0,
  referenceDate: Date = new Date()
): { start: string; end: string } {
  const baseUtc = new Date(
    Date.UTC(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate())
  );
  const dow = baseUtc.getUTCDay(); // 0=Sun..6=Sat
  const diffToMon = dow === 0 ? -6 : 1 - dow;
  const mon = new Date(baseUtc.getTime());
  mon.setUTCDate(baseUtc.getUTCDate() + diffToMon + offsetWeeks * 7);
  const sat = new Date(mon.getTime());
  sat.setUTCDate(mon.getUTCDate() + 5);
  return {
    start: formatUtcYmd(mon),
    end: formatUtcYmd(sat),
  };
}

export function getScheduledDatesForAreaCheck(
  check: Pick<DailyAreaCheck, 'ngayKiemTra' | 'ngayKetThuc' | 'ngayTrongTuan'>
): string[] {
  const start = parseYmdUtc(check.ngayKiemTra);
  if (!start) return check.ngayKiemTra ? [check.ngayKiemTra] : [];
  const endRaw = check.ngayKetThuc ? parseYmdUtc(check.ngayKetThuc) : null;
  if (!endRaw || endRaw.getTime() <= start.getTime()) {
    return [formatUtcYmd(start)];
  }
  const allowedWeekdays =
    Array.isArray(check.ngayTrongTuan) && check.ngayTrongTuan.length > 0
      ? new Set(check.ngayTrongTuan)
      : new Set<number>([1, 2, 3, 4, 5, 6]);
  const dates: string[] = [];
  const cur = new Date(start.getTime());
  let guard = 0;
  while (cur.getTime() <= endRaw.getTime() && guard < 92) {
    if (allowedWeekdays.has(cur.getUTCDay())) {
      dates.push(formatUtcYmd(cur));
    }
    cur.setUTCDate(cur.getUTCDate() + 1);
    guard += 1;
  }
  return dates.length > 0 ? dates : [formatUtcYmd(start)];
}

export interface DailyAreaCheckProgress {
  scheduledDates: string[];
  lastScheduledDate: string;
  totalDays: number;
  completedDaysCount: number;
  missingDates: string[];
  isLastDayCompleted: boolean;
  isFullyCompleted: boolean;
  overallStatus: DailyAreaCheck['trangThai'];
  overallResult: DailyAreaCheck['ketQua'];
  isTodayScheduled: boolean;
  isTodayCompleted: boolean;
  completionPercent: number;
}

/**
 * Evaluates per-day completion progress across the full assigned schedule up to the last date.
 * A 3-area morning check transitions to 'Đã hoàn thành' automatically once every scheduled day
 * (including the final assigned date) has a completed report submitted.
 */
export function getDailyAreaCheckProgress(
  check: DailyAreaCheck,
  referenceDateStr: string = getTodayISODate()
): DailyAreaCheckProgress {
  const scheduledDates = getScheduledDatesForAreaCheck(check);
  const lastScheduledDate =
    scheduledDates[scheduledDates.length - 1] || check.ngayKetThuc || check.ngayKiemTra || '';

  const reportByDate = new Map<string, NonNullable<DailyAreaCheck['baoCaoTheoNgay']>[number]>();
  if (Array.isArray(check.baoCaoTheoNgay)) {
    for (const r of check.baoCaoTheoNgay) {
      if (r?.ngay) {
        reportByDate.set(r.ngay, r);
      }
    }
  }

  // Legacy single-day compatibility when baoCaoTheoNgay was not yet populated
  if (
    reportByDate.size === 0 &&
    check.ngayKiemTra &&
    (Boolean(check.baoCaoThucTe?.trim()) || check.trangThai === 'Đã hoàn thành')
  ) {
    reportByDate.set(check.ngayKiemTra, {
      ngay: check.ngayKiemTra,
      trangThai: check.trangThai,
      ketQua: check.ketQua,
      baoCaoThucTe: check.baoCaoThucTe || '',
      nguoiBaoCao: check.nguoiBaoCao,
      thoiGianBaoCao: check.thoiGianBaoCao,
      anhHienTruong: check.anhHienTruong,
    });
  }

  const isDayDone = (dayStr: string): boolean => {
    const rep = reportByDate.get(dayStr);
    if (!rep) return false;
    if (rep.trangThai === 'Đã hoàn thành') return true;
    // Handle legacy/imported reports that filled report content without an explicit status
    if (!rep.trangThai && Boolean(rep.baoCaoThucTe && rep.baoCaoThucTe.trim())) return true;
    return false;
  };

  let completedDaysCount = 0;
  const missingDates: string[] = [];
  for (const d of scheduledDates) {
    if (isDayDone(d)) {
      completedDaysCount += 1;
    } else {
      missingDates.push(d);
    }
  }

  const totalDays = scheduledDates.length;
  const isLastDayCompleted = Boolean(lastScheduledDate) && isDayDone(lastScheduledDate);
  const isFullyCompleted =
    (totalDays > 0 && completedDaysCount === totalDays && isLastDayCompleted) ||
    (totalDays <= 1 && reportByDate.size === 0 && check.trangThai === 'Đã hoàn thành');

  const anyStarted = Array.from(reportByDate.values()).some(
    (r) =>
      r.trangThai === 'Đã hoàn thành' ||
      r.trangThai === 'Đang kiểm tra' ||
      Boolean(r.baoCaoThucTe && r.baoCaoThucTe.trim())
  );

  const overallStatus: DailyAreaCheck['trangThai'] = isFullyCompleted
    ? 'Đã hoàn thành'
    : anyStarted
    ? 'Đang kiểm tra'
    : check.trangThai === 'Đang kiểm tra'
    ? 'Đang kiểm tra'
    : 'Chờ kiểm tra';

  const severityRank: Record<DailyAreaCheck['ketQua'], number> = {
    'Chưa đánh giá': 0,
    'Bình thường': 1,
    'Cần theo dõi': 2,
    'Có sự cố': 3,
  };
  let overallResult: DailyAreaCheck['ketQua'] =
    reportByDate.size > 0 ? 'Chưa đánh giá' : check.ketQua || 'Chưa đánh giá';
  for (const r of reportByDate.values()) {
    if ((severityRank[r.ketQua] || 0) > (severityRank[overallResult] || 0)) {
      overallResult = r.ketQua;
    }
  }

  const isTodayScheduled =
    scheduledDates.includes(referenceDateStr) || check.ngayKiemTra === referenceDateStr;
  const isTodayCompleted = isTodayScheduled && isDayDone(referenceDateStr);
  const completionPercent =
    totalDays > 0 ? Math.round((completedDaysCount / totalDays) * 100) : isFullyCompleted ? 100 : 0;

  return {
    scheduledDates,
    lastScheduledDate,
    totalDays,
    completedDaysCount,
    missingDates,
    isLastDayCompleted,
    isFullyCompleted,
    overallStatus,
    overallResult,
    isTodayScheduled,
    isTodayCompleted,
    completionPercent,
  };
}

export function isDailyAreaCheckCompleted(check: DailyAreaCheck): boolean {
  return getDailyAreaCheckProgress(check).isFullyCompleted;
}

export function reconcileDailyAreaCheckStatus(check: DailyAreaCheck): DailyAreaCheck {
  const progress = getDailyAreaCheckProgress(check);
  if (
    check.trangThai === progress.overallStatus &&
    check.ketQua === progress.overallResult
  ) {
    return check;
  }
  return {
    ...check,
    trangThai: progress.overallStatus,
    ketQua: progress.overallResult,
  };
}

/**
 * Returns the clamped Solar discount percentage (default 5% off total Solar electricity cost).
 */
export function getSolarDiscountPct(tariff?: Partial<EnergyTariffConfig> | null): number {
  const raw = tariff?.solarDiscountPct;
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return DEFAULT_ENERGY_TARIFF_CONFIG.solarDiscountPct;
  }
  return Math.min(100, Math.max(0, raw));
}

/**
 * Calculates EVN grid electricity cost across Normal (BT), Peak (CD), and Off-Peak (TD) tiers.
 */
export function calculateEvnEnergyCost(
  evnBT: number,
  evnCD: number,
  evnTD: number,
  tariff: EnergyTariffConfig
): { costBT: number; costCD: number; costTD: number; total: number } {
  const costBT = (evnBT || 0) * (tariff.evnBT || 0);
  const costCD = (evnCD || 0) * (tariff.evnCD || 0);
  const costTD = (evnTD || 0) * (tariff.evnTD || 0);
  return {
    costBT,
    costCD,
    costTD,
    total: costBT + costCD + costTD,
  };
}

/**
 * Calculates Solar electricity cost based on EVN BT & CD tariffs with the configured discount
 * (default 5% off total Solar cost).
 */
export function calculateSolarEnergyCost(
  solarBT: number,
  solarCD: number,
  tariff: EnergyTariffConfig
): {
  discountPct: number;
  factor: number;
  effectiveRateBT: number;
  effectiveRateCD: number;
  grossBT: number;
  grossCD: number;
  grossTotal: number;
  discountAmount: number;
  costBT: number;
  costCD: number;
  total: number;
} {
  const discountPct = getSolarDiscountPct(tariff);
  const factor = (100 - discountPct) / 100;
  const baseBT = tariff.evnBT || 0;
  const baseCD = tariff.evnCD || 0;
  const grossBT = (solarBT || 0) * baseBT;
  const grossCD = (solarCD || 0) * baseCD;
  const grossTotal = grossBT + grossCD;
  const costBT = grossBT * factor;
  const costCD = grossCD * factor;
  const total = grossTotal * factor;
  const discountAmount = grossTotal - total;

  return {
    discountPct,
    factor,
    effectiveRateBT: baseBT * factor,
    effectiveRateCD: baseCD * factor,
    grossBT,
    grossCD,
    grossTotal,
    discountAmount,
    costBT,
    costCD,
    total,
  };
}

/**
 * Calculates combined EVN + discounted Solar electricity cost for a 10-day power record.
 */
export function calculatePowerRecordCost(
  record: Pick<Power10Days, 'evnBT' | 'evnCD' | 'evnTD' | 'solarBT' | 'solarCD'>,
  tariff: EnergyTariffConfig
): {
  evn: ReturnType<typeof calculateEvnEnergyCost>;
  solar: ReturnType<typeof calculateSolarEnergyCost>;
  totalCost: number;
} {
  const evn = calculateEvnEnergyCost(record.evnBT, record.evnCD, record.evnTD, tariff);
  const solar = calculateSolarEnergyCost(record.solarBT, record.solarCD, tariff);
  return {
    evn,
    solar,
    totalCost: evn.total + solar.total,
  };
}

/**
 * Generates a sequential monthly ticket code in the format:
 *   TK-DDMMYYYY-NNN
 * where DDMMYYYY is the creation date (ngày tháng năm tạo) and NNN is the
 * 3-digit sequence number of tickets created within that month (YYYY-MM),
 * resetting to 001 each new month and guaranteeing uniqueness.
 */
export function generateMonthlyTicketCode(
  existingTickets: ReadonlyArray<Pick<Ticket, 'maTicket' | 'ngayTao'>>,
  createdDateIso: string = getTodayISODate()
): string {
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec((createdDateIso || '').trim());
  const todayIso = isoMatch ? `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}` : getTodayISODate();
  const [yyyy, mm, dd] = todayIso.split('-');
  const yearMonth = `${yyyy}-${mm}`;
  const ddmmyyyy = `${dd}${mm}${yyyy}`;
  const mmyyyy = `${mm}${yyyy}`;

  let maxMonthlySeq = 0;
  let monthTicketCount = 0;
  const existingIds = new Set<string>();

  for (const ticket of existingTickets) {
    const code = (ticket.maTicket || '').trim();
    if (code) {
      existingIds.add(code.toUpperCase());
    }
    if (ticket.ngayTao && ticket.ngayTao.startsWith(yearMonth)) {
      monthTicketCount += 1;
    }

    const dmyMatch = /^TK-\d{2}(\d{6})-(\d+)$/i.exec(code);
    if (dmyMatch && dmyMatch[1] === mmyyyy) {
      const seq = Number.parseInt(dmyMatch[2], 10);
      if (Number.isFinite(seq) && seq > maxMonthlySeq) {
        maxMonthlySeq = seq;
      }
      continue;
    }

    const ymdMatch = /^TK-(\d{4})(\d{2})\d{2}-(\d+)$/i.exec(code);
    if (ymdMatch && `${ymdMatch[1]}-${ymdMatch[2]}` === yearMonth) {
      const seq = Number.parseInt(ymdMatch[3], 10);
      if (Number.isFinite(seq) && seq > maxMonthlySeq) {
        maxMonthlySeq = seq;
      }
    }
  }

  let nextSeq = Math.max(maxMonthlySeq, monthTicketCount) + 1;
  let candidate = `TK-${ddmmyyyy}-${String(nextSeq).padStart(3, '0')}`;
  while (existingIds.has(candidate.toUpperCase())) {
    nextSeq += 1;
    candidate = `TK-${ddmmyyyy}-${String(nextSeq).padStart(3, '0')}`;
  }
  return candidate;
}
