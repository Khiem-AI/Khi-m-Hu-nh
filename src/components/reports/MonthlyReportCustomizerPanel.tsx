import React from 'react';
import {
  Equipment,
  InfrastructureSystemAssessment,
  InfrastructureSystemStatus,
  MaintenancePlan,
  MonthlyBoardReportConfig,
  MonthlyReportHseSummary,
  MonthlyReportPreset,
  MonthlyReportSectionFlags,
  SafetyInspectionItem,
  Ticket,
} from '../../types/cmms';
import { getInspectionStatus } from '../../utils/cmmsLogic';
import {
  SlidersHorizontal,
  RotateCcw,
  BookmarkCheck,
  ShieldCheck,
  Eye,
  EyeOff,
  Building2,
  Target,
  X,
} from 'lucide-react';

export const PRESET_DEFINITIONS: Array<{
  id: MonthlyReportPreset;
  label: string;
  shortLabel: string;
  desc: string;
}> = [
  {
    id: 'fm_standard',
    label: 'Chuẩn Hạ Tầng Nhà Máy (FM Đầy Đủ)',
    shortLabel: 'Chuẩn FM Đầy Đủ',
    desc: 'Báo cáo chuẩn bộ phận Quản lý Cơ sở Hạ tầng: đủ KPI mục tiêu, 6 hệ thống hạ tầng, năng lượng, OPEX, HSE, bảo trì, dự án & kho.',
  },
  {
    id: 'executive_summary',
    label: 'Tóm Tắt Ban Giám Đốc (1-2 Trang)',
    shortLabel: 'Tóm Tắt BGĐ',
    desc: 'Rút gọn gọn gàng cho họp giao ban: giữ KPI, biểu đồ, ma trận hạ tầng, tổng hợp năng lượng/OPEX và đề xuất phê duyệt.',
  },
  {
    id: 'technical_no_cost',
    label: 'Báo Cáo Kỹ Thuật (Ẩn Chi Phí)',
    shortLabel: 'Kỹ Thuật · Ẩn Chi Phí',
    desc: 'Ẩn toàn bộ số liệu tài chính VNĐ/USD để chia sẻ với bộ phận sản xuất, kỹ thuật nội bộ hoặc kiểm toán vận hành.',
  },
  {
    id: 'custom',
    label: 'Tùy Chỉnh Tự Do',
    shortLabel: 'Tùy Chỉnh',
    desc: 'Bật/tắt linh hoạt từng phân mục, chỉ số tài chính và ngưỡng KPI theo nhu cầu riêng của từng kỳ báo cáo.',
  },
];

export const SECTION_TOGGLE_ITEMS: Array<{
  key: keyof MonthlyReportSectionFlags;
  label: string;
  desc: string;
}> = [
  {
    key: 'showKpiSummary',
    label: 'Chỉ số KPI & Mục tiêu vận hành',
    desc: 'Độ sẵn sàng, bảo trì, điện/nước, OPEX và đánh giá đạt/chưa đạt mục tiêu.',
  },
  {
    key: 'showInfrastructureHealth',
    label: 'Ma trận 6 hệ thống hạ tầng trọng yếu',
    desc: 'Điện/Solar, HVAC/Chiller, Khí nén, Nước/XLNT, PCCC/HSE, Kết cấu nhà xưởng.',
  },
  {
    key: 'showCharts',
    label: 'Biểu đồ xu hướng 6 tháng & OPEX',
    desc: 'Biểu đồ phụ tải điện 3 khu vực và đối chiếu chi phí so với tháng trước.',
  },
  {
    key: 'showEnergyWaterTable',
    label: 'Bảng chi tiết Điện 3 khu vực & Nước',
    desc: 'Sản lượng kWh, tỷ trọng, bình quân kWh/giờ, nước sạch và xử lý thải.',
  },
  {
    key: 'showMaintenanceTickets',
    label: 'Hiệu suất bảo trì PM & Tickets sự cố',
    desc: 'Thống kê PM, sửa chữa đột xuất, giờ dừng máy và danh sách ticket trọng điểm.',
  },
  {
    key: 'showSafetyCompliance',
    label: 'An toàn HSE, Kiểm định & Kiểm tra đầu ngày',
    desc: 'Kiểm tra 3 khu vực đầu ngày, hồ sơ kiểm định quá hạn/sắp hạn, chỉ số an toàn.',
  },
  {
    key: 'showProjects',
    label: 'Tiến độ dự án hạ tầng & cải tạo',
    desc: 'Danh mục dự án đang triển khai, % hoàn thành và tình hình giải ngân.',
  },
  {
    key: 'showInventoryPurchases',
    label: 'Kho phụ tùng & Đề xuất mua sắm',
    desc: 'Vật tư dưới tồn tối thiểu và danh sách phiếu đề xuất chờ Ban Giám Đốc duyệt.',
  },
  {
    key: 'showExecutiveCommentary',
    label: 'Nhận xét điều hành, Rủi ro & Kế hoạch',
    desc: 'Điểm nổi bật, tồn đọng, kế hoạch tháng tới, phụ lục tùy chỉnh & chỉ đạo BGĐ.',
  },
  {
    key: 'showSignatureBlock',
    label: 'Khối chữ ký trình duyệt (In/PDF/HTML)',
    desc: 'Khung ký xác nhận 3 cấp: Người lập, Kiểm duyệt kỹ thuật và Phê duyệt.',
  },
];

