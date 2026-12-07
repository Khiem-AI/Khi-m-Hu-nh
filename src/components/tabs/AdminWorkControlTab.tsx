import React, { useMemo, useState } from 'react';
import { useCMMS } from '../../context/CMMSContext';
import { UI_TEXTS } from '../../config/uiTexts';
import {
  DailyAreaCheck,
  Employee,
  Equipment,
  FacilityProject,
  MaintenancePlan,
  MaintenanceWorkType,
  ProjectTask,
  SafetyInspectionItem,
  Ticket,
} from '../../types/cmms';
import {
  formatAssigneeNames,
  formatDateVN,
  getDailyAreaCheckProgress,
  getInspectionStatus,
  getTodayISODate,
  isAdminLevel,
  isDailyAreaCheckCompleted,
  matchesAssignee,
  parseAssigneeNames,
} from '../../utils/cmmsLogic';
import { SmartHorizontalScroll } from '../common/SmartHorizontalScroll';
import {
  AlertTriangle,
  ArrowUpRight,
  BellRing,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  Eye,
  Lock,
  Mail,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  UserCheck,
  Users,
  X,
} from 'lucide-react';

interface AdminWorkControlTabProps {
  onNavigateTab: (tabId: string) => void;
  onOpenEditTicket: (ticket: Ticket) => void;
  onOpenMaintenanceModal: (eq: Equipment, workType?: MaintenanceWorkType) => void;
}

type WorkModuleType =
  | 'MORNING_CHECK'
  | 'MAINTENANCE_PLAN'
  | 'TICKET'
  | 'PROJECT_TASK'
  | 'INSPECTION';

type UnifiedWorkStatus =
  | 'OVERDUE'
  | 'UNREPORTED'
  | 'DUE_SOON'
  | 'ON_TRACK'
  | 'COMPLETED';

type ViewMode = 'TASKS' | 'WORKLOAD' | 'DISPATCH_LOG';
type ScopeFilter = 'ALL' | 'ASSIGNED_BY_ME' | 'UNASSIGNED';
type SortKey = 'URGENCY' | 'DEADLINE_ASC' | 'UPDATED_DESC';

interface UnifiedWorkItem {
  uid: string;
  code: string;
  module: WorkModuleType;
  moduleLabel: string;
  sourceTab: string;
  title: string;
  subtitle: string;
  directive: string;
  assigner: string;
  assigneesRaw: string;
  assignees: string[];
  createdDate: string;
  dueDate: string;
  daysDiff: number | null; // negative = overdue days, 0 = today, positive = days left
  status: UnifiedWorkStatus;
  statusLabel: string;
  statusDetail: string;
  progressText: string;
  progressPct: number;
  priority: 'Khẩn cấp' | 'Cao' | 'Trung bình' | 'Thấp';
  needsAdminApproval?: boolean;
  hasReportEvidence: boolean;
  lastReportSummary?: string;
  rawPlan?: MaintenancePlan;
  rawTicket?: Ticket;
  rawMorningCheck?: DailyAreaCheck;
  rawProject?: FacilityProject;
  rawProjectTask?: ProjectTask;
  rawInspection?: SafetyInspectionItem;
}

interface EmployeeWorkloadRow {
  employee: Employee;
  isOnline: boolean;
  onlineTab?: string;
  totalActive: number;
  overdue: number;
  unreported: number;
  dueSoon: number;
  onTrack: number;
  completed: number;
  totalAll: number;
  onTimeRate: number;
  actionableItems: UnifiedWorkItem[];
}

const MODULE_OPTIONS: { id: WorkModuleType | 'ALL'; label: string }[] = [
  { id: 'ALL', label: 'Tất cả phân hệ' },
  { id: 'MORNING_CHECK', label: 'Công việc đầu ngày' },
  { id: 'MAINTENANCE_PLAN', label: 'Kế hoạch bảo trì' },
  { id: 'TICKET', label: 'Tickets sự cố / yêu cầu' },
  { id: 'PROJECT_TASK', label: 'Công việc dự án' },
  { id: 'INSPECTION', label: 'Kiểm định & Hiệu chuẩn' },
];

const STATUS_META: Record<
  UnifiedWorkStatus,
  {
    label: string;
    rank: number;
    textClass: string;
    dotBg: string;
  }
> = {
  OVERDUE: {
    label: 'Quá hạn',
    rank: 0,
    textClass: 'text-rose-600 dark:text-rose-400',
    dotBg: 'bg-rose-500',
  },
  UNREPORTED: {
    label: 'Chưa báo cáo',
    rank: 1,
    textClass: 'text-amber-600 dark:text-amber-400',
    dotBg: 'bg-amber-500',
  },
  DUE_SOON: {
    label: 'Sắp đến hạn',
    rank: 2,
    textClass: 'text-sky-600 dark:text-sky-400',
    dotBg: 'bg-sky-500',
  },
  ON_TRACK: {
    label: 'Đúng hạn',
    rank: 3,
    textClass: 'text-teal-600 dark:text-teal-400',
    dotBg: 'bg-teal-500',
  },
  COMPLETED: {
    label: 'Hoàn thành',
    rank: 4,
    textClass: 'text-emerald-600 dark:text-emerald-400',
    dotBg: 'bg-emerald-500',
  },
};

const TICKET_SLA_DAYS: Record<string, number> = {
  'Khẩn cấp': 1,
  Cao: 3,
  'Trung bình': 7,
  'Bình thường': 7,
  Thấp: 14,
};

