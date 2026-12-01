# HƯỚNG DẪN CHỈNH SỬA CODE & NỘI DUNG HIỂN THỊ (FACILITY SYSTEM MANAGEMENT)

Tài liệu này hướng dẫn chi tiết cấu trúc mã nguồn mới nhất, cách chỉnh sửa giao diện chữ, dữ liệu khởi tạo, mẫu báo cáo tháng chuẩn Hạ tầng Nhà máy (FM), biểu đồ năng lượng 3 năm & biểu giá, ma trận phân quyền RBAC, công việc đầu ngày, đấu nối Utility/LOTO & giờ chạy MNK, hệ thống gửi Email HTML / thông báo Web, tự động sao lưu Google Drive 24/7 (kèm 6 file Excel), đồng bộ Firebase Firestore và quy trình thêm tính năng mới có **tự động cập nhật tài liệu**.

> **Cơ chế tự động cập nhật**: Khi thêm phân hệ mới, component mới hoặc chạy `npm run sync-docs` / `npm run build`, cây thư mục mã nguồn và bảng ánh xạ tính năng dưới đây sẽ tự động cập nhật theo file thực tế trong dự án.

---

## 1. Cấu Trúc Thư Mục Mã Nguồn (Tự Động Đồng Bộ)

<!-- AUTO-SYNC:REPO-TREE:START -->
#### Tệp gốc & Cấu hình
- `index.html`: Tiêu đề trang web (<title>), thẻ meta SEO & font chữ hệ thống
- `metadata.json`: Tên, mô tả và quyền truy cập thiết bị (camera)
- `package.json`: Danh sách thư viện & lệnh build/dev/start/lint/sync-docs
- `vite.config.ts`: Cấu hình Vite, React, Tailwind v4 & cổng dev server 3000
- `server.ts`: Express server tích hợp Vite dev middleware, API gửi Email (/api/send-email), lưu trữ cục bộ (CMMS_DATA_DIR) & API Sao lưu tự động 24/7 lên Google Drive kèm 6 file Excel (.xlsx)
- `firestore.rules`: Quy tắc bảo mật Cloud Firestore theo RBAC & schema validation
- `firebase-blueprint.json`: Bản thiết kế schema toàn bộ collection Firestore
- `.env.example`: Mẫu biến môi trường (NODE_ENV, CMMS_DATA_DIR, SMTP, RESEND_API_KEY, EMAIL_WEBHOOK_URL, GDRIVE_BACKUP_WEBHOOK_URL, GDRIVE_BACKUP_SECRET)

#### Cấu hình UI (`src/config`)
- `src/config/uiTexts.ts`: [QUAN TRỌNG] Toàn bộ nội dung chữ, tên menu & nhãn form giao diện

#### Kiểu dữ liệu (`src/types`)
- `src/types/cmms.ts`: Định nghĩa kiểu dữ liệu (Interface), APP_VIEW_OPTIONS, MonthlyBoardReportConfig, Utility/Compressor, DailyAreaCheck & hằng số điện/nước

#### Dữ liệu mẫu (`src/data`)
- `src/data/equipment_parsed.json`: Dữ liệu danh sách thiết bị gốc đã chuẩn hóa JSON
- `src/data/initialData.ts`: Dữ liệu mẫu ban đầu (Thiết bị, Nhân viên, Vật tư, Dự án, Kiểm định, Dụng cụ, Công việc đầu ngày...)
- `src/data/utilityAndCompressorData.ts`: Dữ liệu chuẩn hóa cho phân hệ Đấu Nối Utility (LOTO) & Theo Dõi Giờ Chạy Máy Nén Khí

#### State & Context (`src/context`)
- `src/context/CMMSContext.tsx`: State trung tâm, LocalStorage, Firestore sync, đăng nhập, phân quyền, Báo cáo tháng, Email/Web Notification & Sao lưu

#### Nghiệp vụ & Tính toán (`src/utils`)
- `src/utils/cmmsLogic.test.ts`: Unit test kiểm tra logic nghiệp vụ CMMS
- `src/utils/cmmsLogic.ts`: Nghiệp vụ chu kỳ bảo trì/kiểm định, tách người thực hiện, phân quyền RBAC (chi phí/xóa/CSV/kế hoạch) & tiến độ dự án
- `src/utils/codeExport.ts`: Tiện ích xuất/tải mã nguồn hoặc cấu hình
- `src/utils/costForecasting.ts`: Mô hình dự báo chi phí bảo trì 6 tháng & hồi quy tuyến tính (OLS)
- `src/utils/emailTemplates.ts`: Trình dựng mẫu Email HTML chuyên nghiệp chuẩn màu sắc theo loại cảnh báo
- `src/utils/excelExport.ts`: Xuất Excel (.xlsx) đa Sheet định dạng đẹp kèm khung ký duyệt
- `src/utils/firebaseClient.ts`: Khởi tạo Firebase App, Firestore & Google Auth từ cấu hình dự án
- `src/utils/firestoreSync.ts`: Sanitizer payload, đồng bộ snapshot & real-time listener với Cloud Firestore
- `src/utils/gmailAuth.ts`: Xác thực OAuth phía client để gửi email qua Gmail API
- `src/utils/imageUtils.tsx`: Xử lý ảnh Google Drive, nén ảnh chụp và ảnh dự phòng
- `src/utils/utilityCompressorCsv.ts`: Nhập/xuất CSV cho dữ liệu Đấu Nối Utility và Giờ Chạy Máy Nén Khí