export function buildDocumentCode(month: string): string {
  const clean = /^\d{4}-\d{2}$/.test(month) ? month : new Date().toISOString().slice(0, 7);
  return `FM-RPT-${clean}`;
}

export function getPresetSections(preset: MonthlyReportPreset): MonthlyReportSectionFlags {
  if (preset === 'executive_summary') {
    return {
      showKpiSummary: true,
      showCharts: true,
      showEnergyWaterTable: true,
      showInfrastructureHealth: true,
      showMaintenanceTickets: false,
      showSafetyCompliance: false,
      showProjects: false,
      showInventoryPurchases: false,
      showExecutiveCommentary: true,
      showSignatureBlock: true,
    };
  }
  if (preset === 'technical_no_cost') {
    return {
      showKpiSummary: true,
      showCharts: true,
      showEnergyWaterTable: true,
      showInfrastructureHealth: true,
      showMaintenanceTickets: true,
      showSafetyCompliance: true,
      showProjects: true,
      showInventoryPurchases: true,
      showExecutiveCommentary: true,
      showSignatureBlock: true,
    };
  }
  return {
    showKpiSummary: true,
    showCharts: true,
    showEnergyWaterTable: true,
    showInfrastructureHealth: true,
    showMaintenanceTickets: true,
    showSafetyCompliance: true,
    showProjects: true,
    showInventoryPurchases: true,
    showExecutiveCommentary: true,
    showSignatureBlock: true,
  };
}

export function buildDefaultFMReportConfig(month: string): MonthlyBoardReportConfig {
  return {
    preset: 'fm_standard',
    companyName: 'NHÀ MÁY SẢN XUẤT — HỆ THỐNG CƠ SỞ HẠ TẦNG',
    departmentName: 'Bộ Phận Quản Lý Cơ Sở Hạ Tầng Nhà Máy (Facility Management)',
    documentCode: buildDocumentCode(month),
    recipientTitle: 'Ban Giám Đốc Nhà Máy',
    reviewerTitle: 'Trưởng Bộ Phận Quản Lý Hạ Tầng',
    approverTitle: 'Ban Giám Đốc Phê Duyệt',
    includeFinancials: true,
    targets: {
      availabilityPct: 98,
      pmCompletionPct: 95,
      solarRatioPct: 25,
    },
    sections: getPresetSections('fm_standard'),
  };
}

export function mergeReportConfig(
  month: string,
  base?: Partial<MonthlyBoardReportConfig> | null
): MonthlyBoardReportConfig {
  const fallback = buildDefaultFMReportConfig(month);
  if (!base) return fallback;
  return {
    preset: base.preset || fallback.preset,
    companyName: base.companyName ?? fallback.companyName,
    departmentName: base.departmentName ?? fallback.departmentName,
    documentCode: base.documentCode?.trim() ? base.documentCode : buildDocumentCode(month),
    recipientTitle: base.recipientTitle ?? fallback.recipientTitle,
    reviewerTitle: base.reviewerTitle ?? fallback.reviewerTitle,
    approverTitle: base.approverTitle ?? fallback.approverTitle,
    includeFinancials: typeof base.includeFinancials === 'boolean' ? base.includeFinancials : true,
    targets: {
      availabilityPct:
        typeof base.targets?.availabilityPct === 'number'
          ? base.targets.availabilityPct
          : fallback.targets.availabilityPct,
      pmCompletionPct:
        typeof base.targets?.pmCompletionPct === 'number'
          ? base.targets.pmCompletionPct
          : fallback.targets.pmCompletionPct,
      solarRatioPct:
        typeof base.targets?.solarRatioPct === 'number'
          ? base.targets.solarRatioPct
          : fallback.targets.solarRatioPct,
    },
    sections: {
      ...fallback.sections,
      ...(base.sections || {}),
    },
  };
}

