import React, { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { useCMMS } from '../../context/CMMSContext';
import { UI_TEXTS } from '../../config/uiTexts';
import {
  InfrastructureSystemAssessment,
  InfrastructureSystemStatus,
  MonthlyBoardReportConfig,
  MonthlyBoardReportRecord,
  MonthlyBoardReportStatus,
  MonthlyReportHseSummary,
  Power10Days,
} from '../../types/cmms';
import {
  calculatePowerRecordCost,
  calculateProjectProgress,
  canExportCSV,
  formatDateVN,
  formatVND,
  getHistoryWorkType,
  getInspectionStatus,
  getScheduledDatesForAreaCheck,
  getSolarDiscountPct,
  isAdminLevel,
  isPlaceholderEmail,
  isValidEmailFormat,
} from '../../utils/cmmsLogic';
import { SmartHorizontalScroll } from '../common/SmartHorizontalScroll';
import {
  MonthlyReportCustomizerPanel,
  PRESET_DEFINITIONS,
  buildAutoInfrastructureSystems,
  buildDefaultFMReportConfig,
  buildDefaultHseSummary,
  buildDocumentCode,
  mergeReportConfig,
} from '../reports/MonthlyReportCustomizerPanel';
import {
  FileBarChart2,
  Send,
  Printer,
  Save,
  Download,
  FileCode2,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Zap,
  Droplets,
  Wrench,
  DollarSign,
  FolderKanban,
  Package,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Layers,
  Clock,
  Trash2,
  Eye,
  Check,
} from 'lucide-react';

function getPowerRecordMonth(r: Power10Days): string {
  // Prefer chuKy prefix "MM/YYYY-..." if valid
  if (r.chuKy) {
    const match = r.chuKy.match(/^(\d{1,2})\/(\d{4})/);
    if (match) {
      return `${match[2]}-${match[1].padStart(2, '0')}`;
    }
  }
  if (r.denNgay && /^\d{4}-\d{2}/.test(r.denNgay)) {
    return r.denNgay.slice(0, 7);
  }
  if (r.tuNgay && /^\d{4}-\d{2}/.test(r.tuNgay)) {
    return r.tuNgay.slice(0, 7);
  }
  return '';
}

function getPreviousMonth(ym: string): string {
  const [yStr, mStr] = ym.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m) return ym;
  if (m === 1) return `${y - 1}-12`;
  return `${y}-${String(m - 1).padStart(2, '0')}`;
}

function getNextMonth(ym: string): string {
  const [yStr, mStr] = ym.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m) return ym;
  if (m === 12) return `${y + 1}-01`;
  return `${y}-${String(m + 1).padStart(2, '0')}`;
}

function formatMonthLabelVN(ym: string): string {
  const [y, m] = ym.split('-');
  if (!y || !m) return ym;
  return `Tháng ${m}/${y}`;
}

function formatShortMonth(ym: string): string {
  const [y, m] = ym.split('-');
  if (!y || !m) return ym;
  return `T${m}/${y.slice(2)}`;
}

function getPowerHours(r: Power10Days): number {
  const hrsPerDay = r.loaiCa?.includes('3') ? 24 : 16;
  return (r.ngayLamViec || 0) * hrsPerDay;
}

function computeDeltaPct(current: number, previous: number): number | null {
  if (!previous || previous <= 0) return null;
  return ((current - previous) / previous) * 100;
}

function formatCompactMillions(vnd: number): string {
  if (Math.abs(vnd) >= 1_000_000_000) {
    return `${(vnd / 1_000_000_000).toFixed(2)} tỷ`;
  }
  if (Math.abs(vnd) >= 1_000_000) {
    return `${(vnd / 1_000_000).toFixed(1)} tr`;
  }
  return `${Math.round(vnd).toLocaleString('vi-VN')} đ`;
}

const ROMAN_NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

function toRomanNumeral(num: number): string {
  return ROMAN_NUMERALS[num - 1] || String(num);
}

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; color?: string }>;
  label?: string;
  isDark: boolean;
  unit: 'kWh' | 'VND';
}