#### Layout & Modals (`src/components`)
- `src/components/BackupDataModal.tsx`: Trung tâm Sao lưu JSON/Excel, Tự động Sao lưu Google Drive 24/7 (kèm 6 file Excel phân hệ) & Khôi phục (ID1460 / Owner)
- `src/components/CostModal.tsx`: Ghi nhận / Sửa chứng từ chi phí
- `src/components/CostPredictiveAnalysis.tsx`: Phân tích & biểu đồ D3 xu hướng dự báo chi phí 6 tháng tới
- `src/components/EquipmentDetailModal.tsx`: Xem chi tiết thông số kỹ thuật & lịch sử thiết bị
- `src/components/EquipmentModal.tsx`: Thêm / Sửa thiết bị và chụp ảnh
- `src/components/Header.tsx`: Thanh Header, Quét QR, Nền Sáng/Tối, Chuông cảnh báo, Sao lưu & Tài khoản
- `src/components/LoginPage.tsx`: Màn hình đăng nhập & quy tắc xác thực
- `src/components/MaintenanceExecutionModal.tsx`: Biên bản hoàn tất bảo trì/sửa chữa, chụp ảnh trước/sau & tự tạo kỳ tiếp
- `src/components/MeterReadingModal.tsx`: Chốt chỉ số đồng hồ Điện - Nước hàng ngày
- `src/components/Navigation.tsx`: Sidebar điều hướng trái, lọc theo phân quyền & huy hiệu đếm thời gian thực
- `src/components/QRModal.tsx`: Xem & In tem mã QR thiết bị
- `src/components/QRScannerModal.tsx`: Quét mã QR bằng camera hoặc nhập tay mã thiết bị
- `src/components/SparePartModal.tsx`: Thêm / Sửa danh mục phụ tùng kho
- `src/components/StockTransactionModal.tsx`: Phiếu Nhập kho / Xuất kho sử dụng / Hoàn kho
- `src/components/TicketModal.tsx`: Tạo / Cập nhật phiếu sự cố (chọn nhiều người & ảnh trước/sau)

#### Component dùng chung (`src/components/common`)
- `src/components/common/CameraCaptureInput.tsx`: Component chụp ảnh camera hoặc tải tệp ảnh
- `src/components/common/EmailDispatchModal.tsx`: Hộp thoại xem trước nội dung Email HTML và chọn kênh gửi
- `src/components/common/GoogleSignInButton.tsx`: Nút đăng nhập / kết nối tài khoản Google đồng bộ Cloud
- `src/components/common/MultiAssigneePicker.tsx`: Bộ chọn nhiều nhân viên thực hiện cùng lúc
- `src/components/common/NumericInput.tsx`: Ô nhập số định dạng chuẩn
- `src/components/common/PurchaseRequestSection.tsx`: Phân hệ Đề xuất mua sắm vật tư, phụ tùng & dụng cụ có quy trình phê duyệt
- `src/components/common/SmartHorizontalScroll.tsx`: Thanh cuộn ngang đồng bộ đầu/cuối bảng dữ liệu lớn
- `src/components/common/WebNotificationToast.tsx`: Hiển thị thông báo nổi trực tiếp trên Web (miễn phí)
- `src/components/common/WorkAssignmentModal.tsx`: Form Giao việc nhiều người & gửi Email thông báo

#### Biểu đồ Dashboard (`src/components/dashboard`)
- `src/components/dashboard/MaintenanceD3Summary.tsx`: Biểu đồ D3 phân tích quá hạn & lịch trọng điểm trên Dashboard
- `src/components/dashboard/MonthlyTicketsMaintenanceChart.tsx`: Biểu đồ đối chiếu khối lượng Tickets sự cố & Bảo trì theo từng tháng