export function applyReportPreset(
  current: MonthlyBoardReportConfig,
  preset: MonthlyReportPreset
): MonthlyBoardReportConfig {
  if (preset === 'custom') {
    return { ...current, preset: 'custom' };
  }
  return {
    ...current,
    preset,
    includeFinancials: preset === 'technical_no_cost' ? false : true,
    sections: getPresetSections(preset),
  };
}

export function buildDefaultHseSummary(): MonthlyReportHseSummary {
  return {
    accidentCount: 0,
    nearMissCount: 0,
    envComplianceOk: true,
    fireSafetyNote: 'Hệ thống PCCC trực 24/7, kiểm tra định kỳ đạt chuẩn an toàn.',
  };
}

interface InfraBucketDef {
  systemKey: string;
  systemName: string;
  keywords: RegExp;
}

const INFRA_BUCKETS: InfraBucketDef[] = [
  {
    systemKey: 'electrical_solar',
    systemName: 'Hệ thống Điện & Năng lượng Mặt trời (Trạm BA / MSB / Solar)',
    keywords: /(điện|dien|solar|inverter|msb|mdb|tủ điện|biến áp|máy phát|ups|ats|tụ bù|capacitor)/i,
  },
  {
    systemKey: 'hvac_chiller',
    systemName: 'Hệ thống Lạnh & Điều hòa (Chiller / HVAC / ACMV / Cooling Tower)',
    keywords: /(chiller|hvac|acmv|ahu|fcu|điều hòa|máy lạnh|cooling|tháp giải nhiệt|thông gió|quạt hút)/i,
  },
  {
    systemKey: 'compressed_air',
    systemName: 'Hệ thống Khí nén & Áp lực (Máy nén khí / Máy sấy / Bình chứa)',
    keywords: /(khí nén|nén khí|compressor|máy sấy khí|bình chứa khí|áp lực|nồi hơi|boiler|chân không)/i,
  },
  {
    systemKey: 'water_wwtp',
    systemName: 'Hệ thống Cấp nước & Xử lý Nước thải (Bơm / RO / XLNT)',
    keywords: /(nước|nuoc|bơm|bom|pump|xlnt|nước thải|ro|lọc nước|bể chứa|thoát nước)/i,
  },
  {
    systemKey: 'fire_hse',
    systemName: 'Hệ thống PCCC, Báo cháy & An toàn Kiểm định (HSE)',
    keywords: /(pccc|chữa cháy|báo cháy|sprinkler|bình chữa cháy|chống sét|an toàn|cứu hộ|hse)/i,
  },
  {
    systemKey: 'building_civil',
    systemName: 'Hạ tầng Nhà xưởng, Chiếu sáng, Cửa cuốn & Kết cấu',
    keywords: /(nhà xưởng|mái|chiếu sáng|đèn|cửa cuốn|dock|thang máy|cầu trục|kết cấu|sàn|hạ tầng|văn phòng)/i,
  },
];

