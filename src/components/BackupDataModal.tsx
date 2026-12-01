import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useCMMS } from '../context/CMMSContext';
import { canAccessBackup } from '../utils/cmmsLogic';
import { exportCombinedMaintenanceWorkbook } from '../utils/excelExport';
import { generateInitialDataTsSource } from '../utils/codeExport';
import {
  X,
  Database,
  Download,
  Upload,
  Calendar,
  Clock,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  HardDrive,
  Cloud,
  FileSpreadsheet,
  FileCode2,
  Copy,
  Check,
  Send,
  ShieldCheck,
  FolderOpen,
  History,
  Loader2,
  Save,
} from 'lucide-react';

interface BackupDataModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface BackupScheduleConfig {
  enabled: boolean;
  frequency: 'daily' | 'weekly' | 'monthly';
  time: string; // "17:30"
  lastBackupDate?: string;
}

interface LocalSnapshot {
  id: string;
  timestamp: string;
  sizeKb: number;
  recordSummary: string;
  data: any;
}

type PendingConfirmAction = { type: 'restore_snapshot'; snapshot: LocalSnapshot };

interface GDriveBackupHistoryItem {
  id: string;
  timestamp: string;
  mode: 'manual_push' | 'scheduled_push' | 'apps_script_pull';
  status: 'success' | 'error';
  fileName?: string;
  fileUrl?: string;
  sizeKb?: number;
  triggeredBy: string;
  message: string;
}

interface GDriveBackupStatusResponse {
  ok: boolean;
  env: {
    webhookConfigured: boolean;
    webhookValid: boolean;
    webhookError: string | null;
    secretConfigured: boolean;
    secretLengthOk: boolean;
    readyForPush: boolean;
    readyForPull: boolean;
  };
  hasServerSnapshot: boolean;
  workspaceRevision: number;
  workspaceUpdatedAt: string | null;
  state: {
    autoEnabled: boolean;
    includeModuleExcels?: boolean;
    frequency: 'daily' | 'weekly' | 'monthly';
    time: string;
    retentionCount: number;
    lastScheduledRunKey: string | null;
    lastBackupAt: string | null;
    lastBackupStatus: 'idle' | 'success' | 'error';
    lastBackupMode: 'manual_push' | 'scheduled_push' | 'apps_script_pull' | null;
    lastBackupFileName: string | null;
    lastBackupFileUrl: string | null;
    lastBackupSizeKb: number | null;
    lastBackupMessage: string | null;
    history: GDriveBackupHistoryItem[];
  };
}

function extractDriveFolderId(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return 'DAN_FOLDER_ID_GOOGLE_DRIVE_CUA_BAN';
  const match = trimmed.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (match && match[1]) return match[1];
  const idParam = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idParam && idParam[1]) return idParam[1];
  const cleaned = trimmed.replace(/[^a-zA-Z0-9_-]/g, '');
  return cleaned || 'DAN_FOLDER_ID_GOOGLE_DRIVE_CUA_BAN';
}

function isSafeDriveUrl(url?: string | null): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && parsed.hostname.toLowerCase() === 'drive.google.com';
  } catch {
    return false;
  }
}