#### Phân hệ Năng lượng (`src/components/energy`)
- `src/components/energy/DailyPowerModal.tsx`: Nhập liệu chỉ số điện hàng ngày
- `src/components/energy/DailyReadingsWithAlerts.tsx`: Bảng chỉ số điện/nước hàng ngày & cảnh báo vượt ngưỡng
- `src/components/energy/EnergyCompareDashboard.tsx`: Dashboard phân tích & so sánh tiêu thụ điện EVN / Solar theo khung giờ & 3 năm
- `src/components/energy/MeterReadingEditModal.tsx`: Chỉnh sửa bản ghi chỉ số đồng hồ điện/nước đã chốt
- `src/components/energy/MonthlyEnergyTrendChart.tsx`: Biểu đồ xu hướng tiêu thụ điện năng theo tháng
- `src/components/energy/Power10DaysModal.tsx`: Nhập liệu điện chu kỳ 10 ngày
- `src/components/energy/TariffConfigModal.tsx`: Cấu hình đơn giá điện EVN, Solar (chiết khấu %), Nước & tỷ giá USD
- `src/components/energy/ThreeYearMonthlyEnergyChart.tsx`: Biểu đồ cột nhóm / đường xu hướng so sánh tổng điện năng từng tháng qua 3 năm (2024–2026)
- `src/components/energy/WaterCompareDashboard.tsx`: Dashboard phân tích & so sánh tiêu thụ nước theo kỳ
- `src/components/energy/WaterRecordingModal.tsx`: Nhập liệu chỉ số nước tháng
- `src/components/energy/ZoneEnergyAnalysisSection.tsx`: Phân tích chi tiết tiêu thụ điện theo 3 khu vực Production, Utility & Office

#### Phân hệ Báo cáo (`src/components/reports`)
- `src/components/reports/MonthlyReportCustomizerPanel.tsx`: Bảng tùy chỉnh báo cáo tháng, 4 mẫu chuẩn FM, mục tiêu KPI, HSE & đánh giá tự động 6 hệ thống hạ tầng

#### Các Tab chức năng (`src/components/tabs`)
- `src/components/tabs/AdminDashboardTab.tsx`: Dashboard Admin D3: OEE, MTBF, MTTR & tỷ lệ PM/CM (Chỉ Admin)
- `src/components/tabs/AuditLogTab.tsx`: Nhật ký tác động toàn hệ thống (hiển thị chính xác ID & tên tài khoản, xuất CSV)
- `src/components/tabs/CompressorRuntimeTab.tsx`: Theo dõi giờ chạy máy nén khí theo tháng & cảnh báo chu kỳ thay vật tư tiêu hao
- `src/components/tabs/CostTab.tsx`: Quản lý chi phí & Phân tích dự báo ngân sách 6 tháng tới (ẩn với KTV)
- `src/components/tabs/DashboardTab.tsx`: Tổng quan O&M, KPI, công việc của tôi, lịch 30 ngày & nút Download CSV (ẩn với Kỹ thuật viên)
- `src/components/tabs/DocumentsTab.tsx`: Tra cứu tài liệu SOP, File & Checklist tương tác (ẩn xóa với KTV)
- `src/components/tabs/EmailAlertsTab.tsx`: Cấu hình thông báo Web miễn phí & Email tự động, mẫu HTML & nhật ký gửi
- `src/components/tabs/EmployeePerformanceTab.tsx`: Đánh giá hiệu quả nhân viên & biểu đồ D3 (Chỉ Admin)
- `src/components/tabs/EmployeesTab.tsx`: Quản lý nhân sự & phân quyền View theo tài khoản
- `src/components/tabs/EnergyTab.tsx`: Giám sát & phân tích năng lượng Điện - Nước, biểu đồ 3 năm & phân bổ 3 khu vực
- `src/components/tabs/EquipmentTab.tsx`: Danh mục máy móc thiết bị & QR Code (Kỹ thuật viên chỉ sửa, không xóa)
- `src/components/tabs/MaintenanceTab.tsx`: Kế hoạch định kỳ (KTV chỉ xem), Lịch sử (Bảo trì vs Sửa chữa), Lịch kéo thả & Xuất Excel
- `src/components/tabs/MonthlyBoardReportTab.tsx`: Báo cáo tháng chuẩn bộ phận Quản lý Cơ sở Hạ tầng Nhà máy, tùy chỉnh linh hoạt, in PDF/HTML/CSV & gửi Email BGĐ
- `src/components/tabs/MorningChecksTab.tsx`: Công việc đầu ngày: phân quyền kiểm tra Vòng trong, Vòng Ngoài, Phòng Utility & ghi nhận báo cáo
- `src/components/tabs/MyTasksTab.tsx`: Danh sách công việc được giao cho tài khoản đang đăng nhập
- `src/components/tabs/ProfileTab.tsx`: Hồ sơ cá nhân, phép năm & đổi mật khẩu
- `src/components/tabs/ProjectsTab.tsx`: Quản lý Dự án kỹ thuật (WBS, Kanban, Cột mốc, Rủi ro, Ngân sách — ẩn xóa & chi phí với KTV)
- `src/components/tabs/SafetyInspectionTab.tsx`: Quản lý Kiểm định an toàn & Hiệu chuẩn có nhắc lịch & gửi mail tự động
- `src/components/tabs/SparePartsTab.tsx`: Kho phụ tùng, Nhật ký xuất nhập kho & Đề xuất mua sắm (ẩn giá & xóa với KTV)
- `src/components/tabs/TicketsTab.tsx`: Quản lý Tickets sự cố & sửa chữa (KTV chỉ sửa, không xóa)
- `src/components/tabs/ToolsManagementTab.tsx`: Quản lý Dụng cụ & Đồ nghề, sổ Mượn/Trả & hạn hiệu chuẩn (KTV chỉ sửa, không xóa)
- `src/components/tabs/UtilityConnectivityTab.tsx`: Tra cứu đấu nối nguồn cấp Utility (Điện, Nước lạnh, Khí nén...) & quy trình cô lập LOTO