const ReportChartTooltip: React.FC<ChartTooltipProps> = ({
  active,
  payload,
  label,
  isDark,
  unit,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const total = payload.reduce((acc, item) => acc + (Number(item.value) || 0), 0);
  return (
    <div
      className={`rounded-xl border p-3 shadow-xl text-xs min-w-[210px] space-y-1.5 ${
        isDark
          ? 'bg-slate-900 border-slate-700 text-slate-100'
          : 'bg-white border-slate-300 text-slate-900'
      }`}
    >
      <div className="flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-1.5">
        <span className="font-bold font-mono">{label}</span>
        {unit === 'kWh' && (
          <span className="font-mono font-bold text-cyan-600 dark:text-cyan-400 tabular-nums">
            {Math.round(total).toLocaleString('vi-VN')} kWh
          </span>
        )}
      </div>
      <div className="space-y-1">
        {payload.map((item, idx) => {
          const val = Number(item.value) || 0;
          return (
            <div key={idx} className="flex items-center justify-between gap-4 font-mono tabular-nums">
              <span className="flex items-center gap-1.5 font-sans text-slate-600 dark:text-slate-300 truncate max-w-[140px]">
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: item.color || '#0284c7' }}
                />
                <span className="truncate">{item.name}</span>
              </span>
              <span className="font-bold shrink-0">
                {unit === 'VND' ? formatVND(val) : `${Math.round(val).toLocaleString('vi-VN')} kWh`}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const MonthlyBoardReportTab: React.FC = () => {
  const {
    equipment,
    maintenancePlans,
    maintenanceHistory,
    tickets,
    spareParts,
    stockTransactions,
    power10Days,
    waterMonthly,
    costRecords,
    projects,
    safetyInspections,
    dailyAreaChecks,
    purchaseRequests,
    employees,
    tariffConfig,
    emailConfig,
    monthlyBoardReports,
    saveMonthlyBoardReport,
    deleteMonthlyBoardReport,
    sendEmailNotification,
    currentUser,
    theme,
  } = useCMMS();

  const isDark = theme === 'dark';
  const adminUser = isAdminLevel(currentUser);
  const allowExportCsv = canExportCSV(currentUser);
  const solarDiscountPct = getSolarDiscountPct(tariffConfig);

  // Collect all available YYYY-MM months across all datasets
  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    const nowYm = new Date().toISOString().slice(0, 7);
    set.add(nowYm);

    power10Days.forEach((r) => {
      const ym = getPowerRecordMonth(r);
      if (ym) set.add(ym);
    });
    waterMonthly.forEach((w) => {
      if (w.month && /^\d{4}-\d{2}$/.test(w.month)) set.add(w.month);
    });
    maintenanceHistory.forEach((h) => {
      if (h.ngayThucHien && /^\d{4}-\d{2}/.test(h.ngayThucHien)) set.add(h.ngayThucHien.slice(0, 7));
    });
    tickets.forEach((t) => {
      if (t.ngayTao && /^\d{4}-\d{2}/.test(t.ngayTao)) set.add(t.ngayTao.slice(0, 7));
    });
    costRecords.forEach((c) => {
      if (c.ngayGhiNhan && /^\d{4}-\d{2}/.test(c.ngayGhiNhan)) set.add(c.ngayGhiNhan.slice(0, 7));
    });
    dailyAreaChecks.forEach((d) => {
      if (d.ngayKiemTra && /^\d{4}-\d{2}/.test(d.ngayKiemTra)) set.add(d.ngayKiemTra.slice(0, 7));
      if (d.ngayKetThuc && /^\d{4}-\d{2}/.test(d.ngayKetThuc)) set.add(d.ngayKetThuc.slice(0, 7));
      getScheduledDatesForAreaCheck(d).forEach((dt) => {
        if (/^\d{4}-\d{2}/.test(dt)) set.add(dt.slice(0, 7));
      });
    });
    Object.keys(monthlyBoardReports.reportsByMonth || {}).forEach((ym) => {
      if (/^\d{4}-\d{2}$/.test(ym)) set.add(ym);
    });

    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [
    power10Days,
    waterMonthly,
    maintenanceHistory,
    tickets,
    costRecords,
    dailyAreaChecks,
    monthlyBoardReports.reportsByMonth,
  ]);

  // Default to the latest month that has energy or maintenance data
  const defaultMonth = useMemo(() => {
    const powerMonths = power10Days
      .map((r) => getPowerRecordMonth(r))
      .filter(Boolean)
      .sort((a, b) => b.localeCompare(a));
    if (powerMonths.length > 0) return powerMonths[0];
    return availableMonths[0] || new Date().toISOString().slice(0, 7);
  }, [power10Days, availableMonths]);

  const [selectedMonth, setSelectedMonth] = useState<string>(defaultMonth);
  const prevMonth = useMemo(() => getPreviousMonth(selectedMonth), [selectedMonth]);

  // Helper to aggregate Energy + Water + Costs + Maintenance + Tickets for any given month
  const computeMonthMetrics = useMemo(() => {
    return (ym: string) => {
      // 1. Power 10-day records
      const powerRows = power10Days.filter((r) => getPowerRecordMonth(r) === ym);
      let evnBT = 0;
      let evnCD = 0;
      let evnTD = 0;
      let solarBT = 0;
      let solarCD = 0;
      let prodKwh = 0;
      let utilKwh = 0;
      let officeKwh = 0;
      let totalHours = 0;
      let totalWorkDays = 0;
      let evnCost = 0;
      let solarGrossCost = 0;
      let solarDiscountAmount = 0;
      let solarCost = 0;

      // Sub-loads
      let pEquipment = 0;
      let pAcmv = 0;
      let pLighting = 0;
      let uChiller = 0;
      let uMChiller = 0;
      let uComp = 0;
      let uPump = 0;
      let uCooling = 0;
      let uOther = 0;
      let oAcmv = 0;
      let oServer = 0;
      let oLighting = 0;
      let oSocket = 0;
      let oKit = 0;

      powerRows.forEach((r) => {
        evnBT += r.evnBT || 0;
        evnCD += r.evnCD || 0;
        evnTD += r.evnTD || 0;
        solarBT += r.solarBT || 0;
        solarCD += r.solarCD || 0;

        pEquipment += r.pEquipment || 0;
        pAcmv += r.pAcmv || 0;
        pLighting += r.pLighting || 0;

        uChiller += r.uChiller || 0;
        uMChiller += r.uMChiller || 0;
        uComp += r.uComp || 0;
        uPump += r.uPump || 0;
        uCooling += r.uCooling || 0;
        uOther += r.uOther || 0;

        oAcmv += r.oAcmv || 0;
        oServer += r.oServer || 0;
        oLighting += r.oLighting || 0;
        oSocket += r.oSocket || 0;
        oKit += r.oKit || 0;

        totalHours += getPowerHours(r);
        totalWorkDays += r.ngayLamViec || 0;

        const cost = calculatePowerRecordCost(r, tariffConfig);
        evnCost += cost.evn.total;
        solarGrossCost += cost.solar.grossTotal;
        solarDiscountAmount += cost.solar.discountAmount;
        solarCost += cost.solar.total;
      });

      prodKwh = pEquipment + pAcmv + pLighting;
      utilKwh = uChiller + uMChiller + uComp + uPump + uCooling + uOther;
      officeKwh = oAcmv + oServer + oLighting + oSocket + oKit;

      const totalEvnKwh = evnBT + evnCD + evnTD;
      const totalSolarKwh = solarBT + solarCD;
      const totalEnergyKwh = totalEvnKwh + totalSolarKwh;
      const totalZoneKwh = prodKwh + utilKwh + officeKwh;
      const solarRatioPct = totalEnergyKwh > 0 ? (totalSolarKwh / totalEnergyKwh) * 100 : 0;
      const totalElectricityCost = evnCost + solarCost;
      const avgCostPerKwh = totalEnergyKwh > 0 ? totalElectricityCost / totalEnergyKwh : 0;

      // 2. Water Monthly
      const waterRec = waterMonthly.find((w) => w.month === ym);
      const waterM3 = waterRec?.waterM3 || 0;
      const waterVND = waterRec?.waterVND || 0;
      const sewageVND = waterRec?.sewageVND || 0;
      const totalWaterCost = waterVND + sewageVND;

      // 3. Maintenance History in Month
      const monthHistory = maintenanceHistory.filter((h) => (h.ngayThucHien || '').startsWith(ym));
      const plannedCount = monthHistory.filter((h) => getHistoryWorkType(h) === 'Bảo trì theo kế hoạch').length;
      const repairCount = monthHistory.filter((h) => getHistoryWorkType(h) === 'Sửa chữa').length;
      const passedCount = monthHistory.filter((h) => h.ketQua === 'Đạt' || h.ketQua === 'Hoàn thành').length;
      const downtimeHours = monthHistory.reduce((acc, h) => acc + (Number(h.thoiGianDungMay) || 0), 0);
      const estimatedHistCost = monthHistory.reduce((acc, h) => acc + (Number(h.chiPhiUocTinh) || 0), 0);

      // 4. Tickets in Month
      const monthTickets = tickets.filter((t) => (t.ngayTao || '').startsWith(ym));
      const monthTicketsCompleted = monthTickets.filter((t) => t.trangThai === 'Hoàn thành').length;
      const monthTicketsUrgent = monthTickets.filter(
        (t) => t.mucDoUuTien === 'Khẩn cấp' || t.mucDoUuTien === 'Cao'
      ).length;
      const openTicketsAll = tickets.filter(
        (t) => t.trangThai !== 'Hoàn thành' && t.trangThai !== 'Hủy'
      );

      // 5. Maintenance & Procurement Cost Records in Month
      const monthCosts = costRecords.filter((c) => (c.ngayGhiNhan || '').startsWith(ym));
      const maintenanceCostVND = monthCosts.reduce((acc, c) => acc + (Number(c.soTienVND) || 0), 0);
      const maintenanceCostPaid = monthCosts
        .filter((c) => c.trangThai === 'Đã thanh toán')
        .reduce((acc, c) => acc + (Number(c.soTienVND) || 0), 0);
      const maintenanceCostPending = monthCosts
        .filter((c) => c.trangThai === 'Chờ duyệt')
        .reduce((acc, c) => acc + (Number(c.soTienVND) || 0), 0);

      const costByCategoryMap = new Map<string, number>();
      monthCosts.forEach((c) => {
        costByCategoryMap.set(c.phanLoai, (costByCategoryMap.get(c.phanLoai) || 0) + (Number(c.soTienVND) || 0));
      });
      const costByCategory = Array.from(costByCategoryMap.entries())
        .map(([category, amount]) => ({ category, amount }))
        .sort((a, b) => b.amount - a.amount);

      // 6. Stock Transactions in Month
      const monthStockTx = stockTransactions.filter((tx) => (tx.ngay || '').startsWith(ym));
      const stockInCount = monthStockTx.filter((tx) => tx.loaiGD === 'Nhập kho').length;
      const stockOutCount = monthStockTx.filter((tx) => tx.loaiGD === 'Xuất kho sử dụng').length;

      // 7. Morning Checks in Month (includes cross-month weekly schedules covering any date in ym)
      const monthMorningChecks = dailyAreaChecks.filter(
        (d) =>
          (d.ngayKiemTra || '').startsWith(ym) ||
          getScheduledDatesForAreaCheck(d).some((dt) => dt.startsWith(ym))
      );
      const morningCompleted = monthMorningChecks.filter((d) => d.trangThai === 'Đã hoàn thành').length;
      const morningIssues = monthMorningChecks.filter(
        (d) => d.ketQua === 'Có sự cố' || d.ketQua === 'Cần theo dõi'
      ).length;

      // 8. Combined OPEX
      const totalOpexVND = totalElectricityCost + totalWaterCost + maintenanceCostVND;
      const totalOpexUSD = tariffConfig.usdToVndRate > 0 ? totalOpexVND / tariffConfig.usdToVndRate : 0;

      return {
        month: ym,
        powerCycles: powerRows.length,
        totalWorkDays,
        totalHours,
        totalEvnKwh,
        totalSolarKwh,
        totalEnergyKwh,
        solarRatioPct,
        evnCost,
        solarGrossCost,
        solarDiscountAmount,
        solarCost,
        totalElectricityCost,
        avgCostPerKwh,
        prodKwh,
        utilKwh,
        officeKwh,
        totalZoneKwh,
        subLoads: {
          pEquipment,
          pAcmv,
          pLighting,
          uChiller,
          uMChiller,
          uComp,
          uPump,
          uCooling,
          uOther,
          oAcmv,
          oServer,
          oLighting,
          oSocket,
          oKit,
        },
        waterM3,
        waterVND,
        sewageVND,
        totalWaterCost,
        monthHistory,
        plannedCount,
        repairCount,
        passedCount,
        downtimeHours,
        estimatedHistCost,
        monthTickets,
        monthTicketsCompleted,
        monthTicketsUrgent,
        openTicketsAll,
        monthCosts,
        maintenanceCostVND,
        maintenanceCostPaid,
        maintenanceCostPending,
        costByCategory,
        stockInCount,
        stockOutCount,
        monthMorningChecks,
        morningCompleted,
        morningIssues,
        totalOpexVND,
        totalOpexUSD,
      };
    };
  }, [
    power10Days,
    waterMonthly,
    maintenanceHistory,
    tickets,
    costRecords,
    stockTransactions,
    dailyAreaChecks,
    tariffConfig,
  ]);

  const currentMetrics = useMemo(
    () => computeMonthMetrics(selectedMonth),
    [computeMonthMetrics, selectedMonth]
  );
  const previousMetrics = useMemo(
    () => computeMonthMetrics(prevMonth),
    [computeMonthMetrics, prevMonth]
  );

  // Plant-wide live status snapshot (Equipment, PM Plans, Safety Inspections, Projects, Spare Parts, Purchase Requests)
  const plantSnapshot = useMemo(() => {
    const totalEquipment = equipment.length;
    const activeEquipment = equipment.filter((e) => e.trangThai === 'Hoạt động').length;
    const maintenanceEquipment = equipment.filter(
      (e) => e.trangThai === 'Bảo trì' || e.trangThai === 'Đang sửa chữa'
    ).length;
    const availabilityPct = totalEquipment > 0 ? (activeEquipment / totalEquipment) * 100 : 100;

    const overduePlans = maintenancePlans.filter((p) => p.trangThai === 'Quá hạn');
    const duePlans = maintenancePlans.filter((p) => p.trangThai === 'Tới hạn' || p.trangThai === 'Sắp tới');

    const inspectionAlertItems = safetyInspections
      .map((item) => ({
        ...item,
        computedStatus: getInspectionStatus(
          item.ngayHetHan,
          item.nhacTruocNgay ?? 30,
          item.trangThai === 'Đang kiểm định'
        ),
      }))
      .filter((i) => i.computedStatus === 'Quá hạn' || i.computedStatus === 'Sắp đến hạn');

    const lowStockParts = spareParts.filter((p) => p.tonThucTe <= p.tonToiThieu);
    const totalInventoryValue = spareParts.reduce(
      (sum, p) => sum + (Number(p.tonThucTe) || 0) * (Number(p.donGia) || 0),
      0
    );

    const activeProjects = projects.filter(
      (p) => p.trangThai === 'Đang triển khai' || p.trangThai === 'Chờ nghiệm thu' || p.trangThai === 'Lập kế hoạch'
    );
    const completedProjects = projects.filter((p) => p.trangThai === 'Hoàn thành');
    const totalProjectBudget = projects.reduce((sum, p) => sum + (Number(p.nganSachDuKien) || 0), 0);
    const totalProjectActual = projects.reduce((sum, p) => sum + (Number(p.chiPhiThucTe) || 0), 0);

    const pendingPurchases = purchaseRequests.filter((r) => r.trangThai === 'Chờ duyệt');
    const pendingPurchasesValue = pendingPurchases.reduce(
      (sum, r) => sum + (Number(r.soLuong) || 0) * (Number(r.donGiaDuKien) || 0),
      0
    );

    return {
      totalEquipment,
      activeEquipment,
      maintenanceEquipment,
      availabilityPct,
      overduePlans,
      duePlans,
      inspectionAlertItems,
      lowStockParts,
      totalInventoryValue,
      activeProjects,
      completedProjects,
      totalProjectBudget,
      totalProjectActual,
      pendingPurchases,
      pendingPurchasesValue,
    };
  }, [equipment, maintenancePlans, safetyInspections, spareParts, projects, purchaseRequests]);

  // 6-month trend ending at selectedMonth
  const sixMonthEnergyTrend = useMemo(() => {
    const months: string[] = [];
    let cursor = selectedMonth;
    for (let i = 0; i < 6; i++) {
      months.unshift(cursor);
      cursor = getPreviousMonth(cursor);
    }
    return months.map((ym) => {
      const m = computeMonthMetrics(ym);
      return {
        month: ym,
        label: formatShortMonth(ym),
        Production: Math.round(m.prodKwh),
        Utility: Math.round(m.utilKwh),
        Office: Math.round(m.officeKwh),
        total: Math.round(m.totalEnergyKwh),
      };
    });
  }, [selectedMonth, computeMonthMetrics]);

  // Cost comparison chart (Current Month vs Previous Month)
  const costComparisonData = useMemo(
    () => [
      {
        name: 'Điện EVN',
        current: Math.round(currentMetrics.evnCost),
        previous: Math.round(previousMetrics.evnCost),
      },
      {
        name: `Solar (-${solarDiscountPct}%)`,
        current: Math.round(currentMetrics.solarCost),
        previous: Math.round(previousMetrics.solarCost),
      },
      {
        name: 'Nước & Thải',
        current: Math.round(currentMetrics.totalWaterCost),
        previous: Math.round(previousMetrics.totalWaterCost),
      },
      {
        name: 'Bảo Trì & VT',
        current: Math.round(currentMetrics.maintenanceCostVND),
        previous: Math.round(previousMetrics.maintenanceCostVND),
      },
    ],
    [currentMetrics, previousMetrics, solarDiscountPct]
  );

  // Suggest default Board recipients from Director / Manager / Admin emails
  const suggestedBoardEmails = useMemo(() => {
    if (monthlyBoardReports.defaultBoardRecipients?.trim()) {
      return monthlyBoardReports.defaultBoardRecipients.trim();
    }
    const directors = employees
      .filter(
        (e) =>
          (e.chucVu === 'Director' || e.chucVu === 'Owner' || e.chucVu === 'Người quản lý') &&
          e.email &&
          isValidEmailFormat(e.email) &&
          !isPlaceholderEmail(e.email)
      )
      .map((e) => e.email.trim());
    if (directors.length > 0) return Array.from(new Set(directors)).join(', ');
    if (emailConfig.primaryRecipient && !isPlaceholderEmail(emailConfig.primaryRecipient)) {
      return emailConfig.primaryRecipient;
    }
    return emailConfig.primaryRecipient || '';
  }, [monthlyBoardReports.defaultBoardRecipients, employees, emailConfig.primaryRecipient]);

  // Auto-computed 6-pillar Factory Infrastructure Health snapshot
  const autoInfrastructureSystems = useMemo(
    () =>
      buildAutoInfrastructureSystems(
        equipment,
        tickets,
        maintenancePlans,
        safetyInspections
      ),
    [equipment, tickets, maintenancePlans, safetyInspections]
  );

  // PM Completion Ratio benchmark
  const pmCompletionPct = useMemo(() => {
    const denom = currentMetrics.plannedCount + plantSnapshot.overduePlans.length;
    if (denom <= 0) return 100;
    return (currentMetrics.plannedCount / denom) * 100;
  }, [currentMetrics.plannedCount, plantSnapshot.overduePlans.length]);

  const savedForSelectedMonth = monthlyBoardReports.reportsByMonth?.[selectedMonth];

  // Editable form & customization state synced to selectedMonth
  const [isCustomizerOpen, setIsCustomizerOpen] = useState(false);
  const [reportConfig, setReportConfig] = useState<MonthlyBoardReportConfig>(() =>
    mergeReportConfig(selectedMonth, monthlyBoardReports.defaultReportConfig)
  );
  const [infrastructureSystems, setInfrastructureSystems] = useState<InfrastructureSystemAssessment[]>(
    () => autoInfrastructureSystems
  );
  const [hseSummary, setHseSummary] = useState<MonthlyReportHseSummary>(() =>
    buildDefaultHseSummary()
  );
  const [reportTitle, setReportTitle] = useState('');
  const [preparedBy, setPreparedBy] = useState('');
  const [reviewerName, setReviewerName] = useState('');
  const [boardRecipients, setBoardRecipients] = useState('');
  const [ccRecipients, setCcRecipients] = useState('');
  const [highlights, setHighlights] = useState('');
  const [risksAndIssues, setRisksAndIssues] = useState('');
  const [nextMonthPlan, setNextMonthPlan] = useState('');
  const [directorFeedback, setDirectorFeedback] = useState('');
  const [customNotesTitle, setCustomNotesTitle] = useState('');
  const [customNotesContent, setCustomNotesContent] = useState('');
  const [reportStatus, setReportStatus] = useState<MonthlyBoardReportStatus>('Bản nháp');
  const [saveToast, setSaveToast] = useState<string | null>(null);
  const [isSendingReport, setIsSendingReport] = useState(false);

  // Auto-draft executive narrative bullets from real monthly numbers (respects includeFinancials & FM structure)
  const buildAutoDraftContent = (
    cfg: MonthlyBoardReportConfig = reportConfig,
    hse: MonthlyReportHseSummary = hseSummary
  ) => {
    const m = currentMetrics;
    const p = previousMetrics;
    const energyDelta = computeDeltaPct(m.totalEnergyKwh, p.totalEnergyKwh);
    const opexDelta = computeDeltaPct(m.totalOpexVND, p.totalOpexVND);

    const highlightsLines = [
      `• An toàn HSE & Môi trường: Ghi nhận ${hse.accidentCount} vụ tai nạn lao động, ${hse.nearMissCount} sự cố suýt xảy ra; tuân thủ môi trường & PCCC ${hse.envComplianceOk ? 'đạt chuẩn' : 'cần khắc phục'}.`,
      `• Độ sẵn sàng hạ tầng & thiết bị toàn nhà máy đạt ${plantSnapshot.availabilityPct.toFixed(1)}% (Mục tiêu ≥ ${cfg.targets.availabilityPct}%; ${plantSnapshot.activeEquipment}/${plantSnapshot.totalEquipment} thiết bị vận hành ổn định).`,
      `• Hoàn thành ${m.plannedCount} lượt bảo trì định kỳ (tỷ lệ PM ${pmCompletionPct.toFixed(1)}% / mục tiêu ≥ ${cfg.targets.pmCompletionPct}%) và ${m.repairCount} lượt sửa chữa đột xuất trong ${formatMonthLabelVN(selectedMonth)}; tổng dừng máy: ${m.downtimeHours.toFixed(1)} giờ.`,
      m.totalEnergyKwh > 0
        ? `• Tổng điện năng tiêu thụ đạt ${Math.round(m.totalEnergyKwh).toLocaleString('vi-VN')} kWh (${m.powerCycles} chu kỳ 10 ngày)${
            energyDelta !== null ? `, ${energyDelta >= 0 ? 'tăng' : 'giảm'} ${Math.abs(energyDelta).toFixed(1)}% so với ${formatMonthLabelVN(prevMonth)}` : ''
          }; tỷ lệ điện mặt trời Solar đạt ${m.solarRatioPct.toFixed(1)}%${
            cfg.includeFinancials
              ? `, tiết kiệm ${formatVND(m.solarDiscountAmount)} nhờ chiết khấu ${solarDiscountPct}%`
              : ''
          }.`
        : `• Chưa có dữ liệu chốt điện 10 ngày trong ${formatMonthLabelVN(selectedMonth)}.`,
    ];

    if (cfg.includeFinancials) {
      highlightsLines.push(
        `• Tổng chi phí vận hành hạ tầng (OPEX) ghi nhận ${formatVND(m.totalOpexVND)} (~$${Math.round(m.totalOpexUSD).toLocaleString('en-US')})${
          opexDelta !== null ? `, ${opexDelta >= 0 ? 'tăng' : 'giảm'} ${Math.abs(opexDelta).toFixed(1)}% so với tháng trước` : ''
        }.`
      );
    }

    const risksLines: string[] = [];
    if (plantSnapshot.overduePlans.length > 0) {
      risksLines.push(
        `• Hiện có ${plantSnapshot.overduePlans.length} hạng mục bảo trì định kỳ quá hạn cần ưu tiên bố trí dừng máy để xử lý dứt điểm.`
      );
    }
    if (m.openTicketsAll.length > 0) {
      const urgentOpen = m.openTicketsAll.filter(
        (t) => t.mucDoUuTien === 'Khẩn cấp' || t.mucDoUuTien === 'Cao'
      ).length;
      risksLines.push(
        `• Còn ${m.openTicketsAll.length} Ticket sự cố hạ tầng đang mở (${urgentOpen} mức độ Khẩn cấp/Cao) đang được đội kỹ thuật theo dõi xử lý.`
      );
    }
    if (plantSnapshot.inspectionAlertItems.length > 0) {
      risksLines.push(
        `• Có ${plantSnapshot.inspectionAlertItems.length} hồ sơ Kiểm định an toàn / Hiệu chuẩn quá hạn hoặc sắp đến hạn cần đặt lịch đơn vị kiểm định.`
      );
    }
    if (plantSnapshot.lowStockParts.length > 0) {
      risksLines.push(
        `• Kho vật tư ghi nhận ${plantSnapshot.lowStockParts.length} mã phụ tùng dưới mức tồn tối thiểu, cần bổ sung sớm để tránh rủi ro chờ vật tư.`
      );
    }
    if (risksLines.length === 0) {
      risksLines.push('• Không ghi nhận rủi ro vận hành hạ tầng nghiêm trọng hoặc tồn đọng quá hạn trong kỳ báo cáo.');
    }

    const nextPlanLines = [
      `• Đẩy nhanh tiến độ bảo trì phòng ngừa cho ${plantSnapshot.overduePlans.length + plantSnapshot.duePlans.length} thiết bị quá hạn & sắp đến hạn trong tháng tới.`,
      plantSnapshot.pendingPurchases.length > 0
        ? `• Kính trình ${cfg.recipientTitle || 'Ban Giám Đốc'} xem xét phê duyệt ${plantSnapshot.pendingPurchases.length} phiếu yêu cầu mua vật tư/dụng cụ${
            cfg.includeFinancials
              ? ` (tổng dự toán ${formatVND(plantSnapshot.pendingPurchasesValue)})`
              : ''
          }.`
        : '• Kiểm soát định mức tiêu hao phụ tùng và tối ưu tồn kho an toàn cho các cụm thiết bị hạ tầng trọng yếu.',
      `• Duy trì kiểm tra đầu ngày 3 khu vực (Vòng trong, Vòng Ngoài, Phòng Utility) và tối ưu phụ tải Utility (${
        m.totalZoneKwh > 0 ? ((m.utilKwh / m.totalZoneKwh) * 100).toFixed(1) : '0'
      }%) & Production (${
        m.totalZoneKwh > 0 ? ((m.prodKwh / m.totalZoneKwh) * 100).toFixed(1) : '0'
      }%) nhằm nâng cao hiệu quả sử dụng năng lượng.`,
    ];

    return {
      highlights: highlightsLines.join('\n'),
      risksAndIssues: risksLines.join('\n'),
      nextMonthPlan: nextPlanLines.join('\n'),
    };
  };

  // Sync editor whenever selectedMonth or saved report changes
  useEffect(() => {
    const existing = monthlyBoardReports.reportsByMonth?.[selectedMonth];
    const baseDefaultCfg = monthlyBoardReports.defaultReportConfig
      ? {
          ...monthlyBoardReports.defaultReportConfig,
          documentCode: buildDocumentCode(selectedMonth),
        }
      : undefined;

    if (existing) {
      const mergedCfg = mergeReportConfig(selectedMonth, existing.reportConfig || baseDefaultCfg);
      setReportConfig(mergedCfg);
      setInfrastructureSystems(
        Array.isArray(existing.infrastructureSystems) && existing.infrastructureSystems.length > 0
          ? existing.infrastructureSystems
          : autoInfrastructureSystems
      );
      setHseSummary(existing.hseSummary ? { ...buildDefaultHseSummary(), ...existing.hseSummary } : buildDefaultHseSummary());
      setReportTitle(
        existing.reportTitle ||
          `Báo Cáo Quản Lý Cơ Sở Hạ Tầng, Bảo Trì & Năng Lượng Nhà Máy — ${formatMonthLabelVN(selectedMonth)}`
      );
      setPreparedBy(existing.preparedBy || currentUser.tenNhanVien);
      setReviewerName(existing.reviewerName || mergedCfg.reviewerTitle || 'Trưởng Bộ Phận Quản Lý Hạ Tầng');
      setBoardRecipients(existing.boardRecipients || suggestedBoardEmails);
      setCcRecipients(existing.ccRecipients ?? monthlyBoardReports.defaultCcRecipients ?? emailConfig.ccRecipients ?? '');
      setHighlights(existing.highlights || '');
      setRisksAndIssues(existing.risksAndIssues || '');
      setNextMonthPlan(existing.nextMonthPlan || '');
      setDirectorFeedback(existing.directorFeedback || '');
      setCustomNotesTitle(existing.customNotesTitle || '');
      setCustomNotesContent(existing.customNotesContent || '');
      setReportStatus(existing.status || 'Bản nháp');
    } else {
      const mergedCfg = mergeReportConfig(selectedMonth, baseDefaultCfg);
      const defaultHse = buildDefaultHseSummary();
      const autoDraft = buildAutoDraftContent(mergedCfg, defaultHse);
      setReportConfig(mergedCfg);
      setInfrastructureSystems(autoInfrastructureSystems);
      setHseSummary(defaultHse);
      setReportTitle(
        `Báo Cáo Quản Lý Cơ Sở Hạ Tầng, Bảo Trì & Năng Lượng Nhà Máy — ${formatMonthLabelVN(selectedMonth)}`
      );
      setPreparedBy(currentUser.tenNhanVien);
      setReviewerName(mergedCfg.reviewerTitle || 'Trưởng Bộ Phận Quản Lý Hạ Tầng');
      setBoardRecipients(suggestedBoardEmails);
      setCcRecipients(monthlyBoardReports.defaultCcRecipients || emailConfig.ccRecipients || '');
      setHighlights(autoDraft.highlights);
      setRisksAndIssues(autoDraft.risksAndIssues);
      setNextMonthPlan(autoDraft.nextMonthPlan);
      setDirectorFeedback('');
      setCustomNotesTitle('');
      setCustomNotesContent('');
      setReportStatus('Bản nháp');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMonth, savedForSelectedMonth?.updatedAt]);

  const showTransientNotice = (msg: string) => {
    setSaveToast(msg);
    window.setTimeout(() => {
      setSaveToast((cur) => (cur === msg ? null : cur));
    }, 3400);
  };

  const buildCurrentRecord = (
    overrideStatus?: MonthlyBoardReportStatus,
    extra?: Partial<MonthlyBoardReportRecord>
  ): MonthlyBoardReportRecord => {
    const existing = monthlyBoardReports.reportsByMonth?.[selectedMonth];
    return {
      month: selectedMonth,
      reportTitle:
        reportTitle.trim() ||
        `Báo Cáo Quản Lý Cơ Sở Hạ Tầng, Bảo Trì & Năng Lượng Nhà Máy — ${formatMonthLabelVN(selectedMonth)}`,
      preparedBy: preparedBy.trim() || currentUser.tenNhanVien,
      reviewerName: reviewerName.trim() || undefined,
      boardRecipients: boardRecipients.trim(),
      ccRecipients: ccRecipients.trim() || undefined,
      highlights,
      risksAndIssues,
      nextMonthPlan,
      directorFeedback: directorFeedback.trim() || undefined,
      customNotesTitle: customNotesTitle.trim() || undefined,
      customNotesContent: customNotesContent.trim() || undefined,
      reportConfig,
      infrastructureSystems,
      hseSummary,
      status: overrideStatus || reportStatus,
      updatedAt: new Date().toISOString(),
      sentAt: existing?.sentAt,
      sentBy: existing?.sentBy,
      sentCount: existing?.sentCount,
      lastEmailLogId: existing?.lastEmailLogId,
      ...extra,
    };
  };

  const handleSaveReport = (overrideStatus?: MonthlyBoardReportStatus, saveConfigAsDefault = false) => {
    const nextRecord = buildCurrentRecord(overrideStatus);
    saveMonthlyBoardReport(nextRecord, {
      defaultBoardRecipients: boardRecipients.trim(),
      defaultCcRecipients: ccRecipients.trim(),
      ...(saveConfigAsDefault ? { defaultReportConfig: reportConfig } : {}),
    });
    if (overrideStatus) setReportStatus(overrideStatus);
    showTransientNotice(
      saveConfigAsDefault
        ? `Đã lưu cấu hình mẫu báo cáo chuẩn làm mặc định cho các tháng tiếp theo và cập nhật kỳ ${formatMonthLabelVN(selectedMonth)}.`
        : `Đã lưu báo cáo ${formatMonthLabelVN(selectedMonth)} thành công.`
    );
  };

  const handleRegenerateAutoDraft = () => {
    const autoDraft = buildAutoDraftContent(reportConfig, hseSummary);
    setHighlights(autoDraft.highlights);
    setRisksAndIssues(autoDraft.risksAndIssues);
    setNextMonthPlan(autoDraft.nextMonthPlan);
    showTransientNotice('Đã tự động tổng hợp lại nội dung nhận xét theo cấu hình hiện tại.');
  };

  const handleResetStandardFM = () => {
    const std = buildDefaultFMReportConfig(selectedMonth);
    setReportConfig(std);
    setInfrastructureSystems(autoInfrastructureSystems);
    showTransientNotice('Đã khôi phục cấu hình Báo Cáo Chuẩn Bộ Phận Quản Lý Cơ Sở Hạ Tầng Nhà Máy.');
  };

  const handleUpdateInfraRow = (
    systemKey: string,
    patch: Partial<InfrastructureSystemAssessment>
  ) => {
    setInfrastructureSystems((prev) =>
      prev.map((row) => (row.systemKey === systemKey ? { ...row, ...patch } : row))
    );
  };

  const handleRefreshInfraFromLive = () => {
    setInfrastructureSystems(autoInfrastructureSystems);
    showTransientNotice('Đã đồng bộ lại tình trạng 6 hệ thống hạ tầng từ dữ liệu thiết bị, bảo trì & sự cố hiện tại.');
  };

  const activePresetMeta = useMemo(
    () => PRESET_DEFINITIONS.find((p) => p.id === reportConfig.preset) || PRESET_DEFINITIONS[0],
    [reportConfig.preset]
  );

  // Dynamic sequential Roman section numbering so toggled-off sections never leave gaps
  const sectionNumbers = useMemo(() => {
    let idx = 0;
    const s = reportConfig.sections;
    const showMaintSafety = s.showMaintenanceTickets || s.showSafetyCompliance;
    const showProjInv = s.showProjects || s.showInventoryPurchases;
    return {
      kpiScorecard: s.showKpiSummary ? ++idx : 0,
      infraHealth: s.showInfrastructureHealth ? ++idx : 0,
      charts: s.showCharts ? ++idx : 0,
      energyTable: s.showEnergyWaterTable ? ++idx : 0,
      maintSafety: showMaintSafety ? ++idx : 0,
      projectsInv: showProjInv ? ++idx : 0,
      commentary: s.showExecutiveCommentary ? ++idx : 0,
      signature: s.showSignatureBlock ? ++idx : 0,
    };
  }, [reportConfig.sections]);

  // Build formal Board Email body (respects reportConfig toggles & includeFinancials)
  const buildBoardEmailPayload = () => {
    const m = currentMetrics;
    const p = previousMetrics;
    const s = reportConfig.sections;
    const showMoney = reportConfig.includeFinancials;
    const energyDelta = computeDeltaPct(m.totalEnergyKwh, p.totalEnergyKwh);
    const opexDelta = computeDeltaPct(m.totalOpexVND, p.totalOpexVND);

    const subject = `[${reportConfig.documentCode || `BCT-${selectedMonth}`}] ${
      reportTitle.trim() || `Báo Cáo Cơ Sở Hạ Tầng Nhà Máy — ${formatMonthLabelVN(selectedMonth)}`
    }`;

    const prodPct = m.totalZoneKwh > 0 ? ((m.prodKwh / m.totalZoneKwh) * 100).toFixed(1) : '0.0';
    const utilPct = m.totalZoneKwh > 0 ? ((m.utilKwh / m.totalZoneKwh) * 100).toFixed(1) : '0.0';
    const offPct = m.totalZoneKwh > 0 ? ((m.officeKwh / m.totalZoneKwh) * 100).toFixed(1) : '0.0';

    const lines: string[] = [
      `Kính gửi ${reportConfig.recipientTitle || 'Ban Giám Đốc'},`,
      ``,
      `${reportConfig.departmentName || 'Bộ Phận Quản Lý Cơ Sở Hạ Tầng Nhà Máy'} (${reportConfig.companyName}) xin trân trọng gửi Báo Cáo Định Kỳ ${formatMonthLabelVN(selectedMonth)} (Mã biểu mẫu: ${reportConfig.documentCode || buildDocumentCode(selectedMonth)}):`,
      ``,
    ];

    let romanIdx = 0;
    const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
    const nextHeading = (title: string) => `${roman[romanIdx++] || romanIdx}. ${title}`;

    if (s.showKpiSummary) {
      lines.push(nextHeading(`CHỈ SỐ ĐIỀU HÀNH & AN TOÀN HSE (${formatMonthLabelVN(selectedMonth).toUpperCase()})`));
      lines.push(`- Kỳ báo cáo: ${formatMonthLabelVN(selectedMonth)} · Người lập: ${preparedBy || currentUser.tenNhanVien}`);
      lines.push(`- An toàn HSE: ${hseSummary.accidentCount} tai nạn LĐ · ${hseSummary.nearMissCount} Near-miss · Môi trường/PCCC: ${hseSummary.envComplianceOk ? 'Đạt chuẩn' : 'Cần khắc phục'}`);
      lines.push(`- Độ sẵn sàng thiết bị: ${plantSnapshot.availabilityPct.toFixed(1)}% (Mục tiêu ≥ ${reportConfig.targets.availabilityPct}% · ${plantSnapshot.activeEquipment}/${plantSnapshot.totalEquipment} TB ổn định)`);
      lines.push(`- Bảo trì & Sửa chữa trong tháng: ${m.plannedCount} bảo trì định kỳ (PM ${pmCompletionPct.toFixed(1)}% / mục tiêu ≥ ${reportConfig.targets.pmCompletionPct}%) · ${m.repairCount} sửa chữa đột xuất · Dừng máy ${m.downtimeHours.toFixed(1)} giờ`);
      lines.push(`- Tickets sự cố tháng: ${m.monthTickets.length} phiếu (${m.monthTicketsCompleted} hoàn thành) · Tồn đọng hiện tại: ${m.openTicketsAll.length} phiếu`);
      lines.push(`- Kế hoạch bảo trì quá hạn: ${plantSnapshot.overduePlans.length} hạng mục · Kiểm định cần chú ý: ${plantSnapshot.inspectionAlertItems.length} hồ sơ`);
      lines.push(``);
    }

    if (s.showInfrastructureHealth && infrastructureSystems.length > 0) {
      lines.push(nextHeading(`TÌNH TRẠNG 6 HỆ THỐNG HẠ TẦNG TRỌNG YẾU`));
      infrastructureSystems.forEach((sys) => {
        lines.push(`- ${sys.systemName}: [${sys.status}] — ${sys.availabilityNote}. ${sys.actionNote}`);
      });
      lines.push(``);
    }

    if (s.showEnergyWaterTable) {
      lines.push(nextHeading(`TÌNH HÌNH NĂNG LƯỢNG ĐIỆN - NƯỚC`));
      lines.push(
        `- Tổng sản lượng điện (${m.powerCycles} chu kỳ 10 ngày): ${Math.round(m.totalEnergyKwh).toLocaleString('vi-VN')} kWh${
          energyDelta !== null ? ` (${energyDelta >= 0 ? '+' : ''}${energyDelta.toFixed(1)}% so với tháng trước)` : ''
        }`
      );
      lines.push(
        `- Cơ cấu nguồn cấp: EVN ${Math.round(m.totalEvnKwh).toLocaleString('vi-VN')} kWh · Solar ${Math.round(m.totalSolarKwh).toLocaleString('vi-VN')} kWh (${m.solarRatioPct.toFixed(1)}% / mục tiêu ≥ ${reportConfig.targets.solarRatioPct}%)`
      );
      lines.push(
        `- Phân bổ 3 khu vực: Production ${Math.round(m.prodKwh).toLocaleString('vi-VN')} kWh (${prodPct}%) · Utility ${Math.round(m.utilKwh).toLocaleString('vi-VN')} kWh (${utilPct}%) · Office ${Math.round(m.officeKwh).toLocaleString('vi-VN')} kWh (${offPct}%)`
      );
      if (showMoney) {
        lines.push(
          `- Chi phí điện tháng (đã giảm ${solarDiscountPct}% Solar): ${formatVND(m.totalElectricityCost)} (Tiết kiệm từ chiết khấu Solar: ${formatVND(m.solarDiscountAmount)})`
        );
      }
      lines.push(
        `- Nước tiêu thụ & Xử lý thải: ${m.waterM3.toLocaleString('vi-VN')} m³${
          showMoney ? ` · Tổng chi phí nước & thải: ${formatVND(m.totalWaterCost)}` : ''
        }`
      );
      lines.push(``);
    }

    if (showMoney && (s.showKpiSummary || s.showProjects || s.showInventoryPurchases)) {
      lines.push(nextHeading(`TỔNG CHI PHÍ VẬN HÀNH (OPEX), DỰ ÁN & MUA SẮM`));
      lines.push(`- Chi phí bảo trì, sửa chữa & vật tư phát sinh: ${formatVND(m.maintenanceCostVND)}`);
      lines.push(
        `- Tổng OPEX vận hành tháng (Điện + Nước + Bảo trì): ${formatVND(m.totalOpexVND)} (~$${Math.round(m.totalOpexUSD).toLocaleString('en-US')})${
          opexDelta !== null ? ` (${opexDelta >= 0 ? '+' : ''}${opexDelta.toFixed(1)}% so với tháng trước)` : ''
        }`
      );
      if (s.showInventoryPurchases) {
        lines.push(`- Kho phụ tùng dưới tồn tối thiểu: ${plantSnapshot.lowStockParts.length} mã · Giá trị kho hiện tại: ${formatVND(plantSnapshot.totalInventoryValue)}`);
        lines.push(`- Phiếu yêu cầu mua sắm chờ duyệt: ${plantSnapshot.pendingPurchases.length} phiếu (Dự toán: ${formatVND(plantSnapshot.pendingPurchasesValue)})`);
      }
      if (s.showProjects) {
        lines.push(`- Dự án hạ tầng đang triển khai: ${plantSnapshot.activeProjects.length} dự án (Ngân sách tổng: ${formatVND(plantSnapshot.totalProjectBudget)} · Thực chi: ${formatVND(plantSnapshot.totalProjectActual)})`);
      }
      lines.push(``);
    }

    if (s.showExecutiveCommentary) {
      lines.push(nextHeading(`ĐIỂM NỔI BẬT & THÀNH TỰU TRONG THÁNG`));
      lines.push(highlights.trim() || '• Duy trì vận hành ổn định các hệ thống cơ sở hạ tầng nhà máy.');
      lines.push(``);
      lines.push(nextHeading(`SỰ CỐ, RỦI RO & TỒN ĐỌNG CẦN LƯU Ý`));
      lines.push(risksAndIssues.trim() || '• Không có rủi ro nghiêm trọng phát sinh.');
      lines.push(``);
      lines.push(nextHeading(`KẾ HOẠCH TRỌNG TÂM & ĐỀ XUẤT THÁNG TỚI`));
      lines.push(nextMonthPlan.trim() || '• Tiếp tục thực hiện bảo trì phòng ngừa đúng tiến độ.');
      if (customNotesContent.trim()) {
        lines.push(``);
        lines.push(nextHeading((customNotesTitle.trim() || 'PHỤ LỤC / NỘI DUNG BỔ SUNG').toUpperCase()));
        lines.push(customNotesContent.trim());
      }
      lines.push(``);
    }

    lines.push(`Trân trọng!.`);
    lines.push(`${preparedBy || currentUser.tenNhanVien} — ${reportConfig.departmentName || 'Bộ Phận Quản Lý Cơ Sở Hạ Tầng Nhà Máy'}`);

    return { subject, body: lines.join('\n') };
  };

  // Send Monthly Report to Board of Directors via CMMS email service
  const handleSendToBoard = async () => {
    setIsSendingReport(true);
    const { subject, body } = buildBoardEmailPayload();
    const res = await sendEmailNotification({
      type: 'BAO_CAO_THANG_BGD',
      subject,
      body,
      recipient: boardRecipients.trim() || suggestedBoardEmails || emailConfig.primaryRecipient,
      cc: ccRecipients.trim(),
      relatedId: reportConfig.documentCode || `BCT-${selectedMonth}`,
      interactiveFallback: true,
      userConfirmed: true,
      allowDuplicate: true,
    });
    setIsSendingReport(false);

    const existing = monthlyBoardReports.reportsByMonth?.[selectedMonth];
    const nowIso = new Date().toISOString();
    const sentSuccessfully = res.success || res.method === 'interactive';
    const nextStatus: MonthlyBoardReportStatus = sentSuccessfully ? 'Đã gửi BGĐ' : reportStatus;

    saveMonthlyBoardReport(
      buildCurrentRecord(nextStatus, {
        updatedAt: nowIso,
        sentAt: sentSuccessfully ? nowIso : existing?.sentAt,
        sentBy: sentSuccessfully ? currentUser.tenNhanVien : existing?.sentBy,
        sentCount: sentSuccessfully ? (existing?.sentCount || 0) + 1 : existing?.sentCount,
        lastEmailLogId: res.logId || existing?.lastEmailLogId,
      }),
      {
        defaultBoardRecipients: boardRecipients.trim(),
        defaultCcRecipients: ccRecipients.trim(),
      }
    );
    setReportStatus(nextStatus);
    showTransientNotice(
      res.success
        ? `Đã gửi báo cáo ${formatMonthLabelVN(selectedMonth)} đến ${reportConfig.recipientTitle || 'Ban Giám Đốc'}.`
        : 'Đã mở hộp thoại gửi Email Báo Cáo & cập nhật lịch sử.'
    );
  };

  // Download standalone executive HTML A4 document (boardroom layout + offline inline SVG chart)
  const handleDownloadHtmlReport = () => {
    const m = currentMetrics;
    const p = previousMetrics;
    const s = reportConfig.sections;
    const showMoney = reportConfig.includeFinancials;
    const docCode = reportConfig.documentCode || buildDocumentCode(selectedMonth);
    const issuedDateVN = new Date().toLocaleDateString('vi-VN');
    const eDelta = computeDeltaPct(m.totalEnergyKwh, p.totalEnergyKwh);
    const wDelta = computeDeltaPct(m.waterM3, p.waterM3);
    const oDelta = computeDeltaPct(m.totalOpexVND, p.totalOpexVND);
    const maintDelta = computeDeltaPct(m.maintenanceCostVND, p.maintenanceCostVND);

    const fmtDelta = (val: number | null, invertGood = true) => {
      if (val === null) return '<span class="muted">—</span>';
      const isGood = invertGood ? val <= 0 : val >= 0;
      const cls = isGood ? 'tone-good' : 'tone-bad';
      return `<span class="${cls}">${val >= 0 ? '+' : ''}${val.toFixed(1)}%</span>`;
    };

    const nl2br = (text: string) =>
      escapeHtml(text || '—')
        .split('\n')
        .filter((line, idx, arr) => line.trim() !== '' || (idx > 0 && idx < arr.length - 1))
        .map((line) => `<p>${line || '&nbsp;'}</p>`)
        .join('');

    let htmlSecIdx = 0;
    const nextSecHeading = (title: string, subtitle?: string) => {
      const roman = toRomanNumeral(++htmlSecIdx);
      return `<div class="sec-head"><div class="sec-kicker">PHẦN ${roman}</div><div class="sec-title-row"><h2>${title}</h2>${
        subtitle ? `<span class="sec-sub">${subtitle}</span>` : ''
      }</div></div>`;
    };

    const availAttain = Math.min(100, Math.max(0, plantSnapshot.availabilityPct));
    const pmAttain = Math.min(100, Math.max(0, pmCompletionPct));
    const solarAttain = Math.min(100, Math.max(0, (m.solarRatioPct / Math.max(1, reportConfig.targets.solarRatioPct)) * 100));

    // Inline SVG 6-Month Energy Stacked Bar Chart (works 100% offline in exported HTML)
    const buildSvgEnergyChart = () => {
      const maxTotal = Math.max(
        1,
        ...sixMonthEnergyTrend.map((d) => (d.Utility || 0) + (d.Production || 0) + (d.Office || 0))
      );
      const chartW = 540;
      const chartH = 190;
      const padL = 46;
      const padR = 14;
      const padT = 16;
      const padB = 30;
      const plotW = chartW - padL - padR;
      const plotH = chartH - padT - padB;
      const step = plotW / Math.max(1, sixMonthEnergyTrend.length);
      const barW = Math.min(34, step * 0.52);

      const gridLines = [0, 0.25, 0.5, 0.75, 1]
        .map((ratio) => {
          const y = padT + plotH * (1 - ratio);
          const val = Math.round((maxTotal * ratio) / 1000);
          return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${chartW - padR}" y2="${y.toFixed(1)}" stroke="#e2e8f0" stroke-dasharray="3,3" />
            <text x="${padL - 8}" y="${(y + 3).toFixed(1)}" text-anchor="end" font-size="9.5" fill="#64748b" font-family="ui-monospace,monospace">${val}k</text>`;
        })
        .join('');

      const bars = sixMonthEnergyTrend
        .map((d, i) => {
          const x = padL + i * step + (step - barW) / 2;
          const uH = ((d.Utility || 0) / maxTotal) * plotH;
          const pH = ((d.Production || 0) / maxTotal) * plotH;
          const oH = ((d.Office || 0) / maxTotal) * plotH;
          const yU = padT + plotH - uH;
          const yP = yU - pH;
          const yO = yP - oH;
          const totalK = Math.round(((d.Utility || 0) + (d.Production || 0) + (d.Office || 0)) / 1000);
          return `
            <rect x="${x.toFixed(1)}" y="${yU.toFixed(1)}" width="${barW.toFixed(1)}" height="${uH.toFixed(1)}" fill="#0284c7" />
            <rect x="${x.toFixed(1)}" y="${yP.toFixed(1)}" width="${barW.toFixed(1)}" height="${pH.toFixed(1)}" fill="#1e3a8a" />
            <rect x="${x.toFixed(1)}" y="${yO.toFixed(1)}" width="${barW.toFixed(1)}" height="${oH.toFixed(1)}" fill="#64748b" />
            <text x="${(x + barW / 2).toFixed(1)}" y="${Math.max(10, yO - 4).toFixed(1)}" text-anchor="middle" font-size="9" font-weight="700" fill="#0f172a" font-family="ui-monospace,monospace">${totalK}k</text>
            <text x="${(x + barW / 2).toFixed(1)}" y="${chartH - 10}" text-anchor="middle" font-size="10" fill="#475569" font-family="ui-monospace,monospace">${escapeHtml(d.label)}</text>
          `;
        })
        .join('');

      return `<svg viewBox="0 0 ${chartW} ${chartH}" style="width:100%;height:auto;display:block;">
        ${gridLines}
        <line x1="${padL}" y1="${padT + plotH}" x2="${chartW - padR}" y2="${padT + plotH}" stroke="#94a3b8" />
        ${bars}
      </svg>
      <div class="legend-row">
        <span><i style="background:#1e3a8a;"></i>Production</span>
        <span><i style="background:#0284c7;"></i>Utility</span>
        <span><i style="background:#64748b;"></i>Office</span>
      </div>`;
    };

    const kpiHtml = s.showKpiSummary
      ? `<section class="section avoid-break">
      ${nextSecHeading('Bảng Điểm Điều Hành &amp; Tổng Hợp KPI Tháng', `Đối chiếu ${escapeHtml(formatMonthLabelVN(prevMonth))}`)}
      <div class="kpi-strip" style="grid-template-columns:repeat(${showMoney ? 5 : 4}, 1fr);">
        <div class="kpi-cell">
          <div class="kpi-label">ĐỘ SẴN SÀNG THIẾT BỊ</div>
          <div class="kpi-val">${plantSnapshot.availabilityPct.toFixed(1)}%</div>
          <div class="bar-track"><div class="bar-fill ${plantSnapshot.availabilityPct >= reportConfig.targets.availabilityPct ? 'fill-good' : 'fill-warn'}" style="width:${availAttain.toFixed(0)}%;"></div></div>
          <div class="kpi-meta">${plantSnapshot.activeEquipment}/${plantSnapshot.totalEquipment} TB ổn định · MT ≥${reportConfig.targets.availabilityPct}%</div>
        </div>
        <div class="kpi-cell">
          <div class="kpi-label">HOÀN THÀNH PM</div>
          <div class="kpi-val">${pmCompletionPct.toFixed(1)}%</div>
          <div class="bar-track"><div class="bar-fill ${pmCompletionPct >= reportConfig.targets.pmCompletionPct ? 'fill-good' : 'fill-warn'}" style="width:${pmAttain.toFixed(0)}%;"></div></div>
          <div class="kpi-meta">${m.plannedCount} PM · ${m.repairCount} sửa chữa · ${m.downtimeHours.toFixed(1)}h dừng</div>
        </div>
        <div class="kpi-cell">
          <div class="kpi-label">TỔNG ĐIỆN NĂNG</div>
          <div class="kpi-val">${Math.round(m.totalEnergyKwh).toLocaleString('vi-VN')}<small> kWh</small></div>
          <div class="bar-track"><div class="bar-fill fill-brand" style="width:${solarAttain.toFixed(0)}%;"></div></div>
          <div class="kpi-meta">Solar ${m.solarRatioPct.toFixed(1)}% · ${fmtDelta(eDelta, true)} MoM</div>
        </div>
        <div class="kpi-cell">
          <div class="kpi-label">NƯỚC &amp; XỬ LÝ THẢI</div>
          <div class="kpi-val">${m.waterM3.toLocaleString('vi-VN')}<small> m³</small></div>
          <div class="kpi-meta" style="margin-top:10px;">${showMoney ? escapeHtml(formatCompactMillions(m.totalWaterCost)) : 'Cấp nước &amp; XLNT'} · ${fmtDelta(wDelta, true)} MoM</div>
        </div>
        ${
          showMoney
            ? `<div class="kpi-cell">
          <div class="kpi-label">TỔNG OPEX THÁNG</div>
          <div class="kpi-val tone-brand">${escapeHtml(formatCompactMillions(m.totalOpexVND))}</div>
          <div class="kpi-meta" style="margin-top:10px;">~$${Math.round(m.totalOpexUSD).toLocaleString('en-US')} · ${fmtDelta(oDelta, true)} MoM</div>
        </div>`
            : ''
        }
      </div>

      <table class="compact-table" style="margin-top:14px;">
        <thead>
          <tr>
            <th style="width:34%;">Chỉ Tiêu Quản Trị Trọng Yếu</th>
            <th class="num" style="width:18%;">${escapeHtml(formatMonthLabelVN(selectedMonth))}</th>
            <th class="num" style="width:18%;">${escapeHtml(formatMonthLabelVN(prevMonth))}</th>
            <th class="num" style="width:13%;">Biến Động</th>
            <th style="width:17%;">Mục Tiêu / Đánh Giá</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>Độ sẵn sàng hệ thống thiết bị</strong></td>
            <td class="num"><strong>${plantSnapshot.availabilityPct.toFixed(1)}%</strong></td>
            <td class="num muted">Chuẩn ≥ ${reportConfig.targets.availabilityPct}%</td>
            <td class="num muted">—</td>
            <td><strong class="${plantSnapshot.availabilityPct >= reportConfig.targets.availabilityPct ? 'tone-good' : 'tone-warn'}">${plantSnapshot.availabilityPct >= reportConfig.targets.availabilityPct ? 'Đạt mục tiêu' : 'Cần cải thiện'}</strong></td>
          </tr>
          <tr>
            <td><strong>Bảo trì định kỳ (PM) &amp; Sự cố dừng máy</strong></td>
            <td class="num"><strong>${m.plannedCount} PM / ${m.downtimeHours.toFixed(1)}h</strong></td>
            <td class="num">${p.plannedCount} PM / ${p.downtimeHours.toFixed(1)}h</td>
            <td class="num">${fmtDelta(computeDeltaPct(m.downtimeHours, p.downtimeHours), true)}</td>
            <td><strong class="${pmCompletionPct >= reportConfig.targets.pmCompletionPct ? 'tone-good' : 'tone-warn'}">PM ${pmCompletionPct.toFixed(1)}%</strong></td>
          </tr>
          <tr>
            <td><strong>Tổng điện năng (EVN + Solar)</strong></td>
            <td class="num"><strong>${Math.round(m.totalEnergyKwh).toLocaleString('vi-VN')} kWh</strong></td>
            <td class="num">${Math.round(p.totalEnergyKwh).toLocaleString('vi-VN')} kWh</td>
            <td class="num">${fmtDelta(eDelta, true)}</td>
            <td>Solar ${m.solarRatioPct.toFixed(1)}% (MT ≥${reportConfig.targets.solarRatioPct}%)</td>
          </tr>
          <tr>
            <td><strong>Sản lượng nước tiêu thụ &amp; xử lý thải</strong></td>
            <td class="num"><strong>${m.waterM3.toLocaleString('vi-VN')} m³</strong></td>
            <td class="num">${p.waterM3.toLocaleString('vi-VN')} m³</td>
            <td class="num">${fmtDelta(wDelta, true)}</td>
            <td>${showMoney ? escapeHtml(formatVND(m.totalWaterCost)) : 'Cấp nước &amp; XLNT'}</td>
          </tr>
          ${
            showMoney
              ? `<tr>
            <td><strong>Chi phí bảo trì, sửa chữa &amp; vật tư</strong></td>
            <td class="num"><strong>${escapeHtml(formatVND(m.maintenanceCostVND))}</strong></td>
            <td class="num">${escapeHtml(formatVND(p.maintenanceCostVND))}</td>
            <td class="num">${fmtDelta(maintDelta, true)}</td>
            <td>${m.monthCosts.length} chứng từ</td>
          </tr>
          <tr class="total-row">
            <td><strong>Tổng Chi Phí Vận Hành (OPEX)</strong></td>
            <td class="num"><strong>${escapeHtml(formatVND(m.totalOpexVND))}</strong></td>
            <td class="num">${escapeHtml(formatVND(p.totalOpexVND))}</td>
            <td class="num">${fmtDelta(oDelta, true)}</td>
            <td>Tiết kiệm Solar: ${escapeHtml(formatCompactMillions(m.solarDiscountAmount))}</td>
          </tr>`
              : ''
          }
        </tbody>
      </table>
    </section>`
      : '';

    const infraHtml = s.showInfrastructureHealth
      ? `<section class="section avoid-break">
      ${nextSecHeading('Ma Trận Tình Trạng 6 Hệ Thống Cơ Sở Hạ Tầng Trọng Yếu', 'Đánh giá kỹ thuật định kỳ')}
      <table>
        <thead>
          <tr>
            <th style="width:28%;">Hệ Thống Hạ Tầng Nhà Máy</th>
            <th style="width:14%;">Đánh Giá</th>
            <th style="width:29%;">Tình Trạng Vận Hành / Độ Sẵn Sàng</th>
            <th style="width:29%;">Hành Động &amp; Khuyến Nghị</th>
          </tr>
        </thead>
        <tbody>
          ${infrastructureSystems
            .map((sys) => {
              const cls =
                sys.status === 'Cảnh báo'
                  ? 'tone-bad'
                  : sys.status === 'Cần theo dõi'
                  ? 'tone-warn'
                  : 'tone-good';
              return `<tr>
                <td><strong>${escapeHtml(sys.systemName)}</strong></td>
                <td class="${cls}" style="font-weight:700;">● ${escapeHtml(sys.status)}</td>
                <td>${escapeHtml(sys.availabilityNote)}</td>
                <td>${escapeHtml(sys.actionNote)}</td>
              </tr>`;
            })
            .join('')}
        </tbody>
      </table>
    </section>`
      : '';

    const chartsHtml = s.showCharts
      ? `<section class="section avoid-break">
      ${nextSecHeading('Biểu Đồ Xu Hướng Năng Lượng 6 Tháng Gần Nhất', `${escapeHtml(sixMonthEnergyTrend[0]?.label || '')} — ${escapeHtml(sixMonthEnergyTrend[sixMonthEnergyTrend.length - 1]?.label || '')}`)}
      <div class="chart-box">
        ${buildSvgEnergyChart()}
      </div>
    </section>`
      : '';

    const energyTableHtml = s.showEnergyWaterTable
      ? `<section class="section avoid-break">
      ${nextSecHeading('Cơ Cấu Năng Lượng Điện 3 Khu Vực &amp; Nước', `${m.powerCycles} chu kỳ 10 ngày · ${m.totalHours.toLocaleString('vi-VN')} giờ vận hành`)}
      <table>
        <thead>
          <tr>
            <th>Khu Vực / Hạng Mục</th>
            <th class="num">Sản Lượng</th>
            <th class="num">Tỷ Trọng</th>
            <th class="num">So Tháng Trước</th>
            ${showMoney ? '<th class="num">Chi Phí Phân Bổ (VNĐ)</th>' : ''}
          </tr>
        </thead>
        <tbody>
          ${zoneRows
            .map((row) => {
              const d = computeDeltaPct(row.kwh, row.prevKwh);
              return `<tr>
                <td><strong>${escapeHtml(row.name)}</strong><div class="sub-line">${escapeHtml(row.subDesc)}</div></td>
                <td class="num"><strong>${Math.round(row.kwh).toLocaleString('vi-VN')} kWh</strong></td>
                <td class="num">${row.sharePct.toFixed(1)}%</td>
                <td class="num">${fmtDelta(d, true)}</td>
                ${showMoney ? `<td class="num"><strong>${escapeHtml(formatVND(row.cost))}</strong></td>` : ''}
              </tr>`;
            })
            .join('')}
          <tr class="total-row">
            <td><strong>Tổng Điện Nhà Máy</strong> <span class="muted">(EVN: ${Math.round(m.totalEvnKwh).toLocaleString('vi-VN')} · Solar: ${Math.round(m.totalSolarKwh).toLocaleString('vi-VN')} kWh)</span></td>
            <td class="num"><strong>${Math.round(m.totalEnergyKwh).toLocaleString('vi-VN')} kWh</strong></td>
            <td class="num"><strong>100.0%</strong></td>
            <td class="num">${fmtDelta(eDelta, true)}</td>
            ${showMoney ? `<td class="num"><strong>${escapeHtml(formatVND(m.totalElectricityCost))}</strong></td>` : ''}
          </tr>
          <tr>
            <td><strong>Nước Sạch &amp; Xử Lý Nước Thải</strong>${showMoney ? `<div class="sub-line">Nước cấp: ${escapeHtml(formatVND(m.waterVND))} · XLNT: ${escapeHtml(formatVND(m.sewageVND))}</div>` : ''}</td>
            <td class="num"><strong>${m.waterM3.toLocaleString('vi-VN')} m³</strong></td>
            <td class="num muted">—</td>
            <td class="num">${fmtDelta(wDelta, true)}</td>
            ${showMoney ? `<td class="num"><strong>${escapeHtml(formatVND(m.totalWaterCost))}</strong></td>` : ''}
          </tr>
        </tbody>
      </table>
    </section>`
      : '';

    const topTicketsForExport = (m.monthTickets.length > 0 ? m.monthTickets : m.openTicketsAll).slice(0, 6);
    const maintSafetyHtml =
      s.showMaintenanceTickets || s.showSafetyCompliance
        ? `<section class="section avoid-break">
      ${nextSecHeading('Hiệu Suất Bảo Trì, Sự Cố (Tickets) &amp; Tuân Thủ An Toàn HSE', `${m.monthTickets.length} ticket tháng · ${plantSnapshot.inspectionAlertItems.length} cảnh báo kiểm định`)}
      <table>
        <thead>
          <tr>
            <th style="width:32%;">Hạng Mục Quản Lý</th>
            <th class="num" style="width:24%;">Kết Quả Kỳ Báo Cáo</th>
            <th style="width:44%;">Ghi Chú Trọng Tâm</th>
          </tr>
        </thead>
        <tbody>
          ${
            s.showMaintenanceTickets
              ? `<tr><td><strong>Bảo trì định kỳ (PM) &amp; Sửa chữa đột xuất</strong></td><td class="num">${m.plannedCount} PM · ${m.repairCount} Sửa chữa</td><td>Dừng máy: ${m.downtimeHours.toFixed(1)}h · Kế hoạch quá hạn hiện tại: ${plantSnapshot.overduePlans.length} hạng mục</td></tr>
                 <tr><td><strong>Quản lý sự cố (Tickets)</strong></td><td class="num">${m.monthTicketsCompleted}/${m.monthTickets.length} hoàn thành</td><td>Tồn đọng đang mở toàn nhà máy: ${m.openTicketsAll.length} ticket</td></tr>`
              : ''
          }
          ${
            s.showSafetyCompliance
              ? `<tr><td><strong>An toàn lao động &amp; Môi trường (HSE)</strong></td><td class="num">${hseSummary.accidentCount} TNLĐ · ${hseSummary.nearMissCount} Near-miss</td><td>PCCC &amp; Môi trường: <strong>${hseSummary.envComplianceOk ? 'Đạt chuẩn' : 'Cần khắc phục'}</strong>${hseSummary.fireSafetyNote ? ` — ${escapeHtml(hseSummary.fireSafetyNote)}` : ''}</td></tr>
                 <tr><td><strong>Kiểm tra đầu ngày &amp; Hồ sơ kiểm định</strong></td><td class="num">${m.morningCompleted}/${m.monthMorningChecks.length} lượt KTĐN</td><td>Bất thường phát hiện: ${m.morningIssues} · Hồ sơ kiểm định cần xử lý: ${plantSnapshot.inspectionAlertItems.length}</td></tr>`
              : ''
          }
        </tbody>
      </table>
      ${
        s.showMaintenanceTickets && topTicketsForExport.length > 0
          ? `<div class="sub-table-title">Danh Sách Tickets Trọng Điểm</div>
          <table class="compact-table">
            <thead>
              <tr>
                <th style="width:20%;">Mã Ticket</th>
                <th style="width:42%;">Nội Dung Sự Cố / Công Việc</th>
                <th style="width:18%;">Phụ Trách</th>
                <th style="width:10%;">Ưu Tiên</th>
                <th style="width:10%;">Trạng Thái</th>
              </tr>
            </thead>
            <tbody>
              ${topTicketsForExport
                .map(
                  (t) => `<tr>
                <td class="mono">${escapeHtml(t.maTicket)}</td>
                <td>${escapeHtml(t.tieuDe)}</td>
                <td>${escapeHtml(t.nguoiPhuTrach)}</td>
                <td>${escapeHtml(t.mucDoUuTien)}</td>
                <td class="${t.trangThai === 'Hoàn thành' ? 'tone-good' : 'tone-warn'}" style="font-weight:700;">${escapeHtml(t.trangThai)}</td>
              </tr>`
                )
                .join('')}
            </tbody>
          </table>`
          : ''
      }
    </section>`
        : '';

    const projInvHtml =
      s.showProjects || s.showInventoryPurchases
        ? `<section class="section avoid-break">
      ${nextSecHeading('Tiến Độ Dự Án Hạ Tầng, Kho Phụ Tùng &amp; Đề Xuất Mua Sắm', `${plantSnapshot.activeProjects.length} dự án đang chạy · ${plantSnapshot.pendingPurchases.length} phiếu chờ duyệt`)}
      <table>
        <thead>
          <tr>
            <th style="width:28%;">Phân Hệ</th>
            <th class="num" style="width:26%;">Quy Mô / Tình Trạng</th>
            <th style="width:46%;">Chi Tiết Trọng Tâm</th>
          </tr>
        </thead>
        <tbody>
          ${
            s.showProjects
              ? `<tr><td><strong>Dự án hạ tầng &amp; cải tạo</strong></td><td class="num">${plantSnapshot.activeProjects.length} đang chạy · ${plantSnapshot.completedProjects.length} hoàn thành</td><td>${
                  showMoney
                    ? `Ngân sách: ${escapeHtml(formatVND(plantSnapshot.totalProjectBudget))} · Thực chi: ${escapeHtml(formatVND(plantSnapshot.totalProjectActual))}`
                    : `Tổng số danh mục theo dõi: ${projects.length} dự án`
                }</td></tr>`
              : ''
          }
          ${
            s.showInventoryPurchases
              ? `<tr><td><strong>Kho phụ tùng &amp; Đề xuất mua sắm</strong></td><td class="num">${plantSnapshot.lowStockParts.length} mã dưới tồn · ${plantSnapshot.pendingPurchases.length} chờ duyệt</td><td>${
                  showMoney
                    ? `Giá trị kho: ${escapeHtml(formatVND(plantSnapshot.totalInventoryValue))} · Dự toán trình duyệt: ${escapeHtml(formatVND(plantSnapshot.pendingPurchasesValue))}`
                    : `Đang theo dõi tồn kho an toàn &amp; tiến độ cung ứng phụ tùng`
                }</td></tr>`
              : ''
          }
        </tbody>
      </table>
    </section>`
        : '';

    const commentaryHtml = s.showExecutiveCommentary
      ? `<section class="section avoid-break">
      ${nextSecHeading(`Nhận Xét Điều Hành &amp; Kiến Nghị Trình ${escapeHtml(reportConfig.recipientTitle || 'Ban Giám Đốc')}`)}
      <div class="memo-grid">
        <div class="memo-col">
          <div class="memo-title">A. Thành Tựu &amp; Điểm Nổi Bật</div>
          <div class="memo-body">${nl2br(highlights)}</div>
        </div>
        <div class="memo-col">
          <div class="memo-title">B. Sự Cố, Rủi Ro &amp; Tồn Đọng</div>
          <div class="memo-body">${nl2br(risksAndIssues)}</div>
        </div>
        <div class="memo-col">
          <div class="memo-title">C. Kế Hoạch &amp; Đề Xuất Tháng Tới</div>
          <div class="memo-body">${nl2br(nextMonthPlan)}</div>
        </div>
      </div>
      ${
        customNotesContent.trim()
          ? `<div class="memo-extra"><div class="memo-title">D. ${escapeHtml(customNotesTitle.trim() || 'Phụ Lục / Nội Dung Bổ Sung')}</div><div class="memo-body">${nl2br(customNotesContent)}</div></div>`
          : ''
      }
      ${
        directorFeedback.trim()
          ? `<div class="memo-extra"><div class="memo-title">E. Ý Kiến Chỉ Đạo Của ${escapeHtml(reportConfig.recipientTitle || 'Ban Giám Đốc')}</div><div class="memo-body">${nl2br(directorFeedback)}</div></div>`
          : ''
      }
    </section>`
      : '';

    const signatureHtml = s.showSignatureBlock
      ? `<section class="section avoid-break sign-section">
      <div class="sign-date">Ngày …… tháng …… năm ${escapeHtml(selectedMonth.slice(0, 4) || String(new Date().getFullYear()))}</div>
      <div class="sign-grid">
        <div class="sign-col">
          <div class="sign-role">NGƯỜI LẬP BÁO CÁO</div>
          <div class="sign-hint">(Ký và ghi rõ họ tên)</div>
          <div class="sign-name">${escapeHtml(preparedBy || currentUser.tenNhanVien)}</div>
        </div>
        <div class="sign-col">
          <div class="sign-role">KIỂM DUYỆT KỸ THUẬT</div>
          <div class="sign-hint">(${escapeHtml(reportConfig.reviewerTitle || 'Trưởng Bộ Phận Quản Lý Hạ Tầng')})</div>
          <div class="sign-name">${escapeHtml(reviewerName || reportConfig.reviewerTitle || 'Trưởng Bộ Phận Quản Lý Hạ Tầng')}</div>
        </div>
        <div class="sign-col">
          <div class="sign-role">${escapeHtml((reportConfig.approverTitle || 'BAN GIÁM ĐỐC PHÊ DUYỆT').toUpperCase())}</div>
          <div class="sign-hint">(Ký duyệt và đóng dấu)</div>
          <div class="sign-name">${escapeHtml(reportConfig.recipientTitle || 'Ban Giám Đốc')}</div>
        </div>
      </div>
    </section>`
      : '';

    const htmlDoc = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(reportTitle)}</title>
  <style>
    @page { size: A4 portrait; margin: 13mm 14mm 15mm 14mm; }
    * { box-sizing: border-box; }
    body { font-family: 'Plus Jakarta Sans', 'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; background:#eef2f7; color:#0f172a; margin:0; padding:24px; line-height:1.5; font-size:12px; -webkit-font-smoothing:antialiased; }
    .sheet { max-width:920px; margin:0 auto; background:#ffffff; border:1px solid #cbd5e1; box-shadow:0 12px 32px rgba(15,23,42,0.08); }
    .top-bar { height:6px; background:linear-gradient(90deg, #0f2942 0%, #0369a1 65%, #0891b2 100%); }
    .content { padding:28px 34px 24px 34px; }
    .masthead { display:flex; justify-content:space-between; align-items:flex-start; gap:20px; padding-bottom:16px; border-bottom:2px solid #0f2942; }
    .org-kicker { font-size:10.5px; font-weight:800; letter-spacing:0.1em; text-transform:uppercase; color:#0369a1; }
    .org-dept { font-size:11.5px; font-weight:600; color:#475569; margin-top:2px; }
    h1 { margin:8px 0 0 0; font-size:20px; font-weight:800; letter-spacing:-0.02em; color:#0f172a; line-height:1.28; }
    .doc-box { text-align:right; font-size:11px; color:#475569; white-space:nowrap; }
    .doc-code { font-family:ui-monospace,monospace; font-size:12px; font-weight:800; color:#0f2942; }
    .meta-grid { display:grid; grid-template-columns:repeat(4, 1fr); border-bottom:1px solid #cbd5e1; background:#f8fafc; }
    .meta-cell { padding:9px 12px; border-right:1px solid #e2e8f0; }
    .meta-cell:last-child { border-right:none; }
    .meta-label { font-size:9.5px; font-weight:700; text-transform:uppercase; letter-spacing:0.06em; color:#64748b; }
    .meta-val { font-size:11.5px; font-weight:700; color:#0f172a; margin-top:2px; }
    .hse-strip { display:flex; justify-content:space-between; flex-wrap:wrap; gap:10px; padding:8px 0; border-bottom:1px solid #e2e8f0; font-size:11px; color:#334155; }
    .section { margin-top:22px; }
    .avoid-break { break-inside:avoid; page-break-inside:avoid; }
    .sec-head { margin-bottom:10px; border-bottom:1px solid #cbd5e1; padding-bottom:6px; }
    .sec-kicker { font-size:9.5px; font-weight:800; letter-spacing:0.12em; text-transform:uppercase; color:#0369a1; }
    .sec-title-row { display:flex; justify-content:space-between; align-items:baseline; gap:12px; margin-top:2px; }
    h2 { margin:0; font-size:13.5px; font-weight:800; color:#0f2942; letter-spacing:-0.01em; }
    .sec-sub { font-size:10.5px; color:#64748b; font-family:ui-monospace,monospace; }
    .kpi-strip { display:grid; border:1px solid #cbd5e1; }
    .kpi-cell { padding:12px 14px; border-right:1px solid #e2e8f0; }
    .kpi-cell:last-child { border-right:none; }
    .kpi-label { font-size:9.5px; font-weight:700; letter-spacing:0.06em; color:#64748b; }
    .kpi-val { font-size:19px; font-weight:800; font-family:ui-monospace,monospace; color:#0f172a; margin-top:4px; }
    .kpi-val small { font-size:11px; font-weight:600; color:#64748b; }
    .kpi-meta { font-size:10.5px; color:#475569; margin-top:6px; font-family:ui-monospace,monospace; }
    .bar-track { height:4px; background:#e2e8f0; margin-top:7px; overflow:hidden; }
    .bar-fill { height:100%; }
    .fill-good { background:#059669; }
    .fill-warn { background:#d97706; }
    .fill-brand { background:#0284c7; }
    table { width:100%; border-collapse:collapse; font-size:11.5px; }
    th, td { border-bottom:1px solid #e2e8f0; padding:7px 9px; text-align:left; vertical-align:top; }
    thead th { background:#f1f5f9; border-top:1px solid #cbd5e1; border-bottom:1.5px solid #94a3b8; font-size:10.5px; font-weight:800; color:#0f2942; text-transform:uppercase; letter-spacing:0.03em; }
    tbody tr:nth-child(even) { background:#fafcff; }
    tr.total-row td { background:#f1f5f9 !important; border-top:1.5px solid #0f2942; border-bottom:1.5px solid #0f2942; }
    .compact-table th, .compact-table td { padding:5.5px 8px; font-size:11px; }
    .sub-table-title { font-size:11px; font-weight:800; color:#0f2942; margin:12px 0 6px 0; text-transform:uppercase; letter-spacing:0.04em; }
    .sub-line { font-size:10px; color:#64748b; margin-top:2px; }
    .num { text-align:right; font-family:ui-monospace,monospace; font-variant-numeric:tabular-nums; }
    .mono { font-family:ui-monospace,monospace; font-weight:700; color:#0369a1; }
    .muted { color:#64748b; }
    .tone-good { color:#047857; }
    .tone-warn { color:#b45309; }
    .tone-bad { color:#be123c; }
    .tone-brand { color:#0369a1; }
    .chart-box { border:1px solid #e2e8f0; padding:12px 14px; background:#ffffff; }
    .legend-row { display:flex; justify-content:center; gap:18px; margin-top:6px; font-size:10.5px; color:#475569; font-weight:600; }
    .legend-row i { display:inline-block; width:10px; height:10px; margin-right:5px; vertical-align:middle; }
    .memo-grid { display:grid; grid-template-columns:repeat(3, 1fr); gap:14px; }
    .memo-col, .memo-extra { border-top:2px solid #0f2942; padding-top:8px; }
    .memo-extra { margin-top:12px; border-top:1px solid #cbd5e1; }
    .memo-title { font-size:11px; font-weight:800; color:#0f2942; margin-bottom:6px; text-transform:uppercase; letter-spacing:0.03em; }
    .memo-body p { margin:0 0 5px 0; font-size:11.5px; color:#1e293b; line-height:1.55; }
    .sign-section { margin-top:28px; padding-top:14px; border-top:1.5px solid #cbd5e1; }
    .sign-date { text-align:right; font-style:italic; font-size:11px; color:#475569; margin-bottom:12px; }
    .sign-grid { display:grid; grid-template-columns:repeat(3, 1fr); gap:24px; text-align:center; }
    .sign-role { font-size:11px; font-weight:800; color:#0f2942; letter-spacing:0.04em; }
    .sign-hint { font-size:10px; color:#64748b; font-style:italic; margin-top:2px; }
    .sign-name { margin-top:54px; padding-top:6px; border-top:1px dotted #94a3b8; font-size:11.5px; font-weight:700; color:#0f172a; }
    .doc-footer { margin-top:22px; padding-top:10px; border-top:1px solid #e2e8f0; display:flex; justify-content:space-between; font-size:10px; color:#64748b; }
    @media print {
      body { background:#ffffff; padding:0; }
      .sheet { border:none; box-shadow:none; max-width:100%; }
      .content { padding:10px 0 0 0; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="top-bar"></div>
    <div class="content">
      <div class="masthead">
        <div>
          <div class="org-kicker">${escapeHtml(reportConfig.companyName || UI_TEXTS.brand.appName)}</div>
          <div class="org-dept">${escapeHtml(reportConfig.departmentName)}</div>
          <h1>${escapeHtml(reportTitle)}</h1>
        </div>
        <div class="doc-box">
          <div class="doc-code">${escapeHtml(docCode)}</div>
          <div>Trạng thái: <strong>${escapeHtml(reportStatus)}</strong></div>
          <div>Mẫu: ${escapeHtml(activePresetMeta.shortLabel)}</div>
          <div>Phát hành: ${escapeHtml(issuedDateVN)}</div>
        </div>
      </div>

      <div class="meta-grid">
        <div class="meta-cell">
          <div class="meta-label">Kính gửi</div>
          <div class="meta-val">${escapeHtml(reportConfig.recipientTitle || 'Ban Giám Đốc')}</div>
        </div>
        <div class="meta-cell">
          <div class="meta-label">Kỳ báo cáo &amp; Đối chiếu</div>
          <div class="meta-val">${escapeHtml(formatMonthLabelVN(selectedMonth))} <span class="muted" style="font-weight:500;">vs ${escapeHtml(formatShortMonth(prevMonth))}</span></div>
        </div>
        <div class="meta-cell">
          <div class="meta-label">Người lập báo cáo</div>
          <div class="meta-val">${escapeHtml(preparedBy || currentUser.tenNhanVien)}</div>
        </div>
        <div class="meta-cell">
          <div class="meta-label">Kiểm duyệt kỹ thuật</div>
          <div class="meta-val">${escapeHtml(reviewerName || reportConfig.reviewerTitle)}</div>
        </div>
      </div>

      <div class="hse-strip">
        <div><strong>An toàn HSE:</strong> <span class="${hseSummary.accidentCount === 0 ? 'tone-good' : 'tone-bad'}"><strong>${hseSummary.accidentCount} TNLĐ</strong></span> · ${hseSummary.nearMissCount} Near-miss · PCCC &amp; Môi trường: <strong class="${hseSummary.envComplianceOk ? 'tone-good' : 'tone-warn'}">${hseSummary.envComplianceOk ? 'Đạt chuẩn' : 'Cần khắc phục'}</strong></div>
        <div style="font-family:ui-monospace,monospace;">Định mức KPI: Sẵn sàng ≥${reportConfig.targets.availabilityPct}% · PM ≥${reportConfig.targets.pmCompletionPct}% · Solar ≥${reportConfig.targets.solarRatioPct}%</div>
      </div>

      ${kpiHtml}
      ${infraHtml}
      ${chartsHtml}
      ${energyTableHtml}
      ${maintSafetyHtml}
      ${projInvHtml}
      ${commentaryHtml}
      ${signatureHtml}

      <div class="doc-footer">
        <span>${escapeHtml(docCode)} · ${escapeHtml(reportConfig.departmentName)}</span>
        <span>Tài liệu điều hành nội bộ trình ${escapeHtml(reportConfig.recipientTitle || 'Ban Giám Đốc')} · ${escapeHtml(issuedDateVN)}</span>
      </div>
    </div>
  </div>
</body>
</html>`;

    const blob = new Blob([htmlDoc], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${docCode.replace(/[^A-Za-z0-9_-]/g, '_')}.html`;
    a.click();
    URL.revokeObjectURL(url);
    showTransientNotice(`Đã tải xuống file báo cáo HTML kỳ ${formatMonthLabelVN(selectedMonth)}.`);
  };

  // Export Monthly Executive Summary CSV (respects includeFinancials & includes FM infrastructure matrix)
  const handleExportCsv = () => {
    if (!allowExportCsv) return;
    const m = currentMetrics;
    const showMoney = reportConfig.includeFinancials;
    const rows: string[][] = [
      ['Hạng Mục', 'Giá Trị Kỳ Báo Cáo', 'Kỳ Trước / Mục Tiêu', 'Đơn Vị / Ghi Chú'],
      ['Số hiệu biểu mẫu', reportConfig.documentCode || buildDocumentCode(selectedMonth), activePresetMeta.shortLabel, reportConfig.departmentName],
      ['Kỳ báo cáo', selectedMonth, prevMonth, reportStatus],
      ['An toàn lao động (TNLĐ / Near-miss)', `${hseSummary.accidentCount} / ${hseSummary.nearMissCount}`, '0 vụ', hseSummary.envComplianceOk ? 'Môi trường & PCCC Đạt chuẩn' : 'Cần khắc phục'],
      ['Độ sẵn sàng thiết bị', plantSnapshot.availabilityPct.toFixed(1), `Mục tiêu ≥ ${reportConfig.targets.availabilityPct}%`, `% (${plantSnapshot.activeEquipment}/${plantSnapshot.totalEquipment} TB)`],
      ['Tỷ lệ hoàn thành PM', pmCompletionPct.toFixed(1), `Mục tiêu ≥ ${reportConfig.targets.pmCompletionPct}%`, `% (${m.plannedCount} PM / ${plantSnapshot.overduePlans.length} quá hạn)`],
      ['Bảo trì định kỳ hoàn thành', String(m.plannedCount), String(previousMetrics.plannedCount), 'lượt'],
      ['Sửa chữa đột xuất', String(m.repairCount), String(previousMetrics.repairCount), 'lượt'],
      ['Tổng thời gian dừng máy', m.downtimeHours.toFixed(1), previousMetrics.downtimeHours.toFixed(1), 'giờ'],
      ['Tickets tạo trong tháng', String(m.monthTickets.length), String(previousMetrics.monthTickets.length), `Hoàn thành: ${m.monthTicketsCompleted}`],
      ['Tổng điện tiêu thụ (EVN + Solar)', String(Math.round(m.totalEnergyKwh)), String(Math.round(previousMetrics.totalEnergyKwh)), 'kWh'],
      ['Điện lưới EVN', String(Math.round(m.totalEvnKwh)), String(Math.round(previousMetrics.totalEvnKwh)), 'kWh'],
      ['Điện mặt trời Solar', String(Math.round(m.totalSolarKwh)), String(Math.round(previousMetrics.totalSolarKwh)), `kWh (${m.solarRatioPct.toFixed(1)}% / MT ≥ ${reportConfig.targets.solarRatioPct}%)`],
      ['Khu vực Production', String(Math.round(m.prodKwh)), String(Math.round(previousMetrics.prodKwh)), 'kWh'],
      ['Khu vực Utility', String(Math.round(m.utilKwh)), String(Math.round(previousMetrics.utilKwh)), 'kWh'],
      ['Khu vực Office', String(Math.round(m.officeKwh)), String(Math.round(previousMetrics.officeKwh)), 'kWh'],
      ['Nước tiêu thụ', String(m.waterM3), String(previousMetrics.waterM3), 'm3'],
    ];

    if (showMoney) {
      rows.push(
        ['Chi phí điện EVN', String(Math.round(m.evnCost)), String(Math.round(previousMetrics.evnCost)), 'VNĐ'],
        [`Chi phí điện Solar (giảm ${solarDiscountPct}%)`, String(Math.round(m.solarCost)), String(Math.round(previousMetrics.solarCost)), `Tiết kiệm: ${Math.round(m.solarDiscountAmount)} VNĐ`],
        ['Chi phí Nước & Xử lý thải', String(Math.round(m.totalWaterCost)), String(Math.round(previousMetrics.totalWaterCost)), 'VNĐ'],
        ['Chi phí Bảo trì & Vật tư', String(Math.round(m.maintenanceCostVND)), String(Math.round(previousMetrics.maintenanceCostVND)), 'VNĐ'],
        ['Tổng OPEX Vận hành', String(Math.round(m.totalOpexVND)), String(previousMetrics.totalOpexVND), `VNĐ (~$${Math.round(m.totalOpexUSD)})`]
      );
    }

    rows.push(
      ['Kế hoạch bảo trì quá hạn', String(plantSnapshot.overduePlans.length), '', 'hạng mục'],
      ['Hồ sơ kiểm định quá hạn/sắp hạn', String(plantSnapshot.inspectionAlertItems.length), '', 'hồ sơ'],
      ['Vật tư dưới tồn tối thiểu', String(plantSnapshot.lowStockParts.length), '', 'mã phụ tùng'],
      [
        'Yêu cầu mua sắm chờ duyệt',
        String(plantSnapshot.pendingPurchases.length),
        '',
        showMoney ? `${Math.round(plantSnapshot.pendingPurchasesValue)} VNĐ` : 'phiếu',
      ]
    );

    if (reportConfig.sections.showInfrastructureHealth && infrastructureSystems.length > 0) {
      rows.push(['--- HỆ THỐNG HẠ TẦNG NHÀ MÁY ---', 'Đánh Giá', 'Tình Trạng Vận Hành', 'Khuyến Nghị']);
      infrastructureSystems.forEach((sys) => {
        rows.push([sys.systemName, sys.status, sys.availabilityNote, sys.actionNote]);
      });
    }

    const csv = '\uFEFF' + rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(reportConfig.documentCode || `BaoCao_Thang_${selectedMonth}`).replace(/[^A-Za-z0-9_-]/g, '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Saved report history sorted descending by month
  const savedReportHistory = useMemo(() => {
    return Object.values(monthlyBoardReports.reportsByMonth || {}).sort((a, b) =>
      b.month.localeCompare(a.month)
    );
  }, [monthlyBoardReports.reportsByMonth]);

  const energyDelta = computeDeltaPct(currentMetrics.totalEnergyKwh, previousMetrics.totalEnergyKwh);
  const waterDelta = computeDeltaPct(currentMetrics.waterM3, previousMetrics.waterM3);
  const opexDelta = computeDeltaPct(currentMetrics.totalOpexVND, previousMetrics.totalOpexVND);

  const zoneRows = useMemo(() => {
    const m = currentMetrics;
    const p = previousMetrics;
    const denom = m.totalZoneKwh || 1;
    const hrs = m.totalHours || 1;
    return [
      {
        name: 'Production (Sản Xuất)',
        subDesc: 'Máy móc SX · ACMV xưởng · Chiếu sáng xưởng',
        kwh: m.prodKwh,
        prevKwh: p.prodKwh,
        sharePct: m.totalZoneKwh > 0 ? (m.prodKwh / denom) * 100 : 0,
        kwhPerHour: m.totalHours > 0 ? m.prodKwh / hrs : 0,
        cost: m.prodKwh * m.avgCostPerKwh,
        color: '#1e3a8a',
      },
      {
        name: 'Utility (Phụ Trợ)',
        subDesc: 'Chiller · Máy nén khí · Bơm · Cooling Tower · Mini Chiller',
        kwh: m.utilKwh,
        prevKwh: p.utilKwh,
        sharePct: m.totalZoneKwh > 0 ? (m.utilKwh / denom) * 100 : 0,
        kwhPerHour: m.totalHours > 0 ? m.utilKwh / hrs : 0,
        cost: m.utilKwh * m.avgCostPerKwh,
        color: '#0284c7',
      },
      {
        name: 'Office (Văn Phòng)',
        subDesc: 'ACMV văn phòng · Server IT · Chiếu sáng · Ổ cắm · Bếp/Canteen',
        kwh: m.officeKwh,
        prevKwh: p.officeKwh,
        sharePct: m.totalZoneKwh > 0 ? (m.officeKwh / denom) * 100 : 0,
        kwhPerHour: m.totalHours > 0 ? m.officeKwh / hrs : 0,
        cost: m.officeKwh * m.avgCostPerKwh,
        color: '#64748b',
      },
    ];
  }, [currentMetrics, previousMetrics]);

  return (
    <div className="space-y-6 board-report-root">
      {/* Screen Header & Action Toolbar (hidden on print) */}
      <div className="no-print flex flex-col xl:flex-row xl:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2 text-xs font-semibold text-cyan-600 dark:text-cyan-400">
            <FileBarChart2 className="w-4 h-4 shrink-0" />
            <span>{UI_TEXTS.tabs.monthlyReport.badge}</span>
            <span className="text-slate-400" aria-hidden="true">·</span>
            <span className="text-slate-500 dark:text-slate-400 font-normal">
              Tổng hợp số liệu vận hành thực tế gửi Ban Giám Đốc
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
            {UI_TEXTS.tabs.monthlyReport.title}
          </h2>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span>
              Kỳ đang xem: <strong className="text-slate-800 dark:text-slate-200 font-mono">{formatMonthLabelVN(selectedMonth)}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Trạng thái:{' '}
              <strong
                className={
                  reportStatus === 'Đã gửi BGĐ'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : reportStatus === 'Đã duyệt nội bộ'
                    ? 'text-cyan-600 dark:text-cyan-400'
                    : 'text-amber-600 dark:text-amber-400'
                }
              >
                {reportStatus}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Mẫu:{' '}
              <strong className="text-slate-800 dark:text-slate-200">{activePresetMeta.shortLabel}</strong>
              {!reportConfig.includeFinancials && ' · Ẩn chi phí'}
            </span>
            {savedForSelectedMonth?.sentAt && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono">
                  Gửi lần cuối: {new Date(savedForSelectedMonth.sentAt).toLocaleString('vi-VN')}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Period Switcher + Primary Actions */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Month selector stepper */}
          <div className="inline-flex items-center rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
            <button
              type="button"
              onClick={() => setSelectedMonth(getPreviousMonth(selectedMonth))}
              title="Tháng trước"
              className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              aria-label="Chọn tháng báo cáo"
              className="px-2.5 py-1.5 text-xs font-bold font-mono bg-transparent text-slate-900 dark:text-slate-100 border-0 focus:outline-none cursor-pointer"
            >
              {!availableMonths.includes(selectedMonth) && (
                <option value={selectedMonth}>{formatMonthLabelVN(selectedMonth)}</option>
              )}
              {availableMonths.map((ym) => (
                <option key={ym} value={ym}>
                  {formatMonthLabelVN(ym)}
                  {monthlyBoardReports.reportsByMonth?.[ym]?.status === 'Đã gửi BGĐ' ? ' (Đã gửi)' : ''}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setSelectedMonth(getNextMonth(selectedMonth))}
              title="Tháng sau"
              className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsCustomizerOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer ${
              isCustomizerOpen
                ? 'border-cyan-500 bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-cyan-500" />
            <span>Tùy Chỉnh Báo Cáo</span>
          </button>

          <button
            type="button"
            onClick={() => handleSaveReport()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 text-cyan-500" />
            <span>Lưu Báo Cáo</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-indigo-500" />
            <span>In / Xuất PDF</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadHtmlReport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileCode2 className="w-3.5 h-3.5 text-amber-500" />
            <span>Tải File HTML</span>
          </button>

          {allowExportCsv && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-emerald-500" />
              <span>Xuất CSV</span>
            </button>
          )}

          <button
            type="button"
            disabled={isSendingReport}
            onClick={() => void handleSendToBoard()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold shadow-sm transition whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{isSendingReport ? 'Đang soạn gửi...' : 'Gửi Báo Cáo BGĐ'}</span>
          </button>
        </div>
      </div>

      {/* Transient Confirmation Banner */}
      {saveToast && (
        <div className="no-print flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
          <Check className="w-4 h-4 shrink-0" />
          <span>{saveToast}</span>
        </div>
      )}

      {/* Collapsible Report Customizer Panel */}
      {isCustomizerOpen && (
        <MonthlyReportCustomizerPanel
          config={reportConfig}
          hseSummary={hseSummary}
          selectedMonth={selectedMonth}
          onChangeConfig={setReportConfig}
          onChangeHseSummary={setHseSummary}
          onSaveAsDefault={() => handleSaveReport(undefined, true)}
          onResetStandardFM={handleResetStandardFM}
          onClose={() => setIsCustomizerOpen(false)}
        />
      )}

      {/* =====================================================================
          UNIFIED EXECUTIVE BOARD REPORT DOSSIER SHEET (Screen & A4 Print)
         ===================================================================== */}
      <article className="board-report-sheet bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        {/* Corporate Top Accent Stripe */}
        <div
          className="h-1.5 w-full bg-gradient-to-r from-slate-900 via-sky-800 to-cyan-600 dark:from-sky-500 dark:via-cyan-400 dark:to-blue-600"
          aria-hidden="true"
        />

        {/* Formal Document Control Masthead */}
        <header className="px-6 sm:px-8 lg:px-10 pt-6 pb-5 border-b-2 border-slate-900 dark:border-slate-700 print-break-inside-avoid">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-bold tracking-[0.1em] uppercase text-sky-800 dark:text-sky-400">
                <span>{reportConfig.companyName || UI_TEXTS.brand.appName}</span>
                <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">|</span>
                <span className="text-slate-600 dark:text-slate-400 normal-case font-semibold tracking-normal">
                  {reportConfig.departmentName}
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-snug text-balance">
                {reportTitle ||
                  `Báo Cáo Quản Lý Cơ Sở Hạ Tầng, Bảo Trì & Năng Lượng Nhà Máy — ${formatMonthLabelVN(selectedMonth)}`}
              </h1>
            </div>

            <div className="md:text-right shrink-0 space-y-0.5 text-xs text-slate-600 dark:text-slate-400">
              <div className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {reportConfig.documentCode || buildDocumentCode(selectedMonth)}
              </div>
              <div>
                Trạng thái:{' '}
                <strong
                  className={
                    reportStatus === 'Đã gửi BGĐ'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : reportStatus === 'Đã duyệt nội bộ'
                      ? 'text-sky-700 dark:text-sky-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }
                >
                  {reportStatus}
                </strong>
              </div>
              <div className="font-mono text-[11px] tabular-nums">
                Phát hành: {new Date().toLocaleDateString('vi-VN')}
              </div>
            </div>
          </div>
        </header>

        {/* 4-Column Document Control Metadata Strip */}
        <dl className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 bg-slate-50/80 dark:bg-slate-950/50 border-b border-slate-200 dark:border-slate-800 text-xs print-break-inside-avoid">
          <div className="px-6 sm:px-7 py-3">
            <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Kính gửi
            </dt>
            <dd className="font-bold text-slate-900 dark:text-slate-100 mt-0.5">
              {reportConfig.recipientTitle || 'Ban Giám Đốc'}
            </dd>
          </div>
          <div className="px-6 sm:px-7 py-3">
            <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Kỳ báo cáo &amp; Đối chiếu
            </dt>
            <dd className="font-mono font-bold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">
              {formatMonthLabelVN(selectedMonth)}{' '}
              <span className="font-normal text-slate-500 dark:text-slate-400">
                vs {formatShortMonth(prevMonth)}
              </span>
            </dd>
          </div>
          <div className="px-6 sm:px-7 py-3">
            <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Người lập báo cáo
            </dt>
            <dd className="font-bold text-slate-900 dark:text-slate-100 mt-0.5 truncate">
              {preparedBy || currentUser.tenNhanVien}
            </dd>
          </div>
          <div className="px-6 sm:px-7 py-3">
            <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Kiểm duyệt kỹ thuật
            </dt>
            <dd className="font-bold text-slate-900 dark:text-slate-100 mt-0.5 truncate">
              {reviewerName || reportConfig.reviewerTitle}
            </dd>
          </div>
        </dl>

        {/* Unboxed Executive HSE & KPI Target Compliance Ribbon */}
        <div className="px-6 sm:px-8 lg:px-10 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-x-5 gap-y-1.5 text-xs print-break-inside-avoid">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-700 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <ShieldCheck
                className={`w-3.5 h-3.5 shrink-0 ${
                  hseSummary.accidentCount === 0 && hseSummary.envComplianceOk
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              />
              <span>An toàn HSE:</span>
              <strong
                className={`font-mono tabular-nums ${
                  hseSummary.accidentCount === 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-rose-700 dark:text-rose-400'
                }`}
              >
                {hseSummary.accidentCount} TNLĐ
              </strong>
            </span>
            <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">Near-miss: {hseSummary.nearMissCount}</span>
            <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
            <span>
              Môi trường &amp; PCCC:{' '}
              <strong
                className={
                  hseSummary.envComplianceOk
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }
              >
                {hseSummary.envComplianceOk ? 'Đạt chuẩn' : 'Cần khắc phục'}
              </strong>
            </span>
          </div>
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            Định mức KPI: Sẵn sàng ≥{reportConfig.targets.availabilityPct}% · PM ≥{reportConfig.targets.pmCompletionPct}% · Solar ≥{reportConfig.targets.solarRatioPct}%
          </div>
        </div>

        {/* Sequential Editorial Document Sections */}
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {/* ===============================================================
              SECTION I: EXECUTIVE KPI SCORECARD & MoM COMPARISON TABLE
             =============================================================== */}
          {reportConfig.sections.showKpiSummary && (
            <section className="px-6 sm:px-8 lg:px-10 py-6 space-y-5 print-break-inside-avoid">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-sky-700 dark:text-sky-400">
                    Phần {toRomanNumeral(sectionNumbers.kpiScorecard)}
                  </div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                    Bảng Điểm Điều Hành &amp; Tổng Hợp KPI Trọng Yếu
                  </h2>
                </div>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {formatMonthLabelVN(selectedMonth)} vs {formatMonthLabelVN(prevMonth)}
                </span>
              </div>

              {/* Single-Elevation Hairline-Divided KPI Band */}
              <div
                className={`grid grid-cols-1 sm:grid-cols-2 ${
                  reportConfig.includeFinancials ? 'lg:grid-cols-5' : 'lg:grid-cols-4'
                } divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden`}
              >
                {/* KPI 1: Availability */}
                <div className="p-4 space-y-2 bg-white dark:bg-slate-900/40">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <span>Độ Sẵn Sàng TB</span>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {plantSnapshot.availabilityPct.toFixed(1)}%
                    </span>
                    <span
                      className={`text-[11px] font-bold whitespace-nowrap ${
                        plantSnapshot.availabilityPct >= reportConfig.targets.availabilityPct
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {plantSnapshot.availabilityPct >= reportConfig.targets.availabilityPct
                        ? 'Đạt mục tiêu'
                        : `Dưới ${reportConfig.targets.availabilityPct}%`}
                    </span>
                  </div>
                  <div className="w-full h-1 bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full ${
                        plantSnapshot.availabilityPct >= reportConfig.targets.availabilityPct
                          ? 'bg-emerald-600 dark:bg-emerald-400'
                          : 'bg-amber-500'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(0, plantSnapshot.availabilityPct))}%` }}
                    />
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {plantSnapshot.activeEquipment}/{plantSnapshot.totalEquipment} ổn định · MT ≥{reportConfig.targets.availabilityPct}%
                  </div>
                </div>

                {/* KPI 2: PM Completion */}
                <div className="p-4 space-y-2 bg-white dark:bg-slate-900/40">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <span>Bảo Trì PM</span>
                    <Wrench className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {pmCompletionPct.toFixed(1)}%
                    </span>
                    <span
                      className={`text-[11px] font-bold font-mono tabular-nums whitespace-nowrap ${
                        pmCompletionPct >= reportConfig.targets.pmCompletionPct
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {currentMetrics.plannedCount} PM · {currentMetrics.repairCount} sửa
                    </span>
                  </div>
                  <div className="w-full h-1 bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full ${
                        pmCompletionPct >= reportConfig.targets.pmCompletionPct
                          ? 'bg-emerald-600 dark:bg-emerald-400'
                          : 'bg-amber-500'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(0, pmCompletionPct))}%` }}
                    />
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    Dừng máy: {currentMetrics.downtimeHours.toFixed(1)}h · Quá hạn: {plantSnapshot.overduePlans.length}
                  </div>
                </div>

                {/* KPI 3: Electricity & Solar */}
                <div className="p-4 space-y-2 bg-white dark:bg-slate-900/40">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <span>Điện Tiêu Thụ</span>
                    <Zap className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  </div>
                  <div className="flex items-baseline justify-between gap-1.5">
                    <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {Math.round(currentMetrics.totalEnergyKwh).toLocaleString('vi-VN')}
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 ml-1">kWh</span>
                    </span>
                  </div>
                  <div className="w-full h-1 bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-sky-600 dark:bg-sky-400"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(0, (currentMetrics.solarRatioPct / Math.max(1, reportConfig.targets.solarRatioPct)) * 100)
                        )}%`,
                      }}
                    />
                  </div>
                  <div className="text-[11px] font-mono tabular-nums flex items-center justify-between gap-1 text-slate-500 dark:text-slate-400">
                    <span
                      className={
                        currentMetrics.solarRatioPct >= reportConfig.targets.solarRatioPct
                          ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                          : ''
                      }
                    >
                      Solar {currentMetrics.solarRatioPct.toFixed(1)}%
                    </span>
                    {energyDelta !== null && (
                      <span className={energyDelta > 0 ? 'text-rose-600 dark:text-rose-400 font-bold' : 'text-emerald-700 dark:text-emerald-400 font-bold'}>
                        {energyDelta >= 0 ? '+' : ''}{energyDelta.toFixed(1)}% MoM
                      </span>
                    )}
                  </div>
                </div>

                {/* KPI 4: Water */}
                <div className="p-4 space-y-2 bg-white dark:bg-slate-900/40">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <span>Nước &amp; Xử Lý Thải</span>
                    <Droplets className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                  </div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {currentMetrics.waterM3.toLocaleString('vi-VN')}
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 ml-1">m³</span>
                  </div>
                  <div className="w-full h-1 bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div className="h-full bg-cyan-600 dark:bg-cyan-400" style={{ width: '100%' }} />
                  </div>
                  <div className="text-[11px] font-mono tabular-nums flex items-center justify-between gap-1 text-slate-500 dark:text-slate-400">
                    <span>
                      {reportConfig.includeFinancials
                        ? formatCompactMillions(currentMetrics.totalWaterCost)
                        : 'Cấp nước & XLNT'}
                    </span>
                    {waterDelta !== null && (
                      <span className={waterDelta > 0 ? 'text-rose-600 dark:text-rose-400 font-bold' : 'text-emerald-700 dark:text-emerald-400 font-bold'}>
                        {waterDelta >= 0 ? '+' : ''}{waterDelta.toFixed(1)}% MoM
                      </span>
                    )}
                  </div>
                </div>

                {/* KPI 5: Total OPEX */}
                {reportConfig.includeFinancials && (
                  <div className="p-4 space-y-2 bg-slate-50/70 dark:bg-slate-800/35">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <span>Tổng OPEX Tháng</span>
                      <DollarSign className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    </div>
                    <div className="text-2xl font-bold font-mono tabular-nums text-sky-800 dark:text-sky-400">
                      {formatCompactMillions(currentMetrics.totalOpexVND)}
                    </div>
                    <div className="w-full h-1 bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div className="h-full bg-slate-800 dark:bg-sky-400" style={{ width: '100%' }} />
                    </div>
                    <div className="text-[11px] font-mono tabular-nums flex items-center justify-between gap-1 text-slate-500 dark:text-slate-400">
                      <span>~${Math.round(currentMetrics.totalOpexUSD).toLocaleString('en-US')}</span>
                      {opexDelta !== null && (
                        <span className={opexDelta > 0 ? 'text-rose-600 dark:text-rose-400 font-bold' : 'text-emerald-700 dark:text-emerald-400 font-bold'}>
                          {opexDelta >= 0 ? '+' : ''}{opexDelta.toFixed(1)}% MoM
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Executive MoM Comparison Summary Table */}
              <SmartHorizontalScroll>
                <table className="w-full text-xs border-collapse min-w-[660px]">
                  <thead>
                    <tr className="border-y border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider">
                      <th className="py-2.5 px-3 text-left font-bold">Chỉ Tiêu Điều Hành Trọng Yếu</th>
                      <th className="py-2.5 px-3 text-right font-bold">{formatMonthLabelVN(selectedMonth)}</th>
                      <th className="py-2.5 px-3 text-right font-bold">{formatMonthLabelVN(prevMonth)}</th>
                      <th className="py-2.5 px-3 text-right font-bold">Biến Động</th>
                      <th className="py-2.5 px-3 text-left font-bold">Mục Tiêu / Đánh Giá</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                    <tr>
                      <td className="py-2 px-3 font-semibold text-slate-900 dark:text-slate-100">
                        Độ sẵn sàng hệ thống thiết bị
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                        {plantSnapshot.availabilityPct.toFixed(1)}%
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        Chuẩn ≥ {reportConfig.targets.availabilityPct}%
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-slate-400">—</td>
                      <td className="py-2 px-3">
                        <span
                          className={`font-semibold ${
                            plantSnapshot.availabilityPct >= reportConfig.targets.availabilityPct
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {plantSnapshot.availabilityPct >= reportConfig.targets.availabilityPct
                            ? 'Đạt mục tiêu'
                            : 'Cần cải thiện'}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {' · '}{plantSnapshot.activeEquipment}/{plantSnapshot.totalEquipment} TB
                        </span>
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-semibold text-slate-900 dark:text-slate-100">
                        Bảo trì định kỳ (PM) &amp; Giờ dừng máy
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                        {currentMetrics.plannedCount} PM / {currentMetrics.downtimeHours.toFixed(1)}h
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {previousMetrics.plannedCount} PM / {previousMetrics.downtimeHours.toFixed(1)}h
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                        {(() => {
                          const d = computeDeltaPct(currentMetrics.downtimeHours, previousMetrics.downtimeHours);
                          if (d === null) return <span className="text-slate-400">—</span>;
                          return (
                            <span className={d > 0 ? 'text-rose-600 dark:text-rose-400 font-semibold' : 'text-emerald-700 dark:text-emerald-400 font-semibold'}>
                              {d >= 0 ? '+' : ''}{d.toFixed(1)}%
                            </span>
                          );
                        })()}
                      </td>
                      <td className="py-2 px-3">
                        <span
                          className={`font-semibold font-mono tabular-nums ${
                            pmCompletionPct >= reportConfig.targets.pmCompletionPct
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          PM {pmCompletionPct.toFixed(1)}%
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {' · '}Sửa chữa: {currentMetrics.repairCount} lượt
                        </span>
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-semibold text-slate-900 dark:text-slate-100">
                        Tổng điện năng tiêu thụ (EVN + Solar)
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                        {Math.round(currentMetrics.totalEnergyKwh).toLocaleString('vi-VN')} kWh
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {Math.round(previousMetrics.totalEnergyKwh).toLocaleString('vi-VN')} kWh
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                        {energyDelta === null ? (
                          <span className="text-slate-400">—</span>
                        ) : (
                          <span className={energyDelta > 0 ? 'text-rose-600 dark:text-rose-400 font-semibold' : 'text-emerald-700 dark:text-emerald-400 font-semibold'}>
                            {energyDelta >= 0 ? '+' : ''}{energyDelta.toFixed(1)}%
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        Solar {currentMetrics.solarRatioPct.toFixed(1)}% (MT ≥{reportConfig.targets.solarRatioPct}%)
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-semibold text-slate-900 dark:text-slate-100">
                        Sản lượng nước sạch &amp; xử lý nước thải
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                        {currentMetrics.waterM3.toLocaleString('vi-VN')} m³
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {previousMetrics.waterM3.toLocaleString('vi-VN')} m³
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                        {waterDelta === null ? (
                          <span className="text-slate-400">—</span>
                        ) : (
                          <span className={waterDelta > 0 ? 'text-rose-600 dark:text-rose-400 font-semibold' : 'text-emerald-700 dark:text-emerald-400 font-semibold'}>
                            {waterDelta >= 0 ? '+' : ''}{waterDelta.toFixed(1)}%
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                        {reportConfig.includeFinancials
                          ? formatVND(currentMetrics.totalWaterCost)
                          : 'Cấp nước & XLNT'}
                      </td>
                    </tr>
                    {reportConfig.includeFinancials && (
                      <>
                        <tr>
                          <td className="py-2 px-3 font-semibold text-slate-900 dark:text-slate-100">
                            Chi phí bảo trì, sửa chữa &amp; vật tư
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                            {formatVND(currentMetrics.maintenanceCostVND)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                            {formatVND(previousMetrics.maintenanceCostVND)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">
                            {(() => {
                              const d = computeDeltaPct(currentMetrics.maintenanceCostVND, previousMetrics.maintenanceCostVND);
                              if (d === null) return <span className="text-slate-400">—</span>;
                              return (
                                <span className={d > 0 ? 'text-rose-600 dark:text-rose-400 font-semibold' : 'text-emerald-700 dark:text-emerald-400 font-semibold'}>
                                  {d >= 0 ? '+' : ''}{d.toFixed(1)}%
                                </span>
                              );
                            })()}
                          </td>
                          <td className="py-2 px-3 text-slate-600 dark:text-slate-300">
                            {currentMetrics.monthCosts.length} chứng từ phát sinh
                          </td>
                        </tr>
                        <tr className="bg-slate-50/90 dark:bg-slate-800/40 font-bold">
                          <td className="py-2.5 px-3 text-slate-900 dark:text-slate-100">
                            Tổng Chi Phí Vận Hành Hạ Tầng (OPEX)
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-sky-800 dark:text-sky-400">
                            {formatVND(currentMetrics.totalOpexVND)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                            {formatVND(previousMetrics.totalOpexVND)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {opexDelta === null ? (
                              <span className="text-slate-400">—</span>
                            ) : (
                              <span className={opexDelta > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}>
                                {opexDelta >= 0 ? '+' : ''}{opexDelta.toFixed(1)}%
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-mono tabular-nums text-amber-700 dark:text-amber-400">
                            Tiết kiệm Solar (-{solarDiscountPct}%): {formatCompactMillions(currentMetrics.solarDiscountAmount)}
                          </td>
                        </tr>
                      </>
                    )}
                  </tbody>
                </table>
              </SmartHorizontalScroll>
            </section>
          )}

          {/* ===============================================================
              SECTION II: 6-PILLAR FACTORY INFRASTRUCTURE HEALTH MATRIX
             =============================================================== */}
          {reportConfig.sections.showInfrastructureHealth && (
            <section className="px-6 sm:px-8 lg:px-10 py-6 space-y-4 print-break-inside-avoid">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-sky-700 dark:text-sky-400">
                    Phần {toRomanNumeral(sectionNumbers.infraHealth)}
                  </div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5 flex items-center gap-2">
                    <Layers className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
                    <span>Ma Trận Tình Trạng 6 Hệ Thống Cơ Sở Hạ Tầng Trọng Yếu</span>
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Tổng hợp tự động từ danh mục thiết bị, kế hoạch PM, sự cố Tickets &amp; Kiểm định an toàn (chỉnh sửa trực tiếp ghi chú khi cần)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRefreshInfraFromLive}
                  className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  <span>Đồng Bộ Số Liệu Thực Tế</span>
                </button>
              </div>

              <SmartHorizontalScroll>
                <table className="w-full text-xs border-collapse min-w-[740px]">
                  <thead>
                    <tr className="border-y border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider">
                      <th className="py-2.5 px-3 text-left font-bold w-[28%]">Hệ Thống Hạ Tầng Nhà Máy</th>
                      <th className="py-2.5 px-3 text-left font-bold w-[15%]">Đánh Giá</th>
                      <th className="py-2.5 px-3 text-left font-bold w-[28%]">Tình Trạng Vận Hành / Độ Sẵn Sàng</th>
                      <th className="py-2.5 px-3 text-left font-bold w-[29%]">Hành Động &amp; Khuyến Nghị</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                    {infrastructureSystems.map((sys) => {
                      const statusTone =
                        sys.status === 'Cảnh báo'
                          ? 'text-rose-700 dark:text-rose-400'
                          : sys.status === 'Cần theo dõi'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400';

                      const dotTone =
                        sys.status === 'Cảnh báo'
                          ? 'bg-rose-600'
                          : sys.status === 'Cần theo dõi'
                          ? 'bg-amber-500'
                          : 'bg-emerald-600';

                      return (
                        <tr key={sys.systemKey}>
                          <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-slate-100 align-top">
                            {sys.systemName}
                          </td>
                          <td className="py-2.5 px-3 align-top">
                            <div className="no-print flex items-center gap-1.5">
                              <span className={`w-2 h-2 rounded-full shrink-0 ${dotTone}`} aria-hidden="true" />
                              <select
                                value={sys.status}
                                onChange={(e) =>
                                  handleUpdateInfraRow(sys.systemKey, {
                                    status: e.target.value as InfrastructureSystemStatus,
                                  })
                                }
                                aria-label={`Đánh giá ${sys.systemName}`}
                                className={`w-full px-1.5 py-1 rounded-md bg-transparent hover:bg-slate-50 dark:hover:bg-slate-800 border border-transparent hover:border-slate-300 dark:hover:border-slate-700 text-xs font-bold cursor-pointer ${statusTone}`}
                              >
                                <option value="Ổn định">Ổn định</option>
                                <option value="Cần theo dõi">Cần theo dõi</option>
                                <option value="Cảnh báo">Cảnh báo</option>
                              </select>
                            </div>
                            <span className={`hidden print:inline-flex items-center gap-1.5 font-bold ${statusTone}`}>
                              <span>●</span>
                              <span>{sys.status}</span>
                            </span>
                          </td>
                          <td className="py-2.5 px-3 align-top">
                            <input
                              type="text"
                              value={sys.availabilityNote}
                              onChange={(e) =>
                                handleUpdateInfraRow(sys.systemKey, {
                                  availabilityNote: e.target.value,
                                })
                              }
                              className="no-print w-full px-2 py-1 rounded-md bg-transparent hover:bg-slate-50 dark:hover:bg-slate-800/70 focus:bg-white dark:focus:bg-slate-800 border border-transparent hover:border-slate-300 dark:hover:border-slate-700 focus:border-sky-500 text-slate-800 dark:text-slate-200 text-xs transition"
                            />
                            <span className="hidden print:inline text-slate-800">
                              {sys.availabilityNote}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 align-top">
                            <input
                              type="text"
                              value={sys.actionNote}
                              onChange={(e) =>
                                handleUpdateInfraRow(sys.systemKey, {
                                  actionNote: e.target.value,
                                })
                              }
                              className="no-print w-full px-2 py-1 rounded-md bg-transparent hover:bg-slate-50 dark:hover:bg-slate-800/70 focus:bg-white dark:focus:bg-slate-800 border border-transparent hover:border-slate-300 dark:hover:border-slate-700 focus:border-sky-500 text-slate-800 dark:text-slate-200 text-xs transition"
                            />
                            <span className="hidden print:inline text-slate-800">
                              {sys.actionNote}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </SmartHorizontalScroll>
            </section>
          )}

          {/* ===============================================================
              SECTION III: VISUAL ANALYTICS (6-MONTH ENERGY & OPEX)
             =============================================================== */}
          {reportConfig.sections.showCharts && (
            <section className="px-6 sm:px-8 lg:px-10 py-6 space-y-5 print-break-inside-avoid">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-sky-700 dark:text-sky-400">
                    Phần {toRomanNumeral(sectionNumbers.charts)}
                  </div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                    {reportConfig.includeFinancials
                      ? 'Phân Tích Xu Hướng Năng Lượng 6 Tháng & Đối Chiếu OPEX'
                      : 'Phân Tích Xu Hướng Tiêu Thụ Điện Năng 6 Tháng Theo Khu Vực'}
                  </h2>
                </div>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {sixMonthEnergyTrend[0]?.label} — {sixMonthEnergyTrend[sixMonthEnergyTrend.length - 1]?.label}
                </span>
              </div>

              <div
                className={`grid grid-cols-1 ${
                  reportConfig.includeFinancials
                    ? 'lg:grid-cols-2 lg:divide-x divide-y lg:divide-y-0 divide-slate-200 dark:divide-slate-800'
                    : ''
                } border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden`}
              >
                {/* Chart 1: 6-Month Energy Trend by Zone */}
                <div className="p-4 sm:p-5 flex flex-col justify-between gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                        A. Cơ Cấu Phụ Tải Điện 6 Tháng (kWh)
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Phân bổ Production · Utility · Office
                      </p>
                    </div>
                    <span className="text-xs font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
                      {Math.round(currentMetrics.totalEnergyKwh).toLocaleString('vi-VN')} kWh
                    </span>
                  </div>

                  <div className="h-[250px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={sixMonthEnergyTrend} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
                        <CartesianGrid
                          strokeDasharray="3 3"
                          stroke={isDark ? '#253247' : '#e2e8f0'}
                          vertical={false}
                        />
                        <XAxis
                          dataKey="label"
                          tick={{ fill: isDark ? '#94a3b8' : '#475569', fontSize: 11 }}
                          axisLine={{ stroke: isDark ? '#334155' : '#cbd5e1' }}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fill: isDark ? '#94a3b8' : '#475569', fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                          tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))}
                        />
                        <Tooltip
                          content={<ReportChartTooltip isDark={isDark} unit="kWh" />}
                          cursor={{ fill: isDark ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.04)' }}
                        />
                        <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
                        <Bar dataKey="Utility" stackId="zone" fill="#0284c7" radius={[0, 0, 0, 0]} maxBarSize={38} />
                        <Bar dataKey="Production" stackId="zone" fill="#1e3a8a" radius={[0, 0, 0, 0]} maxBarSize={38} />
                        <Bar dataKey="Office" stackId="zone" fill="#64748b" radius={[3, 3, 0, 0]} maxBarSize={38} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Chart 2: Monthly OPEX Breakdown vs Previous Month */}
                {reportConfig.includeFinancials && (
                  <div className="p-4 sm:p-5 flex flex-col justify-between gap-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                          B. Đối Chiếu Cơ Cấu Chi Phí OPEX (VNĐ)
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {formatMonthLabelVN(selectedMonth)} vs {formatMonthLabelVN(prevMonth)} · Solar giảm {solarDiscountPct}%
                        </p>
                      </div>
                      <span className="text-xs font-mono font-bold text-sky-800 dark:text-sky-400 tabular-nums shrink-0">
                        {formatVND(currentMetrics.totalOpexVND)}
                      </span>
                    </div>

                    <div className="h-[250px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={costComparisonData} margin={{ top: 8, right: 10, left: 4, bottom: 0 }}>
                          <CartesianGrid
                            strokeDasharray="3 3"
                            stroke={isDark ? '#253247' : '#e2e8f0'}
                            vertical={false}
                          />
                          <XAxis
                            dataKey="name"
                            tick={{ fill: isDark ? '#94a3b8' : '#475569', fontSize: 11 }}
                            axisLine={{ stroke: isDark ? '#334155' : '#cbd5e1' }}
                            tickLine={false}
                          />
                          <YAxis
                            tick={{ fill: isDark ? '#94a3b8' : '#475569', fontSize: 11 }}
                            axisLine={false}
                            tickLine={false}
                            tickFormatter={(v) => (v >= 1_000_000 ? `${Math.round(v / 1_000_000)}tr` : String(v))}
                          />
                          <Tooltip
                            content={<ReportChartTooltip isDark={isDark} unit="VND" />}
                            cursor={{ fill: isDark ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.04)' }}
                          />
                          <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
                          <Bar
                            dataKey="previous"
                            name={formatMonthLabelVN(prevMonth)}
                            fill={isDark ? '#475569' : '#94a3b8'}
                            radius={[3, 3, 0, 0]}
                            maxBarSize={30}
                          />
                          <Bar
                            dataKey="current"
                            name={formatMonthLabelVN(selectedMonth)}
                            fill="#0369a1"
                            radius={[3, 3, 0, 0]}
                            maxBarSize={30}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* ===============================================================
              SECTION IV: DETAILED ENERGY (3 ZONES) & WATER TABLE
             =============================================================== */}
          {reportConfig.sections.showEnergyWaterTable && (
            <section className="px-6 sm:px-8 lg:px-10 py-6 space-y-4 print-break-inside-avoid">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-sky-700 dark:text-sky-400">
                    Phần {toRomanNumeral(sectionNumbers.energyTable)}
                  </div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                    Chi Tiết Tiêu Thụ Năng Lượng 3 Khu Vực &amp; Nước — {formatMonthLabelVN(selectedMonth)}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Tổng hợp từ {currentMetrics.powerCycles} chu kỳ điện 10 ngày ({currentMetrics.totalWorkDays} ngày làm việc · {currentMetrics.totalHours.toLocaleString('vi-VN')} giờ vận hành)
                  </p>
                </div>
                {reportConfig.includeFinancials && (
                  <div className="text-xs font-mono text-amber-700 dark:text-amber-400 font-semibold shrink-0 tabular-nums">
                    Tiết kiệm Solar (-{solarDiscountPct}%): {formatVND(currentMetrics.solarDiscountAmount)}
                  </div>
                )}
              </div>

              <SmartHorizontalScroll>
                <table className="w-full text-xs border-collapse min-w-[660px]">
                  <thead>
                    <tr className="border-y border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider">
                      <th className="py-2.5 px-3 text-left font-bold">Khu Vực / Nguồn Năng Lượng</th>
                      <th className="py-2.5 px-3 text-right font-bold">Sản Lượng Tháng</th>
                      <th className="py-2.5 px-3 text-right font-bold">Tỷ Trọng</th>
                      <th className="py-2.5 px-3 text-right font-bold">Bình Quân (kWh/h)</th>
                      <th className="py-2.5 px-3 text-right font-bold">So Tháng Trước</th>
                      {reportConfig.includeFinancials && (
                        <th className="py-2.5 px-3 text-right font-bold">Chi Phí Phân Bổ (VNĐ)</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                    {zoneRows.map((row) => {
                      const delta = computeDeltaPct(row.kwh, row.prevKwh);
                      return (
                        <tr key={row.name}>
                          <td className="py-2.5 px-3">
                            <div className="flex items-start gap-2.5">
                              <span
                                className="w-2.5 h-2.5 rounded-xs shrink-0 mt-1"
                                style={{ backgroundColor: row.color }}
                              />
                              <div>
                                <div className="font-bold text-slate-900 dark:text-slate-100">{row.name}</div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">{row.subDesc}</div>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                            {Math.round(row.kwh).toLocaleString('vi-VN')} kWh
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            <div className="inline-flex items-center justify-end gap-2">
                              <span className="hidden sm:inline-block w-12 h-1.5 bg-slate-200 dark:bg-slate-800 overflow-hidden">
                                <span
                                  className="block h-full"
                                  style={{
                                    width: `${Math.min(100, Math.max(0, row.sharePct))}%`,
                                    backgroundColor: row.color,
                                  }}
                                />
                              </span>
                              <span>{row.sharePct.toFixed(1)}%</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            {row.kwhPerHour.toFixed(1)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {delta === null ? (
                              <span className="text-slate-400">—</span>
                            ) : (
                              <span className={delta > 0 ? 'text-rose-600 dark:text-rose-400 font-semibold' : 'text-emerald-700 dark:text-emerald-400 font-semibold'}>
                                {delta >= 0 ? '+' : ''}{delta.toFixed(1)}%
                              </span>
                            )}
                          </td>
                          {reportConfig.includeFinancials && (
                            <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                              {formatVND(row.cost)}
                            </td>
                          )}
                        </tr>
                      );
                    })}

                    <tr className="bg-slate-50/90 dark:bg-slate-800/45 font-bold border-t-2 border-slate-300 dark:border-slate-700">
                      <td className="py-2.5 px-3 text-slate-900 dark:text-slate-100">
                        Tổng Điện Nhà Máy{' '}
                        <span className="font-normal text-slate-500 dark:text-slate-400 font-mono">
                          (EVN: {Math.round(currentMetrics.totalEvnKwh).toLocaleString('vi-VN')} · Solar: {Math.round(currentMetrics.totalSolarKwh).toLocaleString('vi-VN')} kWh)
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {Math.round(currentMetrics.totalEnergyKwh).toLocaleString('vi-VN')} kWh
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">100.0%</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {currentMetrics.totalHours > 0
                          ? (currentMetrics.totalEnergyKwh / currentMetrics.totalHours).toFixed(1)
                          : '0.0'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {energyDelta !== null ? (
                          <span className={energyDelta > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}>
                            {energyDelta >= 0 ? '+' : ''}{energyDelta.toFixed(1)}%
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      {reportConfig.includeFinancials && (
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-sky-800 dark:text-sky-400">
                          {formatVND(currentMetrics.totalElectricityCost)}
                        </td>
                      )}
                    </tr>

                    <tr>
                      <td className="py-2.5 px-3 text-slate-800 dark:text-slate-200">
                        <span className="font-semibold">Nước Sạch &amp; Xử Lý Nước Thải</span>
                        {reportConfig.includeFinancials && (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 ml-2 font-mono">
                            (Nước cấp: {formatVND(currentMetrics.waterVND)} · XLNT: {formatVND(currentMetrics.sewageVND)})
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-cyan-700 dark:text-cyan-400">
                        {currentMetrics.waterM3.toLocaleString('vi-VN')} m³
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-400">—</td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-400">—</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {waterDelta !== null ? (
                          <span className={waterDelta > 0 ? 'text-rose-600 dark:text-rose-400 font-semibold' : 'text-emerald-700 dark:text-emerald-400 font-semibold'}>
                            {waterDelta >= 0 ? '+' : ''}{waterDelta.toFixed(1)}%
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      {reportConfig.includeFinancials && (
                        <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-cyan-700 dark:text-cyan-400">
                          {formatVND(currentMetrics.totalWaterCost)}
                        </td>
                      )}
                    </tr>
                  </tbody>
                </table>
              </SmartHorizontalScroll>
            </section>
          )}

          {/* ===============================================================
              SECTION V: MAINTENANCE, TICKETS & HSE / SAFETY COMPLIANCE
             =============================================================== */}
          {(reportConfig.sections.showMaintenanceTickets || reportConfig.sections.showSafetyCompliance) && (
            <section className="px-6 sm:px-8 lg:px-10 py-6 space-y-5 print-break-inside-avoid">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-sky-700 dark:text-sky-400">
                  Phần {toRomanNumeral(sectionNumbers.maintSafety)}
                </div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                  Hiệu Suất Bảo Trì, Sự Cố (Tickets) &amp; Tuân Thủ An Toàn HSE
                </h2>
              </div>

              <div
                className={`grid grid-cols-1 ${
                  reportConfig.sections.showMaintenanceTickets && reportConfig.sections.showSafetyCompliance
                    ? 'lg:grid-cols-2 lg:divide-x divide-y lg:divide-y-0 divide-slate-200 dark:divide-slate-800'
                    : ''
                } border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden`}
              >
                {/* Left Column: Maintenance & Tickets */}
                {reportConfig.sections.showMaintenanceTickets && (
                  <div className="p-4 sm:p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-slate-800">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                        <Wrench className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                        <span>Bảo Trì &amp; Sự Cố (Tickets)</span>
                      </h3>
                      <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        {currentMetrics.monthTickets.length} trong tháng · {currentMetrics.openTicketsAll.length} đang mở
                      </span>
                    </div>

                    <div className="grid grid-cols-4 divide-x divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg text-center">
                      <div className="py-2 px-1.5">
                        <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">BT Định Kỳ</div>
                        <div className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                          {currentMetrics.plannedCount}
                        </div>
                      </div>
                      <div className="py-2 px-1.5">
                        <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">Sửa Đột Xuất</div>
                        <div className="text-base font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-0.5">
                          {currentMetrics.repairCount}
                        </div>
                      </div>
                      <div className="py-2 px-1.5">
                        <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">BT Quá Hạn</div>
                        <div className={`text-base font-bold font-mono tabular-nums mt-0.5 ${plantSnapshot.overduePlans.length > 0 ? 'text-rose-700 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                          {plantSnapshot.overduePlans.length}
                        </div>
                      </div>
                      <div className="py-2 px-1.5">
                        <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">Dừng Máy</div>
                        <div className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                          {currentMetrics.downtimeHours.toFixed(1)}h
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                        Tickets Trọng Điểm Trong Tháng / Đang Xử Lý
                      </div>
                      {currentMetrics.monthTickets.length === 0 && currentMetrics.openTicketsAll.length === 0 ? (
                        <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                          Không có sự cố tồn đọng hoặc ticket phát sinh trong kỳ báo cáo.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80 border-t border-slate-200 dark:border-slate-800">
                          {(currentMetrics.monthTickets.length > 0
                            ? currentMetrics.monthTickets
                            : currentMetrics.openTicketsAll
                          )
                            .slice(0, 5)
                            .map((t) => (
                              <div key={t.maTicket} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                                <div className="min-w-0">
                                  <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                                    <span className="font-mono text-sky-700 dark:text-sky-400 mr-1.5">{t.maTicket}</span>
                                    {t.tieuDe}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                    {t.nguoiPhuTrach} · {formatDateVN(t.ngayTao)} · Ưu tiên: {t.mucDoUuTien}
                                  </div>
                                </div>
                                <span
                                  className={`text-[11px] font-bold shrink-0 whitespace-nowrap ${
                                    t.trangThai === 'Hoàn thành'
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : t.mucDoUuTien === 'Khẩn cấp'
                                      ? 'text-rose-700 dark:text-rose-400'
                                      : 'text-amber-700 dark:text-amber-400'
                                  }`}
                                >
                                  {t.trangThai}
                                </span>
                              </div>
                            ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Right Column: HSE, Inspections & Morning Area Checks */}
                {reportConfig.sections.showSafetyCompliance && (
                  <div className="p-4 sm:p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-slate-800">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                        <ShieldAlert className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span>An Toàn HSE, Kiểm Định &amp; KTĐN</span>
                      </h3>
                      <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        {plantSnapshot.inspectionAlertItems.length} cảnh báo kiểm định
                      </span>
                    </div>

                    <div className="grid grid-cols-3 divide-x divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg text-center">
                      <div className="py-2 px-1.5">
                        <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">KT Đầu Ngày</div>
                        <div className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                          {currentMetrics.morningCompleted}/{currentMetrics.monthMorningChecks.length}
                        </div>
                      </div>
                      <div className="py-2 px-1.5">
                        <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">Bất Thường</div>
                        <div className={`text-base font-bold font-mono tabular-nums mt-0.5 ${currentMetrics.morningIssues > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                          {currentMetrics.morningIssues}
                        </div>
                      </div>
                      <div className="py-2 px-1.5">
                        <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">KĐ Cảnh Báo</div>
                        <div className={`text-base font-bold font-mono tabular-nums mt-0.5 ${plantSnapshot.inspectionAlertItems.length > 0 ? 'text-rose-700 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                          {plantSnapshot.inspectionAlertItems.length}
                        </div>
                      </div>
                    </div>

                    {hseSummary.fireSafetyNote.trim() && (
                      <div className="text-xs text-slate-700 dark:text-slate-300 py-2 border-y border-slate-200/80 dark:border-slate-800/80">
                        <strong className="text-slate-900 dark:text-slate-100">PCCC &amp; Môi trường:</strong>{' '}
                        {hseSummary.fireSafetyNote}
                      </div>
                    )}

                    <div className="space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                        Hồ Sơ Kiểm Định / Hiệu Chuẩn Cần Chú Ý
                      </div>
                      {plantSnapshot.inspectionAlertItems.length === 0 ? (
                        <p className="text-xs text-emerald-700 dark:text-emerald-400 py-2">
                          Tất cả hồ sơ kiểm định an toàn &amp; hiệu chuẩn thiết bị đều đang còn hạn hợp lệ.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80 border-t border-slate-200 dark:border-slate-800">
                          {plantSnapshot.inspectionAlertItems.slice(0, 5).map((item) => (
                            <div key={item.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                                  {item.tenThietBi}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                  {item.phanLoai} · Hết hạn: <span className="font-mono tabular-nums">{formatDateVN(item.ngayHetHan)}</span>
                                </div>
                              </div>
                              <span
                                className={`text-[11px] font-bold shrink-0 whitespace-nowrap ${
                                  item.computedStatus === 'Quá hạn'
                                    ? 'text-rose-700 dark:text-rose-400'
                                    : 'text-amber-700 dark:text-amber-400'
                                }`}
                              >
                                {item.computedStatus}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* ===============================================================
              SECTION VI: PROJECTS PORTFOLIO, INVENTORY & PENDING APPROVALS
             =============================================================== */}
          {(reportConfig.sections.showProjects || reportConfig.sections.showInventoryPurchases) && (
            <section className="px-6 sm:px-8 lg:px-10 py-6 space-y-5 print-break-inside-avoid">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-sky-700 dark:text-sky-400">
                  Phần {toRomanNumeral(sectionNumbers.projectsInv)}
                </div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                  Tiến Độ Dự Án Hạ Tầng, Kho Phụ Tùng &amp; Đề Xuất Mua Sắm Trình Duyệt
                </h2>
              </div>

              <div
                className={`grid grid-cols-1 ${
                  reportConfig.sections.showProjects && reportConfig.sections.showInventoryPurchases
                    ? 'lg:grid-cols-2 lg:divide-x divide-y lg:divide-y-0 divide-slate-200 dark:divide-slate-800'
                    : ''
                } border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden`}
              >
                {/* Left Column: Active Projects */}
                {reportConfig.sections.showProjects && (
                  <div className="p-4 sm:p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-slate-800">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                        <FolderKanban className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                        <span>Dự Án Hạ Tầng &amp; Cải Tạo</span>
                      </h3>
                      <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        {plantSnapshot.activeProjects.length} đang chạy · {plantSnapshot.completedProjects.length} hoàn thành
                      </span>
                    </div>

                    {reportConfig.includeFinancials && (
                      <div className="grid grid-cols-2 divide-x divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg text-xs">
                        <div className="py-2 px-3">
                          <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">Tổng Ngân Sách</div>
                          <div className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                            {formatVND(plantSnapshot.totalProjectBudget)}
                          </div>
                        </div>
                        <div className="py-2 px-3">
                          <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">Đã Giải Ngân</div>
                          <div className="text-sm font-bold font-mono tabular-nums text-indigo-700 dark:text-indigo-400 mt-0.5">
                            {formatVND(plantSnapshot.totalProjectActual)}
                          </div>
                        </div>
                      </div>
                    )}

                    {projects.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">Chưa có dự án nào được ghi nhận.</p>
                    ) : (
                      <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80 border-t border-slate-200 dark:border-slate-800">
                        {projects.slice(0, 5).map((proj) => {
                          const progress = calculateProjectProgress(proj);
                          return (
                            <div key={proj.id} className="py-2.5 space-y-1.5 text-xs">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                                  <span className="font-mono text-indigo-700 dark:text-indigo-400 mr-1.5">{proj.maDuAn}</span>
                                  {proj.tenDuAn}
                                </span>
                                <span className="font-mono font-bold tabular-nums text-slate-800 dark:text-slate-200 shrink-0">
                                  {progress}%
                                </span>
                              </div>
                              <div className="w-full h-1 bg-slate-200 dark:bg-slate-800 overflow-hidden">
                                <div className="h-full bg-indigo-600 dark:bg-indigo-400" style={{ width: `${progress}%` }} />
                              </div>
                              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                                <span>{proj.trangThai} · PM: {proj.quanLyDuAn}</span>
                                {reportConfig.includeFinancials && (
                                  <span className="font-mono tabular-nums">
                                    {formatCompactMillions(proj.chiPhiThucTe)} / {formatCompactMillions(proj.nganSachDuKien)}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Right Column: Inventory & Pending Purchase Requests */}
                {reportConfig.sections.showInventoryPurchases && (
                  <div className="p-4 sm:p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-slate-800">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                        <Package className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                        <span>Kho Phụ Tùng &amp; Mua Sắm Chờ Duyệt</span>
                      </h3>
                      <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        {plantSnapshot.pendingPurchases.length} phiếu chờ duyệt
                      </span>
                    </div>

                    <div
                      className={`grid ${
                        reportConfig.includeFinancials ? 'grid-cols-3' : 'grid-cols-2'
                      } divide-x divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg text-center`}
                    >
                      {reportConfig.includeFinancials && (
                        <div className="py-2 px-1.5">
                          <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">Giá Trị Kho</div>
                          <div className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                            {formatCompactMillions(plantSnapshot.totalInventoryValue)}
                          </div>
                        </div>
                      )}
                      <div className="py-2 px-1.5">
                        <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">Dưới Tồn Min</div>
                        <div className={`text-sm font-bold font-mono tabular-nums mt-0.5 ${plantSnapshot.lowStockParts.length > 0 ? 'text-rose-700 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                          {plantSnapshot.lowStockParts.length} mã
                        </div>
                      </div>
                      <div className="py-2 px-1.5">
                        <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          {reportConfig.includeFinancials ? 'Dự Toán Duyệt' : 'Phiếu Duyệt'}
                        </div>
                        <div className="text-sm font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-0.5">
                          {reportConfig.includeFinancials
                            ? formatCompactMillions(plantSnapshot.pendingPurchasesValue)
                            : `${plantSnapshot.pendingPurchases.length} phiếu`}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                        Đề Xuất Mua Vật Tư / Dụng Cụ Trình Duyệt
                      </div>
                      {plantSnapshot.pendingPurchases.length === 0 ? (
                        <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                          Không có phiếu đề xuất mua sắm nào đang chờ phê duyệt.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80 border-t border-slate-200 dark:border-slate-800">
                          {plantSnapshot.pendingPurchases.slice(0, 5).map((req) => {
                            const estTotal = (Number(req.soLuong) || 0) * (Number(req.donGiaDuKien) || 0);
                            return (
                              <div key={req.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                                <div className="min-w-0">
                                  <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                                    <span className="font-mono text-purple-700 dark:text-purple-400 mr-1.5">{req.maPhieu}</span>
                                    {req.tenMatHang}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                    SL: {req.soLuong} {req.donViTinh} · {req.nguoiYeuCau} · Mức: {req.mucDoUuTien}
                                  </div>
                                </div>
                                {reportConfig.includeFinancials && (
                                  <span className="font-mono font-bold tabular-nums text-slate-800 dark:text-slate-200 shrink-0">
                                    {estTotal > 0 ? formatVND(estTotal) : 'Chờ báo giá'}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* ===============================================================
              SECTION VII: EXECUTIVE COMMENTARY & BOARD DISPATCH
             =============================================================== */}
          {reportConfig.sections.showExecutiveCommentary && (
            <section className="px-6 sm:px-8 lg:px-10 py-6 space-y-5 print-break-inside-avoid">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-sky-700 dark:text-sky-400">
                    Phần {toRomanNumeral(sectionNumbers.commentary)}
                  </div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                    Nhận Xét Điều Hành, Đánh Giá Rủi Ro &amp; Kiến Nghị Trình {reportConfig.recipientTitle || 'Ban Giám Đốc'}
                  </h2>
                  <p className="no-print text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Hiệu chỉnh nội dung trình ký trước khi xuất PDF/HTML hoặc gửi email chính thức
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRegenerateAutoDraft}
                  className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  <span>Tạo Nháp Tự Động Từ Số Liệu</span>
                </button>
              </div>

              {/* Screen-Only Metadata & Dispatch Inputs */}
              <div className="no-print grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-xs">
                <div className="space-y-1 sm:col-span-2">
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block">
                    Tiêu đề báo cáo tháng
                  </label>
                  <input
                    type="text"
                    value={reportTitle}
                    onChange={(e) => setReportTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs font-semibold"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block">
                    Người lập báo cáo
                  </label>
                  <input
                    type="text"
                    value={preparedBy}
                    onChange={(e) => setPreparedBy(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block">
                    Trạng thái phê duyệt
                  </label>
                  <select
                    value={reportStatus}
                    onChange={(e) => setReportStatus(e.target.value as MonthlyBoardReportStatus)}
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs font-semibold"
                  >
                    <option value="Bản nháp">Bản nháp</option>
                    <option value="Đã duyệt nội bộ">Đã duyệt nội bộ</option>
                    <option value="Đã gửi BGĐ">Đã gửi BGĐ</option>
                  </select>
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block">
                    Email người nhận (To) — phân cách bằng dấu phẩy
                  </label>
                  <input
                    type="text"
                    value={boardRecipients}
                    onChange={(e) => setBoardRecipients(e.target.value)}
                    placeholder="director@company.com, bgd@company.com"
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block">
                    Đồng kính gửi (CC)
                  </label>
                  <input
                    type="text"
                    value={ccRecipients}
                    onChange={(e) => setCcRecipients(e.target.value)}
                    placeholder="manager@company.com"
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block">
                    Người kiểm duyệt kỹ thuật
                  </label>
                  <input
                    type="text"
                    value={reviewerName}
                    onChange={(e) => setReviewerName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs"
                  />
                </div>
              </div>

              {/* 3 Structured Executive Narrative Columns */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 text-xs">
                <div className="space-y-2 border-t-2 border-slate-900 dark:border-sky-500 pt-3">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-900 dark:text-slate-100 block">
                    A. Thành Tựu &amp; Điểm Nổi Bật Trong Tháng
                  </label>
                  <textarea
                    rows={6}
                    value={highlights}
                    onChange={(e) => setHighlights(e.target.value)}
                    className="no-print w-full px-3 py-2.5 rounded-lg bg-slate-50/70 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-sky-500 text-slate-900 dark:text-slate-100 text-xs leading-relaxed"
                  />
                  <div className="hidden print:block whitespace-pre-line text-xs text-slate-800 leading-relaxed">
                    {highlights || '—'}
                  </div>
                </div>

                <div className="space-y-2 border-t-2 border-amber-600 dark:border-amber-500 pt-3">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-900 dark:text-slate-100 block">
                    B. Sự Cố, Rủi Ro &amp; Tồn Đọng Cần Lưu Ý
                  </label>
                  <textarea
                    rows={6}
                    value={risksAndIssues}
                    onChange={(e) => setRisksAndIssues(e.target.value)}
                    className="no-print w-full px-3 py-2.5 rounded-lg bg-slate-50/70 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-sky-500 text-slate-900 dark:text-slate-100 text-xs leading-relaxed"
                  />
                  <div className="hidden print:block whitespace-pre-line text-xs text-slate-800 leading-relaxed">
                    {risksAndIssues || '—'}
                  </div>
                </div>

                <div className="space-y-2 border-t-2 border-sky-700 dark:border-cyan-400 pt-3">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-900 dark:text-slate-100 block">
                    C. Kế Hoạch Trọng Tâm &amp; Đề Xuất Tháng Tới
                  </label>
                  <textarea
                    rows={6}
                    value={nextMonthPlan}
                    onChange={(e) => setNextMonthPlan(e.target.value)}
                    className="no-print w-full px-3 py-2.5 rounded-lg bg-slate-50/70 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-sky-500 text-slate-900 dark:text-slate-100 text-xs leading-relaxed"
                  />
                  <div className="hidden print:block whitespace-pre-line text-xs text-slate-800 leading-relaxed">
                    {nextMonthPlan || '—'}
                  </div>
                </div>
              </div>

              {/* Optional Custom Appendix & Director Feedback */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs pt-2">
                <div className="space-y-1.5 border-t border-slate-200 dark:border-slate-800 pt-3">
                  <label className="no-print text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 block">
                    D. Mục Phụ Lục / Nội Dung Bổ Sung (Tùy Chọn)
                  </label>
                  <input
                    type="text"
                    value={customNotesTitle}
                    onChange={(e) => setCustomNotesTitle(e.target.value)}
                    placeholder="Tiêu đề mục bổ sung (VD: Đánh giá nhà thầu / Tiến độ ISO 50001)"
                    className="no-print w-full px-3 py-2 rounded-lg bg-slate-50/70 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 text-xs font-semibold"
                  />
                  <textarea
                    rows={2}
                    value={customNotesContent}
                    onChange={(e) => setCustomNotesContent(e.target.value)}
                    placeholder="Nhập nội dung bổ sung riêng cho kỳ báo cáo này (để trống nếu không cần hiển thị khi in/xuất)..."
                    className="no-print w-full px-3 py-2 rounded-lg bg-slate-50/70 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 text-xs leading-relaxed"
                  />
                  {customNotesContent.trim() && (
                    <div className="hidden print:block space-y-1">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-900">
                        D. {customNotesTitle.trim() || 'Phụ Lục / Nội Dung Bổ Sung'}
                      </div>
                      <div className="whitespace-pre-line text-xs text-slate-800 leading-relaxed">
                        {customNotesContent}
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5 border-t border-slate-200 dark:border-slate-800 pt-3">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 block">
                    E. Ý Kiến Chỉ Đạo Của {reportConfig.recipientTitle || 'Ban Giám Đốc'} (Tùy Chọn)
                  </label>
                  <textarea
                    rows={4}
                    value={directorFeedback}
                    onChange={(e) => setDirectorFeedback(e.target.value)}
                    placeholder="Ghi nhận chỉ đạo / phản hồi của Ban Giám Đốc sau buổi họp giao ban tháng..."
                    className="no-print w-full px-3 py-2 rounded-lg bg-slate-50/70 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 text-xs leading-relaxed"
                  />
                  {directorFeedback.trim() && (
                    <div className="hidden print:block whitespace-pre-line text-xs text-slate-800 leading-relaxed">
                      {directorFeedback}
                    </div>
                  )}
                </div>
              </div>

              {/* Screen-Only Quick Dispatch Bar */}
              <div className="no-print flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
                  {!boardRecipients.trim() ? (
                    <>
                      <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                      <span>Chưa nhập email người nhận — bạn vẫn có thể chỉnh sửa trực tiếp khi bấm Gửi Báo Cáo.</span>
                    </>
                  ) : (
                    <>
                      <Clock className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                      <span>Sẵn sàng gửi trực tiếp qua hệ thống email tích hợp hoặc in PDF / tải file HTML đính kèm.</span>
                    </>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSaveReport('Đã duyệt nội bộ')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold transition whitespace-nowrap cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Lưu &amp; Duyệt Nội Bộ</span>
                  </button>
                  <button
                    type="button"
                    disabled={isSendingReport}
                    onClick={() => void handleSendToBoard()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold shadow-sm transition whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Gửi Email Trình {reportConfig.recipientTitle || 'Ban Giám Đốc'}</span>
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* ===============================================================
              FORMAL 3-COLUMN APPROVAL & SIGNATURE BLOCK (Screen + A4 Print)
             =============================================================== */}
          {reportConfig.sections.showSignatureBlock && (
            <section className="px-6 sm:px-8 lg:px-10 py-7 bg-slate-50/50 dark:bg-slate-950/35 print-break-inside-avoid">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
                <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-sky-700 dark:text-sky-400">
                  Phần {toRomanNumeral(sectionNumbers.signature)} · Xác Nhận &amp; Phê Duyệt
                </div>
                <div className="text-xs italic text-slate-500 dark:text-slate-400">
                  Ngày …… tháng …… năm {selectedMonth.slice(0, 4) || new Date().getFullYear()}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-8 text-center text-xs">
                <div className="flex flex-col justify-between">
                  <div>
                    <div className="font-bold uppercase tracking-wide text-slate-900 dark:text-slate-100">
                      Người Lập Báo Cáo
                    </div>
                    <div className="text-[11px] italic text-slate-500 dark:text-slate-400 mt-0.5">
                      (Ký và ghi rõ họ tên)
                    </div>
                  </div>
                  <div className="mt-14 pt-2 border-t border-dashed border-slate-300 dark:border-slate-700 font-bold text-slate-900 dark:text-slate-100">
                    {preparedBy || currentUser.tenNhanVien}
                  </div>
                </div>

                <div className="flex flex-col justify-between">
                  <div>
                    <div className="font-bold uppercase tracking-wide text-slate-900 dark:text-slate-100">
                      Kiểm Duyệt Kỹ Thuật
                    </div>
                    <div className="text-[11px] italic text-slate-500 dark:text-slate-400 mt-0.5">
                      ({reportConfig.reviewerTitle || 'Trưởng Bộ Phận Quản Lý Hạ Tầng'})
                    </div>
                  </div>
                  <div className="mt-14 pt-2 border-t border-dashed border-slate-300 dark:border-slate-700 font-bold text-slate-900 dark:text-slate-100">
                    {reviewerName || reportConfig.reviewerTitle || 'Trưởng Bộ Phận Quản Lý Hạ Tầng'}
                  </div>
                </div>

                <div className="flex flex-col justify-between">
                  <div>
                    <div className="font-bold uppercase tracking-wide text-slate-900 dark:text-slate-100">
                      {reportConfig.approverTitle || 'Ban Giám Đốc Phê Duyệt'}
                    </div>
                    <div className="text-[11px] italic text-slate-500 dark:text-slate-400 mt-0.5">
                      (Ký duyệt và đóng dấu)
                    </div>
                  </div>
                  <div className="mt-14 pt-2 border-t border-dashed border-slate-300 dark:border-slate-700 font-bold text-slate-900 dark:text-slate-100">
                    {reportConfig.recipientTitle || 'Ban Giám Đốc'}
                  </div>
                </div>
              </div>
            </section>
          )}
        </div>

        {/* Formal Document Control Footer */}
        <footer className="px-6 sm:px-8 lg:px-10 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="font-mono tabular-nums">
            {reportConfig.documentCode || buildDocumentCode(selectedMonth)} · {reportConfig.departmentName}
          </span>
          <span>
            Tài liệu điều hành nội bộ trình {reportConfig.recipientTitle || 'Ban Giám Đốc'}
          </span>
        </footer>
      </article>

      {/* Section 9: Saved & Sent Board Report Archive (Screen only) */}
      <div className="no-print p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Lịch Sử Báo Cáo Tháng Đã Lưu &amp; Đã Gửi Ban Giám Đốc
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Lưu trữ các kỳ báo cáo đã lập để tra cứu nhanh hoặc gửi lại khi cần
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            {savedReportHistory.length} kỳ đã lưu
          </span>
        </div>

        {savedReportHistory.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
            Chưa có kỳ báo cáo nào được lưu trữ. Nhấn <strong>Lưu Báo Cáo</strong> hoặc <strong>Gửi Báo Cáo BGĐ</strong> để lưu bản đầu tiên.
          </div>
        ) : (
          <SmartHorizontalScroll>
            <table className="w-full text-xs border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                  <th className="py-2.5 px-3 text-left font-bold">Kỳ Báo Cáo</th>
                  <th className="py-2.5 px-3 text-left font-bold">Tiêu Đề</th>
                  <th className="py-2.5 px-3 text-left font-bold">Người Lập</th>
                  <th className="py-2.5 px-3 text-left font-bold">Trạng Thái</th>
                  <th className="py-2.5 px-3 text-left font-bold">Gửi Lần Cuối</th>
                  <th className="py-2.5 px-3 text-right font-bold">Thao Tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {savedReportHistory.map((item) => (
                  <tr
                    key={item.month}
                    className={
                      item.month === selectedMonth
                        ? 'bg-cyan-50/60 dark:bg-cyan-950/25'
                        : undefined
                    }
                  >
                    <td className="py-2.5 px-3 font-mono font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {formatMonthLabelVN(item.month)}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300 max-w-xs truncate">
                      {item.reportTitle}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {item.preparedBy}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`font-bold ${
                          item.status === 'Đã gửi BGĐ'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : item.status === 'Đã duyệt nội bộ'
                            ? 'text-cyan-600 dark:text-cyan-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {item.status}
                        {item.sentCount && item.sentCount > 1 ? ` (${item.sentCount} lần)` : ''}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {item.sentAt
                        ? new Date(item.sentAt).toLocaleString('vi-VN')
                        : `Lưu ${new Date(item.updatedAt).toLocaleDateString('vi-VN')}`}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedMonth(item.month)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold transition cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Mở xem</span>
                        </button>
                        {adminUser && (
                          <button
                            type="button"
                            onClick={() => deleteMonthlyBoardReport(item.month)}
                            title="Xóa bản lưu kỳ này"
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/15 transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </SmartHorizontalScroll>
        )}
      </div>
    </div>
  );
};