export function buildAutoInfrastructureSystems(
  equipment: Equipment[],
  tickets: Ticket[],
  maintenancePlans: MaintenancePlan[],
  safetyInspections: SafetyInspectionItem[]
): InfrastructureSystemAssessment[] {
  const openTickets = tickets.filter((t) => t.trangThai !== 'Hoàn thành' && t.trangThai !== 'Hủy');
  const overduePlans = maintenancePlans.filter((p) => p.trangThai === 'Quá hạn');
  const alertInspections = safetyInspections.filter((item) => {
    const st = getInspectionStatus(item.ngayHetHan, item.nhacTruocNgay ?? 30, item.trangThai === 'Đang kiểm định');
    return st === 'Quá hạn' || st === 'Sắp đến hạn';
  });

  const assignedEqIds = new Set<string>();

  return INFRA_BUCKETS.map((bucket, idx) => {
    const matchedEq = equipment.filter((e) => {
      const hay = `${e.tenThietBi} ${e.heThong || ''} ${e.viTri || ''} ${e.maThietBi}`.trim();
      if (idx === INFRA_BUCKETS.length - 1) {
        return bucket.keywords.test(hay) || !assignedEqIds.has(e.maThietBi);
      }
      const ok = bucket.keywords.test(hay);
      if (ok) assignedEqIds.add(e.maThietBi);
      return ok;
    });

    const matchedEqIds = new Set(matchedEq.map((e) => e.maThietBi));
    const activeCount = matchedEq.filter((e) => e.trangThai === 'Hoạt động').length;
    const issueEqCount = matchedEq.filter(
      (e) => e.trangThai === 'Đang sửa chữa' || e.trangThai === 'Bảo trì' || e.trangThai === 'Tạm dừng'
    ).length;

    const bucketOpenTickets = openTickets.filter(
      (t) =>
        (t.maThietBi && matchedEqIds.has(t.maThietBi)) ||
        bucket.keywords.test(`${t.tieuDe} ${t.moTaChiTiet || ''}`)
    );
    const bucketUrgentTickets = bucketOpenTickets.filter(
      (t) => t.mucDoUuTien === 'Khẩn cấp' || t.mucDoUuTien === 'Cao'
    );
    const bucketOverduePm = overduePlans.filter(
      (p) =>
        (p.maThietBi && matchedEqIds.has(p.maThietBi)) ||
        bucket.keywords.test(`${p.tenThietBi || ''} ${p.loaiBaoTri || ''} ${p.ghiChu || ''}`)
    );
    const bucketInspAlerts = alertInspections.filter((ins) =>
      bucket.keywords.test(`${ins.tenThietBi} ${ins.phanLoai || ''}`)
    );

    let status: InfrastructureSystemStatus = 'Ổn định';
    if (bucketUrgentTickets.length > 0 || bucketInspAlerts.some((i) => getInspectionStatus(i.ngayHetHan, i.nhacTruocNgay ?? 30, i.trangThai === 'Đang kiểm định') === 'Quá hạn')) {
      status = 'Cảnh báo';
    } else if (issueEqCount > 0 || bucketOpenTickets.length > 0 || bucketOverduePm.length > 0 || bucketInspAlerts.length > 0) {
      status = 'Cần theo dõi';
    }

    const availNote =
      matchedEq.length > 0
        ? `${activeCount}/${matchedEq.length} thiết bị vận hành ổn định (${((activeCount / matchedEq.length) * 100).toFixed(0)}%)`
        : 'Giám sát vận hành định kỳ theo checklist đầu ngày';

    const actionParts: string[] = [];
    if (bucketOpenTickets.length > 0) {
      actionParts.push(`${bucketOpenTickets.length} ticket mở`);
    }
    if (bucketOverduePm.length > 0) {
      actionParts.push(`${bucketOverduePm.length} PM quá hạn`);
    }
    if (bucketInspAlerts.length > 0) {
      actionParts.push(`${bucketInspAlerts.length} hồ sơ kiểm định cần xử lý`);
    }
    if (issueEqCount > 0) {
      actionParts.push(`${issueEqCount} thiết bị đang bảo trì/sửa chữa`);
    }

    return {
      systemKey: bucket.systemKey,
      systemName: bucket.systemName,
      status,
      availabilityNote: availNote,
      actionNote:
        actionParts.length > 0
          ? `Ưu tiên xử lý: ${actionParts.join(' · ')}`
          : 'Duy trì vận hành & bảo trì phòng ngừa theo kế hoạch.',
    };
  });
}

interface MonthlyReportCustomizerPanelProps {
  config: MonthlyBoardReportConfig;
  hseSummary: MonthlyReportHseSummary;
  selectedMonth: string;
  onChangeConfig: (next: MonthlyBoardReportConfig) => void;
  onChangeHseSummary: (next: MonthlyReportHseSummary) => void;
  onSaveAsDefault: () => void;
  onResetStandardFM: () => void;
  onClose: () => void;
}