#### Scripts tự động hóa (`scripts`)
- `scripts/build_real_cmms_data.py`: Script Python tạo dữ liệu thiết bị & lịch sử thực tế từ CSV
- `scripts/generate_cmms_dataset.py`: Script Python sinh bộ dữ liệu mẫu CMMS
- `scripts/generate_complete_cmms_dataset.py`: Script Python tổng hợp dữ liệu CMMS đầy đủ
- `scripts/generate_full_cmms.py`: Script Python khởi tạo dữ liệu nhà máy đầy đủ
- `scripts/parseEquipment.cjs`: Script Node.js phân tích dữ liệu thiết bị từ bảng CSV
- `scripts/seedData.cjs`: Script Node.js nạp dữ liệu khởi tạo
- `scripts/syncDocs.ts`: Script tự động đồng bộ tài liệu hướng dẫn khi mã nguồn thay đổi
- `scripts/update_dataset.py`: Script Python cập nhật bộ dữ liệu CMMS
- `scripts/updateInitialData.cjs`: Script Node.js cập nhật src/data/initialData.ts
<!-- AUTO-SYNC:REPO-TREE:END -->

---

## 2. Bản Đồ Phân Hệ & Cấu Hình Hiện Hành (Tự Động Đồng Bộ)

<!-- AUTO-SYNC:FEATURE-MATRIX:START -->
- **`CMMS_DATA_VERSION` hiện hành**: `v18_calendar_dnd_inspection_tools`
- **`ADMIN_ONLY_VIEWS` hiện hành**: `admin_dashboard`, `employee_performance`
- **Biểu giá điện/nước mặc định (`DEFAULT_ENERGY_TARIFF_CONFIG`)**: EVN BT `1738` đ · CĐ `3171` đ · TĐ `1133` đ · Nước `15000` đ/m³ · Nước thải `7500` đ/m³ · Tỷ giá `25400` đ/USD

| Mã View (`APP_VIEW_OPTIONS`) | Nhãn Menu (`UI_TEXTS`) | Component | File Nguồn |
| :--- | :--- | :--- | :--- |
| `dashboard` | Tổng Quan O&M | `DashboardTab` | `src/components/tabs/DashboardTab.tsx` |
| `admin_dashboard` | Dashboard Admin | `AdminDashboardTab` | `src/components/tabs/AdminDashboardTab.tsx` |
| `monthly_report` | Báo Cáo Tháng | `MonthlyBoardReportTab` | `src/components/tabs/MonthlyBoardReportTab.tsx` |
| `my_tasks` | Việc Được Giao | `MyTasksTab` | `src/components/tabs/MyTasksTab.tsx` |
| `morning_checks` | Công Việc Đầu Ngày | `MorningChecksTab` | `src/components/tabs/MorningChecksTab.tsx` |
| `profile` | Hồ Sơ Cá Nhân | `ProfileTab` | `src/components/tabs/ProfileTab.tsx` |
| `equipment` | Danh Sách Thiết Bị | `EquipmentTab` | `src/components/tabs/EquipmentTab.tsx` |
| `utility_connectivity` | Đấu Nối Utility | `UtilityConnectivityTab` | `src/components/tabs/UtilityConnectivityTab.tsx` |
| `compressor_runtime` | Giờ Chạy MNK | `CompressorRuntimeTab` | `src/components/tabs/CompressorRuntimeTab.tsx` |
| `maintenance` | Kế Hoạch & Lịch Sử | `MaintenanceTab` | `src/components/tabs/MaintenanceTab.tsx` |
| `inspection_calibration` | Kiểm Định & Hiệu Chuẩn | `SafetyInspectionTab` | `src/components/tabs/SafetyInspectionTab.tsx` |
| `tools` | Dụng Cụ & Đồ Nghề | `ToolsManagementTab` | `src/components/tabs/ToolsManagementTab.tsx` |
| `tickets` | Quản Lý Tickets | `TicketsTab` | `src/components/tabs/TicketsTab.tsx` |
| `projects` | Quản Lý Dự Án | `ProjectsTab` | `src/components/tabs/ProjectsTab.tsx` |
| `spare_parts` | Kho Phụ Tùng | `SparePartsTab` | `src/components/tabs/SparePartsTab.tsx` |
| `documents` | Tra Cứu Tài Liệu | `DocumentsTab` | `src/components/tabs/DocumentsTab.tsx` |
| `energy` | Năng Lượng Điện - Nước | `EnergyTab` | `src/components/tabs/EnergyTab.tsx` |
| `costs` | Quản Lý Chi Phí | `CostTab` | `src/components/tabs/CostTab.tsx` |
| `employees` | Nhân Viên & Phân Quyền | `EmployeesTab` | `src/components/tabs/EmployeesTab.tsx` |
| `employee_performance` | Đánh Giá Hiệu Quả NV | `EmployeePerformanceTab` | `src/components/tabs/EmployeePerformanceTab.tsx` |
| `logs` | Nhật Ký Hệ Thống | `AuditLogTab` | `src/components/tabs/AuditLogTab.tsx` |
| `email_alerts` | Thông Báo Email | `EmailAlertsTab` | `src/components/tabs/EmailAlertsTab.tsx` |
<!-- AUTO-SYNC:FEATURE-MATRIX:END -->

