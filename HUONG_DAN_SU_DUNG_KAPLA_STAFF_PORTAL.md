# HƯỚNG DẪN SỬ DỤNG HỆ THỐNG QUẢN LÝ HỌC VỤ & CHĂM SÓC HỌC VIÊN
## KAPLA Staff Portal (`https://kapla.io.vn`)

> **Phiên bản**: Production (Đồng bộ dữ liệu Cloud Realtime 100% — Không lưu cục bộ)  
> **Đối tượng áp dụng**: System Admin, Center Manager (CM), Head Teacher (HT), Senior Operations Officer (SOO), Homeroom Teacher (HRT), Educational Consultant (EC / CSKH), và Giáo viên (Main / Supplementary Teacher).

---

## MỤC LỤC
1. [Bản đồ trang & Đường dẫn truy cập nhanh](#1-bản-đồ-trang--đường-dẫn-truy-cập-nhanh)
2. [Ma trận phân quyền theo Vai trò (Role)](#2-ma-trận-phân-quyền-theo-vai-trò-role)
3. [Đăng nhập, Đổi mật khẩu bằng Email OTP & Tìm kiếm nhanh](#3-đăng-nhập-đổi-mật-khẩu-bằng-email-otp--tìm-kiếm-nhanh)
4. [Hướng dẫn chi tiết cho Center Manager (CM) & Admin](#4-hướng-dẫn-chi-tiết-cho-center-manager-cm--admin)
5. [Hướng dẫn chi tiết cho Head Teacher (HT) & SOO](#5-hướng-dẫn-chi-tiết-cho-head-teacher-ht--soo)
6. [Hướng dẫn chi tiết cho HRT & EC / CSKH](#6-hướng-dẫn-chi-tiết-cho-hrt--ec--cskh)
7. [Hướng dẫn chi tiết cho Giáo viên (Main / Supplementary Teacher)](#7-hướng-dẫn-chi-tiết-cho-giáo-viên-main--supplementary-teacher)
8. [Câu hỏi thường gặp & Xử lý nhanh (FAQ)](#8-câu-hỏi-thường-gặp--xử-lý-nhanh-faq)

---

## 1. Bản đồ trang & Đường dẫn truy cập nhanh

Hệ thống hỗ trợ lưu đường dẫn trực tiếp cho từng màn hình (có thể F5 tải lại trang hoặc dùng nút Back/Forward của trình duyệt):

| Màn hình trên thanh Menu | Đường dẫn trực tiếp | Mục đích sử dụng chính |
|---|---|---|
| **Academic Overview** | `/overview` | Bảng điều hành tổng quan, danh sách việc cần làm hôm nay (`My Action Items`), xuất báo cáo Excel tháng |
| **Student Records** | `/students` | Quản lý danh sách học viên, Import DotB, Import học phí/SĐT, phân công HRT/Teacher, chuyển lớp/lên khóa |
| **Competency Assessments** | `/assessments` | Chấm điểm 4 kỹ năng (Từng học viên hoặc Bảng nhanh cả lớp `Class Batch Grid`), chỉnh sửa đánh giá |
| **Academic Interventions** | `/interventions` | Quản lý phiếu can thiệp học thuật cho học viên có kỹ năng `Below Level` |
| **Supplementary Tutoring** | `/supplementary` | Lập lịch và theo dõi các buổi phụ đạo/bổ trợ |
| **HRT Care Tasks** | `/care-tasks` | Danh sách đầu việc chăm sóc học viên (5 nhóm: Task Admin, Call Care, Call EPP, Parent Meeting, Tutoring) |
| **Parent Feedback** | `/feedback` | Ghi nhận và xử lý phản hồi phụ huynh (gom nhóm theo từng học viên, SLA 48 giờ) |
| **Renewals & Tuition** | `/renewal` | Theo dõi học phí sắp hết hạn (≤30 ngày), chăm sóc tái tục, ghi log nhanh 1 chạm |
| **Automated Emails** | `/automated-emails` | Cấu hình email tự động và xem lịch sử gửi thông báo |
| **Activity Logs** | `/activity-logs` | Nhật ký thao tác toàn hệ thống và ghi chú kiểm tra |
| **Staff & Permissions** | `/staff-roles` | Duyệt tài khoản nhân sự mới, cấp quyền theo cơ sở, khóa/mở tài khoản |
| **Branches & Classes** | `/branches-classes` | Danh bạ Nhân sự & Lớp học, thống kê khối lượng công việc (`Workload`), xuất danh sách điểm danh lớp (`Roster`) |

---

## 2. Ma trận phân quyền theo Vai trò (Role)

Hệ thống tự động **ẩn hoàn toàn** các nút/màn hình mà tài khoản không được cấp quyền:

| Chức năng | Admin / CM | Head Teacher / SOO | HRT / EC | Teacher (GV) |
|---|:---:|:---:|:---:|:---:|
| Xem Tổng quan & Việc cần làm của tôi | Toàn cơ sở | Toàn cơ sở | Theo phạm vi | Theo lớp dạy |
| Thêm học sinh mới & Import DotB Excel | Có | SOO: Có / HT: Không | Có | Không |
| Chỉnh sửa thông tin học sinh / Import học phí | Có | Có | Có | Không |
| Chuyển lớp / Lên khóa hàng loạt & Xóa học sinh | Có | Không | Không | Không |
| Chấm đánh giá 4 kỹ năng & Sửa đánh giá | Có | Có | Có | Có (lớp dạy) |
| Phân công Teacher / HRT & Quản lý lớp học | Có | Có | Chỉ xem | Chỉ xem |
| Duyệt tài khoản & Phân quyền nhân sự | Có | Có | Ẩn | Ẩn |
| Xuất danh sách lớp (`Roster`) & Báo cáo tháng | Có | Có | Có | Có (lớp dạy) |

---

## 3. Đăng nhập, Đổi mật khẩu bằng Email OTP & Tìm kiếm nhanh

### 3.1. Đăng nhập & Quên mật khẩu
1. Truy cập `https://kapla.io.vn/login`.
2. Nhập **Work Email** và **Password** được cấp → bấm **Sign In to Dashboard**.
3. Nếu quên mật khẩu: bấm **Forgot password?**, nhập email công việc → hệ thống gửi link khôi phục về hộp thư.

### 3.2. Đổi mật khẩu bảo mật 2 bước bằng Email OTP (6 số)
1. Ở góc trên bên phải thanh **TopBar**, bấm vào **Avatar tên của bạn** → chọn **Change Password**.
2. **Bước 1**: Kiểm tra email hiển thị → bấm **Send Verification OTP**. Hệ thống gửi mã **OTP 6 số** về hộp thư email của bạn (có hiệu lực trong **10 phút**).
3. **Bước 2**: Nhập **6 số OTP** nhận được + **New Password** (tối thiểu 6 ký tự) + **Confirm New Password** → bấm **Verify OTP & Update Password**.
   - *Lưu ý bảo mật*: Mã OTP chỉ dùng 1 lần và tự hủy nếu nhập sai quá 5 lần. Có thể bấm **Resend OTP** sau 60 giây nếu chưa thấy thư (kiểm tra thêm mục Spam/Quảng cáo).

### 3.3. Tìm kiếm nhanh toàn hệ thống (Không cần nhớ phím tắt)
- Ngay trên thanh **TopBar** (góc trên bên phải), bấm vào ô **Search student, class, or staff...** (trên điện thoại/tablet bấm vào biểu tượng kính lúp).
- Gõ **Tên học viên**, **Nickname**, **Mã học viên (`KAP-PH-...`)**, **Mã lớp (`PH-L6-...`)**, hoặc **Tên nhân sự**:
  - Bấm vào **Học viên** → mở ngay **Hồ sơ học viên (`Student Profile`)** dù bạn đang đứng ở bất kỳ trang nào.
  - Bấm vào **Lớp học** → chuyển thẳng tới trang `Student Records` đã lọc sẵn đúng lớp đó.
  - Bấm vào **Nhân sự** → mở danh bạ nhân sự tại `Branches & Classes`.

---

## 4. Hướng dẫn chi tiết cho Center Manager (CM) & Admin

### 4.1. Nhập học viên mới từ file DotB Excel (Chống trùng tự động)
1. Vào **Student Records** (`/students`) → bấm **Import DotB Sheet**.
2. Chọn file Excel xuất từ DotB (`.xls`, `.xlsx`, `.csv`).
3. Hệ thống tự nhận diện 4 cột ưu tiên (`Class Name`, `Student Name`, `Birthdate`, `Nick-name`) và tự động kiểm tra trùng lặp:
   - Học viên **đã có trong hệ thống** sẽ được đánh dấu bỏ qua (không tạo mã trùng).
   - Học viên **mới** sẽ được tự cấp mã `KAP-PH-xxx` nối tiếp.
4. Kiểm tra danh sách xem trước → bấm **Confirm Import** để lưu lên Cloud DB (tất cả tài khoản khác thấy ngay lập tức).

### 4.2. Cập nhật hàng loạt Hạn học phí & SĐT Phụ huynh từ Excel
1. Vào **Student Records** (`/students`) → bấm **Import Tuition / Parent**.
2. Nếu chưa có mẫu file: bấm **Download Template** để tải file Excel mẫu chuẩn cột (`Student ID`, `Student Name`, `Class Name`, `Tuition Expiry`, `Parent Name`, `Parent Phone`).
3. Bấm **Choose Excel File** → tải file đã điền lên → kiểm tra bảng xem trước cột **Status** (`Ready` / `Not Found`).
4. Bấm **Apply Updates** → dữ liệu tự động lưu Cloud và đồng bộ sang trang **Renewals & Tuition**.

### 4.3. Phân công Teacher / HRT & Lên lớp hàng loạt cuối khóa
- **Phân công hàng loạt**: Tích chọn nhiều học viên (hoặc chọn 1 lớp ở bộ lọc rồi bấm `Select all`) → trên thanh màu xám hiện ra, bấm **Assign HRT & Teacher** hoặc **Set Tuition Expiry**.
- **Chuyển lớp / Lên khóa hàng loạt**: Tích chọn học viên cần lên khóa → bấm **Promote / Transfer Class** → chọn lớp mới + lý do (ví dụ `End-of-Term Level Up`) → tích giữ mục **Sync destination class HRT & Main Teacher** → bấm **Transfer**.
- **Đổi mã lớp đồng loạt (khi cả lớp lên level mới)**: Vào **Branches & Classes** (`/branches-classes`) → bấm **Edit** tại dòng lớp đó → sửa `Class Code` và `Level` → lưu lại sẽ tự cập nhật toàn bộ học viên thuộc lớp đó.

### 4.4. Xuất Báo cáo quản trị tháng (Excel 4 Sheet) & Theo dõi tải công việc
- Vào **Academic Overview** (`/overview`) → bấm **Export Monthly Excel** ở góc trên bên phải để tải file báo cáo tổng hợp gồm 4 sheet:
  1. `1_Campus_Summary`: Tổng quan sĩ số, tỷ lệ đánh giá tháng, can thiệp, học phí sắp hết hạn.
  2. `2_Class_Eval_Progress`: Tiến độ hoàn thành đánh giá chi tiết từng lớp & từng giáo viên/HRT.
  3. `3_Academic_Risk`: Danh sách học viên cần can thiệp học thuật.
  4. `4_Tuition_Renewals`: Danh sách học phí sắp hết hạn & trạng thái tái tục.
- Vào **Branches & Classes** (`/branches-classes`) → xem cột **Workload** để biết ngay mỗi HRT / Teacher đang phụ trách bao nhiêu học viên và hoàn thành bao nhiêu % đánh giá tháng.

---

## 5. Hướng dẫn chi tiết cho Head Teacher (HT) & SOO

1. **Phân công Giáo viên & Quản lý Danh bạ Nhân sự**:
   - Vào **Branches & Classes** (`/branches-classes`) → bấm **+ Add Staff / Teacher** hoặc bấm **Edit** để gán lớp cho từng Main Teacher / HRT / TA.
   - Bấm **Roster** cạnh bất kỳ lớp nào để xuất file Excel danh sách điểm danh của lớp đó.
2. **Duyệt & Giám sát chất lượng Đánh giá tháng**:
   - Vào **Competency Assessments** (`/assessments`) → chuyển tab **Pending Students to Assess** để xem danh sách học viên chưa được đánh giá trong tháng.
   - Nếu phát hiện đánh giá nhập nhầm điểm/nhận xét → bấm nút **Edit** ngay trên dòng đánh giá đó để chỉnh sửa trực tiếp.
   - Với học viên có kỹ năng `Below Level` (hiện thẻ `Academic Risk`), bấm nút **`+`** để mở ngay phiếu can thiệp tại **Academic Interventions** (`/interventions`).
3. **Lên lịch nhắc việc (Reminder)**:
   - Tại **Student Records** hoặc **HRT Care Tasks**, SOO/HT có thể tạo đầu việc và giao trực tiếp cho HRT phụ trách; công việc đồng bộ Realtime sang máy của HRT đó ngay lập tức.

---

## 6. Hướng dẫn chi tiết cho HRT & EC / CSKH

### 6.1. Quy trình làm việc mỗi sáng (5 phút)
1. Mở **Academic Overview** (`/overview`) → xem ngay khung **My Action Items Today** (đã tự lọc riêng học viên & đầu việc thuộc phạm vi của bạn):
   - **Pending Evaluations**: Số học viên lớp bạn chưa đánh giá tháng này.
   - **Assigned Feedback**: Phản hồi phụ huynh được giao cho bạn (có cảnh báo sắp đến hạn ≤3 ngày).
   - **Open Interventions**: Phiếu can thiệp học thuật đang mở.
   - **Expiring Tuition (≤30d)**: Học viên lớp bạn sắp hết hạn học phí trong 30 ngày tới.

### 6.2. Chăm sóc Phụ huynh & Ghi log nhanh 1 chạm (`Quick Care Log`)
- **Trong Hồ sơ học viên (`Student Profile`)**:
  - Bấm vào tên học viên (hoặc tìm nhanh trên TopBar) → ngay dải **Quick Care Log**, bấm 1 chạm các nút có sẵn:
    - `+ Called – Confirmed Renewal` (Đã gọi – Phụ huynh xác nhận tái tục)
    - `+ Sent Zalo Reminder` (Đã gửi nhắc qua Zalo)
    - `+ No Answer – Retry Tomorrow` (Không nghe máy – Gọi lại ngày mai)
    - `+ Shared Monthly Progress` (Đã gửi nhận xét tháng)
  - Mọi thao tác tự động lưu vào dòng thời gian Cloud DB của học viên.
- **Gửi Phiếu nhận xét tháng & Lịch sử tiến bộ cho Phụ huynh**:
  - Mở **Student Profile** của bé → xem bảng **Monthly Competency Trend** (so sánh tiến bộ 3–6 tháng gần nhất).
  - Bấm **Copy Parent Summary** để dán gửi ngay qua Zalo cho phụ huynh, hoặc bấm **Print / PDF Report** để xuất phiếu nhận xét chuẩn KAPLA kèm bảng tiến bộ nhiều tháng.

### 6.3. Xử lý Phản hồi Phụ huynh & Tái tục học phí
- **Parent Feedback** (`/feedback`): Bấm **+ Record Parent Feedback**, dùng ô tìm học viên theo lớp/tên → chọn nhân sự phụ trách (`Assigned Staff`) → lưu. Khi xử lý xong, cập nhật trạng thái `Resolved` để hệ thống tự tính thời gian phản hồi (`Turnaround Time`).
- **Renewals & Tuition** (`/renewal`): Bấm nhanh **`+ Zalo`** ngay trên dòng để ghi nhận lần nhắc, hoặc bấm **Update** (có sẵn nút chọn nhanh *Quick Care Log Presets*) và cập nhật ngày hết hạn mới khi phụ huynh đóng phí (`Successfully Renewed`).

---

## 7. Hướng dẫn chi tiết cho Giáo viên (Main / Supplementary Teacher)

> Tài khoản Giáo viên chỉ hiển thị đúng các lớp và học viên mình trực tiếp giảng dạy.

### Cách chấm Đánh giá cuối tháng nhanh nhất (2 lựa chọn)
1. **Cách 1 — Chấm nhanh cả lớp trên 1 bảng (Khuyên dùng cuối tháng)**:
   - Vào **Competency Assessments** (`/assessments`) → chọn tab **Class Batch Grid**.
   - Chọn **Lớp** của bạn ở ô `Select Class` → toàn bộ học viên lớp đó hiện ra trên 1 bảng.
   - Bấm **Set All On Track** để điền nhanh mức chuẩn, sau đó chỉ chỉnh lại các bé `Above Level` / `Below Level` và gõ ghi chú ngắn (nếu có).
   - Bấm **Save Selected** để lưu toàn bộ lớp lên Cloud chỉ trong 1 lần bấm.
2. **Cách 2 — Chấm chi tiết từng học viên (Giữ nguyên cách cũ)**:
   - Bấm nút **+ Add Assessment** (hoặc chọn tab **Pending Students to Assess** → bấm **Assess Student** trên dòng học viên đó) để nhập chi tiết *Strengths*, *Weaknesses*, *Progress Notes*.
3. **Sửa lại đánh giá nếu lỡ bấm nhầm**:
   - Ở tab **Completed Assessments**, bấm nút **Edit** trên dòng đánh giá cần sửa → chỉnh lại điểm/nhận xét → bấm **Save Changes**.
4. **Xuất danh sách điểm danh lớp**:
   - Vào **Branches & Classes** (`/branches-classes`) → bấm **Roster** cạnh tên lớp để tải file Excel danh sách học viên.

---

## 8. Câu hỏi thường gặp & Xử lý nhanh (FAQ)

1. **Tôi thêm học sinh hoặc cập nhật điểm xong, máy đồng nghiệp có thấy ngay không?**
   - **Có.** 100% dữ liệu lưu trực tiếp trên Supabase Cloud DB và đồng bộ Realtime. Đồng nghiệp thấy ngay sau 1–2 giây mà không cần F5 (hoặc bấm nút Refresh trên TopBar).
2. **Muốn đổi sang tài khoản khác trên cùng một máy tính thì làm thế nào?**
   - Bấm vào Avatar góc trên bên phải → chọn **Sign Out**. Hệ thống tự xóa sạch phiên cũ để đăng nhập tài khoản mới cleanly (không bị nhảy về tài khoản cũ).
3. **Tại sao một số học viên hiện `Tuition Expiry: N/A` hoặc `Parent & Phone: N/A`?**
   - Đây là các học viên mới nhập từ file DotB (chưa có ngày hết hạn học phí hoặc SĐT phụ huynh). Bạn có thể bổ sung bằng cách bấm vào ô Tuition Expiry hoặc dùng nút **Import Tuition / Parent** để cập nhật hàng loạt.
4. **Tôi không nhận được email OTP khi đổi mật khẩu?**
   - Kiểm tra hộp thư **Spam / Junk / Promotions**.
   - Đảm bảo tài khoản của bạn đang dùng **địa chỉ email thật có hộp thư nhận thư** (các tài khoản thử nghiệm dùng email nội bộ chưa kích hoạt hộp thư sẽ không nhận được OTP).
   - Đợi hết 60 giây rồi bấm **Resend OTP**.
5. **Nhập file DotB báo học viên bị bỏ qua (Skipped / Duplicate)?**
   - Đây là cơ chế chống trùng tự động của hệ thống: học viên đó đã tồn tại trong cơ sở dữ liệu (trùng Họ tên + Lớp/Ngày sinh), nên hệ thống giữ nguyên hồ sơ cũ để tránh làm mất lịch sử đánh giá và học phí của bé.
