import React, { useEffect, useState } from 'react';
import { useCMMS } from '../../context/CMMSContext';
import { UI_TEXTS } from '../../config/uiTexts';
import { APP_VIEW_OPTIONS, Employee, UserRole } from '../../types/cmms';
import {
  ADMIN_ONLY_VIEWS,
  ALL_PERMISSION_RULES,
  COST_RESTRICTED_VIEWS,
  DEFAULT_ENGINEER_VIEWS,
  DEFAULT_TECHNICIAN_VIEWS,
  canAssignWork,
  canManageMaintenancePlans,
  canViewCosts,
  getDefaultAllowedViewsForRole,
  getDefaultRulesForRole,
  getEffectiveAllowedViews,
  getTodayISODate,
  isAdminLevel,
} from '../../utils/cmmsLogic';
import { CameraCaptureInput } from '../common/CameraCaptureInput';
import { SmartHorizontalScroll } from '../common/SmartHorizontalScroll';
import {
  ShieldCheck,
  ShieldAlert,
  Plus,
  CheckCircle2,
  Search,
  KeyRound,
  Lock,
  Edit,
  X,
  LayoutGrid,
  Monitor,
  Smartphone,
  Eye,
  EyeOff,
  Copy,
  Check,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react';

export const EmployeesTab: React.FC = () => {
  const {
    employees,
    currentUser,
    onlineUsers,
    addEmployee,
    updateEmployee,
    adminResetEmployeePassword,
    fetchEmployeePasswordStatuses,
  } = useCMMS();
  const isAdmin = isAdminLevel(currentUser);

  const [searchTerm, setSearchTerm] = useState('');
  const [onlyOnline, setOnlyOnline] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [passwordStatuses, setPasswordStatuses] = useState<
    Record<
      string,
      {
        userModified: boolean;
        resetByAdmin?: boolean;
        resetBy?: string | null;
        updatedAt: string | null;
      }
    >
  >({});
  const [resetTarget, setResetTarget] = useState<Employee | null>(null);
  const [resetNewPass, setResetNewPass] = useState('');
  const [resetConfirmPass, setResetConfirmPass] = useState('');
  const [showResetPass, setShowResetPass] = useState(false);
  const [showEditPass, setShowEditPass] = useState(false);
  const [resetCopied, setResetCopied] = useState(false);
  const [resetError, setResetError] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [passwordBanner, setPasswordBanner] = useState<{ ok: boolean; text: string } | null>(null);

  // New employee state
  const [maNhanVien, setMaNhanVien] = useState('');
  const [tenNhanVien, setTenNhanVien] = useState('');
  const [chucVu, setChucVu] = useState<UserRole>('Kỹ thuật viên');
  const [soDienThoai, setSoDienThoai] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('123456');
  const [ngayVao, setNgayVao] = useState(() => getTodayISODate());
  const [ngaySinh, setNgaySinh] = useState('');
  const [queQuan, setQueQuan] = useState('');
  const [phongBan, setPhongBan] = useState('Kỹ Thuật & Bảo Trì (O&M)');
  const [ngayNghiPhepNam, setNgayNghiPhepNam] = useState<number>(12);
  const [anhDaiDien, setAnhDaiDien] = useState(
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80'
  );
  const [newAllowedViews, setNewAllowedViews] = useState<string[]>(() =>
    getDefaultAllowedViewsForRole('Kỹ thuật viên')
  );
  const [newRules, setNewRules] = useState<string[]>(() =>
    getDefaultRulesForRole('Kỹ thuật viên')
  );

  // Edit employee state
  const [editPassword, setEditPassword] = useState('');
  const [editChucVu, setEditChucVu] = useState<UserRole>('Kỹ thuật viên');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editNgayVao, setEditNgayVao] = useState('');
  const [editNgaySinh, setEditNgaySinh] = useState('');
  const [editQueQuan, setEditQueQuan] = useState('');
  const [editPhongBan, setEditPhongBan] = useState('');
  const [editNghiPhepNam, setEditNghiPhepNam] = useState<number>(12);
  const [editNghiPhepDaDung, setEditNghiPhepDaDung] = useState<number>(0);
  const [editAnhDaiDien, setEditAnhDaiDien] = useState('');
  const [editRules, setEditRules] = useState<string[]>([]);
  const [editAllowedViews, setEditAllowedViews] = useState<string[]>([]);

  const onlineByCode = new Map(
    onlineUsers.map((u) => [u.maNhanVien.trim().toUpperCase(), u])
  );

  const filtered = employees.filter((e) => {
    const matchText =
      e.maNhanVien.toLowerCase().includes(searchTerm.toLowerCase()) ||
      e.tenNhanVien.toLowerCase().includes(searchTerm.toLowerCase()) ||
      e.chucVu.toLowerCase().includes(searchTerm.toLowerCase()) ||
      e.email.toLowerCase().includes(searchTerm.toLowerCase());
    if (!matchText) return false;
    if (onlyOnline && !onlineByCode.has(e.maNhanVien.trim().toUpperCase())) return false;
    return true;
  });

  const refreshPasswordStatuses = async () => {
    if (!isAdmin) return;
    const statuses = await fetchEmployeePasswordStatuses();
    setPasswordStatuses(statuses);
  };

  useEffect(() => {
    void refreshPasswordStatuses();
  }, [isAdmin, employees.length]);

  const generateStrongTempPassword = (): string => {
    const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const lower = 'abcdefghijkmnopqrstuvwxyz';
    const digits = '23456789';
    const symbols = '@#$%&*!';
    const all = upper + lower + digits + symbols;
    const randomValues = new Uint32Array(10);
    if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
      window.crypto.getRandomValues(randomValues);
    } else {
      for (let i = 0; i < randomValues.length; i++) {
        randomValues[i] = Math.floor(Math.random() * 0xffffffff);
      }
    }
    const chars = [
      upper[randomValues[0] % upper.length],
      lower[randomValues[1] % lower.length],
      digits[randomValues[2] % digits.length],
      symbols[randomValues[3] % symbols.length],
    ];
    for (let i = 4; i < 10; i++) {
      chars.push(all[randomValues[i] % all.length]);
    }
    // Fisher-Yates shuffle using crypto values
    for (let i = chars.length - 1; i > 0; i--) {
      const j = randomValues[i] % (i + 1);
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    return chars.join('');
  };

  const getPasswordStrength = (pw: string): { label: string; colorClass: string; barClass: string; width: string } => {
    const trimmed = pw.trim();
    if (!trimmed) return { label: '', colorClass: 'text-slate-400', barClass: 'bg-slate-700', width: '0%' };
    let score = 0;
    if (trimmed.length >= 6) score += 1;
    if (trimmed.length >= 8) score += 1;
    if (/[A-Z]/.test(trimmed) && /[a-z]/.test(trimmed)) score += 1;
    if (/\d/.test(trimmed)) score += 1;
    if (/[^A-Za-z0-9]/.test(trimmed)) score += 1;
    if (trimmed.length < 6 || score <= 1) {
      return { label: 'Yếu (nên ≥ 8 ký tự)', colorClass: 'text-rose-400', barClass: 'bg-rose-500', width: '33%' };
    }
    if (score <= 3) {
      return { label: 'Trung bình', colorClass: 'text-amber-400', barClass: 'bg-amber-500', width: '66%' };
    }
    return { label: 'Mạnh', colorClass: 'text-emerald-400', barClass: 'bg-emerald-500', width: '100%' };
  };

  const openResetModal = (emp: Employee) => {
    setPasswordBanner(null);
    setResetError('');
    setResetNewPass('');
    setResetConfirmPass('');
    setShowResetPass(false);
    setResetCopied(false);
    setResetTarget(emp);
  };

  const handleCopyTempPassword = async () => {
    const clean = resetNewPass.trim();
    if (!clean) return;
    try {
      await navigator.clipboard.writeText(clean);
      setResetCopied(true);
      setTimeout(() => setResetCopied(false), 2000);
    } catch {
      setResetError('Trình duyệt không hỗ trợ sao chép tự động. Vui lòng chọn và sao chép thủ công.');
    }
  };

  const handleQuickPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !resetTarget) return;
    setResetError('');
    const cleanPass = resetNewPass.trim();
    const cleanConfirm = resetConfirmPass.trim();
    if (cleanPass.length < 4 || cleanPass.length > 128) {
      setResetError('Mật khẩu đặt lại phải có từ 4 đến 128 ký tự.');
      return;
    }
    if (cleanPass !== cleanConfirm) {
      setResetError('Mật khẩu xác nhận không khớp. Vui lòng kiểm tra lại.');
      return;
    }
    setResetBusy(true);
    const res = await adminResetEmployeePassword(resetTarget.maNhanVien, cleanPass);
    setResetBusy(false);
    if (res.success) {
      setPasswordBanner({ ok: true, text: res.message });
      setResetNewPass('');
      setResetConfirmPass('');
      setShowResetPass(false);
      setResetCopied(false);
      setResetTarget(null);
      await refreshPasswordStatuses();
    } else {
      setResetError(res.message);
    }
  };

  const defaultPasswordCount = isAdmin
    ? employees.filter((e) => !passwordStatuses[e.maNhanVien.trim().toUpperCase()]?.userModified).length
    : 0;

  const isAdminRole = (role: UserRole, empCode?: string) =>
    role === 'Owner' ||
    role === 'Admin' ||
    role === 'Quản trị viên' ||
    empCode?.trim().toUpperCase() === 'ID1460';

  const isCostRestrictedRole = (role: UserRole, empCode?: string) =>
    !canViewCosts({ maNhanVien: empCode || '', chucVu: role } as Employee);

  const isPlanEditRestrictedRole = (role: UserRole, empCode?: string) =>
    !canManageMaintenancePlans({ maNhanVien: empCode || '', chucVu: role } as Employee);

  const INTERNAL_DENY_RULES = new Set([
    'DENY_PROFILE',
    'DENY_MORNING_CHECKS',
    'DENY_UTILITY_CONNECTIVITY',
    'DENY_COMPRESSOR_RUNTIME',
    'DENY_MONTHLY_REPORT',
    'DENY_ASSIGN_WORK',
  ]);

  const buildPersistedPermissions = (
    selectedViews: string[],
    selectedRules: string[],
    role: UserRole,
    empCode?: string
  ) => {
    const allowAdminViews = isAdminRole(role, empCode);
    const costRestricted = isCostRestrictedRole(role, empCode);
    const planEditRestricted = isPlanEditRestrictedRole(role, empCode);
    const sanitizedViews = Array.from(
      new Set(
        selectedViews.filter(
          (id) =>
            (allowAdminViews || !(ADMIN_ONLY_VIEWS as readonly string[]).includes(id)) &&
            (!costRestricted || !(COST_RESTRICTED_VIEWS as readonly string[]).includes(id))
        )
      )
    );
    const sanitizedRules = Array.from(
      new Set(
        selectedRules.filter((r) => {
          if (INTERNAL_DENY_RULES.has(r) || r === 'ASSIGN_WORK') {
            return false;
          }
          if (costRestricted && r === 'MANAGE_COSTS') return false;
          if (planEditRestricted && (r === 'MANAGE_PLANS' || r === 'ALL')) return false;
          return true;
        })
      )
    );
    if (allowAdminViews || selectedRules.includes('ASSIGN_WORK')) {
      sanitizedRules.push('ASSIGN_WORK');
    } else {
      sanitizedRules.push('DENY_ASSIGN_WORK');
    }
    if (!allowAdminViews && !sanitizedViews.includes('profile')) {
      sanitizedRules.push('DENY_PROFILE');
    }
    if (!allowAdminViews && !sanitizedViews.includes('morning_checks')) {
      sanitizedRules.push('DENY_MORNING_CHECKS');
    }
    if (!allowAdminViews && !sanitizedViews.includes('utility_connectivity')) {
      sanitizedRules.push('DENY_UTILITY_CONNECTIVITY');
    }
    if (!allowAdminViews && !sanitizedViews.includes('compressor_runtime')) {
      sanitizedRules.push('DENY_COMPRESSOR_RUNTIME');
    }
    if (!allowAdminViews && !costRestricted && !sanitizedViews.includes('monthly_report')) {
      sanitizedRules.push('DENY_MONTHLY_REPORT');
    }
    return {
      allowedViews: sanitizedViews.length > 0 ? sanitizedViews : ['dashboard'],
      quyenHan: sanitizedRules,
    };
  };

  const handleOpenEdit = (emp: Employee) => {
    if (!isAdminLevel(currentUser)) return;
    setEditingEmployee(emp);
    setEditPassword('');
    setShowEditPass(false);
    setEditChucVu(emp.chucVu);
    setEditPhone(emp.soDienThoai);
    setEditEmail(emp.email);
    setEditNgayVao(emp.ngayVao || '');
    setEditNgaySinh(emp.ngaySinh || '');
    setEditQueQuan(emp.queQuan || '');
    setEditPhongBan(emp.phongBan || 'Kỹ Thuật & Bảo Trì (O&M)');
    setEditNghiPhepNam(emp.ngayNghiPhepNam ?? 12);
    setEditNghiPhepDaDung(emp.ngayNghiPhepDaDung ?? 0);
    setEditAnhDaiDien(emp.anhDaiDien || '');
    const rawRules =
      emp.quyenHan && emp.quyenHan.length > 0
        ? emp.quyenHan
        : getDefaultRulesForRole(emp.chucVu, emp.maNhanVien);
    const baseRules = rawRules.filter(
      (r) => r !== 'ASSIGN_WORK' && !INTERNAL_DENY_RULES.has(r)
    );
    if (canAssignWork(emp)) {
      baseRules.push('ASSIGN_WORK');
    }
    setEditRules(Array.from(new Set(baseRules)));
    setEditAllowedViews(getEffectiveAllowedViews(emp));
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdminLevel(currentUser) || !editingEmployee) return;

    const trimmedNewPass = editPassword.trim();
    if (trimmedNewPass && trimmedNewPass.length < 4) {
      setPasswordBanner({ ok: false, text: 'Mật khẩu đặt lại phải có ít nhất 4 ký tự.' });
      return;
    }

    const { allowedViews, quyenHan } = buildPersistedPermissions(
      editAllowedViews,
      editRules,
      editChucVu,
      editingEmployee.maNhanVien
    );

    updateEmployee({
      ...editingEmployee,
      chucVu: editChucVu,
      soDienThoai: editPhone,
      email: editEmail,
      ngayVao: editNgayVao,
      ngaySinh: editNgaySinh || undefined,
      queQuan: editQueQuan.trim() || undefined,
      phongBan: editPhongBan.trim() || undefined,
      ngayNghiPhepNam: Math.max(0, Math.min(365, Number(editNghiPhepNam) || 0)),
      ngayNghiPhepDaDung: Math.max(0, Math.min(365, Number(editNghiPhepDaDung) || 0)),
      anhDaiDien: editAnhDaiDien || editingEmployee.anhDaiDien,
      quyenHan,
      allowedViews,
    });

    if (trimmedNewPass) {
      const resetRes = await adminResetEmployeePassword(editingEmployee.maNhanVien, trimmedNewPass);
      setPasswordBanner({ ok: resetRes.success, text: resetRes.message });
      if (resetRes.success) {
        await refreshPasswordStatuses();
      }
    }

    setEditPassword('');
    setEditingEmployee(null);
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdminLevel(currentUser)) return;
    if (!maNhanVien.trim() || !tenNhanVien.trim()) return;

    const newEmpCode = maNhanVien.trim().toUpperCase();
    const initialPass = (password || '123456').trim();
    const { allowedViews, quyenHan } = buildPersistedPermissions(
      newAllowedViews,
      newRules,
      chucVu,
      newEmpCode
    );

    addEmployee({
      maNhanVien: newEmpCode,
      tenNhanVien: tenNhanVien.trim(),
      date: getTodayISODate(),
      chucVu,
      ngayVao,
      ngaySinh: ngaySinh || undefined,
      queQuan: queQuan.trim() || undefined,
      phongBan: phongBan.trim() || 'Kỹ Thuật & Bảo Trì (O&M)',
      ngayNghiPhepNam: Math.max(0, Math.min(365, Number(ngayNghiPhepNam) || 12)),
      ngayNghiPhepDaDung: 0,
      soDienThoai,
      email,
      username: newEmpCode,
      password: initialPass,
      quyenHan,
      allowedViews,
      anhDaiDien:
        anhDaiDien ||
        'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80',
    });

    if (initialPass.length >= 4) {
      void adminResetEmployeePassword(newEmpCode, initialPass).then(() => {
        void refreshPasswordStatuses();
      });
    }

    setMaNhanVien('');
    setTenNhanVien('');
    setChucVu('Kỹ thuật viên');
    setNewAllowedViews(getDefaultAllowedViewsForRole('Kỹ thuật viên'));
    setNewRules(getDefaultRulesForRole('Kỹ thuật viên'));
    setSoDienThoai('');
    setEmail('');
    setNgaySinh('');
    setQueQuan('');
    setPhongBan('Kỹ Thuật & Bảo Trì (O&M)');
    setNgayNghiPhepNam(12);
    setPassword('123456');
    setAnhDaiDien(
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80'
    );
    setShowAddModal(false);
  };

  const toggleViewPermission = (list: string[], setList: (next: string[]) => void, viewId: string) => {
    if (list.includes(viewId)) {
      if (list.length <= 1) return; // keep at least 1 view
      setList(list.filter((v) => v !== viewId));
    } else {
      setList([...list, viewId]);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
              {UI_TEXTS.tabs.employees.badge}
            </span>
            <span className="text-xs text-slate-400">({employees.length} cán bộ kỹ thuật)</span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              {onlineUsers.length} đang online
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-100 tracking-tight mt-1">
            {UI_TEXTS.tabs.employees.title}
          </h2>
        </div>

        {isAdminLevel(currentUser) && (
          <button
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-semibold shadow-lg shadow-indigo-900/30 transition self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            Thêm Nhân Viên
          </button>
        )}
      </div>

      {passwordBanner && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 ${
            passwordBanner.ok
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 shrink-0" />
            <span>{passwordBanner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setPasswordBanner(null)}
            className="opacity-75 hover:opacity-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Active User Card */}
      <div className="p-5 rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950/40 to-slate-900 border border-indigo-500/30 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="relative">
            <img
              src={
                currentUser.anhDaiDien ||
                'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80'
              }
              alt={currentUser.tenNhanVien}
              className="w-14 h-14 rounded-2xl object-cover border-2 border-indigo-400 shadow-md"
            />
            <span className="absolute -bottom-1 -right-1 w-4 h-4 bg-emerald-500 border-2 border-slate-900 rounded-full" />
          </div>

          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-400">Tài Khoản Đang Đăng Nhập:</span>
              <span className="font-mono text-xs font-bold text-indigo-400 bg-indigo-950 px-2 py-0.5 rounded border border-indigo-800">
                {currentUser.maNhanVien}
              </span>
            </div>
            <h3 className="text-lg font-extrabold text-slate-100">{currentUser.tenNhanVien}</h3>
            <div className="flex items-center gap-2">
              <span className="text-xs text-indigo-300 font-semibold">{currentUser.chucVu}</span>
              {isAdminLevel(currentUser) && (
                <span className="text-[10px] text-slate-400 font-mono">
                  {getEffectiveAllowedViews(currentUser).length}/{APP_VIEW_OPTIONS.length} phân hệ hiển thị
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-300 bg-slate-900/80 p-3.5 rounded-xl border border-slate-800">
          <ShieldCheck className="w-6 h-6 text-emerald-400 shrink-0" />
          <div>
            <span className="font-bold text-slate-100 block">Quyền Hạn Hiện Tại (Rules Active):</span>
            <div className="flex flex-wrap gap-1 mt-1">
              {(() => {
                const visibleRules = (currentUser.quyenHan || ['ALL']).filter(
                  (r) => !INTERNAL_DENY_RULES.has(r)
                );
                return (
                  <>
                    {visibleRules.slice(0, 4).map((r) => (
                      <span key={r} className="px-1.5 py-0.5 rounded text-[10px] bg-slate-800 text-cyan-400 border border-slate-700 font-mono">
                        {r}
                      </span>
                    ))}
                    {visibleRules.length > 4 && (
                      <span className="text-[10px] text-slate-400">+{visibleRules.length - 4} quyền khác</span>
                    )}
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      </div>

      {/* Permissions Matrix Overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs space-y-1.5">
          <div className="flex items-center gap-2 text-indigo-400 font-bold">
            <ShieldCheck className="w-4 h-4" />
            Owner / Admin (ID1460)
          </div>
          <p className="text-[11px] text-slate-400">
            Toàn quyền hệ thống ({APP_VIEW_OPTIONS.length}/{APP_VIEW_OPTIONS.length} giao diện), sao lưu &amp; khôi phục dữ liệu, thêm/bớt quyền giao diện và quyền thao tác cho từng nhân sự.
          </p>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-emerald-400 font-bold">
            <span className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4" />
              Kỹ Sư Thiết Bị
            </span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30">
              {DEFAULT_ENGINEER_VIEWS.length}/{APP_VIEW_OPTIONS.length} cơ bản
            </span>
          </div>
          <p className="text-[11px] text-slate-400">
            Mặc định {DEFAULT_ENGINEER_VIEWS.length}/{APP_VIEW_OPTIONS.length} giao diện &amp; 8 quyền quản lý (giao việc, thiết bị, kế hoạch, tickets, kho, năng lượng, chi phí). Mọi thay đổi thêm/bớt do Admin cấp bổ sung.
          </p>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-cyan-400 font-bold">
            <span className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4" />
              Kỹ Thuật Viên / Vận Hành
            </span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30">
              {DEFAULT_TECHNICIAN_VIEWS.length}/{APP_VIEW_OPTIONS.length} cơ bản
            </span>
          </div>
          <p className="text-[11px] text-slate-400">
            Mặc định {DEFAULT_TECHNICIAN_VIEWS.length}/{APP_VIEW_OPTIONS.length} giao diện &amp; 3 quyền thực thi (thực hiện kế hoạch, xử lý tickets, yêu cầu phụ tùng; ẩn chi phí &amp; giao việc). Admin có thể thêm/bớt quyền riêng cho từng nhân sự.
          </p>
        </div>
      </div>

      {/* Admin Security Warning Banner */}
      {isAdmin && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-amber-300 font-bold text-sm">
              <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0" />
              <span>Cảnh Báo Bảo Mật Quản Lý Tài Khoản &amp; Mật Khẩu</span>
            </div>
            {defaultPasswordCount > 0 && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-200 border border-amber-500/40 text-[11px] font-bold">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                {defaultPasswordCount} tài khoản đang dùng mật khẩu mặc định
              </span>
            )}
          </div>
          <ul className="space-y-1 text-slate-300 text-[11px] leading-relaxed pl-1">
            <li className="flex items-start gap-2">
              <span className="text-amber-400 font-bold mt-0.5">•</span>
              <span>
                Mật khẩu người dùng được <strong className="text-slate-100">mã hóa một chiều (scrypt)</strong> trên máy chủ — hệ thống không lưu và không hiển thị mật khẩu gốc dưới dạng văn bản thuần để bảo vệ an toàn tài khoản.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-amber-400 font-bold mt-0.5">•</span>
              <span>
                Khi nhân viên quên mật khẩu hoặc cần reset, Admin sử dụng nút <strong className="text-amber-300">&ldquo;Đặt lại mật khẩu&rdquo;</strong>, gửi mật khẩu tạm qua kênh riêng tư (không gửi vào nhóm công khai) và yêu cầu nhân viên tự đổi lại ngay trong <strong className="text-slate-100">Hồ Sơ Cá Nhân</strong>.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-amber-400 font-bold mt-0.5">•</span>
              <span>
                Mọi thao tác đặt lại mật khẩu đều tự động <strong className="text-slate-100">đăng xuất các phiên cũ</strong> của tài khoản đó và được ghi nhận chi tiết trong <strong className="text-slate-100">Nhật Ký Hệ Thống</strong>.
              </span>
            </li>
          </ul>
        </div>
      )}

      {/* Employees Table */}
      <div className="rounded-2xl bg-slate-900/90 border border-slate-800 overflow-hidden shadow-xl">
        <div className="p-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Tìm theo mã NV, tên, email, vai trò..."
                className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <button
              type="button"
              onClick={() => setOnlyOnline((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition whitespace-nowrap ${
                onlyOnline
                  ? 'bg-emerald-600 text-white border-emerald-500 shadow-sm'
                  : 'bg-slate-800 text-emerald-400 border-slate-700 hover:border-emerald-500/50'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${onlyOnline ? 'bg-white' : 'bg-emerald-400 animate-pulse'}`} />
              <span>Đang online ({onlineUsers.length})</span>
            </button>
          </div>
          <span className="text-xs text-slate-400">Danh sách nhân sự & phân quyền giao diện</span>
        </div>

        <SmartHorizontalScroll>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-800/60 text-slate-400 font-semibold uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4">Mã NV</th>
                <th className="py-3 px-4">Họ Và Tên</th>
                <th className="py-3 px-4">Chức Vụ</th>
                <th className="py-3 px-4">Ngày Vào & Phép Năm</th>
                <th className="py-3 px-4">Bảo Mật Mật Khẩu</th>
                <th className="py-3 px-4">View Được Phép Xem</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4 text-right">Thao Tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 text-slate-300">
              {filtered.map((emp) => {
                const isActive = currentUser.maNhanVien === emp.maNhanVien;
                const onlineInfo = onlineByCode.get(emp.maNhanVien.trim().toUpperCase());
                const passStatus = passwordStatuses[emp.maNhanVien.trim().toUpperCase()];
                const effectiveViews = getEffectiveAllowedViews(emp);

                return (
                  <tr
                    key={emp.maNhanVien}
                    className={`hover:bg-slate-800/40 transition ${isActive ? 'bg-indigo-950/20' : ''}`}
                  >
                    <td className="py-3.5 px-4 font-mono font-bold text-indigo-400 whitespace-nowrap">
                      {emp.maNhanVien}
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-slate-100 whitespace-nowrap">
                      <div className="flex items-center gap-2.5">
                        <div className="relative shrink-0">
                          <img
                            src={
                              emp.anhDaiDien ||
                              'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80'
                            }
                            alt=""
                            className={`w-8 h-8 rounded-full object-cover border ${
                              onlineInfo ? 'border-emerald-400' : 'border-slate-700'
                            }`}
                          />
                          {onlineInfo && (
                            <span
                              title="Đang online"
                              className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-slate-900"
                            />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span>{emp.tenNhanVien}</span>
                            {onlineInfo && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-bold">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                                Online
                              </span>
                            )}
                          </div>
                          {onlineInfo && (
                            <div className="flex items-center gap-1 text-[10px] font-normal text-slate-400 mt-0.5">
                              {onlineInfo.deviceType === 'Mobile' ? (
                                <Smartphone className="w-3 h-3 text-emerald-400 shrink-0" />
                              ) : (
                                <Monitor className="w-3 h-3 text-emerald-400 shrink-0" />
                              )}
                              <span className="truncate">Đang xem: {onlineInfo.currentTabLabel}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded text-[11px] font-bold ${
                          emp.chucVu === 'Owner' || emp.chucVu === 'Admin' || emp.chucVu === 'Quản trị viên'
                            ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                            : emp.chucVu === 'Người quản lý'
                            ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                            : emp.chucVu === 'Kỹ sư thiết bị' || emp.chucVu === 'Trưởng phòng Kỹ thuật'
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                            : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                        }`}
                      >
                        {emp.chucVu}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap font-mono tabular-nums text-[11px]">
                      <div className="text-slate-200 font-semibold">{emp.ngayVao || '—'}</div>
                      <div className="text-slate-400">
                        Phép còn: {Math.max(0, (emp.ngayNghiPhepNam ?? 12) - (emp.ngayNghiPhepDaDung ?? 0))}/{emp.ngayNghiPhepNam ?? 12} ngày
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="space-y-0.5">
                        {isAdmin ? (
                          passStatus?.resetByAdmin ? (
                            <>
                              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-cyan-300">
                                <KeyRound className="w-3.5 h-3.5 shrink-0" />
                                <span>Admin đã đặt lại (Mã hóa)</span>
                              </div>
                              {passStatus.updatedAt && (
                                <div className="text-[10px] font-mono text-slate-400">
                                  {new Date(passStatus.updatedAt).toLocaleString('vi-VN')}
                                </div>
                              )}
                              {passStatus.resetBy && (
                                <div className="text-[10px] text-slate-500">
                                  Bởi: {passStatus.resetBy}
                                </div>
                              )}
                            </>
                          ) : passStatus?.userModified ? (
                            <>
                              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400">
                                <Lock className="w-3.5 h-3.5 shrink-0" />
                                <span>Đã tự đổi (Mã hóa)</span>
                              </div>
                              {passStatus.updatedAt && (
                                <div className="text-[10px] font-mono text-slate-500">
                                  {new Date(passStatus.updatedAt).toLocaleString('vi-VN')}
                                </div>
                              )}
                            </>
                          ) : (
                            <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-300">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>Mật khẩu mặc định</span>
                            </div>
                          )
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                            <Lock className="w-3.5 h-3.5" />
                            Mã hóa bảo mật
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5 flex-wrap max-w-xs">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 font-mono text-[10px] font-bold">
                          <LayoutGrid className="w-3 h-3" />
                          {effectiveViews.length}/{APP_VIEW_OPTIONS.length} views
                        </span>
                        {effectiveViews.slice(0, 2).map((vId) => {
                          const label = APP_VIEW_OPTIONS.find((o) => o.id === vId)?.label || vId;
                          return (
                            <span
                              key={vId}
                              className="text-[10px] px-1.5 py-0.5 bg-slate-800 text-slate-300 rounded border border-slate-700"
                            >
                              {label}
                            </span>
                          );
                        })}
                        {effectiveViews.length > 2 && (
                          <span className="text-[10px] text-slate-400">+{effectiveViews.length - 2}</span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-400 whitespace-nowrap">{emp.email}</td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-2">
                        {isAdmin &&
                          !isActive &&
                          (emp.maNhanVien.trim().toUpperCase() !== 'ID1460' ||
                            currentUser.maNhanVien.trim().toUpperCase() === 'ID1460') && (
                            <button
                              type="button"
                              onClick={() => openResetModal(emp)}
                              title="Đặt lại mật khẩu mới cho nhân viên khi họ quên hoặc cần reset"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 transition border border-amber-500/30 text-xs font-semibold"
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                              Đặt lại mật khẩu
                            </button>
                          )}
                        {isAdmin && (
                          <button
                            onClick={() => handleOpenEdit(emp)}
                            title="Sửa thông tin, ảnh & Phân quyền View"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition border border-slate-700 text-xs font-semibold"
                          >
                            <Edit className="w-3.5 h-3.5" />
                            Sửa / Quyền View
                          </button>
                        )}
                        {isActive && (
                          <span className="inline-flex items-center gap-1 text-emerald-400 font-bold text-xs bg-emerald-950/60 px-2.5 py-1 rounded-lg border border-emerald-800">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Đang dùng
                          </span>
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

      {/* Edit Employee / Rules & View Permissions Modal */}
      {editingEmployee && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="relative w-full max-w-2xl bg-slate-900 border border-slate-700 rounded-3xl shadow-2xl p-6 space-y-4 animate-in fade-in zoom-in-95 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-100">
                  Cập Nhật Tài Khoản & Phân Quyền View: {editingEmployee.tenNhanVien}
                </h3>
                <span className="font-mono text-xs text-indigo-400">{editingEmployee.maNhanVien}</span>
              </div>
              <button
                onClick={() => setEditingEmployee(null)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <CameraCaptureInput
                label="Ảnh Đại Diện Nhân Viên (Chụp Trực Tiếp / URL)"
                value={editAnhDaiDien}
                onChange={setEditAnhDaiDien}
                previewShape="square"
                compact
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-300 font-semibold block mb-1">Chức Vụ</label>
                  <select
                    value={editChucVu}
                    onChange={(e) => {
                      const nextRole = e.target.value as UserRole;
                      setEditChucVu(nextRole);
                      const allowAdmin = isAdminRole(nextRole, editingEmployee.maNhanVien);
                      const costRestricted = isCostRestrictedRole(nextRole, editingEmployee.maNhanVien);
                      const planEditRestricted = isPlanEditRestrictedRole(nextRole, editingEmployee.maNhanVien);
                      setEditAllowedViews((prev) =>
                        prev.filter(
                          (id) =>
                            (allowAdmin || !(ADMIN_ONLY_VIEWS as readonly string[]).includes(id)) &&
                            (!costRestricted || !(COST_RESTRICTED_VIEWS as readonly string[]).includes(id))
                        )
                      );
                      setEditRules((prev) => {
                        const filteredRules = prev.filter((r) => {
                          if (costRestricted && r === 'MANAGE_COSTS') return false;
                          if (planEditRestricted && (r === 'MANAGE_PLANS' || r === 'ALL')) return false;
                          if (r === 'ASSIGN_WORK' || r === 'DENY_ASSIGN_WORK') return false;
                          return true;
                        });
                        const defaultAssignForNextRole = canAssignWork({
                          maNhanVien: editingEmployee.maNhanVien,
                          chucVu: nextRole,
                        } as Employee);
                        if (defaultAssignForNextRole) {
                          filteredRules.push('ASSIGN_WORK');
                        }
                        return filteredRules;
                      });
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="Owner">Owner (Chủ hệ thống)</option>
                    <option value="Admin">Admin (Toàn quyền)</option>
                    <option value="Director">Director</option>
                    <option value="Người quản lý">Người quản lý</option>
                    <option value="Kỹ sư thiết bị">Kỹ sư thiết bị</option>
                    <option value="Kỹ thuật viên">Kỹ thuật viên</option>
                    <option value="Nhân viên vận hành">Nhân viên vận hành</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs text-slate-300 font-semibold block mb-1">
                    Đặt lại mật khẩu mới (để trống nếu giữ nguyên)
                  </label>
                  <div className="relative">
                    <input
                      type={showEditPass ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={editPassword}
                      onChange={(e) => setEditPassword(e.target.value)}
                      placeholder="Nhập mật khẩu mới (≥ 4 ký tự) để đặt lại..."
                      className="w-full pl-3 pr-9 py-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowEditPass((prev) => !prev)}
                      title={showEditPass ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                    >
                      {showEditPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {passwordStatuses[editingEmployee.maNhanVien.trim().toUpperCase()]?.userModified
                      ? 'Mật khẩu hiện tại đã được mã hóa bảo mật 1 chiều (không thể xem lại). Nhập vào đây để đặt lại mật khẩu mới nếu nhân viên quên.'
                      : 'Nhập mật khẩu mới nếu muốn thay đổi mật khẩu mặc định ban đầu.'}
                  </p>
                </div>

                <div>
                  <label className="text-xs text-slate-300 font-semibold block mb-1">Số điện thoại</label>
                  <input
                    type="text"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                  />
                </div>

                <div>
                  <label className="text-xs text-slate-300 font-semibold block mb-1">Email</label>
                  <input
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="text-xs text-slate-300 font-semibold block mb-1">Ngày tháng năm sinh</label>
                  <input
                    type="date"
                    value={editNgaySinh}
                    onChange={(e) => setEditNgaySinh(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                  />
                </div>

                <div>
                  <label className="text-xs text-slate-300 font-semibold block mb-1">Quê quán</label>
                  <input
                    type="text"
                    value={editQueQuan}
                    onChange={(e) => setEditQueQuan(e.target.value)}
                    placeholder="VD: Bến Tre / Hà Nội..."
                    className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="text-xs text-slate-300 font-semibold block mb-1">Ngày vào làm</label>
                  <input
                    type="date"
                    value={editNgayVao}
                    onChange={(e) => setEditNgayVao(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                  />
                </div>

                <div>
                  <label className="text-xs text-slate-300 font-semibold block mb-1">Phòng ban / Bộ phận</label>
                  <input
                    type="text"
                    value={editPhongBan}
                    onChange={(e) => setEditPhongBan(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="text-xs text-slate-300 font-semibold block mb-1">Số ngày nghỉ phép / năm</label>
                  <input
                    type="number"
                    min={0}
                    max={365}
                    step={0.5}
                    value={editNghiPhepNam}
                    onChange={(e) => setEditNghiPhepNam(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                  />
                </div>

                <div>
                  <label className="text-xs text-slate-300 font-semibold block mb-1">Số ngày phép đã nghỉ</label>
                  <input
                    type="number"
                    min={0}
                    max={365}
                    step={0.5}
                    value={editNghiPhepDaDung}
                    onChange={(e) => setEditNghiPhepDaDung(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                  />
                </div>
              </div>

              {/* Optional User View Permissions */}
              <div className="p-3.5 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs text-cyan-300 font-bold flex items-center gap-1.5">
                    <LayoutGrid className="w-3.5 h-3.5" />
                    Phân Quyền Giao Diện (View Permissions - Tùy Chọn)
                    <span className="ml-1 px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 font-mono text-[10px]">
                      {
                        APP_VIEW_OPTIONS.filter((v) => {
                          const isAdminOnly = (ADMIN_ONLY_VIEWS as readonly string[]).includes(v.id);
                          const isCostOnly = (COST_RESTRICTED_VIEWS as readonly string[]).includes(v.id);
                          const locked =
                            (isAdminOnly && !isAdminRole(editChucVu, editingEmployee.maNhanVien)) ||
                            (isCostOnly && isCostRestrictedRole(editChucVu, editingEmployee.maNhanVien));
                          return !locked && editAllowedViews.includes(v.id);
                        }).length
                      }
                      /{APP_VIEW_OPTIONS.length}
                    </span>
                  </label>
                  <div className="flex items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        const allowAdmin = isAdminRole(editChucVu, editingEmployee.maNhanVien);
                        const costRestricted = isCostRestrictedRole(editChucVu, editingEmployee.maNhanVien);
                        setEditAllowedViews(
                          APP_VIEW_OPTIONS.filter(
                            (v) =>
                              (allowAdmin || !(ADMIN_ONLY_VIEWS as readonly string[]).includes(v.id)) &&
                              (!costRestricted || !(COST_RESTRICTED_VIEWS as readonly string[]).includes(v.id))
                          ).map((v) => v.id)
                        );
                      }}
                      className="text-cyan-400 hover:underline font-semibold"
                    >
                      Chọn Tất Cả
                    </button>
                    <span className="text-slate-600">•</span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditAllowedViews(
                          getDefaultAllowedViewsForRole(editChucVu, editingEmployee.maNhanVien)
                        );
                        setEditRules(
                          getDefaultRulesForRole(editChucVu, editingEmployee.maNhanVien)
                        );
                      }}
                      className="text-indigo-400 hover:underline font-semibold"
                    >
                      Mặc Định Theo Vai Trò
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {APP_VIEW_OPTIONS.map((v) => {
                    const isAdminOnly = (ADMIN_ONLY_VIEWS as readonly string[]).includes(v.id);
                    const isCostOnly = (COST_RESTRICTED_VIEWS as readonly string[]).includes(v.id);
                    const lockedForRole =
                      (isAdminOnly && !isAdminRole(editChucVu, editingEmployee.maNhanVien)) ||
                      (isCostOnly && isCostRestrictedRole(editChucVu, editingEmployee.maNhanVien));
                    const checked = !lockedForRole && editAllowedViews.includes(v.id);
                    return (
                      <label
                        key={v.id}
                        className={`flex items-center justify-between gap-2 p-2 rounded-xl border transition ${
                          lockedForRole
                            ? 'bg-slate-900/50 border-slate-800 text-slate-500 cursor-not-allowed opacity-60'
                            : checked
                            ? 'bg-cyan-600/20 border-cyan-500/50 text-cyan-200 font-semibold cursor-pointer'
                            : 'bg-slate-800/60 border-slate-700 text-slate-400 cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={lockedForRole}
                            onChange={() =>
                              toggleViewPermission(editAllowedViews, setEditAllowedViews, v.id)
                            }
                            className="rounded text-cyan-600 focus:ring-0 disabled:opacity-40"
                          />
                          <span className="truncate">{v.label}</span>
                        </div>
                        {isAdminOnly && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/30 shrink-0">
                            Admin
                          </span>
                        )}
                        {isCostOnly && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 shrink-0">
                            Quản lý / KS
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-xs text-slate-300 font-semibold">
                    Quyền Hạn Thao Tác (Rules)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setEditRules(getDefaultRulesForRole(editChucVu, editingEmployee.maNhanVien))
                    }
                    className="text-[11px] text-indigo-400 hover:underline font-semibold"
                  >
                    Mặc Định Rules
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  {ALL_PERMISSION_RULES.map((rule) => {
                    const costRestricted = isCostRestrictedRole(editChucVu, editingEmployee.maNhanVien);
                    const planEditRestricted = isPlanEditRestrictedRole(editChucVu, editingEmployee.maNhanVien);
                    const isRoleAdmin = isAdminRole(editChucVu, editingEmployee.maNhanVien);
                    const ruleLocked =
                      (rule === 'MANAGE_COSTS' && costRestricted) ||
                      ((rule === 'MANAGE_PLANS' || rule === 'ALL') && planEditRestricted) ||
                      (rule === 'ASSIGN_WORK' && isRoleAdmin);
                    const isChecked =
                      rule === 'ASSIGN_WORK' && isRoleAdmin
                        ? true
                        : !ruleLocked && editRules.includes(rule);
                    return (
                      <label
                        key={rule}
                        className={`flex items-center gap-2 p-2 rounded-lg border transition ${
                          ruleLocked
                            ? 'bg-slate-900/50 border-slate-800 text-slate-500 cursor-not-allowed opacity-60'
                            : isChecked
                            ? 'bg-indigo-600/20 border-indigo-500/50 text-indigo-300 font-bold cursor-pointer'
                            : 'bg-slate-800 border-slate-700 text-slate-400 cursor-pointer'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          disabled={ruleLocked}
                          onChange={(e) => {
                            if (ruleLocked) return;
                            if (e.target.checked) {
                              setEditRules(Array.from(new Set([...editRules, rule])));
                            } else {
                              setEditRules(editRules.filter((r) => r !== rule));
                            }
                          }}
                          className="rounded text-indigo-600 focus:ring-0 disabled:opacity-40"
                        />
                        <span className="font-mono text-[10px] truncate">
                          {rule === 'ASSIGN_WORK' ? 'ASSIGN_WORK (Giao việc)' : rule}
                        </span>
                      </label>
                    );
                  })}
                </div>
                <p className="text-[11px] text-slate-400 mt-1.5">
                  Admin có thể bật/tắt bổ sung bất kỳ giao diện hoặc quyền thao tác nào ngoài bộ quyền cơ bản của vai trò.
                </p>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingEmployee(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
                >
                  Lưu Thay Đổi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Employee Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="relative w-full max-w-xl bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl p-6 space-y-4 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-slate-100">Thêm Nhân Sự Bộ Phận Kỹ Thuật</h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="space-y-3.5">
              <CameraCaptureInput
                label="Ảnh Đại Diện Nhân Viên Mới (Chụp Trực Tiếp / URL)"
                value={anhDaiDien}
                onChange={setAnhDaiDien}
                previewShape="square"
                compact
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-400 font-semibold block mb-1">Mã NV / Username *</label>
                  <input
                    type="text"
                    value={maNhanVien}
                    onChange={(e) => setMaNhanVien(e.target.value)}
                    placeholder="VD: ID1801"
                    required
                    className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                  />
                </div>

                <div>
                  <label className="text-xs text-slate-400 font-semibold block mb-1">Họ Và Tên *</label>
                  <input
                    type="text"
                    value={tenNhanVien}
                    onChange={(e) => setTenNhanVien(e.target.value)}
                    placeholder="VD: Trần Văn Bình"
                    required
                    className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="text-xs text-slate-400 font-semibold block mb-1">Mật khẩu ban đầu</label>
                  <input
                    type="text"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu ban đầu..."
                    className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                  />
                </div>

                <div>
                  <label className="text-xs text-slate-400 font-semibold block mb-1">Chức Vụ</label>
                  <select
                    value={chucVu}
                    onChange={(e) => {
                      const nextRole = e.target.value as UserRole;
                      setChucVu(nextRole);
                      setNewAllowedViews(getDefaultAllowedViewsForRole(nextRole, maNhanVien));
                      setNewRules(getDefaultRulesForRole(nextRole, maNhanVien));
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="Owner">Owner</option>
                    <option value="Admin">Admin</option>
                    <option value="Director">Director</option>
                    <option value="Người quản lý">Người quản lý</option>
                    <option value="Kỹ sư thiết bị">Kỹ sư thiết bị</option>
                    <option value="Kỹ thuật viên">Kỹ thuật viên</option>
                    <option value="Nhân viên vận hành">Nhân viên vận hành</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs text-slate-400 font-semibold block mb-1">Số Điện Thoại</label>
                  <input
                    type="text"
                    value={soDienThoai}
                    onChange={(e) => setSoDienThoai(e.target.value)}
                    placeholder="0912 345 678"
                    className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                  />
                </div>

                <div>
                  <label className="text-xs text-slate-400 font-semibold block mb-1">Ngày Vào Làm</label>
                  <input
                    type="date"
                    value={ngayVao}
                    onChange={(e) => setNgayVao(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                  />
                </div>

                <div>
                  <label className="text-xs text-slate-400 font-semibold block mb-1">Ngày Sinh</label>
                  <input
                    type="date"
                    value={ngaySinh}
                    onChange={(e) => setNgaySinh(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                  />
                </div>

                <div>
                  <label className="text-xs text-slate-400 font-semibold block mb-1">Quê Quán</label>
                  <input
                    type="text"
                    value={queQuan}
                    onChange={(e) => setQueQuan(e.target.value)}
                    placeholder="VD: Đồng Nai / Nghệ An"
                    className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="text-xs text-slate-400 font-semibold block mb-1">Phòng Ban</label>
                  <input
                    type="text"
                    value={phongBan}
                    onChange={(e) => setPhongBan(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="text-xs text-slate-400 font-semibold block mb-1">Số Ngày Phép Năm</label>
                  <input
                    type="number"
                    min={0}
                    max={365}
                    step={0.5}
                    value={ngayNghiPhepNam}
                    onChange={(e) => setNgayNghiPhepNam(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-400 font-semibold block mb-1">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="binh.tran@factory.com"
                  className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Optional User View Permissions */}
              <div className="p-3.5 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs text-cyan-300 font-bold flex items-center gap-1.5">
                    <LayoutGrid className="w-3.5 h-3.5" />
                    Phân Quyền View Tùy Chọn
                    <span className="ml-1 px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 font-mono text-[10px]">
                      {
                        APP_VIEW_OPTIONS.filter((v) => {
                          const isAdminOnly = (ADMIN_ONLY_VIEWS as readonly string[]).includes(v.id);
                          const isCostOnly = (COST_RESTRICTED_VIEWS as readonly string[]).includes(v.id);
                          const locked =
                            (isAdminOnly && !isAdminRole(chucVu, maNhanVien)) ||
                            (isCostOnly && isCostRestrictedRole(chucVu, maNhanVien));
                          return !locked && newAllowedViews.includes(v.id);
                        }).length
                      }
                      /{APP_VIEW_OPTIONS.length}
                    </span>
                  </label>
                  <div className="flex items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        const allowAdmin = isAdminRole(chucVu, maNhanVien);
                        const costRestricted = isCostRestrictedRole(chucVu, maNhanVien);
                        setNewAllowedViews(
                          APP_VIEW_OPTIONS.filter(
                            (v) =>
                              (allowAdmin || !(ADMIN_ONLY_VIEWS as readonly string[]).includes(v.id)) &&
                              (!costRestricted || !(COST_RESTRICTED_VIEWS as readonly string[]).includes(v.id))
                          ).map((v) => v.id)
                        );
                      }}
                      className="text-cyan-400 hover:underline font-semibold"
                    >
                      Chọn Tất Cả
                    </button>
                    <span className="text-slate-600">•</span>
                    <button
                      type="button"
                      onClick={() => {
                        setNewAllowedViews(getDefaultAllowedViewsForRole(chucVu, maNhanVien));
                        setNewRules(getDefaultRulesForRole(chucVu, maNhanVien));
                      }}
                      className="text-indigo-400 hover:underline font-semibold"
                    >
                      Mặc Định Theo Vai Trò
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                  {APP_VIEW_OPTIONS.map((v) => {
                    const isAdminOnly = (ADMIN_ONLY_VIEWS as readonly string[]).includes(v.id);
                    const isCostOnly = (COST_RESTRICTED_VIEWS as readonly string[]).includes(v.id);
                    const lockedForRole =
                      (isAdminOnly && !isAdminRole(chucVu, maNhanVien)) ||
                      (isCostOnly && isCostRestrictedRole(chucVu, maNhanVien));
                    const checked = !lockedForRole && newAllowedViews.includes(v.id);
                    return (
                      <label
                        key={v.id}
                        className={`flex items-center justify-between gap-2 p-1.5 rounded-lg border transition ${
                          lockedForRole
                            ? 'bg-slate-900/50 border-slate-800 text-slate-500 cursor-not-allowed opacity-60'
                            : checked
                            ? 'bg-cyan-600/20 border-cyan-500/50 text-cyan-200 font-semibold cursor-pointer'
                            : 'bg-slate-800/60 border-slate-700 text-slate-400 cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={lockedForRole}
                            onChange={() => toggleViewPermission(newAllowedViews, setNewAllowedViews, v.id)}
                            className="rounded text-cyan-600 focus:ring-0 disabled:opacity-40"
                          />
                          <span className="truncate text-[11px]">{v.label}</span>
                        </div>
                        {isAdminOnly && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/30 shrink-0">
                            Admin
                          </span>
                        )}
                        {isCostOnly && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 shrink-0">
                            Quản lý / KS
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-xs text-slate-300 font-semibold">
                    Quyền Hạn Thao Tác (Rules)
                  </label>
                  <button
                    type="button"
                    onClick={() => setNewRules(getDefaultRulesForRole(chucVu, maNhanVien))}
                    className="text-[11px] text-indigo-400 hover:underline font-semibold"
                  >
                    Mặc Định Rules
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-xs">
                  {ALL_PERMISSION_RULES.map((rule) => {
                    const costRestricted = isCostRestrictedRole(chucVu, maNhanVien);
                    const planEditRestricted = isPlanEditRestrictedRole(chucVu, maNhanVien);
                    const isRoleAdmin = isAdminRole(chucVu, maNhanVien);
                    const ruleLocked =
                      (rule === 'MANAGE_COSTS' && costRestricted) ||
                      ((rule === 'MANAGE_PLANS' || rule === 'ALL') && planEditRestricted) ||
                      (rule === 'ASSIGN_WORK' && isRoleAdmin);
                    const isChecked =
                      rule === 'ASSIGN_WORK' && isRoleAdmin
                        ? true
                        : !ruleLocked && newRules.includes(rule);
                    return (
                      <label
                        key={rule}
                        className={`flex items-center gap-2 p-1.5 rounded-lg border transition ${
                          ruleLocked
                            ? 'bg-slate-900/50 border-slate-800 text-slate-500 cursor-not-allowed opacity-60'
                            : isChecked
                            ? 'bg-indigo-600/20 border-indigo-500/50 text-indigo-300 font-bold cursor-pointer'
                            : 'bg-slate-800 border-slate-700 text-slate-400 cursor-pointer'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          disabled={ruleLocked}
                          onChange={(e) => {
                            if (ruleLocked) return;
                            if (e.target.checked) {
                              setNewRules(Array.from(new Set([...newRules, rule])));
                            } else {
                              setNewRules(newRules.filter((r) => r !== rule));
                            }
                          }}
                          className="rounded text-indigo-600 focus:ring-0 disabled:opacity-40"
                        />
                        <span className="font-mono text-[10px] truncate">
                          {rule === 'ASSIGN_WORK' ? 'ASSIGN_WORK (Giao việc)' : rule}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
                >
                  Lưu Nhân Viên
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin Password Reset Modal */}
      {isAdmin && resetTarget && (() => {
        const targetStatus = passwordStatuses[resetTarget.maNhanVien.trim().toUpperCase()];
        const strength = getPasswordStrength(resetNewPass);
        const confirmMismatch =
          resetConfirmPass.length > 0 && resetNewPass.trim() !== resetConfirmPass.trim();

        return (
          <div
            onClick={() => !resetBusy && setResetTarget(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
                    <KeyRound className="w-5 h-5 text-amber-400" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-100">Đặt Lại Mật Khẩu Người Dùng</h3>
                    <p className="text-xs text-slate-400">
                      {resetTarget.tenNhanVien} • <span className="font-mono text-indigo-300">{resetTarget.maNhanVien}</span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={resetBusy}
                  onClick={() => setResetTarget(null)}
                  className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Target User Info Summary */}
              <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-950/70 border border-slate-800 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={
                      resetTarget.anhDaiDien ||
                      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80'
                    }
                    alt={resetTarget.tenNhanVien}
                    className="w-9 h-9 rounded-full object-cover border border-slate-700 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="font-bold text-slate-100 truncate">{resetTarget.tenNhanVien}</div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {resetTarget.chucVu} • {resetTarget.email || 'Chưa có email'}
                    </div>
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 border ${
                    targetStatus?.userModified
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                  }`}
                >
                  {targetStatus?.resetByAdmin
                    ? 'Admin đã reset'
                    : targetStatus?.userModified
                    ? 'Đã tự đổi'
                    : 'Mặc định'}
                </span>
              </div>

              {/* Security Notice */}
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-200/90 leading-relaxed flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>
                  Mật khẩu cũ được mã hóa một chiều nên không thể xem lại. Sau khi đặt lại, toàn bộ phiên đăng nhập cũ của <strong>{resetTarget.maNhanVien}</strong> sẽ tự động bị đăng xuất. Hãy gửi mật khẩu mới qua kênh riêng tư và nhắc nhân viên đổi lại ngay trong <strong>Hồ Sơ Cá Nhân</strong>.
                </span>
              </div>

              {resetError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-medium flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{resetError}</span>
                </div>
              )}

              <form onSubmit={handleQuickPasswordReset} className="space-y-3.5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs text-slate-300 font-semibold">
                      Mật khẩu mới (tối thiểu 4 ký tự) *
                    </label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const generated = generateStrongTempPassword();
                          setResetNewPass(generated);
                          setResetConfirmPass(generated);
                          setShowResetPass(true);
                          setResetCopied(false);
                          setResetError('');
                        }}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-300 border border-indigo-500/30 text-[11px] font-semibold transition"
                      >
                        <RefreshCw className="w-3 h-3" />
                        Tạo ngẫu nhiên
                      </button>
                      {resetNewPass.trim().length > 0 && (
                        <button
                          type="button"
                          onClick={() => void handleCopyTempPassword()}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[11px] font-semibold transition"
                        >
                          {resetCopied ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-400" />
                              <span className="text-emerald-300">Đã chép</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Sao chép</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="relative">
                    <input
                      type={showResetPass ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={4}
                      maxLength={128}
                      value={resetNewPass}
                      onChange={(e) => {
                        setResetNewPass(e.target.value);
                        setResetError('');
                      }}
                      placeholder="Nhập mật khẩu tạm mới..."
                      className="w-full pl-3 pr-9 py-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-100 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowResetPass((prev) => !prev)}
                      title={showResetPass ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                    >
                      {showResetPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {resetNewPass.trim().length > 0 && (
                    <div className="space-y-1 pt-0.5">
                      <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-200 ${strength.barClass}`}
                          style={{ width: strength.width }}
                        />
                      </div>
                      <div className={`text-[10px] font-semibold ${strength.colorClass}`}>
                        Độ mạnh mật khẩu: {strength.label}
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs text-slate-300 font-semibold block">
                    Xác nhận mật khẩu mới *
                  </label>
                  <input
                    type={showResetPass ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={4}
                    maxLength={128}
                    value={resetConfirmPass}
                    onChange={(e) => {
                      setResetConfirmPass(e.target.value);
                      setResetError('');
                    }}
                    placeholder="Nhập lại mật khẩu mới để xác nhận..."
                    className={`w-full px-3 py-2 rounded-xl bg-slate-800 border text-slate-100 text-sm font-mono focus:outline-none focus:ring-2 ${
                      confirmMismatch
                        ? 'border-rose-500 focus:ring-rose-500'
                        : 'border-slate-700 focus:ring-amber-500'
                    }`}
                  />
                  {confirmMismatch && (
                    <p className="text-[11px] text-rose-400 font-medium">
                      Mật khẩu xác nhận chưa khớp với mật khẩu mới.
                    </p>
                  )}
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                  <button
                    type="button"
                    disabled={resetBusy}
                    onClick={() => setResetTarget(null)}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={
                      resetBusy ||
                      resetNewPass.trim().length < 4 ||
                      resetNewPass.trim() !== resetConfirmPass.trim()
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white text-xs font-bold shadow-lg shadow-amber-900/30 transition"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    {resetBusy ? 'Đang cập nhật...' : 'Xác Nhận Đặt Lại Mật Khẩu'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