---

## 3. Cách Tự Sửa Nội Dung Hiển Thị Trên Giao Diện

Mở file **`src/config/uiTexts.ts`**. Toàn bộ tên hệ thống, tên menu, tiêu đề từng trang và nhãn form giao việc nằm trong `UI_TEXTS`:

```ts
export const UI_TEXTS = {
  brand: {
    appName: 'FACILITY SYSTEM MANAGEMENT', // Tên trên Header & Login
    subtitle: '',                          // Để '' nếu muốn ẩn mô tả phụ
  },
  navigation: {
    sectionTitle: 'Phân Hệ Quản Lý',
    items: {
      dashboard: { label: 'Tổng Quan O&M', desc: '' },
      monthly_report: { label: 'Báo Cáo Tháng', desc: '' },
      morning_checks: { label: 'Công Việc Đầu Ngày', desc: '' },
      utility_connectivity: { label: 'Đấu Nối Utility', desc: '' },
      compressor_runtime: { label: 'Giờ Chạy MNK', desc: '' },
      // ...
    },
  },
};
```

- **Đổi tên Menu**: Sửa `label` trong `UI_TEXTS.navigation.items.<ma_menu>` và đồng bộ trong `APP_VIEW_OPTIONS` tại **`src/types/cmms.ts`** để tên trong bảng Phân quyền View khớp với Sidebar.
- **Đổi tiêu đề trang / nút form**: Sửa trong `UI_TEXTS.dashboard`, `UI_TEXTS.tabs`, `UI_TEXTS.workAssignment`.
- **Ẩn chú thích**: Đặt giá trị chuỗi rỗng `''`.

---

## 4. Cách Chỉnh Sửa Dữ Liệu Khởi Tạo (`src/data/`)

1. **`src/data/initialData.ts`**:
   - `INITIAL_EQUIPMENT`: Danh sách thiết bị và mã QR.
   - `INITIAL_MAINTENANCE_PLANS` & `INITIAL_MAINTENANCE_HISTORY`: Kế hoạch & lịch sử bảo trì/sửa chữa.
   - `INITIAL_SAFETY_INSPECTIONS`: Danh sách thiết bị kiểm định an toàn / hiệu chuẩn.
   - `INITIAL_TOOLS` & `INITIAL_TOOL_LOGS`: Dụng cụ đồ nghề & nhật ký mượn/trả.
   - `INITIAL_DAILY_AREA_CHECKS`: Mẫu công việc đầu ngày cho 3 khu vực (`Vòng trong`, `Vòng Ngoài`, `Phòng Utility`).
   - `INITIAL_PROJECTS`, `INITIAL_TICKETS`, `INITIAL_SPARE_PARTS`, `INITIAL_STOCK_TRANSACTIONS`, `INITIAL_COST_RECORDS`, `INITIAL_DOCUMENTS`, `INITIAL_PURCHASE_REQUESTS`.
   - `INITIAL_EMPLOYEES`: Tài khoản nhân sự (bao gồm `ID1460` Khiem Huynh — Admin và các nhân sự khác).
   - `INITIAL_POWER_10DAYS` & `INITIAL_WATER_MONTHLY`: Dữ liệu điện 10 ngày và nước tháng.
2. **`src/data/utilityAndCompressorData.ts`**:
   - Dữ liệu khởi tạo cho bảng **Đấu Nối Utility / LOTO** (`INITIAL_UTILITY_CONNECTIVITY`) và thông số giờ chạy / định mức vật tư tiêu hao **Máy Nén Khí** (`INITIAL_COMPRESSOR_RUNTIME`).

> **Lưu ý về bộ nhớ trình duyệt (`localStorage`)**:
> Trình duyệt lưu dữ liệu đang dùng theo khóa phiên bản `CMMS_DATA_VERSION` trong **`src/context/CMMSContext.tsx`**.
> Sau khi sửa dữ liệu mẫu trong `initialData.ts`, hãy **đổi tên chuỗi `CMMS_DATA_VERSION`** để trình duyệt tự nạp lại bộ dữ liệu mẫu mới.

---

## 5. Cách Điều Chỉnh Phân Quyền, Nghiệp Vụ & Các Phân Hệ Trọng Tâm