export const MonthlyReportCustomizerPanel: React.FC<MonthlyReportCustomizerPanelProps> = ({
  config,
  hseSummary,
  selectedMonth,
  onChangeConfig,
  onChangeHseSummary,
  onSaveAsDefault,
  onResetStandardFM,
  onClose,
}) => {
  const toggleSection = (key: keyof MonthlyReportSectionFlags) => {
    onChangeConfig({
      ...config,
      preset: 'custom',
      sections: {
        ...config.sections,
        [key]: !config.sections[key],
      },
    });
  };

  const activeSectionCount = Object.values(config.sections).filter(Boolean).length;

  return (
    <div className="no-print rounded-2xl bg-white dark:bg-slate-900 border border-cyan-500/35 dark:border-cyan-500/30 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/80 dark:bg-slate-950/60">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 flex items-center justify-center shrink-0">
            <SlidersHorizontal className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Tùy Chỉnh Cấu Trúc &amp; Chuẩn Biểu Mẫu Báo Cáo Hạ Tầng Nhà Máy
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Mọi tùy chọn bên dưới được áp dụng đồng bộ khi xem trực tiếp, in PDF, xuất HTML, xuất CSV và gửi Email BGĐ ({activeSectionCount}/{SECTION_TOGGLE_ITEMS.length} mục đang hiển thị).
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onResetStandardFM}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
            <span>Mẫu chuẩn FM</span>
          </button>
          <button
            type="button"
            onClick={onSaveAsDefault}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition whitespace-nowrap cursor-pointer"
          >
            <BookmarkCheck className="w-3.5 h-3.5" />
            <span>Lưu Mặc Định Các Tháng Sau</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng tùy chỉnh"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="p-5 space-y-6">
        {/* Step 1: 4 Template Presets */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              1. Chọn Mẫu Báo Cáo Chuẩn Theo Đối Tượng Nhận
            </span>
            <button
              type="button"
              onClick={() =>
                onChangeConfig({
                  ...config,
                  preset: 'custom',
                  includeFinancials: !config.includeFinancials,
                })
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                config.includeFinancials
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
              }`}
            >
              {config.includeFinancials ? (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  <span>Đang hiển thị số liệu chi phí (VNĐ / USD)</span>
                </>
              ) : (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Đang ẩn toàn bộ số liệu chi phí</span>
                </>
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            {PRESET_DEFINITIONS.map((preset) => {
              const active = config.preset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onChangeConfig(applyReportPreset(config, preset.id))}
                  className={`text-left p-3.5 rounded-xl border transition cursor-pointer space-y-1 ${
                    active
                      ? 'border-cyan-500 bg-cyan-500/10 dark:bg-cyan-500/15 ring-1 ring-cyan-500/40'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {preset.label}
                  </div>
                  <div className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                    {preset.desc}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 2: Granular Section Toggles */}
        <div className="space-y-2.5 pt-4 border-t border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              2. Bật / Tắt Từng Phân Mục Trong Báo Cáo
            </span>
            <div className="flex items-center gap-3 text-xs">
              <button
                type="button"
                onClick={() =>
                  onChangeConfig({
                    ...config,
                    preset: 'custom',
                    sections: getPresetSections('fm_standard'),
                  })
                }
                className="font-semibold text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer"
              >
                Chọn tất cả
              </button>
              <span className="text-slate-300 dark:text-slate-700">|</span>
              <button
                type="button"
                onClick={() =>
                  onChangeConfig({
                    ...config,
                    preset: 'executive_summary',
                    sections: getPresetSections('executive_summary'),
                  })
                }
                className="font-semibold text-slate-600 dark:text-slate-400 hover:underline cursor-pointer"
              >
                Chỉ giữ mục cốt lõi BGĐ
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
            {SECTION_TOGGLE_ITEMS.map((item) => {
              const checked = config.sections[item.key];
              return (
                <label
                  key={item.key}
                  className={`flex items-start gap-2.5 p-3 rounded-xl border transition cursor-pointer ${
                    checked
                      ? 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/60'
                      : 'border-slate-200/70 dark:border-slate-800/70 bg-slate-50/50 dark:bg-slate-900/40 opacity-70'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleSection(item.key)}
                    className="mt-0.5 w-4 h-4 rounded accent-cyan-600 cursor-pointer shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {item.label}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                      {item.desc}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
        </div>

        {/* Step 3: Formal Factory FM Header Metadata + KPI Targets + HSE Indicators */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 pt-4 border-t border-slate-200 dark:border-slate-800">
          {/* Formal Header & Signature Titles */}
          <div className="xl:col-span-6 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              <Building2 className="w-3.5 h-3.5 text-cyan-500" />
              <span>3. Thông Tin Biểu Mẫu Chuẩn Bộ Phận Hạ Tầng</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="space-y-1 sm:col-span-2">
                <label className="font-semibold text-slate-600 dark:text-slate-400 block">
                  Tên Công Ty / Nhà Máy
                </label>
                <input
                  type="text"
                  value={config.companyName}
                  onChange={(e) => onChangeConfig({ ...config, companyName: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs font-semibold"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="font-semibold text-slate-600 dark:text-slate-400 block">
                  Bộ Phận Phát Hành
                </label>
                <input
                  type="text"
                  value={config.departmentName}
                  onChange={(e) => onChangeConfig({ ...config, departmentName: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-slate-600 dark:text-slate-400 block">
                  Số Hiệu Biểu Mẫu (Document Code)
                </label>
                <input
                  type="text"
                  value={config.documentCode}
                  onChange={(e) => onChangeConfig({ ...config, documentCode: e.target.value })}
                  placeholder={buildDocumentCode(selectedMonth)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-slate-600 dark:text-slate-400 block">
                  Kính Gửi (Người/Cấp Nhận)
                </label>
                <input
                  type="text"
                  value={config.recipientTitle}
                  onChange={(e) => onChangeConfig({ ...config, recipientTitle: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-slate-600 dark:text-slate-400 block">
                  Chức Danh Kiểm Duyệt (Cột 2)
                </label>
                <input
                  type="text"
                  value={config.reviewerTitle}
                  onChange={(e) => onChangeConfig({ ...config, reviewerTitle: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-slate-600 dark:text-slate-400 block">
                  Chức Danh Phê Duyệt (Cột 3)
                </label>
                <input
                  type="text"
                  value={config.approverTitle}
                  onChange={(e) => onChangeConfig({ ...config, approverTitle: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs"
                />
              </div>
            </div>
          </div>

          {/* KPI Targets + HSE Indicators */}
          <div className="xl:col-span-6 space-y-4">
            <div className="space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                <Target className="w-3.5 h-3.5 text-indigo-500" />
                <span>4. Ngưỡng Mục Tiêu KPI Chuẩn Hạ Tầng (Benchmark)</span>
              </div>
              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="space-y-1">
                  <label className="font-semibold text-slate-600 dark:text-slate-400 block">
                    Độ sẵn sàng (%)
                  </label>
                  <input
                    type="number"
                    min={50}
                    max={100}
                    step={0.5}
                    value={config.targets.availabilityPct}
                    onChange={(e) =>
                      onChangeConfig({
                        ...config,
                        targets: {
                          ...config.targets,
                          availabilityPct: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                        },
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs font-mono tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-slate-600 dark:text-slate-400 block">
                    Hoàn thành PM (%)
                  </label>
                  <input
                    type="number"
                    min={50}
                    max={100}
                    step={1}
                    value={config.targets.pmCompletionPct}
                    onChange={(e) =>
                      onChangeConfig({
                        ...config,
                        targets: {
                          ...config.targets,
                          pmCompletionPct: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                        },
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs font-mono tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-slate-600 dark:text-slate-400 block">
                    Tỷ lệ Solar (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    value={config.targets.solarRatioPct}
                    onChange={(e) =>
                      onChangeConfig({
                        ...config,
                        targets: {
                          ...config.targets,
                          solarRatioPct: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                        },
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs font-mono tabular-nums"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                <span>5. Chỉ Số An Toàn HSE &amp; Môi Trường Trong Kỳ</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="space-y-1">
                  <label className="font-semibold text-slate-600 dark:text-slate-400 block">
                    Tai nạn lao động (vụ)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={hseSummary.accidentCount}
                    onChange={(e) =>
                      onChangeHseSummary({
                        ...hseSummary,
                        accidentCount: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs font-mono tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-slate-600 dark:text-slate-400 block">
                    Sự cố suýt xảy ra (vụ)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={hseSummary.nearMissCount}
                    onChange={(e) =>
                      onChangeHseSummary({
                        ...hseSummary,
                        nearMissCount: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs font-mono tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-slate-600 dark:text-slate-400 block">
                    Tuân thủ Môi trường/PCCC
                  </label>
                  <select
                    value={hseSummary.envComplianceOk ? 'ok' : 'issue'}
                    onChange={(e) =>
                      onChangeHseSummary({
                        ...hseSummary,
                        envComplianceOk: e.target.value === 'ok',
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs font-semibold"
                  >
                    <option value="ok">Đạt chuẩn (Không vi phạm)</option>
                    <option value="issue">Cần khắc phục tồn đọng</option>
                  </select>
                </div>
              </div>
              <div className="space-y-1 text-xs">
                <label className="font-semibold text-slate-600 dark:text-slate-400 block">
                  Ghi chú tình trạng PCCC / Quan trắc / Diễn tập an toàn
                </label>
                <input
                  type="text"
                  value={hseSummary.fireSafetyNote}
                  onChange={(e) =>
                    onChangeHseSummary({
                      ...hseSummary,
                      fireSafetyNote: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