function diffCalendarDays(fromYmd: string, toYmd: string): number | null {
  if (!fromYmd || !toYmd) return null;
  const a = new Date(`${fromYmd.slice(0, 10)}T00:00:00`);
  const b = new Date(`${toYmd.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return null;
  return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
}

function addDaysYmd(ymd: string, days: number): string {
  const d = new Date(`${ymd.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return ymd;
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function escapeCsvCell(val: string | number | undefined | null): string {
  const str = String(val ?? '').replace(/\r?\n/g, ' ');
  if (/[",]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export const AdminWorkControlTab: React.FC<AdminWorkControlTabProps> = ({
  onNavigateTab,
  onOpenEditTicket,
  onOpenMaintenanceModal,
}) => {
  const {
    currentUser,
    employees,
    onlineUsers,
    equipment,
    maintenancePlans,
    maintenanceHistory,
    tickets,
    dailyAreaChecks,
    projects,
    safetyInspections,
    purchaseRequests,
    emailLogs,
    auditLogs,
    assignWorkAndNotify,
    updateDailyAreaCheck,
    updateProject,
    updateSafetyInspection,
    sendEmailNotification,
    triggerWebNotification,
  } = useCMMS();

  const adminAuthorized = isAdminLevel(currentUser);
  const today = getTodayISODate();

  // Navigation & Filters
  const [viewMode, setViewMode] = useState<ViewMode>('TASKS');
  const [statusFilter, setStatusFilter] = useState<UnifiedWorkStatus | 'ALL' | 'ACTIVE'>('ACTIVE');
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>('ALL');
  const [moduleFilter, setModuleFilter] = useState<WorkModuleType | 'ALL'>('ALL');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('ALL');
  const [assignerFilter, setAssignerFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('URGENCY');
  const [logTypeFilter, setLogTypeFilter] = useState<'ALL' | 'ASSIGNMENT' | 'REPORT'>('ALL');

  // Detail & Reassign modals
  const [detailItem, setDetailItem] = useState<UnifiedWorkItem | null>(null);
  const [reassignItem, setReassignItem] = useState<UnifiedWorkItem | null>(null);
  const [reassignSelectedNames, setReassignSelectedNames] = useState<string[]>([]);
  const [reassignNote, setReassignNote] = useState('');
  const [reassignSendEmail, setReassignSendEmail] = useState(true);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const showBanner = (type: 'ok' | 'err', text: string) => {
    setBanner({ type, text });
    window.setTimeout(() => {
      setBanner((prev) => (prev?.text === text ? null : prev));
    }, 5500);
  };

  // Build unified work inventory across all 5 modules
  const allWorkItems: UnifiedWorkItem[] = useMemo(() => {
    const list: UnifiedWorkItem[] = [];

    // Pre-index latest maintenance history per equipment code
    const latestHistoryByEq = new Map<string, { date: string; by: string; result: string; desc: string }>();
    for (const h of maintenanceHistory) {
      const key = (h.maThietBi || '').trim().toUpperCase();
      if (!key) continue;
      const existing = latestHistoryByEq.get(key);
      if (!existing || (h.ngayThucHien || '') > existing.date) {
        latestHistoryByEq.set(key, {
          date: h.ngayThucHien || '',
          by: h.nguoiThucHien || h.nguoiLapBaoCao || '',
          result: h.ketQua || '',
          desc: h.moTaCongViec || '',
        });
      }
    }

    // 1. Morning Area Checks (Công việc đầu ngày)
    for (const check of dailyAreaChecks) {
      const progress = getDailyAreaCheckProgress(check, today);
      const completed = progress.isFullyCompleted || isDailyAreaCheckCompleted(check);
      const startDate = (check.ngayKiemTra || '').slice(0, 10);
      const endDate = (progress.lastScheduledDate || check.ngayKetThuc || check.ngayKiemTra || '').slice(0, 10);
      const daysToEnd = diffCalendarDays(today, endDate);
      const pastExpectedUnreported = progress.missingDates.filter((d) => d < today);

      let status: UnifiedWorkStatus;
      let statusDetail: string;
      if (completed) {
        status = 'COMPLETED';
        statusDetail = `Đã báo cáo đủ ${progress.completedDaysCount}/${progress.totalDays} ngày`;
      } else if (daysToEnd !== null && daysToEnd < 0) {
        status = 'OVERDUE';
        statusDetail = `Quá hạn ${Math.abs(daysToEnd)} ngày · thiếu ${Math.max(1, progress.totalDays - progress.completedDaysCount)} ngày báo cáo`;
      } else if (pastExpectedUnreported.length > 0) {
        status = 'OVERDUE';
        statusDetail = `Thiếu báo cáo ${pastExpectedUnreported.length} ngày trước đó`;
      } else if (progress.isTodayScheduled && !progress.isTodayCompleted) {
        status = 'UNREPORTED';
        statusDetail = `Hôm nay chưa báo cáo (hạn ${check.hanHoanThanh || '08:30'})`;
      } else if (progress.completedDaysCount === 0 && startDate <= today) {
        status = 'UNREPORTED';
        statusDetail = 'Chưa có báo cáo kiểm tra nào';
      } else if (daysToEnd !== null && daysToEnd <= 1) {
        status = 'DUE_SOON';
        statusDetail = daysToEnd === 0 ? 'Ngày cuối kỳ giao việc' : 'Còn 1 ngày kết thúc kỳ';
      } else {
        status = 'ON_TRACK';
        statusDetail =
          startDate > today
            ? `Bắt đầu từ ${formatDateVN(startDate)}`
            : `Đang theo dõi (${progress.completedDaysCount}/${progress.totalDays} ngày)`;
      }

      const assignees = parseAssigneeNames(check.nguoiDuocGiao);
      const latestDayReport = [...(check.baoCaoTheoNgay || [])].sort((a, b) =>
        (b.ngay || '').localeCompare(a.ngay || '')
      )[0];

      list.push({
        uid: `MC-${check.id}`,
        code: check.id,
        module: 'MORNING_CHECK',
        moduleLabel: 'Công việc đầu ngày',
        sourceTab: 'morning_checks',
        title: `${check.khuVuc} — ${check.tieuDe}`,
        subtitle: `${check.caLamViec} · ${formatDateVN(startDate)}${endDate !== startDate ? ` → ${formatDateVN(endDate)}` : ''}`,
        directive: check.moTaCongViec || '',
        assigner: (check.nguoiPhanQuyen || '').trim() || 'Hệ thống / Admin',
        assigneesRaw: check.nguoiDuocGiao || '',
        assignees,
        createdDate: startDate,
        dueDate: endDate,
        daysDiff: daysToEnd,
        status,
        statusLabel: STATUS_META[status].label,
        statusDetail,
        progressText: `${progress.completedDaysCount}/${progress.totalDays} ngày`,
        progressPct: completed ? 100 : progress.completionPercent,
        priority: status === 'OVERDUE' ? 'Cao' : status === 'UNREPORTED' ? 'Cao' : 'Trung bình',
        hasReportEvidence: progress.completedDaysCount > 0 || Boolean(check.baoCaoThucTe?.trim()),
        lastReportSummary: latestDayReport
          ? `${formatDateVN(latestDayReport.ngay)} (${latestDayReport.ketQua}): ${latestDayReport.baoCaoThucTe || 'Đã xác nhận'}`
          : check.baoCaoThucTe || undefined,
        rawMorningCheck: check,
      });
    }

    // 2. Maintenance Plans (Kế hoạch bảo trì)
    for (const plan of maintenancePlans) {
      const assignees = parseAssigneeNames(plan.nguoiPhuTrach);
      const hasExplicitAssignment = Boolean(plan.nguoiGiaoViec?.trim());
      // Include all plans that are assigned to someone or explicitly dispatched
      if (assignees.length === 0 && !hasExplicitAssignment) continue;

      const dueDate = (plan.ngayBaoTriTiepTheo || '').slice(0, 10);
      const daysToDue = diffCalendarDays(today, dueDate);
      const latestHist = latestHistoryByEq.get((plan.maThietBi || '').trim().toUpperCase());

      let status: UnifiedWorkStatus;
      let statusDetail: string;
      if (plan.trangThai === 'Quá hạn' || (daysToDue !== null && daysToDue < 0)) {
        status = 'OVERDUE';
        statusDetail =
          daysToDue !== null && daysToDue < 0
            ? `Quá hạn ${Math.abs(daysToDue)} ngày · chưa cập nhật kết quả`
            : 'Kế hoạch đang ở trạng thái quá hạn';
      } else if (plan.trangThai === 'Tới hạn' || daysToDue === 0) {
        status = 'UNREPORTED';
        statusDetail = 'Đến hạn thực hiện hôm nay · chưa có báo cáo hoàn thành';
      } else if (plan.trangThai === 'Sắp tới' || (daysToDue !== null && daysToDue <= 7)) {
        status = 'DUE_SOON';
        statusDetail =
          daysToDue !== null ? `Còn ${daysToDue} ngày tới hạn bảo trì` : 'Sắp đến hạn bảo trì';
      } else if (
        hasExplicitAssignment &&
        (!latestHist || (plan.ngayBaoTriGanNhat && latestHist.date < plan.ngayBaoTriGanNhat))
      ) {
        status = 'ON_TRACK';
        statusDetail =
          daysToDue !== null ? `Đã giao · còn ${daysToDue} ngày` : 'Đã giao · trong hạn';
      } else {
        status = 'ON_TRACK';
        statusDetail =
          daysToDue !== null ? `Trong kế hoạch · còn ${daysToDue} ngày` : 'Đúng tiến độ';
      }

      list.push({
        uid: `PLAN-${plan.id}`,
        code: plan.maThietBi,
        module: 'MAINTENANCE_PLAN',
        moduleLabel: 'Kế hoạch bảo trì',
        sourceTab: 'maintenance',
        title: `${plan.maThietBi} — ${plan.tenThietBi}`,
        subtitle: `${plan.loaiBaoTri} · Chu kỳ ${plan.tanSuat}`,
        directive: plan.ghiChu || `Thực hiện ${plan.loaiBaoTri} định kỳ (${plan.tanSuat})`,
        assigner: (plan.nguoiGiaoViec || '').trim() || 'Lịch định kỳ CMMS',
        assigneesRaw: plan.nguoiPhuTrach || '',
        assignees,
        createdDate: plan.ngayBaoTriGanNhat || today,
        dueDate,
        daysDiff: daysToDue,
        status,
        statusLabel: STATUS_META[status].label,
        statusDetail,
        progressText: plan.trangThai,
        progressPct: status === 'ON_TRACK' ? 80 : status === 'DUE_SOON' ? 50 : 0,
        priority:
          status === 'OVERDUE'
            ? 'Khẩn cấp'
            : status === 'UNREPORTED'
            ? 'Cao'
            : 'Trung bình',
        hasReportEvidence: Boolean(latestHist),
        lastReportSummary: latestHist
          ? `Lần gần nhất ${formatDateVN(latestHist.date)} (${latestHist.by}): ${latestHist.result}`
          : undefined,
        rawPlan: plan,
      });
    }

    // 3. Tickets (Sự cố & Yêu cầu)
    for (const t of tickets) {
      if (t.trangThai === 'Hủy') continue;
      const assignees = parseAssigneeNames(t.nguoiPhuTrach);
      const createdDate = (t.ngayTao || '').slice(0, 10);
      const slaDays = TICKET_SLA_DAYS[t.mucDoUuTien] ?? 7;
      const slaDueDate = addDaysYmd(createdDate, slaDays);
      const daysOpen = diffCalendarDays(createdDate, today) ?? 0;
      const daysToSla = diffCalendarDays(today, slaDueDate);

      let status: UnifiedWorkStatus;
      let statusDetail: string;
      let progressPct = 0;

      if (t.trangThai === 'Hoàn thành') {
        status = 'COMPLETED';
        statusDetail = t.ngayHoanThanh
          ? `Hoàn thành ngày ${formatDateVN(t.ngayHoanThanh)}`
          : 'Đã đóng ticket';
        progressPct = 100;
      } else if (daysToSla !== null && daysToSla < 0) {
        status = 'OVERDUE';
        statusDetail = `Quá SLA ${Math.abs(daysToSla)} ngày (mở ${daysOpen} ngày · ưu tiên ${t.mucDoUuTien})`;
        progressPct = t.trangThai === 'Đang xử lý' || t.trangThai === 'Đang thực hiện' ? 40 : 0;
      } else if (t.trangThai === 'Mới tiếp nhận' || t.trangThai === 'Chờ xử lý') {
        status = 'UNREPORTED';
        statusDetail =
          daysOpen > 0
            ? `Chưa tiếp nhận xử lý (${daysOpen} ngày từ lúc tạo)`
            : 'Mới giao hôm nay · chưa phản hồi';
        progressPct = 0;
      } else if (daysToSla !== null && daysToSla <= 1) {
        status = 'DUE_SOON';
        statusDetail = `Đang xử lý · sắp hết hạn SLA (${formatDateVN(slaDueDate)})`;
        progressPct = 60;
      } else {
        status = 'ON_TRACK';
        statusDetail = `Đang xử lý · hạn SLA ${formatDateVN(slaDueDate)}`;
        progressPct = 55;
      }

      const priority: UnifiedWorkItem['priority'] =
        t.mucDoUuTien === 'Khẩn cấp'
          ? 'Khẩn cấp'
          : t.mucDoUuTien === 'Cao'
          ? 'Cao'
          : t.mucDoUuTien === 'Thấp'
          ? 'Thấp'
          : 'Trung bình';

      list.push({
        uid: `TKT-${t.maTicket}`,
        code: t.maTicket,
        module: 'TICKET',
        moduleLabel: 'Ticket sự cố',
        sourceTab: 'tickets',
        title: t.tieuDe,
        subtitle: `${t.maThietBi ? `TB: ${t.maThietBi} · ` : ''}Ưu tiên ${t.mucDoUuTien} · Tạo ${formatDateVN(createdDate)}`,
        directive: t.moTaChiTiet || '',
        assigner: (t.nguoiGiaoViec || t.nguoiLap || '').trim() || 'Chưa rõ',
        assigneesRaw: t.nguoiPhuTrach || '',
        assignees,
        createdDate,
        dueDate: slaDueDate,
        daysDiff: status === 'COMPLETED' ? 0 : daysToSla,
        status,
        statusLabel: STATUS_META[status].label,
        statusDetail,
        progressText: t.trangThai,
        progressPct,
        priority,
        hasReportEvidence: Boolean(t.ketQua?.trim() || t.anhSauXuLy),
        lastReportSummary: t.ketQua || undefined,
        rawTicket: t,
      });
    }

    // 4. Project WBS Tasks (Công việc dự án)
    for (const proj of projects) {
      if (proj.trangThai === 'Hủy') continue;
      for (const task of proj.congViec || []) {
        const assignees = parseAssigneeNames(task.nguoiPhuTrach);
        const dueDate = (task.hanHoanThanh || proj.ngayKetThucDuKien || '').slice(0, 10);
        const daysToDue = diffCalendarDays(today, dueDate);

        let status: UnifiedWorkStatus;
        let statusDetail: string;
        if (task.trangThai === 'Hoàn thành') {
          status = 'COMPLETED';
          statusDetail = 'Đã hoàn thành 100%';
        } else if (daysToDue !== null && daysToDue < 0) {
          status = 'OVERDUE';
          statusDetail = `Trễ hạn ${Math.abs(daysToDue)} ngày · tiến độ ${task.tienDo}%`;
        } else if (task.trangThai === 'Chờ duyệt') {
          status = 'UNREPORTED';
          statusDetail = `Đang chờ Admin duyệt nghiệm thu (${task.tienDo}%)`;
        } else if (task.trangThai === 'Cần làm' && (task.tienDo || 0) === 0) {
          status = 'UNREPORTED';
          statusDetail =
            task.ngayBatDau && task.ngayBatDau <= today
              ? 'Đã đến ngày bắt đầu · chưa cập nhật tiến độ'
              : `Chưa khởi động · bắt đầu ${formatDateVN(task.ngayBatDau)}`;
        } else if (daysToDue !== null && daysToDue <= 3) {
          status = 'DUE_SOON';
          statusDetail = `Còn ${daysToDue} ngày · tiến độ ${task.tienDo}%`;
        } else {
          status = 'ON_TRACK';
          statusDetail = `Đang triển khai · tiến độ ${task.tienDo}%`;
        }

        list.push({
          uid: `PRJ-${proj.id}-${task.id}`,
          code: task.maCongViec || proj.maDuAn,
          module: 'PROJECT_TASK',
          moduleLabel: 'Dự án kỹ thuật',
          sourceTab: 'projects',
          title: task.tieuDe,
          subtitle: `DA ${proj.maDuAn}: ${proj.tenDuAn}${task.giaiDoan ? ` · ${task.giaiDoan}` : ''}`,
          directive: task.moTa || proj.mucTieu || '',
          assigner: (proj.quanLyDuAn || '').trim() || 'Quản lý dự án',
          assigneesRaw: task.nguoiPhuTrach || '',
          assignees,
          createdDate: task.ngayBatDau || proj.ngayBatDau || today,
          dueDate,
          daysDiff: status === 'COMPLETED' ? 0 : daysToDue,
          status,
          statusLabel: STATUS_META[status].label,
          statusDetail,
          progressText: `${task.tienDo}% · ${task.trangThai}`,
          progressPct: task.trangThai === 'Hoàn thành' ? 100 : Math.min(100, Math.max(0, task.tienDo || 0)),
          priority: task.uuTien,
          needsAdminApproval: task.trangThai === 'Chờ duyệt',
          hasReportEvidence: (task.tienDo || 0) > 0,
          lastReportSummary:
            task.trangThai === 'Chờ duyệt'
              ? 'Nhân sự đã gửi yêu cầu duyệt hoàn thành'
              : (task.tienDo || 0) > 0
              ? `Tiến độ cập nhật ${task.tienDo}%`
              : undefined,
          rawProject: proj,
          rawProjectTask: task,
        });
      }
    }

    // 5. Safety Inspections & Calibration (Kiểm định & Hiệu chuẩn)
    for (const ins of safetyInspections) {
      const computed = getInspectionStatus(
        ins.ngayHetHan,
        ins.nhacTruocNgay,
        ins.trangThai === 'Đang kiểm định'
      );
      const dueDate = (ins.ngayHetHan || '').slice(0, 10);
      const daysToDue = diffCalendarDays(today, dueDate);

      let status: UnifiedWorkStatus;
      let statusDetail: string;
      if (computed === 'Quá hạn') {
        status = 'OVERDUE';
        statusDetail =
          daysToDue !== null && daysToDue < 0
            ? `Quá hạn kiểm định ${Math.abs(daysToDue)} ngày`
            : 'Hết hạn chứng nhận kiểm định';
      } else if (computed === 'Sắp đến hạn') {
        status = 'DUE_SOON';
        statusDetail =
          daysToDue !== null ? `Còn ${daysToDue} ngày hết hạn tem kiểm định` : 'Sắp đến hạn kiểm định';
      } else if (computed === 'Đang kiểm định') {
        status = 'ON_TRACK';
        statusDetail = 'Đang thực hiện kiểm định với đơn vị ngoài';
      } else {
        status = 'ON_TRACK';
        statusDetail =
          daysToDue !== null ? `Còn hiệu lực ${daysToDue} ngày` : 'Còn hiệu lực';
      }

      const assignees = parseAssigneeNames(ins.nguoiPhuTrach);
      list.push({
        uid: `INS-${ins.id}`,
        code: ins.maHoSo,
        module: 'INSPECTION',
        moduleLabel: 'Kiểm định & HC',
        sourceTab: 'inspection_calibration',
        title: ins.tenThietBi,
        subtitle: `${ins.phanLoai} · ${ins.viTri} · Chu kỳ ${ins.chuKy}`,
        directive: ins.ghiChu || `Đơn vị kiểm định: ${ins.donViKiemDinh} · Tem: ${ins.soTemGiayChungNhan}`,
        assigner: 'Quản trị tuân thủ',
        assigneesRaw: ins.nguoiPhuTrach || '',
        assignees,
        createdDate: ins.ngayKiemDinhGanNhat || today,
        dueDate,
        daysDiff: daysToDue,
        status,
        statusLabel: STATUS_META[status].label,
        statusDetail,
        progressText: computed,
        progressPct: computed === 'Còn hạn' ? 100 : computed === 'Đang kiểm định' ? 65 : 20,
        priority: computed === 'Quá hạn' ? 'Khẩn cấp' : computed === 'Sắp đến hạn' ? 'Cao' : 'Trung bình',
        hasReportEvidence: (ins.lichSu?.length || 0) > 0,
        lastReportSummary: ins.ngayKiemDinhGanNhat
          ? `Kiểm định gần nhất ${formatDateVN(ins.ngayKiemDinhGanNhat)} · ${ins.donViKiemDinh}`
          : undefined,
        rawInspection: ins,
      });
    }

    return list;
  }, [dailyAreaChecks, maintenancePlans, maintenanceHistory, tickets, projects, safetyInspections, today]);

  // Executive KPIs across all items
  const kpiSummary = useMemo(() => {
    const overdue = allWorkItems.filter((i) => i.status === 'OVERDUE').length;
    const unreported = allWorkItems.filter((i) => i.status === 'UNREPORTED').length;
    const dueSoon = allWorkItems.filter((i) => i.status === 'DUE_SOON').length;
    const onTrack = allWorkItems.filter((i) => i.status === 'ON_TRACK').length;
    const completed = allWorkItems.filter((i) => i.status === 'COMPLETED').length;
    const activeTotal = overdue + unreported + dueSoon + onTrack;
    const unassigned = allWorkItems.filter(
      (i) => i.status !== 'COMPLETED' && i.assignees.length === 0
    ).length;
    const awaitingProjectApproval = allWorkItems.filter((i) => i.needsAdminApproval).length;
    const pendingPurchases = purchaseRequests.filter((r) => r.trangThai === 'Chờ duyệt').length;
    const totalTrackable = allWorkItems.length;
    const onTimeRate =
      totalTrackable > 0
        ? Math.round(((onTrack + completed + dueSoon) / totalTrackable) * 100)
        : 100;

    return {
      totalTrackable,
      activeTotal,
      overdue,
      unreported,
      dueSoon,
      onTrack,
      completed,
      unassigned,
      awaitingProjectApproval,
      pendingPurchases,
      onTimeRate,
    };
  }, [allWorkItems, purchaseRequests]);

  // Distinct assigners for filter dropdown
  const assignerOptions = useMemo(() => {
    const set = new Set<string>();
    for (const item of allWorkItems) {
      if (item.assigner && item.assigner !== 'Chưa rõ') {
        set.add(item.assigner);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [allWorkItems]);

  // Filtered & sorted master work items
  const filteredItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return allWorkItems
      .filter((item) => {
        if (statusFilter === 'ACTIVE' && item.status === 'COMPLETED') return false;
        if (statusFilter !== 'ALL' && statusFilter !== 'ACTIVE' && item.status !== statusFilter) {
          return false;
        }
        if (scopeFilter === 'ASSIGNED_BY_ME' && !matchesAssignee(item.assigner, currentUser)) {
          return false;
        }
        if (scopeFilter === 'UNASSIGNED' && item.assignees.length > 0) {
          return false;
        }
        if (moduleFilter !== 'ALL' && item.module !== moduleFilter) return false;
        if (assigneeFilter !== 'ALL') {
          const emp = employees.find((e) => e.maNhanVien === assigneeFilter);
          if (emp && !matchesAssignee(item.assigneesRaw, emp)) return false;
        }
        if (assignerFilter !== 'ALL' && item.assigner !== assignerFilter) return false;
        if (q) {
          const hay = [
            item.code,
            item.title,
            item.subtitle,
            item.directive,
            item.assigner,
            item.assigneesRaw,
            item.moduleLabel,
            item.statusDetail,
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'DEADLINE_ASC') {
          const da = a.dueDate || '9999-12-31';
          const db = b.dueDate || '9999-12-31';
          return da.localeCompare(db);
        }
        if (sortBy === 'UPDATED_DESC') {
          return (b.createdDate || '').localeCompare(a.createdDate || '');
        }
        // Default URGENCY: Overdue (most overdue first) -> Unreported -> Due soon -> On track -> Completed
        const rA = STATUS_META[a.status].rank;
        const rB = STATUS_META[b.status].rank;
        if (rA !== rB) return rA - rB;
        const dA = a.daysDiff ?? 9999;
        const dB = b.daysDiff ?? 9999;
        if (dA !== dB) return dA - dB;
        return a.code.localeCompare(b.code);
      });
  }, [
    allWorkItems,
    statusFilter,
    scopeFilter,
    moduleFilter,
    assigneeFilter,
    assignerFilter,
    searchTerm,
    sortBy,
    currentUser,
    employees,
  ]);

  // Workload matrix per employee
  const workloadRows: EmployeeWorkloadRow[] = useMemo(() => {
    const onlineMap = new Map(
      onlineUsers.map((u) => [u.maNhanVien.trim().toUpperCase(), u])
    );

    return employees
      .map((emp) => {
        const empItems = allWorkItems.filter((item) => matchesAssignee(item.assigneesRaw, emp));
        const overdue = empItems.filter((i) => i.status === 'OVERDUE').length;
        const unreported = empItems.filter((i) => i.status === 'UNREPORTED').length;
        const dueSoon = empItems.filter((i) => i.status === 'DUE_SOON').length;
        const onTrack = empItems.filter((i) => i.status === 'ON_TRACK').length;
        const completed = empItems.filter((i) => i.status === 'COMPLETED').length;
        const totalActive = overdue + unreported + dueSoon + onTrack;
        const totalAll = empItems.length;
        const onTimeRate =
          totalAll > 0 ? Math.round(((dueSoon + onTrack + completed) / totalAll) * 100) : 100;
        const onlineInfo = onlineMap.get(emp.maNhanVien.trim().toUpperCase());

        return {
          employee: emp,
          isOnline: Boolean(onlineInfo),
          onlineTab: onlineInfo?.currentTabLabel,
          totalActive,
          overdue,
          unreported,
          dueSoon,
          onTrack,
          completed,
          totalAll,
          onTimeRate,
          actionableItems: empItems.filter(
            (i) => i.status === 'OVERDUE' || i.status === 'UNREPORTED'
          ),
        };
      })
      .sort((a, b) => {
        if (b.overdue !== a.overdue) return b.overdue - a.overdue;
        if (b.unreported !== a.unreported) return b.unreported - a.unreported;
        return b.totalActive - a.totalActive;
      });
  }, [employees, onlineUsers, allWorkItems]);

  // Assignment & completion dispatch log
  const dispatchLogs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const combined: {
      id: string;
      time: string;
      kind: 'ASSIGNMENT' | 'REPORT';
      subject: string;
      recipient: string;
      status: string;
      channel: string;
      preview: string;
    }[] = [];

    for (const log of emailLogs) {
      if (log.type !== 'GIAO_VIEC' && log.type !== 'BAO_CAO_HOAN_THANH') continue;
      combined.push({
        id: log.id,
        time: log.timestamp || '',
        kind: log.type === 'GIAO_VIEC' ? 'ASSIGNMENT' : 'REPORT',
        subject: log.subject || '',
        recipient: log.recipient || '',
        status: log.status || 'Đã gửi',
        channel: 'Email / Hệ thống',
        preview: (log.bodySnippet || '').slice(0, 180),
      });
    }

    for (const al of auditLogs) {
      const txt = `${al.chucNang} ${al.chiTietNoiDung}`.toLowerCase();
      const isAssign =
        txt.includes('giao việc') ||
        txt.includes('phân công') ||
        txt.includes('điều chuyển') ||
        txt.includes('nhắc việc');
      const isReport =
        al.hanhDong === 'Hoàn thành' ||
        txt.includes('báo cáo đầu ngày') ||
        txt.includes('hoàn tất bảo trì');
      if (!isAssign && !isReport) continue;
      combined.push({
        id: `AUD-${al.id}`,
        time: al.thoiGian || '',
        kind: isAssign ? 'ASSIGNMENT' : 'REPORT',
        subject: `${al.chucNang} · ${al.doiTuong}`,
        recipient: al.nguoiThaoTac,
        status: al.hanhDong,
        channel: 'Nhật ký ứng dụng',
        preview: al.chiTietNoiDung,
      });
    }

    return combined
      .filter((entry) => {
        if (logTypeFilter !== 'ALL' && entry.kind !== logTypeFilter) return false;
        if (q) {
          return `${entry.subject} ${entry.recipient} ${entry.preview}`.toLowerCase().includes(q);
        }
        return true;
      })
      .sort((a, b) => b.time.localeCompare(a.time))
      .slice(0, 80);
  }, [emailLogs, auditLogs, logTypeFilter, searchTerm]);

  // Resolve emails for a list of assignee names
  const resolveRecipientEmails = (names: string[]): string => {
    const emails: string[] = [];
    for (const name of names) {
      const matched = employees.find((emp) => matchesAssignee(name, emp));
      if (matched?.email && matched.email.includes('@')) {
        emails.push(matched.email.trim());
      }
    }
    return Array.from(new Set(emails)).join(', ');
  };

  // Action 1: Send instant reminder (Web popup + Email) for a single task
  const handleNudgeTask = async (item: UnifiedWorkItem) => {
    setBusyActionId(item.uid);
    try {
      const recipientEmails = resolveRecipientEmails(item.assignees);
      const assigneeText =
        item.assignees.length > 0 ? item.assignees.join(', ') : 'Chưa chỉ định người phụ trách';
      const title = `Nhắc tiến độ (${item.statusLabel}): ${item.code}`;
      const body = [
        `Kính gửi ${assigneeText},`,
        '',
        `Admin (${currentUser.tenNhanVien}) nhắc cập nhật tiến độ công việc sau trên hệ thống FACILITY SYSTEM MANAGEMENT:`,
        `- Phân hệ: ${item.moduleLabel}`,
        `- Mã / Đối tượng: ${item.code} — ${item.title}`,
        `- Trạng thái hiện tại: ${item.statusLabel} (${item.statusDetail})`,
        `- Hạn hoàn thành: ${item.dueDate ? formatDateVN(item.dueDate) : 'Chưa đặt hạn'}`,
        item.directive ? `- Yêu cầu công việc: ${item.directive}` : '',
        '',
        'Vui lòng thực hiện và cập nhật báo cáo kết quả lên hệ thống ngay hôm nay.',
      ]
        .filter(Boolean)
        .join('\n');

      triggerWebNotification({
        type: 'GIAO_VIEC',
        title,
        message: `${assigneeText} · ${item.title} (${item.statusDetail})`,
        relatedId: item.code,
        targetTab: item.sourceTab,
      });

      if (recipientEmails) {
        await sendEmailNotification({
          type: 'GIAO_VIEC',
          subject: `[Nhắc Việc - ${item.statusLabel}] ${item.code} - ${item.title}`,
          body,
          recipient: recipientEmails,
          relatedId: item.code,
          userConfirmed: true,
          allowDuplicate: true,
        });
        showBanner('ok', `Đã gửi nhắc việc (Web + Email) tới ${assigneeText} cho mã ${item.code}.`);
      } else {
        showBanner(
          'ok',
          `Đã phát thông báo Web nhắc việc cho ${assigneeText} (chưa có email hợp lệ trong hồ sơ nhân sự).`
        );
      }
    } catch {
      showBanner('err', 'Không thể gửi nhắc việc lúc này. Vui lòng thử lại.');
    } finally {
      setBusyActionId(null);
    }
  };

  // Action 2: Consolidated reminder for all overdue/unreported items of an employee
  const handleNudgeEmployeeBatch = async (row: EmployeeWorkloadRow) => {
    if (row.actionableItems.length === 0) return;
    const key = `EMP-${row.employee.maNhanVien}`;
    setBusyActionId(key);
    try {
      const lines = row.actionableItems
        .slice(0, 12)
        .map(
          (it, idx) =>
            `${idx + 1}. [${it.statusLabel}] ${it.moduleLabel} — ${it.code}: ${it.title} (${it.statusDetail})`
        );
      const body = [
        `Kính gửi ${row.employee.tenNhanVien},`,
        '',
        `Admin (${currentUser.tenNhanVien}) tổng hợp ${row.actionableItems.length} công việc đang cần báo cáo / quá hạn của bạn:`,
        '',
        ...lines,
        row.actionableItems.length > 12
          ? `...và ${row.actionableItems.length - 12} công việc khác trên hệ thống.`
          : '',
        '',
        'Vui lòng ưu tiên xử lý và cập nhật báo cáo hoàn thành trên FACILITY SYSTEM MANAGEMENT.',
      ]
        .filter(Boolean)
        .join('\n');

      triggerWebNotification({
        type: 'GIAO_VIEC',
        title: `Nhắc ${row.actionableItems.length} việc tồn: ${row.employee.tenNhanVien}`,
        message: `${row.overdue} quá hạn · ${row.unreported} chưa báo cáo`,
        relatedId: row.employee.maNhanVien,
        targetTab: 'my_tasks',
      });

      const email = row.employee.email?.includes('@') ? row.employee.email.trim() : '';
      if (email) {
        await sendEmailNotification({
          type: 'GIAO_VIEC',
          subject: `[Nhắc Tiến Độ] ${row.actionableItems.length} công việc quá hạn / chưa báo cáo - ${row.employee.tenNhanVien}`,
          body,
          recipient: email,
          relatedId: row.employee.maNhanVien,
          userConfirmed: true,
          allowDuplicate: true,
        });
        showBanner(
          'ok',
          `Đã gửi tổng hợp nhắc ${row.actionableItems.length} việc tồn tới ${row.employee.tenNhanVien}.`
        );
      } else {
        showBanner(
          'ok',
          `Đã gửi thông báo Web nhắc ${row.actionableItems.length} việc tới ${row.employee.tenNhanVien} (nhân sự chưa có email).`
        );
      }
    } catch {
      showBanner('err', 'Lỗi khi gửi nhắc việc tổng hợp.');
    } finally {
      setBusyActionId(null);
    }
  };

  // Action 3: Open Quick Reassign modal
  const openReassignModal = (item: UnifiedWorkItem) => {
    setReassignItem(item);
    setReassignSelectedNames(item.assignees);
    setReassignNote(item.directive || '');
    setReassignSendEmail(true);
  };

  const handleConfirmReassign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reassignItem || reassignSelectedNames.length === 0) return;

    setBusyActionId(reassignItem.uid);
    const formattedNames = formatAssigneeNames(reassignSelectedNames);
    const trimmedNote = reassignNote.trim();

    try {
      if (reassignItem.module === 'MAINTENANCE_PLAN' && reassignItem.rawPlan) {
        await assignWorkAndNotify({
          module: 'KE_HOACH_BAO_TRI',
          targetId: reassignItem.rawPlan.id,
          targetName: `${reassignItem.rawPlan.maThietBi} - ${reassignItem.rawPlan.tenThietBi}`,
          assigneeName: formattedNames,
          assigneeNames: reassignSelectedNames,
          assignerName: currentUser.tenNhanVien,
          note: trimmedNote || reassignItem.rawPlan.ghiChu || '',
          sendEmail: reassignSendEmail,
        });
      } else if (reassignItem.module === 'TICKET' && reassignItem.rawTicket) {
        await assignWorkAndNotify({
          module: 'TICKET',
          targetId: reassignItem.rawTicket.maTicket,
          targetName: reassignItem.rawTicket.tieuDe,
          assigneeName: formattedNames,
          assigneeNames: reassignSelectedNames,
          assignerName: currentUser.tenNhanVien,
          note: trimmedNote || reassignItem.rawTicket.moTaChiTiet || '',
          sendEmail: reassignSendEmail,
        });
      } else if (reassignItem.module === 'MORNING_CHECK' && reassignItem.rawMorningCheck) {
        updateDailyAreaCheck({
          ...reassignItem.rawMorningCheck,
          nguoiDuocGiao: formattedNames,
          nguoiPhanQuyen: currentUser.tenNhanVien,
          moTaCongViec: trimmedNote || reassignItem.rawMorningCheck.moTaCongViec,
        });
        triggerWebNotification({
          type: 'GIAO_VIEC',
          title: `Điều chuyển kiểm tra đầu ngày: ${reassignItem.rawMorningCheck.khuVuc}`,
          message: `Admin giao cho ${formattedNames} (${formatDateVN(reassignItem.dueDate)})`,
          relatedId: reassignItem.rawMorningCheck.id,
          targetTab: 'morning_checks',
        });
        if (reassignSendEmail) {
          const emails = resolveRecipientEmails(reassignSelectedNames);
          if (emails) {
            await sendEmailNotification({
              type: 'GIAO_VIEC',
              subject: `[Điều Chuyển Công Việc Đầu Ngày] ${reassignItem.rawMorningCheck.khuVuc}`,
              body: `Kính gửi ${formattedNames},\n\nAdmin (${currentUser.tenNhanVien}) vừa điều chuyển công việc kiểm tra đầu ngày:\n- Khu vực: ${reassignItem.rawMorningCheck.khuVuc}\n- Thời gian: ${reassignItem.subtitle}\n- Yêu cầu: ${trimmedNote || reassignItem.rawMorningCheck.moTaCongViec}`,
              recipient: emails,
              relatedId: reassignItem.rawMorningCheck.id,
              userConfirmed: true,
              allowDuplicate: true,
            });
          }
        }
      } else if (
        reassignItem.module === 'PROJECT_TASK' &&
        reassignItem.rawProject &&
        reassignItem.rawProjectTask
      ) {
        const updatedTasks = (reassignItem.rawProject.congViec || []).map((t) =>
          t.id === reassignItem.rawProjectTask!.id
            ? {
                ...t,
                nguoiPhuTrach: formattedNames,
                moTa: trimmedNote || t.moTa,
              }
            : t
        );
        updateProject({
          ...reassignItem.rawProject,
          congViec: updatedTasks,
          ngayCapNhat: today,
        });
        triggerWebNotification({
          type: 'GIAO_VIEC',
          title: `Điều chuyển tác vụ dự án: ${reassignItem.code}`,
          message: `Giao cho ${formattedNames} · ${reassignItem.title}`,
          relatedId: reassignItem.code,
          targetTab: 'projects',
        });
      } else if (reassignItem.module === 'INSPECTION' && reassignItem.rawInspection) {
        updateSafetyInspection({
          ...reassignItem.rawInspection,
          nguoiPhuTrach: formattedNames,
          ghiChu: trimmedNote || reassignItem.rawInspection.ghiChu,
        });
        triggerWebNotification({
          type: 'GIAO_VIEC',
          title: `Điều chuyển hồ sơ kiểm định: ${reassignItem.code}`,
          message: `Giao cho ${formattedNames} · ${reassignItem.title}`,
          relatedId: reassignItem.code,
          targetTab: 'inspection_calibration',
        });
      }

      showBanner('ok', `Đã điều chuyển "${reassignItem.code}" sang ${formattedNames}.`);
      setReassignItem(null);
      setDetailItem(null);
    } catch {
      showBanner('err', 'Không thể điều chuyển công việc. Vui lòng thử lại.');
    } finally {
      setBusyActionId(null);
    }
  };

  // Action 4: Open source view / modal
  const handleOpenSource = (item: UnifiedWorkItem) => {
    if (item.module === 'TICKET' && item.rawTicket) {
      onOpenEditTicket(item.rawTicket);
      return;
    }
    if (item.module === 'MAINTENANCE_PLAN' && item.rawPlan) {
      const matchedEq = equipment.find(
        (eq) => eq.maThietBi.trim().toUpperCase() === item.rawPlan!.maThietBi.trim().toUpperCase()
      );
      if (matchedEq) {
        onOpenMaintenanceModal(matchedEq, 'Bảo trì theo kế hoạch');
        return;
      }
    }
    onNavigateTab(item.sourceTab);
  };

  // Action 5: Export CSV
  const handleExportCsv = () => {
    const headers = [
      'Mã',
      'Phân hệ',
      'Nội dung công việc',
      'Người giao việc',
      'Người nhận việc',
      'Ngày bắt đầu / tạo',
      'Hạn hoàn thành',
      'Trạng thái',
      'Chi tiết trạng thái',
      'Tiến độ',
      'Báo cáo gần nhất',
    ];
    const rows = filteredItems.map((it) => [
      it.code,
      it.moduleLabel,
      it.title,
      it.assigner,
      it.assignees.length > 0 ? it.assignees.join('; ') : 'Chưa phân công',
      it.createdDate,
      it.dueDate,
      it.statusLabel,
      it.statusDetail,
      it.progressText,
      it.lastReportSummary || '',
    ]);
    const csv =
      '\uFEFF' +
      [headers, ...rows].map((r) => r.map((cell) => escapeCsvCell(cell)).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `giam-sat-cong-viec-admin-${today}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (!adminAuthorized) {
    return (
      <div className="max-w-lg mx-auto my-12 p-8 rounded-2xl bg-white dark:bg-[#172030] border border-slate-200 dark:border-[#253247] text-center space-y-3">
        <Lock className="w-8 h-8 text-rose-500 mx-auto" />
        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
          Khu Vực Dành Riêng Cho Quản Trị Viên (Admin)
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Tài khoản hiện tại không có quyền truy cập trang Giám Sát &amp; Điều Phối Công Việc.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-4 border-b border-slate-200 dark:border-[#253247]">
        <div className="space-y-1">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Quản trị vận hành · {UI_TEXTS.tabs.adminWorkControl.badge} · Cập nhật ngày{' '}
            <span className="font-mono tabular-nums">{formatDateVN(today)}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            {UI_TEXTS.tabs.adminWorkControl.title}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-3xl">
            Theo dõi tập trung toàn bộ công việc đã tạo và giao cho nhân sự trên 5 phân hệ — phát hiện ngay việc quá hạn, chưa báo cáo, điều chuyển người phụ trách và gửi nhắc việc trực tiếp.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-[#31425d] bg-white dark:bg-[#1f2a3e] hover:bg-slate-50 dark:hover:bg-[#26354d] text-slate-700 dark:text-slate-200 text-xs font-semibold transition whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Xuất CSV ({filteredItems.length})</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('employee_performance')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition whitespace-nowrap shrink-0"
          >
            <Users className="w-3.5 h-3.5" />
            <span>Đánh giá hiệu quả NV</span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {banner && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 ${
            banner.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/35 border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-200'
          }`}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            aria-label="Đóng thông báo"
            className="p-1 opacity-75 hover:opacity-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Executive KPI Strip (Clickable Filter Triggers) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3">
        <button
          type="button"
          onClick={() => {
            setViewMode('TASKS');
            setStatusFilter('ACTIVE');
          }}
          className={`text-left p-4 rounded-xl border transition ${
            viewMode === 'TASKS' && statusFilter === 'ACTIVE'
              ? 'bg-sky-50/70 dark:bg-sky-950/30 border-sky-400 dark:border-sky-500/60'
              : 'bg-white dark:bg-[#172030] border-slate-200 dark:border-[#253247] hover:border-slate-300 dark:hover:border-slate-600'
          }`}
        >
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Việc đang theo dõi
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {kpiSummary.activeTotal}
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              / {kpiSummary.totalTrackable} tổng
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Tỷ lệ kiểm soát hạn: <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">{kpiSummary.onTimeRate}%</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setViewMode('TASKS');
            setStatusFilter('OVERDUE');
          }}
          className={`text-left p-4 rounded-xl border transition ${
            viewMode === 'TASKS' && statusFilter === 'OVERDUE'
              ? 'bg-rose-50/80 dark:bg-rose-950/35 border-rose-400 dark:border-rose-500/60'
              : 'bg-white dark:bg-[#172030] border-slate-200 dark:border-[#253247] hover:border-rose-300 dark:hover:border-rose-500/40'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-medium text-rose-600 dark:text-rose-400">
            <span>Quá hạn / Trễ SLA</span>
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400">
            {kpiSummary.overdue}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Cần đôn đốc hoặc điều chuyển ngay
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setViewMode('TASKS');
            setStatusFilter('UNREPORTED');
          }}
          className={`text-left p-4 rounded-xl border transition ${
            viewMode === 'TASKS' && statusFilter === 'UNREPORTED'
              ? 'bg-amber-50/80 dark:bg-amber-950/35 border-amber-400 dark:border-amber-500/60'
              : 'bg-white dark:bg-[#172030] border-slate-200 dark:border-[#253247] hover:border-amber-300 dark:hover:border-amber-500/40'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-medium text-amber-600 dark:text-amber-400">
            <span>Chưa báo cáo</span>
            <Clock className="w-3.5 h-3.5 shrink-0" />
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400">
            {kpiSummary.unreported}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Chưa nhận việc / thiếu báo cáo ngày
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setViewMode('TASKS');
            setStatusFilter('DUE_SOON');
          }}
          className={`text-left p-4 rounded-xl border transition ${
            viewMode === 'TASKS' && statusFilter === 'DUE_SOON'
              ? 'bg-sky-50/80 dark:bg-sky-950/35 border-sky-400 dark:border-sky-500/60'
              : 'bg-white dark:bg-[#172030] border-slate-200 dark:border-[#253247] hover:border-sky-300 dark:hover:border-sky-500/40'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-medium text-sky-600 dark:text-sky-400">
            <span>Sắp đến hạn</span>
            <CalendarClock className="w-3.5 h-3.5 shrink-0" />
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-sky-600 dark:text-sky-400">
            {kpiSummary.dueSoon}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Cảnh báo sớm trước khi trễ hạn
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setViewMode('TASKS');
            setStatusFilter('COMPLETED');
          }}
          className={`text-left p-4 rounded-xl border transition col-span-2 sm:col-span-1 ${
            viewMode === 'TASKS' && statusFilter === 'COMPLETED'
              ? 'bg-emerald-50/80 dark:bg-emerald-950/35 border-emerald-400 dark:border-emerald-500/60'
              : 'bg-white dark:bg-[#172030] border-slate-200 dark:border-[#253247] hover:border-emerald-300 dark:hover:border-emerald-500/40'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-medium text-emerald-600 dark:text-emerald-400">
            <span>Đúng hạn &amp; Hoàn thành</span>
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
              {kpiSummary.completed}
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              +{kpiSummary.onTrack} đúng hạn
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Đã nghiệm thu hoặc đang đúng tiến độ
          </div>
        </button>
      </div>

      {/* Admin Action Queue Strip (Approvals & Unassigned Items) */}
      {(kpiSummary.pendingPurchases > 0 ||
        kpiSummary.awaitingProjectApproval > 0 ||
        kpiSummary.unassigned > 0) && (
        <div className="px-4 py-3 rounded-xl bg-white dark:bg-[#172030] border border-slate-200 dark:border-[#253247] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100">
            <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0" />
            <span>Hàng chờ cần Admin xử lý</span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-slate-600 dark:text-slate-300">
            {kpiSummary.unassigned > 0 && (
              <button
                type="button"
                onClick={() => {
                  setViewMode('TASKS');
                  setStatusFilter('ACTIVE');
                  setScopeFilter('UNASSIGNED');
                }}
                className="inline-flex items-center gap-1.5 hover:text-rose-600 dark:hover:text-rose-400 font-medium transition"
              >
                <span className="font-mono font-bold tabular-nums text-rose-600 dark:text-rose-400">
                  {kpiSummary.unassigned}
                </span>
                <span>việc chưa có người phụ trách</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
            {kpiSummary.pendingPurchases > 0 && (
              <button
                type="button"
                onClick={() => onNavigateTab('spare_parts')}
                className="inline-flex items-center gap-1.5 hover:text-sky-600 dark:hover:text-sky-400 font-medium transition"
              >
                <span className="font-mono font-bold tabular-nums text-amber-600 dark:text-amber-400">
                  {kpiSummary.pendingPurchases}
                </span>
                <span>phiếu mua vật tư chờ duyệt</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
            {kpiSummary.awaitingProjectApproval > 0 && (
              <button
                type="button"
                onClick={() => {
                  setViewMode('TASKS');
                  setModuleFilter('PROJECT_TASK');
                  setStatusFilter('UNREPORTED');
                }}
                className="inline-flex items-center gap-1.5 hover:text-sky-600 dark:hover:text-sky-400 font-medium transition"
              >
                <span className="font-mono font-bold tabular-nums text-sky-600 dark:text-sky-400">
                  {kpiSummary.awaitingProjectApproval}
                </span>
                <span>tác vụ dự án chờ nghiệm thu</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Primary View Switcher & Global Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#131b29] border border-slate-200 dark:border-[#253247] self-start">
          <button
            type="button"
            onClick={() => setViewMode('TASKS')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
              viewMode === 'TASKS'
                ? 'bg-white dark:bg-[#1f2a3e] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5" />
            <span>Danh sách công việc</span>
            <span className="font-mono tabular-nums opacity-75">({filteredItems.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('WORKLOAD')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
              viewMode === 'WORKLOAD'
                ? 'bg-white dark:bg-[#1f2a3e] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Phân bổ theo nhân sự</span>
            <span className="font-mono tabular-nums opacity-75">({workloadRows.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('DISPATCH_LOG')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
              viewMode === 'DISPATCH_LOG'
                ? 'bg-white dark:bg-[#1f2a3e] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Nhật ký giao việc</span>
            <span className="font-mono tabular-nums opacity-75">({dispatchLogs.length})</span>
          </button>
        </div>

        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm mã, thiết bị, người giao, người nhận..."
            className="w-full pl-9 pr-8 py-2 rounded-xl bg-white dark:bg-[#172030] border border-slate-200 dark:border-[#253247] text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              aria-label="Xóa từ khóa"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* VIEW 1: MASTER UNIFIED WORK TRACKER */}
      {viewMode === 'TASKS' && (
        <div className="rounded-xl bg-white dark:bg-[#172030] border border-slate-200 dark:border-[#253247] overflow-hidden">
          {/* Filter Bar */}
          <div className="p-4 border-b border-slate-200 dark:border-[#253247] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'ACTIVE', label: `Đang mở (${kpiSummary.activeTotal})` },
                    { id: 'OVERDUE', label: `Quá hạn (${kpiSummary.overdue})` },
                    { id: 'UNREPORTED', label: `Chưa báo cáo (${kpiSummary.unreported})` },
                    { id: 'DUE_SOON', label: `Sắp đến hạn (${kpiSummary.dueSoon})` },
                    { id: 'ON_TRACK', label: `Đúng hạn (${kpiSummary.onTrack})` },
                    { id: 'COMPLETED', label: `Hoàn thành (${kpiSummary.completed})` },
                    { id: 'ALL', label: `Tất cả (${kpiSummary.totalTrackable})` },
                  ] as { id: UnifiedWorkStatus | 'ALL' | 'ACTIVE'; label: string }[]
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap ${
                      statusFilter === tab.id
                        ? 'bg-slate-900 dark:bg-sky-600 text-white'
                        : 'bg-slate-100 dark:bg-[#1f2a3e] text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-[#283650]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: 'ALL', label: 'Toàn nhà máy' },
                    { id: 'ASSIGNED_BY_ME', label: 'Việc tôi giao' },
                    { id: 'UNASSIGNED', label: 'Chưa có người nhận' },
                  ] as { id: ScopeFilter; label: string }[]
                ).map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => setScopeFilter(sc.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition whitespace-nowrap ${
                      scopeFilter === sc.id
                        ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300'
                        : 'border-slate-200 dark:border-[#31425d] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {sc.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
              <select
                value={moduleFilter}
                onChange={(e) => setModuleFilter(e.target.value as WorkModuleType | 'ALL')}
                className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#131b29] border border-slate-200 dark:border-[#31425d] text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                {MODULE_OPTIONS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>

              <select
                value={assigneeFilter}
                onChange={(e) => setAssigneeFilter(e.target.value)}
                className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#131b29] border border-slate-200 dark:border-[#31425d] text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                <option value="ALL">Tất cả người nhận việc</option>
                {employees.map((emp) => (
                  <option key={emp.maNhanVien} value={emp.maNhanVien}>
                    {emp.tenNhanVien} ({emp.chucVu})
                  </option>
                ))}
              </select>

              <select
                value={assignerFilter}
                onChange={(e) => setAssignerFilter(e.target.value)}
                className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#131b29] border border-slate-200 dark:border-[#31425d] text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                <option value="ALL">Tất cả người giao việc</option>
                {assignerOptions.map((name) => (
                  <option key={name} value={name}>
                    Người giao: {name}
                  </option>
                ))}
              </select>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#131b29] border border-slate-200 dark:border-[#31425d] text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                <option value="URGENCY">Sắp xếp: Ưu tiên xử lý (Quá hạn trước)</option>
                <option value="DEADLINE_ASC">Sắp xếp: Hạn hoàn thành gần nhất</option>
                <option value="UPDATED_DESC">Sắp xếp: Ngày tạo / giao mới nhất</option>
              </select>
            </div>
          </div>

          {/* Data Table */}
          {filteredItems.length === 0 ? (
            <div className="py-14 px-6 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
              <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                Không có công việc nào khớp bộ lọc hiện tại
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Thử đổi trạng thái, phân hệ hoặc bấm đặt lại bộ lọc để xem toàn bộ công việc đang triển khai.
              </p>
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('ACTIVE');
                  setScopeFilter('ALL');
                  setModuleFilter('ALL');
                  setAssigneeFilter('ALL');
                  setAssignerFilter('ALL');
                  setSearchTerm('');
                }}
                className="mt-2 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-100 dark:bg-[#1f2a3e] hover:bg-slate-200 dark:hover:bg-[#2a3954] text-xs font-semibold text-slate-700 dark:text-slate-200 transition"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Đặt lại bộ lọc</span>
              </button>
            </div>
          ) : (
            <SmartHorizontalScroll>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#253247] bg-slate-50/80 dark:bg-[#131b29] text-slate-500 dark:text-slate-400 font-semibold text-[11px]">
                    <th className="py-3 px-4 whitespace-nowrap">Mã &amp; Phân hệ</th>
                    <th className="py-3 px-4 min-w-[260px]">Công việc &amp; Chỉ đạo</th>
                    <th className="py-3 px-4 min-w-[190px]">Giao việc → Thực hiện</th>
                    <th className="py-3 px-4 whitespace-nowrap">Hạn &amp; Tiến độ</th>
                    <th className="py-3 px-4 min-w-[170px]">Trạng thái</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Thao tác Admin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#243045] text-slate-700 dark:text-slate-200">
                  {filteredItems.map((item) => {
                    const meta = STATUS_META[item.status];
                    const isBusy = busyActionId === item.uid;
                    return (
                      <tr
                        key={item.uid}
                        className="hover:bg-slate-50/90 dark:hover:bg-[#1c273a]/70 transition"
                      >
                        <td className="py-3 px-4 align-top whitespace-nowrap">
                          <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
                            {item.code}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {item.moduleLabel}
                          </div>
                        </td>

                        <td className="py-3 px-4 align-top">
                          <button
                            type="button"
                            onClick={() => setDetailItem(item)}
                            className="text-left font-semibold text-slate-900 dark:text-slate-100 hover:text-sky-600 dark:hover:text-sky-400 transition line-clamp-1"
                          >
                            {item.title}
                          </button>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                            {item.subtitle}
                          </div>
                          {item.lastReportSummary && (
                            <div className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-1 line-clamp-1">
                              Báo cáo: {item.lastReportSummary}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-4 align-top">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {item.assignees.length > 0 ? (
                              item.assignees.join(', ')
                            ) : (
                              <span className="text-rose-600 dark:text-rose-400">Chưa phân công</span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            Giao bởi: {item.assigner}
                          </div>
                        </td>

                        <td className="py-3 px-4 align-top whitespace-nowrap font-mono tabular-nums">
                          <div className="font-semibold text-slate-800 dark:text-slate-200">
                            {item.dueDate ? formatDateVN(item.dueDate) : '—'}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {item.progressText}
                          </div>
                        </td>

                        <td className="py-3 px-4 align-top">
                          <div className={`inline-flex items-center gap-1.5 font-semibold ${meta.textClass}`}>
                            {item.status === 'OVERDUE' ? (
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            ) : item.status === 'UNREPORTED' ? (
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                            ) : item.status === 'DUE_SOON' ? (
                              <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>{item.statusLabel}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                            {item.statusDetail}
                          </div>
                        </td>

                        <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {item.status !== 'COMPLETED' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleNudgeTask(item)}
                                title="Gửi nhắc việc ngay (Web + Email)"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 font-semibold transition disabled:opacity-50"
                              >
                                <BellRing className="w-3.5 h-3.5" />
                                <span>Nhắc</span>
                              </button>
                            )}
                            {item.status !== 'COMPLETED' && (
                              <button
                                type="button"
                                onClick={() => openReassignModal(item)}
                                title="Điều chuyển người phụ trách"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-[#1f2a3e] hover:bg-slate-200 dark:hover:bg-[#2a3954] text-slate-700 dark:text-slate-200 font-semibold transition"
                              >
                                <UserCheck className="w-3.5 h-3.5" />
                                <span>Chuyển</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setDetailItem(item)}
                              title="Xem chi tiết công việc"
                              className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1f2a3e] hover:text-slate-900 dark:hover:text-white transition"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenSource(item)}
                              title={`Mở tại phân hệ ${item.moduleLabel}`}
                              className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1f2a3e] hover:text-sky-600 dark:hover:text-sky-400 transition"
                            >
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </SmartHorizontalScroll>
          )}
        </div>
      )}

      {/* VIEW 2: WORKLOAD & ACCOUNTABILITY BY EMPLOYEE */}
      {viewMode === 'WORKLOAD' && (
        <div className="rounded-xl bg-white dark:bg-[#172030] border border-slate-200 dark:border-[#253247] overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-[#253247] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Bảng Phân Bổ &amp; Trách Nhiệm Công Việc Theo Nhân Sự
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Bấm vào từng nhân sự để lọc danh sách việc chi tiết, hoặc bấm Nhắc việc tồn để gửi tổng hợp việc quá hạn / chưa báo cáo.
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
              <span>Đỏ: Quá hạn</span>
              <span>·</span>
              <span>Vàng: Chưa báo cáo</span>
              <span>·</span>
              <span>Xanh dương: Sắp đến hạn</span>
              <span>·</span>
              <span>Xanh lá: Đúng hạn / Xong</span>
            </div>
          </div>

          <SmartHorizontalScroll>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#253247] bg-slate-50/80 dark:bg-[#131b29] text-slate-500 dark:text-slate-400 font-semibold text-[11px]">
                  <th className="py-3 px-4 min-w-[210px]">Nhân sự</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Đang mở</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap text-rose-600 dark:text-rose-400">Quá hạn</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap text-amber-600 dark:text-amber-400">Chưa báo cáo</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap text-teal-600 dark:text-teal-400">Đúng hạn</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap text-emerald-600 dark:text-emerald-400">Hoàn thành</th>
                  <th className="py-3 px-4 min-w-[180px]">Tỷ lệ kiểm soát hạn</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Điều hành</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#243045] text-slate-700 dark:text-slate-200">
                {workloadRows
                  .filter((row) => {
                    const q = searchTerm.trim().toLowerCase();
                    if (!q) return true;
                    return `${row.employee.tenNhanVien} ${row.employee.maNhanVien} ${row.employee.chucVu}`
                      .toLowerCase()
                      .includes(q);
                  })
                  .map((row) => {
                    const denom = Math.max(1, row.totalAll);
                    const pOver = (row.overdue / denom) * 100;
                    const pUnrep = (row.unreported / denom) * 100;
                    const pSoon = (row.dueSoon / denom) * 100;
                    const pGood = ((row.onTrack + row.completed) / denom) * 100;
                    const isBusy = busyActionId === `EMP-${row.employee.maNhanVien}`;

                    return (
                      <tr
                        key={row.employee.maNhanVien}
                        className="hover:bg-slate-50/90 dark:hover:bg-[#1c273a]/70 transition"
                      >
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => {
                              setAssigneeFilter(row.employee.maNhanVien);
                              setStatusFilter('ACTIVE');
                              setViewMode('TASKS');
                            }}
                            className="text-left group"
                          >
                            <div className="font-semibold text-slate-900 dark:text-slate-100 group-hover:text-sky-600 dark:group-hover:text-sky-400 transition">
                              {row.employee.tenNhanVien}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              <span className="font-mono">{row.employee.maNhanVien}</span> · {row.employee.chucVu}
                              {row.isOnline && (
                                <span className="text-emerald-600 dark:text-emerald-400">
                                  {' '}
                                  · Trực tuyến ({row.onlineTab || 'Đang mở app'})
                                </span>
                              )}
                            </div>
                          </button>
                        </td>

                        <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                          {row.totalActive}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-rose-600 dark:text-rose-400">
                          {row.overdue}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-amber-600 dark:text-amber-400">
                          {row.unreported}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-teal-600 dark:text-teal-400">
                          {row.onTrack + row.dueSoon}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                          {row.completed}
                        </td>

                        <td className="py-3 px-4">
                          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums mb-1">
                            <span className="text-slate-600 dark:text-slate-300 font-semibold">
                              {row.onTimeRate}%
                            </span>
                            <span className="text-slate-400">{row.totalAll} việc</span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-[#131b29] overflow-hidden flex">
                            {pOver > 0 && <div className="bg-rose-500 h-full" style={{ width: `${pOver}%` }} />}
                            {pUnrep > 0 && <div className="bg-amber-500 h-full" style={{ width: `${pUnrep}%` }} />}
                            {pSoon > 0 && <div className="bg-sky-500 h-full" style={{ width: `${pSoon}%` }} />}
                            {pGood > 0 && <div className="bg-emerald-500 h-full" style={{ width: `${pGood}%` }} />}
                          </div>
                        </td>

                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setAssigneeFilter(row.employee.maNhanVien);
                                setStatusFilter('ACTIVE');
                                setViewMode('TASKS');
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-[#1f2a3e] hover:bg-slate-200 dark:hover:bg-[#2a3954] text-slate-700 dark:text-slate-200 font-semibold transition"
                            >
                              Xem việc
                            </button>
                            {row.actionableItems.length > 0 && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleNudgeEmployeeBatch(row)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 font-semibold transition disabled:opacity-50"
                              >
                                <BellRing className="w-3.5 h-3.5" />
                                <span>Nhắc ({row.actionableItems.length})</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </SmartHorizontalScroll>
        </div>
      )}

      {/* VIEW 3: ASSIGNMENT & COMPLETION DISPATCH LOG */}
      {viewMode === 'DISPATCH_LOG' && (
        <div className="rounded-xl bg-white dark:bg-[#172030] border border-slate-200 dark:border-[#253247] overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-[#253247] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Nhật Ký Giao Việc &amp; Phản Hồi Báo Cáo
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Đối chiếu toàn bộ lệnh giao việc đã gửi đi và báo cáo hoàn thành đã ghi nhận trên hệ thống.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'ALL', label: 'Tất cả' },
                  { id: 'ASSIGNMENT', label: 'Lệnh giao / nhắc việc' },
                  { id: 'REPORT', label: 'Báo cáo hoàn thành' },
                ] as { id: 'ALL' | 'ASSIGNMENT' | 'REPORT'; label: string }[]
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setLogTypeFilter(f.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                    logTypeFilter === f.id
                      ? 'bg-slate-900 dark:bg-sky-600 text-white'
                      : 'bg-slate-100 dark:bg-[#1f2a3e] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {dispatchLogs.length === 0 ? (
            <div className="py-12 px-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Chưa ghi nhận nhật ký giao việc hoặc báo cáo nào khớp điều kiện tìm kiếm.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#243045]">
              {dispatchLogs.map((entry) => (
                <div
                  key={entry.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-2 hover:bg-slate-50/80 dark:hover:bg-[#1c273a]/60 transition"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`font-semibold ${
                          entry.kind === 'ASSIGNMENT'
                            ? 'text-sky-600 dark:text-sky-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {entry.kind === 'ASSIGNMENT' ? 'Giao / Nhắc việc' : 'Báo cáo hoàn thành'}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {entry.subject}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                      {entry.preview || 'Đã ghi nhận trên hệ thống.'}
                    </p>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Đối tượng / Người thực hiện: <span className="font-medium text-slate-700 dark:text-slate-300">{entry.recipient || '—'}</span> · {entry.channel} · {entry.status}
                    </div>
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                    {entry.time}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* DETAIL MODAL */}
      {detailItem && (
        <div
          onClick={() => setDetailItem(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#172030] border border-slate-200 dark:border-[#31425d] shadow-2xl p-6 space-y-5 my-8 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-200 dark:border-[#253247]">
              <div className="space-y-1 min-w-0">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                    {detailItem.code}
                  </span>{' '}
                  · {detailItem.moduleLabel} · Ưu tiên {detailItem.priority}
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {detailItem.title}
                </h3>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {detailItem.subtitle}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailItem(null)}
                aria-label="Đóng"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1f2a3e]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1">
                <div className="text-slate-500 dark:text-slate-400">Trạng thái theo dõi</div>
                <div className={`font-bold ${STATUS_META[detailItem.status].textClass}`}>
                  {detailItem.statusLabel} — {detailItem.statusDetail}
                </div>
              </div>
              <div className="space-y-1">
                <div className="text-slate-500 dark:text-slate-400">Hạn hoàn thành &amp; Tiến độ</div>
                <div className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {detailItem.dueDate ? formatDateVN(detailItem.dueDate) : 'Chưa đặt hạn'} ·{' '}
                  {detailItem.progressText}
                </div>
              </div>
              <div className="space-y-1">
                <div className="text-slate-500 dark:text-slate-400">Người giao việc</div>
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  {detailItem.assigner}
                </div>
              </div>
              <div className="space-y-1">
                <div className="text-slate-500 dark:text-slate-400">Người phụ trách thực hiện</div>
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  {detailItem.assignees.length > 0
                    ? detailItem.assignees.join(', ')
                    : 'Chưa phân công'}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Nội dung yêu cầu / Chỉ đạo
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#131b29] border border-slate-200 dark:border-[#253247] text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                {detailItem.directive || 'Không có ghi chú chỉ đạo bổ sung.'}
              </div>
            </div>

            {detailItem.lastReportSummary && (
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  Báo cáo / Kết quả cập nhật gần nhất
                </div>
                <div className="p-3.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-500/30 text-xs text-emerald-900 dark:text-emerald-200 leading-relaxed">
                  {detailItem.lastReportSummary}
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-slate-200 dark:border-[#253247] flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const target = detailItem;
                  setDetailItem(null);
                  handleOpenSource(target);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-[#31425d] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1f2a3e] text-xs font-semibold transition"
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                <span>Mở tại phân hệ gốc</span>
              </button>
              {detailItem.status !== 'COMPLETED' && (
                <>
                  <button
                    type="button"
                    onClick={() => openReassignModal(detailItem)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-[#1f2a3e] hover:bg-slate-800 dark:hover:bg-[#2a3954] text-white text-xs font-semibold transition"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Điều chuyển nhân sự</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyActionId === detailItem.uid}
                    onClick={() => void handleNudgeTask(detailItem)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold transition disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Gửi nhắc việc ngay</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* QUICK REASSIGN MODAL */}
      {reassignItem && (
        <div
          onClick={() => setReassignItem(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#172030] border border-slate-200 dark:border-[#31425d] shadow-2xl p-6 space-y-4 my-8"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-[#253247]">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Điều Chuyển Người Phụ Trách
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  <span className="font-mono font-semibold">{reassignItem.code}</span> · {reassignItem.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReassignItem(null)}
                aria-label="Đóng"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmReassign} className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                  Chọn nhân sự tiếp nhận ({reassignSelectedNames.length} đã chọn) *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-52 overflow-y-auto p-2 rounded-xl bg-slate-50 dark:bg-[#131b29] border border-slate-200 dark:border-[#253247]">
                  {employees.map((emp) => {
                    const selected = reassignSelectedNames.some(
                      (n) => n.trim().toLowerCase() === emp.tenNhanVien.trim().toLowerCase()
                    );
                    return (
                      <button
                        key={emp.maNhanVien}
                        type="button"
                        onClick={() => {
                          if (selected) {
                            setReassignSelectedNames((prev) =>
                              prev.filter(
                                (n) => n.trim().toLowerCase() !== emp.tenNhanVien.trim().toLowerCase()
                              )
                            );
                          } else {
                            setReassignSelectedNames((prev) => [...prev, emp.tenNhanVien]);
                          }
                        }}
                        className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left text-xs border transition ${
                          selected
                            ? 'bg-sky-50 dark:bg-sky-950/40 border-sky-400 dark:border-sky-500/60 text-sky-900 dark:text-sky-200 font-semibold'
                            : 'bg-white dark:bg-[#172030] border-slate-200 dark:border-[#253247] text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate">{emp.tenNhanVien}</div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                            {emp.chucVu}
                          </div>
                        </div>
                        {selected && <Check className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                  Ghi chú chỉ đạo / bàn giao
                </label>
                <textarea
                  rows={3}
                  value={reassignNote}
                  onChange={(e) => setReassignNote(e.target.value)}
                  placeholder="Nhập yêu cầu cụ thể cho người nhận việc..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#131b29] border border-slate-200 dark:border-[#31425d] text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={reassignSendEmail}
                  onChange={(e) => setReassignSendEmail(e.target.checked)}
                  className="rounded text-sky-600 focus:ring-0"
                />
                <span>Gửi thông báo Email &amp; Web cho nhân sự mới tiếp nhận</span>
              </label>

              <div className="pt-2 border-t border-slate-200 dark:border-[#253247] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReassignItem(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#1f2a3e] hover:bg-slate-200 dark:hover:bg-[#2a3954] text-slate-700 dark:text-slate-300 text-xs font-semibold"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={reassignSelectedNames.length === 0 || busyActionId === reassignItem.uid}
                  className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-semibold transition"
                >
                  Xác Nhận Điều Chuyển
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