### A. Hệ Thống Phân Quyền RBAC (`src/utils/cmmsLogic.ts` & `src/components/tabs/EmployeesTab.tsx`)
Toàn bộ logic phân quyền theo chức vụ tập trung tại **`src/utils/cmmsLogic.ts`**:
- `isAdminLevel(user)`: Trả về `true` cho `Owner`, `Admin`, `Quản trị viên` hoặc mã nhân viên/username `ID1460`.
- `canAccessBackup(user)`: Giới hạn Trung tâm Sao lưu / Khôi phục & Google Drive 24/7 cho `ID1460` và `Owner`.
- `ADMIN_ONLY_VIEWS`: Khóa riêng `admin_dashboard` và `employee_performance` cho cấp Admin/Owner.
- `COST_RESTRICTED_VIEWS` & `canViewCosts(user)`: Trả về `false` cho `Kỹ thuật viên` và `Nhân viên vận hành` → ẩn tab `costs` và toàn bộ dữ liệu đơn giá/chi phí/ngân sách.
- `canDeleteRecords(user)`: Trả về `false` cho `Kỹ thuật viên` và `Nhân viên vận hành` → ẩn nút xóa và chặn xóa trong `CMMSContext`.
- `canManageMaintenancePlans(user)`: Trả về `false` cho `Kỹ thuật viên` và `Nhân viên vận hành` → chỉ xem Kế hoạch bảo trì (không sửa/kéo thả/xóa).
- `canExportCSV(user)`: Trả về `false` cho `Kỹ thuật viên` và `Nhân viên vận hành` → ẩn nút xuất CSV trên Dashboard & Báo cáo.

### B. Báo Cáo Tháng Chuẩn Hạ Tầng Nhà Máy & Tùy Chỉnh (`src/components/tabs/MonthlyBoardReportTab.tsx` & `src/components/reports/MonthlyReportCustomizerPanel.tsx`)
- **Kiểu dữ liệu (`src/types/cmms.ts`)**: `MonthlyBoardReportConfig`, `MonthlyReportPreset` (`'fm_standard' | 'executive_summary' | 'technical_no_cost' | 'custom'`), `MonthlyReportSectionFlags`, `InfrastructureSystemAssessment`, `MonthlyReportHseSummary`, `MonthlyBoardReportRecord`, `MonthlyBoardReportsStore`.
- **Cấu hình mặc định & Mẫu chuẩn FM**: Nằm trong `buildDefaultFMReportConfig`, `getPresetSections`, `PRESET_DEFINITIONS` và `INFRA_BUCKETS` (6 nhóm hệ thống hạ tầng: Điện/Solar, Lạnh/HVAC, Khí nén, Cấp nước/XLNT, PCCC/HSE, Nhà xưởng/Kết cấu) tại **`src/components/reports/MonthlyReportCustomizerPanel.tsx`**.
  - Để đổi tên công ty, tên bộ phận, tiền tố số hiệu (`FM-RPT-YYYY-MM`) hoặc ngưỡng mục tiêu KPI mặc định (`98% / 95% / 25%`), chỉnh trực tiếp trong `buildDefaultFMReportConfig`.
  - Để thêm/sửa từ khóa phân loại thiết bị vào 6 hệ thống hạ tầng tự động, chỉnh mảng `INFRA_BUCKETS`.
- **Lưu trữ & Đồng bộ Cloud**: `saveMonthlyBoardReport(record, { defaultBoardRecipients, defaultCcRecipients, defaultReportConfig })` trong **`src/context/CMMSContext.tsx`** đồng bộ vào Firestore document `settings/monthly_board_reports` (tương thích ngược hoàn toàn với các kỳ báo cáo cũ).
- **Đồng bộ đầu ra**: Cờ `reportConfig.sections.*` và `reportConfig.includeFinancials` kiểm soát đồng thời giao diện xem/in PDF (`window.print()`), xuất HTML A4 (`handleDownloadHtmlReport`), tạo nội dung Email (`buildBoardEmailPayload`) và xuất CSV (`handleExportCsv`).

### C. Năng Lượng Điện – Nước, Biểu Đồ 3 Năm & Phân Tích 3 Khu Vực (`src/components/energy/`)
- **Biểu đồ so sánh 3 năm (2024 – 2025 – 2026)**: Component **`src/components/energy/ThreeYearMonthlyEnergyChart.tsx`** sử dụng Recharts (`BarChart`, `ComposedChart`, `LineChart`, `ReferenceLine`) với 3 chế độ xem (`grouped`, `combo`, `line`), bật/tắt từng năm, tooltip tính % YoY và bảng 12 tháng thu gọn. Được nhúng trong **`src/components/energy/EnergyCompareDashboard.tsx`**.
- **Phân tích 3 khu vực (`Production`, `Utility`, `Office`)**: Quản lý tại **`src/components/energy/ZoneEnergyAnalysisSection.tsx`**.
- **Đơn giá mặc định & Chiết khấu Solar**: Chỉnh `DEFAULT_ENERGY_TARIFF_CONFIG` trong **`src/types/cmms.ts`** và hàm `calculatePowerRecordCost` / `getSolarDiscountPct` trong **`src/utils/cmmsLogic.ts`**.