function buildGoogleAppsScriptSource(params: {
  folderId: string;
  appUrl: string;
  retentionCount: number;
}): string {
  const safeFolderId = params.folderId.replace(/['"\\]/g, '');
  const safeAppUrl = params.appUrl.trim().replace(/\/+$/, '').replace(/['"\\]/g, '');
  const keepCount = Math.min(100, Math.max(5, Math.round(params.retentionCount || 30)));
  return `/**
 * FACILITY SYSTEM MANAGEMENT — TỰ ĐỘNG SAO LƯU 24/7 LÊN GOOGLE DRIVE
 * Lưu đồng thời: 1 file JSON khôi phục toàn hệ thống + 6 file Excel (.xlsx) từng phân hệ
 * Hỗ trợ cả 2 chế độ:
 * 1) Push từ App/Server (bấm nút "Sao lưu lên Drive ngay" hoặc lịch máy chủ)
 * 2) Pull tự động theo Trigger Google Apps Script (chạy 24/7 kể cả khi Render Free ngủ đông)
 */
const CONFIG = {
  // ID thư mục Google Drive đích (lấy từ link https://drive.google.com/drive/folders/<FOLDER_ID>)
  FOLDER_ID: '${safeFolderId}',
  // URL ứng dụng của bạn trên Render (không có dấu / ở cuối)
  APP_URL: '${safeAppUrl}',
  // Mã bí mật (>= 16 ký tự) — đặt GIỐNG HỆT biến GDRIVE_BACKUP_SECRET trên Render
  BACKUP_SECRET: 'THAY_BANG_MA_BI_MAT_IT_NHAT_16_KY_TU',
  // Số đợt backup gần nhất giữ lại trong thư mục Drive (tự xóa bản cũ hơn)
  MAX_FILES_TO_KEEP: ${keepCount},
  // true: gom 1 file JSON + 6 file Excel của mỗi lần sao lưu vào 1 thư mục con theo ngày giờ (khuyên dùng)
  // false: lưu phẳng tất cả file trực tiếp vào thư mục gốc
  USE_DATE_SUBFOLDER: true,
};

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function getTargetFolder_() {
  if (!CONFIG.FOLDER_ID || CONFIG.FOLDER_ID.indexOf('DAN_FOLDER_ID') === 0) {
    throw new Error('Chưa điền FOLDER_ID thư mục Google Drive trong CONFIG.');
  }
  return DriveApp.getFolderById(CONFIG.FOLDER_ID);
}

function pruneOldBackups_(rootFolder, maxKeep) {
  let pruned = 0;

  if (CONFIG.USE_DATE_SUBFOLDER) {
    const folders = [];
    const fIter = rootFolder.getFolders();
    while (fIter.hasNext()) {
      const sub = fIter.next();
      if (/^FSM_BACKUP_/i.test(sub.getName())) {
        folders.push({ item: sub, created: sub.getDateCreated().getTime() });
      }
    }
    folders.sort(function (a, b) {
      return b.created - a.created;
    });
    for (let i = maxKeep; i < folders.length; i++) {
      folders[i].item.setTrashed(true);
      pruned++;
    }
  }

  // Dọn các file JSON / Excel lưu phẳng (nếu có)
  const flatJson = [];
  const fileIter = rootFolder.getFiles();
  while (fileIter.hasNext()) {
    const f = fileIter.next();
    if (/^FSM_(FULL|AUTO)_BACKUP_.*\\.json$/i.test(f.getName())) {
      flatJson.push({ item: f, created: f.getDateCreated().getTime() });
    }
  }
  flatJson.sort(function (a, b) {
    return b.created - a.created;
  });
  for (let j = maxKeep; j < flatJson.length; j++) {
    flatJson[j].item.setTrashed(true);
    pruned++;
  }

  return pruned;
}

function saveBackupBundle_(rootFolder, fileName, jsonText, excelFiles, bundleStamp, maxKeep) {
  const stamp = bundleStamp || Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd_HH-mm');
  const destFolder = CONFIG.USE_DATE_SUBFOLDER
    ? rootFolder.createFolder('FSM_BACKUP_' + stamp)
    : rootFolder;

  const jsonFile = destFolder.createFile(fileName, jsonText, MimeType.PLAIN_TEXT);
  let excelCount = 0;
  let totalBytes = jsonFile.getSize();

  if (Array.isArray(excelFiles)) {
    for (let i = 0; i < excelFiles.length; i++) {
      const ex = excelFiles[i];
      if (!ex || !ex.fileName || !ex.base64) continue;
      const bytes = Utilities.base64Decode(ex.base64);
      const blob = Utilities.newBlob(bytes, XLSX_MIME, ex.fileName);
      const createdExcel = destFolder.createFile(blob);
      totalBytes += createdExcel.getSize();
      excelCount++;
    }
  }

  const prunedCount = pruneOldBackups_(rootFolder, Math.max(5, Math.min(100, maxKeep)));
  return {
    fileId: CONFIG.USE_DATE_SUBFOLDER ? destFolder.getId() : jsonFile.getId(),
    fileName: CONFIG.USE_DATE_SUBFOLDER ? destFolder.getName() : jsonFile.getName(),
    fileUrl: CONFIG.USE_DATE_SUBFOLDER ? destFolder.getUrl() : jsonFile.getUrl(),
    excelCount: excelCount,
    sizeKb: Math.max(1, Math.round(totalBytes / 1024)),
    prunedCount: prunedCount,
  };
}

// CHẾ ĐỘ 1: Nhận bản sao lưu đẩy từ App/Server (Deploy -> New deployment -> Web app)
function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!body.secret || body.secret !== CONFIG.BACKUP_SECRET) {
      return ContentService.createTextOutput(
        JSON.stringify({ ok: false, error: 'Sai mã xác thực BACKUP_SECRET.' })
      ).setMimeType(ContentService.MimeType.JSON);
    }
    if (!body.backupJson) {
      return ContentService.createTextOutput(
        JSON.stringify({ ok: false, error: 'Thiếu nội dung dữ liệu backupJson.' })
      ).setMimeType(ContentService.MimeType.JSON);
    }

    const rootFolder = getTargetFolder_();
    const stamp = body.bundleStamp || Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd_HH-mm');
    const fileName = body.fileName || ('FSM_FULL_BACKUP_' + stamp + '.json');
    const keep = Number(body.retentionCount) || CONFIG.MAX_FILES_TO_KEEP;
    const saved = saveBackupBundle_(rootFolder, fileName, body.backupJson, body.excelFiles || [], stamp, keep);

    return ContentService.createTextOutput(
      JSON.stringify({
        ok: true,
        fileId: saved.fileId,
        fileName: saved.fileName,
        fileUrl: saved.fileUrl,
        excelCount: saved.excelCount,
        sizeKb: saved.sizeKb,
        prunedCount: saved.prunedCount,
      })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: String(err && err.message ? err.message : err) })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}

// CHẾ ĐỘ 2: Tự động kéo backup theo lịch (Gắn Trigger -> Time-driven -> Day timer -> 23h-00h)
// Chạy 24/7 ngay cả khi Render gói Free đang ngủ đông
function scheduledPullBackup() {
  const endpoint = CONFIG.APP_URL.replace(/\\/+$/, '') + '/api/backup/gdrive/pull';
  const options = {
    method: 'get',
    headers: { 'X-Backup-Secret': CONFIG.BACKUP_SECRET },
    muteHttpExceptions: true,
  };

  // Thử tối đa 2 lần để đánh thức Render Free nếu server đang ngủ đông
  let response = UrlFetchApp.fetch(endpoint, options);
  if (response.getResponseCode() >= 500) {
    Utilities.sleep(15000);
    response = UrlFetchApp.fetch(endpoint, options);
  }

  const statusCode = response.getResponseCode();
  const payload = JSON.parse(response.getContentText() || '{}');
  if (statusCode !== 200 || !payload.ok || !payload.backup) {
    throw new Error('Lỗi kéo sao lưu (HTTP ' + statusCode + '): ' + (payload.error || 'Không rõ nguyên nhân'));
  }

  const rootFolder = getTargetFolder_();
  const stamp = payload.bundleStamp || Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd_HH-mm');
  const fileName = payload.fileName || ('FSM_AUTO_BACKUP_' + stamp + '.json');
  const jsonText = JSON.stringify(payload.backup, null, 2);
  const keep = Number(payload.retentionCount) || CONFIG.MAX_FILES_TO_KEEP;
  const saved = saveBackupBundle_(rootFolder, fileName, jsonText, payload.excelFiles || [], stamp, keep);

  Logger.log(
    'Backup thành công: ' +
      saved.fileName +
      ' (+ ' +
      saved.excelCount +
      ' file Excel, ' +
      saved.sizeKb +
      ' KB) • Đã dọn ' +
      saved.prunedCount +
      ' bản cũ.'
  );
}`;
}

export const BackupDataModal: React.FC<BackupDataModalProps> = ({
  isOpen,
  onClose,
}) => {
  const {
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
    documents,
    projects,
    safetyInspections,
    tools,
    toolLogs,
    dailyAreaChecks,
    purchaseRequests,
    morningCheckTemplates,
    monthlyBoardReports,
    auditLogs,
    tariffConfig,
    emailConfig,
    emailLogs,
    restoreFullBackup,
    getServerAuthHeaders,
    addAuditLog,
    currentUser,
  } = useCMMS();

  const [activeTab, setActiveTab] = useState<'backup' | 'drive' | 'schedule' | 'restore'>('backup');
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [restoreSuccess, setRestoreSuccess] = useState<string | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmAction | null>(null);

  // Automated Google Drive Backup (Server + Google Apps Script) state
  const [gdriveStatus, setGdriveStatus] = useState<GDriveBackupStatusResponse | null>(null);
  const [gdriveLoading, setGdriveLoading] = useState(false);
  const [gdriveTriggering, setGdriveTriggering] = useState(false);
  const [gdriveSavingConfig, setGdriveSavingConfig] = useState(false);
  const [gdriveNotice, setGdriveNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [gdriveAutoEnabled, setGdriveAutoEnabled] = useState(true);
  const [gdriveIncludeExcels, setGdriveIncludeExcels] = useState(true);
  const [gdriveFrequency, setGdriveFrequency] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [gdriveTime, setGdriveTime] = useState('23:00');
  const [gdriveRetention, setGdriveRetention] = useState(30);
  const [folderIdInput, setFolderIdInput] = useState('');
  const [appUrlInput, setAppUrlInput] = useState(() => {
    if (typeof window !== 'undefined' && window.location.origin.includes('onrender.com')) {
      return window.location.origin;
    }
    return 'https://khiem-huynh.onrender.com';
  });

  // Schedule config state
  const [scheduleConfig, setScheduleConfig] = useState<BackupScheduleConfig>(() => {
    try {
      const saved = localStorage.getItem('cmms_backup_schedule');
      return saved
        ? JSON.parse(saved)
        : {
            enabled: true,
            frequency: 'daily',
            time: '17:30',
            lastBackupDate: new Date().toISOString().slice(0, 10),
          };
    } catch {
      return { enabled: true, frequency: 'daily', time: '17:30' };
    }
  });

  // Local Snapshots state
  const [snapshots, setSnapshots] = useState<LocalSnapshot[]>(() => {
    try {
      const saved = localStorage.getItem('cmms_backup_snapshots');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    localStorage.setItem('cmms_backup_schedule', JSON.stringify(scheduleConfig));
  }, [scheduleConfig]);

  useEffect(() => {
    localStorage.setItem('cmms_backup_snapshots', JSON.stringify(snapshots));
  }, [snapshots]);

  const fetchGDriveStatus = async () => {
    setGdriveLoading(true);
    try {
      const res = await fetch('/api/backup/gdrive/status', {
        method: 'GET',
        credentials: 'include',
        headers: getServerAuthHeaders(false),
      });
      if (!res.ok) return;
      const data = (await res.json()) as GDriveBackupStatusResponse;
      if (data.ok && data.state) {
        setGdriveStatus(data);
        setGdriveAutoEnabled(data.state.autoEnabled);
        setGdriveIncludeExcels(data.state.includeModuleExcels !== false);
        setGdriveFrequency(data.state.frequency);
        setGdriveTime(data.state.time);
        setGdriveRetention(data.state.retentionCount);
      }
    } catch {
      // Non-blocking when offline
    } finally {
      setGdriveLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && canAccessBackup(currentUser) && (activeTab === 'drive' || activeTab === 'schedule')) {
      void fetchGDriveStatus();
    }
  }, [isOpen, activeTab]);

  if (!isOpen || !canAccessBackup(currentUser)) return null;

  // Generate full backup payload
  const createBackupData = () => {
    return {
      version: 'FSM_BACKUP_V1',
      exportedAt: new Date().toISOString(),
      metadata: {
        totalTickets: tickets.length,
        totalSpareParts: spareParts.length,
        totalEquipment: equipment.length,
        totalPower10Days: power10Days.length,
        totalWaterMonths: waterMonthly.length,
        totalEmployees: employees.length,
        totalMeterReadings: meterReadings.length,
        totalDocuments: documents.length,
        totalProjects: projects.length,
        totalSafetyInspections: safetyInspections.length,
        totalTools: tools.length,
      },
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
      documents,
      projects,
      safetyInspections,
      tools,
      toolLogs,
      dailyAreaChecks,
      purchaseRequests,
      morningCheckTemplates,
      monthlyBoardReports,
      auditLogs,
      tariffConfig,
      emailConfig,
      emailLogs,
    };
  };

  const handleSaveGDriveSchedule = async () => {
    setGdriveSavingConfig(true);
    setGdriveNotice(null);
    try {
      const res = await fetch('/api/backup/gdrive/config', {
        method: 'POST',
        credentials: 'include',
        headers: getServerAuthHeaders(true),
        body: JSON.stringify({
          autoEnabled: gdriveAutoEnabled,
          includeModuleExcels: gdriveIncludeExcels,
          frequency: gdriveFrequency,
          time: gdriveTime,
          retentionCount: gdriveRetention,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
        env?: GDriveBackupStatusResponse['env'];
        state?: GDriveBackupStatusResponse['state'];
      };
      if (!res.ok || !data.ok) {
        setGdriveNotice({
          type: 'error',
          text: data.error || 'Không thể lưu lịch tự động sao lưu Google Drive.',
        });
        return;
      }
      if (data.state && data.env) {
        setGdriveStatus((prev) =>
          prev
            ? { ...prev, env: data.env!, state: data.state! }
            : {
                ok: true,
                env: data.env!,
                hasServerSnapshot: true,
                workspaceRevision: 0,
                workspaceUpdatedAt: null,
                state: data.state!,
              }
        );
      }
      setGdriveNotice({
        type: 'success',
        text: data.message || 'Đã lưu lịch tự động sao lưu Google Drive trên máy chủ.',
      });
      addAuditLog(
        'Cập nhật',
        'Sao Lưu Google Drive',
        'Lịch tự động',
        `${gdriveAutoEnabled ? 'BẬT' : 'TẮT'} sao lưu tự động (${gdriveFrequency} lúc ${gdriveTime}, giữ ${gdriveRetention} bản)`
      );
    } catch (err) {
      setGdriveNotice({
        type: 'error',
        text: `Lỗi kết nối máy chủ: ${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      setGdriveSavingConfig(false);
    }
  };

  const handleTriggerGDriveBackupNow = async () => {
    setGdriveTriggering(true);
    setGdriveNotice(null);
    try {
      const res = await fetch('/api/backup/gdrive/trigger', {
        method: 'POST',
        credentials: 'include',
        headers: getServerAuthHeaders(true),
        body: JSON.stringify({
          backupSnapshot: createBackupData(),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
        fileName?: string;
        sizeKb?: number;
        env?: GDriveBackupStatusResponse['env'];
        state?: GDriveBackupStatusResponse['state'];
      };
      if (data.state && data.env) {
        setGdriveStatus((prev) =>
          prev
            ? { ...prev, env: data.env!, state: data.state! }
            : {
                ok: true,
                env: data.env!,
                hasServerSnapshot: true,
                workspaceRevision: 0,
                workspaceUpdatedAt: null,
                state: data.state!,
              }
        );
      }
      if (!res.ok || !data.ok) {
        setGdriveNotice({
          type: 'error',
          text: data.error || 'Không thể đẩy bản sao lưu lên Google Drive.',
        });
        return;
      }
      setGdriveNotice({
        type: 'success',
        text: data.message || 'Đã sao lưu toàn bộ dữ liệu lên Google Drive thành công!',
      });
      addAuditLog(
        'Cập nhật',
        'Sao Lưu Google Drive',
        data.fileName || 'Google Drive',
        data.message || 'Đẩy bản sao lưu JSON lên Google Drive thành công'
      );
    } catch (err) {
      setGdriveNotice({
        type: 'error',
        text: `Lỗi kết nối máy chủ: ${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      setGdriveTriggering(false);
    }
  };

  const resolvedFolderId = extractDriveFolderId(folderIdInput);
  const generatedAppsScript = buildGoogleAppsScriptSource({
    folderId: resolvedFolderId,
    appUrl: appUrlInput || 'https://khiem-huynh.onrender.com',
    retentionCount: gdriveRetention,
  });

  const handleCopyAppsScript = () => {
    navigator.clipboard.writeText(generatedAppsScript);
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 2500);
  };

  // Execute confirmed snapshot restore action
  const handleExecuteConfirmedAction = () => {
    if (!pendingConfirm) return;
    setRestoreSuccess(null);
    setRestoreError(null);

    const ok = restoreFullBackup(pendingConfirm.snapshot.data);
    if (ok) {
      setRestoreSuccess(
        `Đã khôi phục thành công bản sao lưu lúc ${pendingConfirm.snapshot.timestamp}!`
      );
    } else {
      setRestoreError('Không thể khôi phục dữ liệu từ snapshot này.');
    }
    setPendingConfirm(null);
  };

  // 1-Click Download full JSON backup to user's computer
  const handleDownloadFullBackup = () => {
    const backupObj = createBackupData();
    const jsonStr = JSON.stringify(backupObj, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const dateStr = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 16);
    const link = document.createElement('a');
    link.href = url;
    link.download = `FSM_FULL_BACKUP_${dateStr}.json`;
    link.click();
    URL.revokeObjectURL(url);

    // Save snapshot to local snapshot history
    const sizeKb = Math.round(jsonStr.length / 1024);
    const summary = `${tickets.length} Tickets • ${projects.length} Dự án • ${power10Days.length} Kỳ điện • ${waterMonthly.length} Nước • ${spareParts.length} Vật tư`;
    const newSnapshot: LocalSnapshot = {
      id: `SNP-${Date.now()}`,
      timestamp: new Date().toLocaleString('vi-VN'),
      sizeKb,
      recordSummary: summary,
      data: backupObj,
    };
    setSnapshots((prev) => [newSnapshot, ...prev.slice(0, 4)]);

    addAuditLog('Cập nhật', 'Sao Lưu Dữ Liệu', 'Toàn bộ hệ thống', `Xuất file backup về máy tính (${sizeKb} KB)`);
  };

  // 1-Click Export live Cloud/App state directly as src/data/initialData.ts
  const handleDownloadInitialDataTs = () => {
    const tsSource = generateInitialDataTsSource({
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
      emailConfig,
      emailLogs,
      documents,
      projects,
      safetyInspections,
      tools,
      toolLogs,
    });
    const blob = new Blob([tsSource], { type: 'text/typescript;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'initialData.ts';
    link.click();
    URL.revokeObjectURL(url);

    const sizeKb = Math.round(tsSource.length / 1024);
    addAuditLog(
      'Cập nhật',
      'Đồng Bộ Code',
      'initialData.ts',
      `Xuất file TypeScript initialData.ts từ dữ liệu Cloud (${sizeKb} KB)`
    );
  };

  // Export specific module to CSV
  const handleExportModuleCSV = (moduleName: 'tickets' | 'power10' | 'water' | 'spares' | 'equipment') => {
    let headers: string[] = [];
    let rows: (string | number)[][] = [];
    const filename = `FSM_${moduleName}_${new Date().toISOString().slice(0, 10)}.csv`;

    if (moduleName === 'tickets') {
      headers = ['Mã Ticket', 'Tiêu Đề', 'Mức Độ', 'Trạng Thái', 'Người Phụ Trách', 'Người Lập', 'Ngày Tạo', 'Ngày Hoàn Thành', 'Mô Tả'];
      rows = tickets.map((t) => [t.maTicket, `"${t.tieuDe}"`, t.mucDoUuTien, t.trangThai, `"${t.nguoiPhuTrach}"`, `"${t.nguoiLap}"`, t.ngayTao, t.ngayHoanThanh || '', `"${t.moTaChiTiet}"`]);
    } else if (moduleName === 'power10') {
      headers = ['Chu Kỳ', 'Từ Ngày', 'Đến Ngày', 'Ngày Làm Việc', 'Loại Ca', 'Tổng EVN', 'Tổng Solar', 'Tổng kWh', 'TB/Ngày', 'Người Chốt'];
      rows = power10Days.map((p) => [p.chuKy, p.tuNgay, p.denNgay, p.ngayLamViec, p.loaiCa, p.evnBT + p.evnCD + p.evnTD, p.solarBT + p.solarCD, p.evnBT + p.evnCD + p.evnTD + p.solarBT + p.solarCD, p.tbNgayKwh, `"${p.nguoiChot}"`]);
    } else if (moduleName === 'water') {
      headers = ['Tháng', 'Nước Cấp (m3)', 'Nước Thải 80% (m3)', 'Tiền Nước Cấp (VND)', 'Tiền Nước Cấp (USD)', 'Phí Nước Thải (VND)', 'Phí Nước Thải (USD)'];
      rows = waterMonthly.map((w) => [w.month, w.waterM3, Math.round(w.waterM3 * 0.8 * 10) / 10, w.waterVND, w.waterUSD, w.sewageVND, w.sewageUSD]);
    } else if (moduleName === 'spares') {
      headers = ['Mã Vật Tư', 'Tên Vật Tư', 'Thiết Bị Sử Dụng', 'Đơn Vị', 'Tồn Thực Tế', 'Tồn Tối Thiểu', 'Đơn Giá (VND)', 'Vị Trí Lưu'];
      rows = spareParts.map((s) => [s.maVatTu, `"${s.tenVatTu}"`, `"${s.tenThietBiSuDung}"`, s.donViTinh, s.tonThucTe, s.tonToiThieu, s.donGia, `"${s.viTriLuu}"`]);
    } else if (moduleName === 'equipment') {
      headers = ['Mã Thiết Bị', 'Tên Thiết Bị', 'Hệ Thống', 'Trạng Thái', 'Vị Trí', 'Mức Độ Rủi Ro', 'Tần Suất Bảo Trì'];
      rows = equipment.map((e) => [e.maThietBi, `"${e.tenThietBi}"`, e.heThong, e.trangThai, `"${e.viTri}"`, e.mucDoRuiRo, e.tanSuat]);
    }

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  // Restore handler from uploaded JSON file
  const handleFileRestore = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setRestoreSuccess(null);
    setRestoreError(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        const ok = restoreFullBackup(parsed);
        if (ok) {
          setRestoreSuccess(`Đã khôi phục thành công toàn bộ hệ thống từ file "${file.name}"!`);
        } else {
          setRestoreError('File không đúng định dạng dữ liệu FACILITY SYSTEM MANAGEMENT hợp lệ.');
        }
      } catch (err) {
        setRestoreError(`Lỗi đọc file JSON: ${err instanceof Error ? err.message : String(err)}`);
      }
    };
    reader.readAsText(file);
  };

  // Copy Google Drive link
  const handleCopyDriveLink = () => {
    navigator.clipboard.writeText('https://drive.google.com');
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const modalNode = (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 dark:bg-black/80 backdrop-blur-sm p-4 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 my-auto"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-tr from-cyan-600 to-blue-600 text-white shadow-md">
              <Database className="w-5 h-5" />
            </span>
            <div>
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">
                Trung Tâm Sao Lưu &amp; Khôi Phục Dữ Liệu Hệ Thống
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Lưu trữ an toàn trên trình duyệt • Xuất file JSON / Excel / CSV • Sao lưu thủ công
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-xl p-2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Buttons */}
        <div className="flex items-center border-b border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-950/40 p-2 gap-1.5 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('backup')}
            className={`py-2 px-3.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 ${
              activeTab === 'backup'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800/60'
            }`}
          >
            <HardDrive className="w-3.5 h-3.5" />
            Xuất File Backup
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('drive')}
            className={`py-2 px-3.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 ${
              activeTab === 'drive'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800/60'
            }`}
          >
            <Cloud className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-300" />
            Google Drive Tự Động 24/7
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('schedule')}
            className={`py-2 px-3.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 ${
              activeTab === 'schedule'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800/60'
            }`}
          >
            <Calendar className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300" />
            Lịch &amp; Snapshot
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('restore')}
            className={`py-2 px-3.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 ${
              activeTab === 'restore'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800/60'
            }`}
          >
            <Upload className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300" />
            Khôi Phục File JSON
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5 max-h-[76vh] overflow-y-auto">
          {/* Success / Error notification */}
          {restoreSuccess && (
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{restoreSuccess}</span>
            </div>
          )}
          {restoreError && (
            <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-300 dark:border-rose-500/30 text-rose-800 dark:text-rose-300 text-xs font-semibold flex items-center gap-2.5">
              <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
              <span className="break-words">{restoreError}</span>
            </div>
          )}

          {/* TAB 1: XUẤT FILE MÁY TÍNH */}
          {activeTab === 'backup' && (
            <div className="space-y-5">
              {/* Main Full Backup Button */}
              <div className="p-5 rounded-2xl bg-gradient-to-r from-blue-950/50 via-slate-900 to-indigo-950/40 border border-blue-500/40 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-400 bg-cyan-950/60 px-2.5 py-0.5 rounded border border-cyan-800/60">
                      Đầy Đủ 100% Cơ Sở Dữ Liệu
                    </span>
                    <h4 className="text-base font-bold text-slate-100 mt-1">
                      Xuất File Sao Lưu Toàn Bộ Hệ Thống (.JSON)
                    </h4>
                    <p className="text-xs text-slate-400">
                      Gói đầy đủ Tickets, Điện 10 ngày, Nước tháng, Vật tư phụ tùng, Thiết bị, Kiểm định, Dụng cụ, Nhân viên và Cấu hình đơn giá.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadFullBackup}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:brightness-110 text-white font-bold text-xs shadow-lg shadow-blue-600/30 transition shrink-0"
                  >
                    <Download className="w-4 h-4" />
                    Tải Về Máy Tính Ngay
                  </button>
                </div>

                <div className="pt-2 border-t border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                  <div className="text-slate-300">
                    <span className="text-slate-400 text-[10px] block">Sự vụ Tickets:</span>
                    <strong className="text-amber-400">{tickets.length} bản ghi</strong>
                  </div>
                  <div className="text-slate-300">
                    <span className="text-slate-400 text-[10px] block">Điện 10 ngày:</span>
                    <strong className="text-cyan-400">{power10Days.length} chu kỳ</strong>
                  </div>
                  <div className="text-slate-300">
                    <span className="text-slate-400 text-[10px] block">Nước tháng:</span>
                    <strong className="text-emerald-400">{waterMonthly.length} tháng</strong>
                  </div>
                  <div className="text-slate-300">
                    <span className="text-slate-400 text-[10px] block">Vật tư &amp; Thiết bị &amp; TL:</span>
                    <strong className="text-indigo-400">
                      {spareParts.length + equipment.length + documents.length} mục
                    </strong>
                  </div>
                </div>
              </div>

              {/* Export Code initialData.ts */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <FileCode2 className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
                    <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      Đồng Bộ Dữ Liệu App Đã Publish Về Code (initialData.ts)
                    </h4>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                    Tải xuống toàn bộ dữ liệu thực tế hiện tại dưới dạng file mã nguồn TypeScript chuẩn (<code className="font-mono text-cyan-700 dark:text-cyan-300">initialData.ts</code>) để cập nhật dữ liệu gốc trước khi phát triển tính năng mới.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadInitialDataTs}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-cyan-600 hover:bg-slate-800 dark:hover:bg-cyan-500 text-white font-bold text-xs shadow-sm transition shrink-0"
                >
                  <FileCode2 className="w-4 h-4" />
                  Tải initialData.ts
                </button>
              </div>

              {/* Export Specific Module to Excel / CSV */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide flex items-center gap-1.5">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Xuất Từng Phân Hệ Dữ Liệu Ra File Excel / CSV
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      exportCombinedMaintenanceWorkbook({
                        plans: maintenancePlans,
                        history: maintenanceHistory,
                        tickets,
                        equipment,
                        meta: {
                          exportedBy: currentUser.tenNhanVien,
                          includePrintLayout: true,
                          filterNote: 'Toàn bộ dữ liệu bảo trì & sửa chữa',
                        },
                      });
                      addAuditLog(
                        'Cập nhật',
                        'Sao Lưu & Xuất Excel',
                        'Bảo trì & Sửa chữa (.xlsx)',
                        'Xuất sổ tay Excel tổng hợp 4 sheet bảo trì và lịch sử sửa chữa'
                      );
                    }}
                    className="sm:col-span-2 p-3 rounded-xl bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/40 text-left transition flex items-center justify-between group"
                  >
                    <div>
                      <div className="text-xs font-bold text-emerald-800 dark:text-emerald-300 transition">
                        Báo Cáo Bảo Trì &amp; Lịch Sử Sửa Chữa (Excel .xlsx 4 Sheets)
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 font-mono">
                        {maintenanceHistory.length} lịch sử • {maintenancePlans.length} kế hoạch • {tickets.length} tickets sửa chữa
                      </div>
                    </div>
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleExportModuleCSV('tickets')}
                    className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/50 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/70 text-left transition flex items-center justify-between group"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-800 dark:text-slate-200 group-hover:text-cyan-700 dark:group-hover:text-cyan-400 transition">
                        Bảng Sự Vụ &amp; Tickets Bảo Trì
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-400 font-mono">
                        {tickets.length} tickets đầy đủ người phụ trách, kết quả
                      </div>
                    </div>
                    <Download className="w-4 h-4 text-slate-500 dark:text-slate-400 group-hover:text-cyan-600 dark:group-hover:text-cyan-400 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleExportModuleCSV('power10')}
                    className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/50 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/70 text-left transition flex items-center justify-between group"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-800 dark:text-slate-200 group-hover:text-cyan-700 dark:group-hover:text-cyan-400 transition">
                        Bảng Điện 10 Ngày (Sheet Dien_10_Ngay)
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-400 font-mono">
                        {power10Days.length} chu kỳ đầy đủ 3 giá EVN, Solar
                      </div>
                    </div>
                    <Download className="w-4 h-4 text-slate-500 dark:text-slate-400 group-hover:text-cyan-600 dark:group-hover:text-cyan-400 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleExportModuleCSV('water')}
                    className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/50 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/70 text-left transition flex items-center justify-between group"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-800 dark:text-slate-200 group-hover:text-cyan-700 dark:group-hover:text-cyan-400 transition">
                        Bảng Nước Hàng Tháng (Sheet Nuoc_month)
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-400 font-mono">
                        {waterMonthly.length} tháng cấp, thải 80% &amp; chi phí USD
                      </div>
                    </div>
                    <Download className="w-4 h-4 text-slate-500 dark:text-slate-400 group-hover:text-cyan-600 dark:group-hover:text-cyan-400 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleExportModuleCSV('spares')}
                    className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/50 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/70 text-left transition flex items-center justify-between group"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-800 dark:text-slate-200 group-hover:text-cyan-700 dark:group-hover:text-cyan-400 transition">
                        Danh Mục Vật Tư Phụ Tùng (Spare_part)
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-400 font-mono">
                        {spareParts.length} linh kiện, vị trí kho và tồn an toàn
                      </div>
                    </div>
                    <Download className="w-4 h-4 text-slate-500 dark:text-slate-400 group-hover:text-cyan-600 dark:group-hover:text-cyan-400 shrink-0" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: TỰ ĐỘNG SAO LƯU 24/7 LÊN GOOGLE DRIVE */}
          {activeTab === 'drive' && (
            <div className="space-y-5">
              {/* Live Server Status & 1-Click Backup Card */}
              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-cyan-500/40 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-600 dark:text-cyan-400 shrink-0">
                      <Cloud className="w-5 h-5" />
                    </div>
                    <div className="space-y-1">
                      <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        Tự Động Sao Lưu 24/7 Vào Thư Mục Google Drive Đặt Trước
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        Kết nối qua Google Apps Script &amp; biến môi trường bảo mật trên Render. Tự động sao lưu theo lịch ngay cả khi đóng trình duyệt và tự xóa bản cũ vượt quá giới hạn.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void fetchGDriveStatus()}
                      disabled={gdriveLoading}
                      title="Làm mới trạng thái"
                      className="p-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition disabled:opacity-50"
                    >
                      <RefreshCw className={`w-4 h-4 ${gdriveLoading ? 'animate-spin' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleTriggerGDriveBackupNow()}
                      disabled={gdriveTriggering || !gdriveStatus?.env.readyForPush}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-xs shadow-md transition"
                    >
                      {gdriveTriggering ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                      {gdriveTriggering ? 'Đang gửi lên Drive...' : 'Sao Lưu Lên Drive Ngay'}
                    </button>
                  </div>
                </div>

                {/* Environment Readiness Badges */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-mono text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        GDRIVE_BACKUP_WEBHOOK_URL
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {gdriveStatus?.env.webhookValid
                          ? 'Đã kết nối link Web App (/exec)'
                          : gdriveStatus?.env.webhookError || 'Chưa cấu hình trên Render Environment'}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                        gdriveStatus?.env.webhookValid
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                          : 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30'
                      }`}
                    >
                      {gdriveStatus?.env.webhookValid ? 'Sẵn sàng' : 'Chưa cài'}
                    </span>
                  </div>

                  <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-mono text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        GDRIVE_BACKUP_SECRET
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {gdriveStatus?.env.secretLengthOk
                          ? 'Đã bảo vệ bằng mã bí mật trên máy chủ'
                          : 'Cần đặt mã bí mật (>= 16 ký tự) trên Render'}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                        gdriveStatus?.env.secretLengthOk
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                          : 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30'
                      }`}
                    >
                      {gdriveStatus?.env.secretLengthOk ? 'Bảo mật OK' : 'Chưa cài'}
                    </span>
                  </div>
                </div>

                {/* Trigger / Config Notice */}
                {gdriveNotice && (
                  <div
                    className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                      gdriveNotice.type === 'success'
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
                        : 'bg-rose-50 dark:bg-rose-500/15 border-rose-300 dark:border-rose-500/30 text-rose-800 dark:text-rose-300'
                    }`}
                  >
                    {gdriveNotice.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                    )}
                    <span className="break-words">{gdriveNotice.text}</span>
                  </div>
                )}

                {/* Last Backup Summary */}
                {gdriveStatus?.state.lastBackupAt && (
                  <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          Lần sao lưu Drive gần nhất:
                        </span>
                        <span className="font-mono text-slate-600 dark:text-slate-400">
                          {new Date(gdriveStatus.state.lastBackupAt).toLocaleString('vi-VN')}
                        </span>
                        {gdriveStatus.state.lastBackupSizeKb ? (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-700 dark:text-cyan-300">
                            {gdriveStatus.state.lastBackupSizeKb} KB
                          </span>
                        ) : null}
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-400">
                        {gdriveStatus.state.lastBackupMessage}
                      </div>
                    </div>
                    {isSafeDriveUrl(gdriveStatus.state.lastBackupFileUrl) && (
                      <a
                        href={gdriveStatus.state.lastBackupFileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-[11px] shrink-0 transition"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Mở file trên Drive
                      </a>
                    )}
                  </div>
                )}
              </div>

              {/* Server Schedule Config */}
              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <Clock className="w-4 h-4 text-amber-500" />
                      Lịch Tự Động Đẩy Backup Lên Google Drive (Giờ Việt Nam)
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Máy chủ tự động gửi bản sao lưu vào thư mục Drive đúng giờ hẹn và tự dọn bản cũ
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={gdriveAutoEnabled}
                      onChange={(e) => setGdriveAutoEnabled(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-slate-300 dark:bg-slate-700 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-cyan-600"></div>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block">Tần Suất</label>
                    <select
                      value={gdriveFrequency}
                      disabled={!gdriveAutoEnabled}
                      onChange={(e) => setGdriveFrequency(e.target.value as 'daily' | 'weekly' | 'monthly')}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-semibold disabled:opacity-50"
                    >
                      <option value="daily">Hàng Ngày</option>
                      <option value="weekly">Hàng Tuần (Thứ Sáu)</option>
                      <option value="monthly">Hàng Tháng (Ngày 28)</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block">Giờ Chạy (GMT+7)</label>
                    <input
                      type="time"
                      value={gdriveTime}
                      disabled={!gdriveAutoEnabled}
                      onChange={(e) => setGdriveTime(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-mono font-semibold disabled:opacity-50"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block">
                      Số Đợt Giữ Lại Trên Drive
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={100}
                      value={gdriveRetention}
                      onChange={(e) =>
                        setGdriveRetention(Math.min(100, Math.max(5, Number(e.target.value) || 30)))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-mono font-semibold"
                    />
                  </div>
                </div>

                {/* Include Per-Module Excel Files Toggle */}
                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/25 cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={gdriveIncludeExcels}
                    onChange={(e) => setGdriveIncludeExcels(e.target.checked)}
                    className="mt-0.5 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
                  />
                  <div>
                    <div className="font-bold text-emerald-900 dark:text-emerald-300">
                      Kèm 6 file Excel (.xlsx) từng phân hệ chung vào thư mục Google Drive
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-400">
                      Tự động xuất và lưu kèm: Bảo trì &amp; Sửa chữa (4 sheets), Tickets sự vụ, Điện 10 ngày, Nước tháng, Vật tư phụ tùng và Danh mục thiết bị bên cạnh file JSON khôi phục.
                    </div>
                  </div>
                </label>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    Mẹo cho <strong>Render gói Free</strong>: Gắn thêm Trigger hẹn giờ ngay trong Google Apps Script (hàm <code className="font-mono text-cyan-700 dark:text-cyan-300">scheduledPullBackup</code>) để Google tự đánh thức server và kéo backup đúng giờ mỗi ngày.
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleSaveGDriveSchedule()}
                    disabled={gdriveSavingConfig}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 dark:bg-cyan-600 hover:bg-slate-800 dark:hover:bg-cyan-500 text-white font-bold text-xs shrink-0 transition disabled:opacity-50"
                  >
                    {gdriveSavingConfig ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    Lưu Lịch Máy Chủ
                  </button>
                </div>
              </div>

              {/* 3-Step Setup + Ready-to-Copy Google Apps Script */}
              <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    Cài Đặt 1 Lần: Mã Google Apps Script Tự Động Backup
                  </h4>
                  <a
                    href="https://script.google.com/home/start"
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-bold text-cyan-700 dark:text-cyan-400 hover:underline inline-flex items-center gap-1"
                  >
                    Mở Apps Script
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>

                {/* Helper inputs to auto-fill generated script */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <FolderOpen className="w-3.5 h-3.5 text-amber-500" />
                      Link hoặc ID Thư Mục Google Drive Đích
                    </label>
                    <input
                      type="text"
                      value={folderIdInput}
                      onChange={(e) => setFolderIdInput(e.target.value)}
                      placeholder="Dán link https://drive.google.com/drive/folders/..."
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-mono text-[11px]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block">
                      URL Ứng Dụng Trên Render
                    </label>
                    <input
                      type="text"
                      value={appUrlInput}
                      onChange={(e) => setAppUrlInput(e.target.value)}
                      placeholder="https://khiem-huynh.onrender.com"
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-mono text-[11px]"
                    />
                  </div>
                </div>

                {/* Steps summary */}
                <ol className="text-[11px] text-slate-600 dark:text-slate-300 space-y-1.5 list-decimal list-inside bg-slate-50 dark:bg-slate-950/60 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800">
                  <li>
                    Tạo 1 thư mục trên Google Drive, copy link thư mục dán vào ô trên để tự lấy <code className="font-mono text-cyan-700 dark:text-cyan-300">FOLDER_ID</code>.
                  </li>
                  <li>
                    Mở <strong>script.google.com → New Project</strong>, dán đoạn mã dưới đây và sửa dòng <code className="font-mono text-amber-700 dark:text-amber-300">BACKUP_SECRET</code> thành chuỗi bí mật của bạn (tối thiểu 16 ký tự).
                  </li>
                  <li>
                    Bấm <strong>Deploy → New deployment → Web app</strong> (Execute as: <em>Me</em>, Who has access: <em>Anyone</em>) để lấy link <code className="font-mono">/exec</code>. Muốn chạy 24/7 trên Render Free, vào <strong>Triggers (biểu tượng đồng hồ) → Add Trigger</strong> chọn hàm <code className="font-mono">scheduledPullBackup</code> (Time-driven → Day timer → 23:00–00:00).
                  </li>
                  <li>
                    Vào <strong>Render Dashboard → Environment</strong> thêm 2 biến: <code className="font-mono text-emerald-700 dark:text-emerald-400">GDRIVE_BACKUP_WEBHOOK_URL</code> (link <code className="font-mono">/exec</code>) và <code className="font-mono text-emerald-700 dark:text-emerald-400">GDRIVE_BACKUP_SECRET</code> (trùng khớp với script) → Save Changes.
                  </li>
                </ol>

                {/* Copyable Google Apps Script Code */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      Mã Google Apps Script (Code.gs)
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyAppsScript}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold text-[11px] transition"
                    >
                      {copiedScript ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedScript ? 'Đã sao chép mã Script!' : 'Sao Chép Toàn Bộ Mã'}
                    </button>
                  </div>
                  <pre className="p-3.5 rounded-xl bg-slate-950 text-cyan-100 text-[11px] font-mono overflow-x-auto max-h-52 border border-slate-800 leading-relaxed">
                    {generatedAppsScript}
                  </pre>
                </div>
              </div>

              {/* Recent Google Drive Backup History */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide flex items-center gap-1.5">
                  <History className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                  Lịch Sử Sao Lưu Google Drive ({gdriveStatus?.state.history.length || 0} bản gần nhất)
                </h4>

                {gdriveStatus && gdriveStatus.state.history.length > 0 ? (
                  <div className="space-y-2">
                    {gdriveStatus.state.history.slice(0, 8).map((item) => (
                      <div
                        key={item.id}
                        className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                item.status === 'success'
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                                  : 'bg-rose-500/15 text-rose-700 dark:text-rose-400'
                              }`}
                            >
                              {item.status === 'success' ? 'Thành công' : 'Lỗi'}
                            </span>
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                              {item.mode === 'manual_push'
                                ? 'Đẩy thủ công'
                                : item.mode === 'scheduled_push'
                                  ? 'Lịch máy chủ'
                                  : 'Apps Script tự kéo'}
                            </span>
                            <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                              {new Date(item.timestamp).toLocaleString('vi-VN')}
                            </span>
                            {item.sizeKb ? (
                              <span className="font-mono text-[10px] text-cyan-700 dark:text-cyan-400">
                                {item.sizeKb} KB
                              </span>
                            ) : null}
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-400 break-words">
                            {item.message}
                          </p>
                        </div>

                        {isSafeDriveUrl(item.fileUrl) && (
                          <a
                            href={item.fileUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2.5 py-1.5 rounded-lg bg-cyan-600/15 hover:bg-cyan-600/25 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30 font-semibold text-[11px] inline-flex items-center gap-1 shrink-0"
                          >
                            <ExternalLink className="w-3 h-3" /> Xem file
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-slate-500 text-xs">
                    Chưa có lượt sao lưu tự động lên Google Drive nào. Sau khi cấu hình 2 biến trên Render, bấm &quot;Sao Lưu Lên Drive Ngay&quot; để kiểm tra.
                  </div>
                )}
              </div>

              {/* Compact Manual Fallback Row */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-600 dark:text-slate-400">
                  Cần sao lưu thủ công nhanh về máy hoặc mở thư mục Google Drive?
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadFullBackup}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold text-[11px] inline-flex items-center gap-1.5 transition"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Tải JSON
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyDriveLink}
                    className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-[11px] inline-flex items-center gap-1.5 transition"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedLink ? 'Đã copy' : 'Copy link Drive'}
                  </button>
                  <a
                    href="https://drive.google.com"
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-[11px] inline-flex items-center gap-1.5 transition"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Mở Drive
                  </a>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: LỊCH SAO LƯU ĐỊNH KỲ */}
          {activeTab === 'schedule' && (
            <div className="space-y-5">
              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <Clock className="w-4 h-4 text-amber-500 dark:text-amber-400" />
                      Cài Đặt Lịch Tự Động Sao Lưu Dữ Liệu
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Tự động chụp bản sao lưu (snapshot) an toàn vào bộ nhớ hệ thống theo chu kỳ định trước
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={scheduleConfig.enabled}
                      onChange={(e) => setScheduleConfig((prev) => ({ ...prev, enabled: e.target.checked }))}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-slate-300 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="space-y-1.5">
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block">Tần Suất Sao Lưu</label>
                    <select
                      value={scheduleConfig.frequency}
                      disabled={!scheduleConfig.enabled}
                      onChange={(e) => setScheduleConfig((prev) => ({ ...prev, frequency: e.target.value as any }))}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
                    >
                      <option value="daily">Hàng Ngày (Cuối ca chiều: 17h30)</option>
                      <option value="weekly">Hàng Tuần (Thứ Sáu: 17h30)</option>
                      <option value="monthly">Hàng Tháng (Ngày 28 cuối tháng)</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block">Thời Gian Kích Hoạt</label>
                    <input
                      type="time"
                      value={scheduleConfig.time}
                      disabled={!scheduleConfig.enabled}
                      onChange={(e) => setScheduleConfig((prev) => ({ ...prev, time: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-mono font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
                    />
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-500/20 text-xs text-slate-700 dark:text-slate-300 flex items-center justify-between">
                  <span>Trạng thái lịch trình:</span>
                  <strong className={scheduleConfig.enabled ? 'text-emerald-700 dark:text-emerald-400 font-bold' : 'text-slate-500'}>
                    {scheduleConfig.enabled
                      ? `Đang BẬT • ${scheduleConfig.frequency === 'daily' ? 'Hàng ngày' : scheduleConfig.frequency === 'weekly' ? 'Hàng tuần' : 'Hàng tháng'} lúc ${scheduleConfig.time}`
                      : 'Đã Tắt'}
                  </strong>
                </div>
              </div>

              {/* Local Snapshots Table */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
                    Các Bản Snapshot Tự Động Lưu Gần Nhất ({snapshots.length} bản)
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      const backupObj = createBackupData();
                      const jsonStr = JSON.stringify(backupObj);
                      const sizeKb = Math.round(jsonStr.length / 1024);
                      const summary = `${tickets.length} Tickets • ${power10Days.length} Kỳ điện • ${waterMonthly.length} Nước • ${spareParts.length} Vật tư`;
                      const newSnp: LocalSnapshot = {
                        id: `SNP-${Date.now()}`,
                        timestamp: new Date().toLocaleString('vi-VN'),
                        sizeKb,
                        recordSummary: summary,
                        data: backupObj,
                      };
                      setSnapshots((prev) => [newSnp, ...prev.slice(0, 4)]);
                    }}
                    className="text-xs text-blue-600 dark:text-blue-400 hover:underline font-bold flex items-center gap-1"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Chụp Snapshot Ngay
                  </button>
                </div>

                <div className="space-y-2">
                  {snapshots.map((snp) => (
                    <div
                      key={snp.id}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900 dark:text-slate-200">{snp.timestamp}</span>
                          <span className="text-[10px] text-cyan-800 dark:text-cyan-400 bg-cyan-500/15 dark:bg-cyan-950/60 px-1.5 py-0.5 rounded border border-cyan-500/30 dark:border-cyan-800 font-mono">
                            {snp.sizeKb} KB
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400">{snp.recordSummary}</p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            const blob = new Blob([JSON.stringify(snp.data, null, 2)], {
                              type: 'application/json',
                            });
                            const url = URL.createObjectURL(blob);
                            const link = document.createElement('a');
                            link.href = url;
                            link.download = `FSM_Snapshot_${snp.id}.json`;
                            link.click();
                            URL.revokeObjectURL(url);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 font-semibold text-[11px] flex items-center gap-1"
                        >
                          <Download className="w-3 h-3" /> Tải về
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingConfirm({ type: 'restore_snapshot', snapshot: snp })}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-[11px] flex items-center gap-1"
                        >
                          <RefreshCw className="w-3 h-3" /> Khôi phục
                        </button>
                      </div>
                    </div>
                  ))}

                  {snapshots.length === 0 && (
                    <div className="p-6 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-slate-500 text-xs">
                      Chưa có snapshot nào được tạo. Bấm "Chụp Snapshot Ngay" để tạo bản sao lưu đầu tiên.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: KHÔI PHỤC DỮ LIỆU TỪ FILE JSON */}
          {activeTab === 'restore' && (
            <div className="space-y-5">
              <div
                onClick={() => fileInputRef.current?.click()}
                className="cursor-pointer rounded-2xl border-2 border-dashed border-emerald-500/40 hover:border-emerald-400 bg-slate-50 dark:bg-slate-950/60 hover:bg-slate-100 dark:hover:bg-slate-900/60 p-8 flex flex-col items-center justify-center text-center transition space-y-3 group"
              >
                <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 group-hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center transition">
                  <Upload className="w-7 h-7" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-slate-200">
                    Bấm để chọn file sao lưu (.JSON) cần khôi phục
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    Hỗ trợ các file sao lưu (.JSON) được xuất từ FACILITY SYSTEM MANAGEMENT
                  </p>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileRestore}
                  className="hidden"
                />
              </div>

              <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/20 text-xs text-amber-800 dark:text-amber-300 space-y-1">
                <div className="flex items-center gap-1.5 font-bold">
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>Lưu ý khi khôi phục:</span>
                </div>
                <p className="text-slate-700 dark:text-slate-300 text-[11px] leading-relaxed">
                  Quá trình khôi phục sẽ nạp lại toàn bộ danh sách thiết bị, kế hoạch bảo trì, sự vụ tickets, số liệu điện 10 ngày và nước tháng theo đúng file sao lưu vào trình duyệt hiện tại.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* EXPLICIT CONFIRMATION OVERLAY FOR SNAPSHOT RESTORE */}
        {pendingConfirm && (
          <div
            onClick={() => setPendingConfirm(null)}
            className="absolute inset-0 z-20 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-6 space-y-4 animate-in fade-in zoom-in-95"
            >
              <div className="flex items-start gap-3">
                <div className="p-2.5 rounded-xl shrink-0 bg-amber-500/15 text-amber-600 dark:text-amber-400">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="space-y-1.5 min-w-0">
                  <h4 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Xác nhận khôi phục từ Snapshot?
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Khôi phục dữ liệu về bản Snapshot lúc <strong>{pendingConfirm.snapshot.timestamp}</strong> ({pendingConfirm.snapshot.recordSummary}). Dữ liệu hiện tại trên ứng dụng sẽ được cập nhật theo bản này.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPendingConfirm(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition"
                >
                  Hủy bỏ
                </button>
                <button
                  type="button"
                  onClick={handleExecuteConfirmedAction}
                  className="px-4 py-2 rounded-xl text-white text-xs font-bold shadow inline-flex items-center gap-1.5 transition bg-emerald-600 hover:bg-emerald-500"
                >
                  <span>Xác nhận khôi phục</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
};