### D. Đấu Nối Utility (LOTO) & Giờ Chạy Máy Nén Khí (`UtilityConnectivityTab.tsx`, `CompressorRuntimeTab.tsx`)
- Kiểu dữ liệu `UtilityConnectivityItem`, `CompressorUnitSpec`, `CompressorMonthlyLog`, `CompressorRuntimeStore` nằm trong **`src/types/cmms.ts`**.
- Tiện ích nhập/xuất CSV nằm trong **`src/utils/utilityCompressorCsv.ts`**.
- Lưu đồng bộ lên Cloud Firestore tại `settings/utility_connectivity` và `settings/compressor_runtime`.

### E. Chu Kỳ Bảo Trì, Kiểm Định, Công Việc Đầu Ngày & Dự Báo Chi Phí 6 Tháng
- **Chu kỳ bảo trì & kiểm định**: `calculateNextMaintenanceDate`, `getHistoryWorkType`, `getInspectionStatus`, `calculateNextInspectionDate` trong **`src/utils/cmmsLogic.ts`**.
- **Công việc đầu ngày (`MorningChecksTab.tsx`)**: Mẫu mô tả 3 khu vực (`Vòng trong`, `Vòng Ngoài`, `Phòng Utility`) nằm ở hằng số `AREA_META`.
- **Dự báo chi phí 6 tháng (`src/utils/costForecasting.ts`)**: `buildSixMonthCostForecast` kết hợp lịch sử tiêu hao, chu kỳ bảo trì, lịch kiểm định và hồi quy tuyến tính OLS (`computeLinearRegression`).
- **KPI OEE / MTBF / MTTR (`AdminDashboardTab.tsx`)** và **Điểm hiệu quả nhân viên (`EmployeePerformanceTab.tsx`)** sử dụng D3/Recharts.
- **Mẫu xuất Excel (`.xlsx`)**: Chỉnh tiêu đề cột, tên Sheet và khung ký duyệt in ấn trong **`src/utils/excelExport.ts`** (phía client) và hàm `buildModuleExcelFiles()` trong **`server.ts`** (phía server cho sao lưu Drive).

---

## 6. Máy Chủ Express, Email HTML & Tự Động Sao Lưu Google Drive 24/7 (`server.ts`)

![Kiến trúc đồng bộ và sao lưu tự động 24/7 từ CMMS & Render lên Google Drive](src/assets/images/guide_gdrive_backup_flow_1796111636907.jpg)

*Sơ đồ kiến trúc API sao lưu 2 chiều (Push & 24/7 Scheduled Pull) trong `server.ts` và `BackupDataModal.tsx`.*

### A. Máy Chủ Express, Lưu Trữ Bền Vững & API Email (`server.ts`)
- Chạy cổng `3000` (`PORT`), gắn `vite.middlewares` ở môi trường dev và phục vụ thư mục `dist/` ở production.
- **Thư mục lưu dữ liệu máy chủ (`CMMS_DATA_DIR`)**: Mặc định lưu tại `.cmms-server-data/workspace-state.json` và `gdrive-backup-state.json`. Khi triển khai lên **Render**, trỏ `CMMS_DATA_DIR` tới đường dẫn mount của **Render Persistent Disk** để giữ nguyên dữ liệu sau mỗi lần deploy.
- **Email API**: `GET /api/email-status` và `POST /api/send-email` (ưu tiên Apps Script Webhook → Resend → SMTP), tích hợp `sentEmailDailyCache` chống gửi trùng trong ngày theo múi giờ `Asia/Ho_Chi_Minh`.

### B. Hệ Thống Tự Động Sao Lưu Google Drive 24/7 + 6 File Excel Phân Hệ
- **Endpoints trong `server.ts`**:
  - `GET /api/backup/gdrive/status`: Trả về trạng thái cấu hình webhook, lịch tự động, chế độ `includeModuleExcels` và lịch sử các lần sao lưu gần nhất.
  - `POST /api/backup/gdrive/config`: Cập nhật cấu hình lịch sao lưu máy chủ và tùy chọn đính kèm 6 file Excel.
  - `POST /api/backup/gdrive/trigger`: Đẩy ngay bản sao lưu JSON + 6 file `.xlsx` (Base64) sang Google Apps Script Webhook (`validateAppsScriptWebhookUrl` chỉ chấp nhận URL hợp lệ `https://script.google.com/macros/.../exec`).
  - `GET /api/backup/gdrive/pull`: Cho phép **Google Apps Script Time-driven Trigger** tự kéo dữ liệu JSON + 6 file Excel về Drive 24/7 (xác thực timing-safe qua header `x-backup-secret` hoặc query `secret` so khớp `GDRIVE_BACKUP_SECRET`).
- **Hàm sinh 6 file Excel phía server (`buildModuleExcelFiles`)**: Sử dụng thư viện `xlsx` để tạo 6 workbook (`FSM_01_BaoTri_SuaChua`, `FSM_02_Tickets_SuVu`, `FSM_03_Dien_10_Ngay`, `FSM_04_Nuoc_Thang`, `FSM_05_VatTu_PhuTung`, `FSM_06_ThietBi`).
- **Giao diện cấu hình & Sinh mã Apps Script**: Nằm tại Tab 2 trong **`src/components/BackupDataModal.tsx`**.

### C. Biến Môi Trường (`.env.example`)
- Không lưu secret trực tiếp trong mã nguồn; cấu hình qua biến môi trường:
  - Hệ thống & Lưu trữ: `NODE_ENV`, `PORT`, `APP_URL`, `CMMS_DATA_DIR`
  - Email: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `RESEND_API_KEY`, `RESEND_FROM`, `EMAIL_WEBHOOK_URL`
  - Sao lưu Google Drive 24/7: `GDRIVE_BACKUP_WEBHOOK_URL`, `GDRIVE_BACKUP_SECRET`

---

## 7. Đồng Bộ Cloud Firestore & Quy Tắc Bảo Mật (`firestore.rules`)

- **Schema chuẩn**: Khai báo trong **`firebase-blueprint.json`**.
- **Sanitizer & Sync**: Quản lý tại **`src/utils/firestoreSync.ts`** (giới hạn chuỗi & kích thước ảnh `clampDataUrl <= 440 KB` để an toàn dưới giới hạn 1 MB/document của Firestore).
- **Quy tắc bảo mật (`firestore.rules`)**:
  - Bắt buộc `isSignedIn()`, `isMemberOnDoc`, khóa immutable keys, validate schema từng collection và chỉ `isAdmin()` mới được `delete` dữ liệu trên Cloud.
  - Sau mỗi lần sửa `firestore.rules`, chạy kiểm tra bảo mật:
    ```bash
    npx eslint firestore.rules
    ```

---

## 8. Đính Kèm / Cập Nhật Hình Ảnh Minh Họa Trong Tài Liệu `.md`

- Các hình ảnh minh họa của 2 file tài liệu được đặt tại **`src/assets/images/`** (VD: `guide_dashboard_overview_*.jpg`, `guide_monthly_fm_report_*.jpg`, `guide_energy_3year_chart_*.jpg`, `guide_utility_loto_compressor_*.jpg`, `guide_gdrive_backup_flow_*.jpg`).
- Cú pháp nhúng ảnh chuẩn Markdown (tương thích GitHub, VS Code Preview, Notion, Obsidian, xuất PDF):
  ```markdown
  ![Mô tả nội dung ảnh](src/assets/images/ten_file_anh.jpg)
  ```
- Nếu bạn muốn thay bằng ảnh chụp màn hình thực tế từ hệ thống của nhà máy, chỉ cần lưu ảnh mới vào `src/assets/images/` (hoặc `docs/images/`) và cập nhật đường dẫn tương ứng trong `HUONG_DAN_SU_DUNG_APP.md`.

---

## 9. Quy Trình Thêm Tính Năng Mới & Tự Động Cập Nhật Tài Liệu

Mỗi khi bổ sung một phân hệ (Tab) hoặc module mới vào ứng dụng:

1. Tạo component Tab mới trong `src/components/tabs/TenTabMoi.tsx` (hoặc sub-component trong `src/components/<nhom>/`).
2. Đăng ký mã `id` phân hệ vào `APP_VIEW_OPTIONS` trong **`src/types/cmms.ts`** và `UI_TEXTS.navigation.items` trong **`src/config/uiTexts.ts`**.
3. Gắn icon & mục menu trong **`src/components/Navigation.tsx`**, cập nhật quyền mặc định trong `src/utils/cmmsLogic.ts` & `src/components/tabs/EmployeesTab.tsx`, và render tab theo `activeTab` trong **`src/App.tsx`**.
4. Bổ sung mô tả file trong `FILE_DESCRIPTIONS` (và `CORE_DOCUMENTED_VIEWS` nếu có Tab mới) tại **`scripts/syncDocs.ts`**.
5. Chạy lệnh đồng bộ tài liệu (hoặc `npm run build` — script `prebuild` tự chạy bước này):
   ```bash
   npm run sync-docs
   ```

---

## 10. Lệnh Kiểm Tra & Đóng Gói

- **Cài đặt thư viện**: `npm install`
- **Chạy môi trường phát triển (cổng 3000)**: `npm run dev`
- **Chạy bản Production**: `NODE_ENV=production npm start`
- **Đồng bộ thủ công 2 file tài liệu `.md`**: `npm run sync-docs`
- **Kiểm tra lỗi TypeScript**: `npm run lint`
- **Kiểm tra bảo mật Firestore Rules**: `npx eslint firestore.rules`
- **Biên dịch bản Production (tự đồng bộ docs trước khi build)**: `npm run build`
