# HUMG ĐKHP Thông Minh — Live TKB (Chrome / Edge Extension)

Tiện ích mở rộng (Manifest V3) hỗ trợ sinh viên **Trường Đại học Mỏ - Địa chất (HUMG)** tìm kiếm học phần, ướm thử lịch học, sắp xếp **Thời khóa biểu Live**, theo dõi slot trống và đồng bộ mẫu TKB trực quan cho cổng đào tạo [https://daotaodaihoc.humg.edu.vn/](https://daotaodaihoc.humg.edu.vn/).

> **Nguyên tắc an toàn**: Tiện ích **không lưu mật khẩu**, chỉ mượn tạm phiên đăng nhập (`sessionStorage`) từ tab cổng đào tạo trong RAM trình duyệt (`chrome.storage.session`). Mọi quyết định **đăng ký / đổi nhóm / hủy học phần** đều chỉ là bản nháp cục bộ cho tới khi người dùng kiểm tra và xác nhận đồng ý.
>
> Riêng tính năng **Hẹn giờ tự đăng ký** (v1.2.0+): khi bạn tick ủy quyền và lưu kế hoạch, token phiên đăng nhập được lưu cục bộ trong `chrome.storage.local` (chỉ trên máy của bạn) để service worker chạy được cả khi tab đã đóng, và **tự xóa** ngay khi kế hoạch kết thúc / bị hủy.

---

## Tính năng nổi bật

1. **Mở tab riêng (không đè lên trang đào tạo)**:
   - Bấm biểu tượng Extension hoặc nút nổi **Mở tab ĐKHP Thông Minh** trên trang HUMG để mở không gian làm việc toàn màn hình ở tab riêng.
   - Có nút **Tab đào tạo HUMG** để quay lại tab gốc bất cứ lúc nào mà không làm gián đoạn quá trình canh slot.
2. **Giao diện Bootstrap 6.0 (Light / Dark)**:
   - Hỗ trợ chuyển nhanh giữa **☀ Light** và **🌙 Dark** ngay trên thanh tiêu đề và tự động ghi nhớ lựa chọn.
3. **Thời khóa biểu Live Update (chuẩn giờ học HUMG)**:
   - **Tiết 1 bắt đầu 06:45**, mỗi tiết 50 phút học + 10 phút nghỉ giữa tiết:
     - Buổi sáng: `Tiết 1 (06:45–07:35)` → `Tiết 5 (10:45–11:35)`
     - Buổi chiều & tối: `Tiết 6 (12:30–13:20)` → `Tiết 13 (19:30–20:20)`
   - Hiển thị trực tiếp **tên học phần, mã môn, nhóm lớp, cơ sở học (`CS 1`, `CS 2`, `CS 4`...), phòng học và tên Giảng viên** ngay trên ô TKB.
   - Phân biệt màu rõ ràng: **Đã ĐK** (xanh lá), **Ướm thử / Đổi lịch** (xanh dương nét đứt), **Hết slot** (đỏ cảnh báo), **Gợi ý khung giờ khác** (tím nét đứt), **Trùng tiết** (vàng cảnh báo).
   - Có nút **Ẩn / Hiện DS học phần** để mở rộng TKB 100% chiều ngang.
4. **Chuyển nhanh 2 nửa học kỳ (đầu kỳ / cuối kỳ)**:
   - Tự động nhận diện khoảng ngày/tuần học của từng học phần để phân loại **Nửa đầu HK**, **Nửa sau HK** và **Cả kỳ**.
   - Thanh chuyển nhanh **`Cả kỳ | Nửa đầu | Nửa sau`** và nút đảo 1 chạm **`⇄ Sang nửa sau / Sang nửa đầu`**.
   - Không báo trùng lịch giả giữa 2 học phần học cùng Thứ/Tiết nhưng khác nửa học kỳ.
5. **Gợi ý & đổi khung giờ trực tiếp trên TKB**:
   - Bấm vào bất kỳ môn nào trên lưới TKB (kể cả môn đã đăng ký hay đang ướm thử) để hiện toàn bộ các khung giờ thay thế dạng nét đứt màu tím và bấm đổi tức thì.
6. **Tìm kiếm & ướm thử học phần thuận tiện**:
   - Nhóm các lớp theo từng môn học, tìm tức thì **không dấu** theo mã môn, tên môn, giảng viên, phòng học, cơ sở học (`CS 1`, `cơ sở 2`...), thứ.
   - Bộ lọc nhanh: **Không trùng lịch**, **Còn slot**, **Theo thứ (T2–CN)**, **Theo phạm vi (Lớp SV / CTĐT / Học lại)**.
   - Di chuột để xem trước bóng học phần trên TKB trước khi bấm **Ướm thử**.
7. **Cảnh báo đỏ hết slot & Canh slot tự động (Phương án C)**:
   - Khung giờ hết chỗ (`sl_cl = 0`) được báo đỏ ngay trên TKB Live và nhắc người dùng cần giữ tab mở để theo dõi.
   - Khi canh đổi nhóm cho môn đã đăng ký, **nhóm lớp cũ luôn được giữ nguyên** cho tới khi nhóm mới có chỗ.
   - Hai chế độ xử lý khi có slot:
     - **Chế độ B (Mặc định · An toàn nhất)**: Phát chuông + thông báo màn hình + nút **Xác nhận ĐK ngay** để người dùng tự bấm đồng ý.
     - **Chế độ A (Ủy quyền trước)**: Cho phép người dùng chủ động tích xác nhận ủy quyền tự động đăng ký riêng cho từng lớp khi có chỗ trống.
8. **Sao chép & Nhập mẫu Thời khóa biểu (JSON)**:
   - Xuất TKB hiện tại thành mẫu JSON (đã ẩn mã SV & thông tin cá nhân) để chia sẻ cho bạn bè.
   - Khi nhập mẫu:
     - **2 TKB giống nhau**: Thông báo rõ ràng, không cần thay đổi.
     - **Có môn mới ngoài TKB hiện tại**: Hiển thị danh sách kèm **checkbox** để người dùng tích chọn môn muốn đăng ký thêm.
     - **Có môn hết slot & đổi môn khác trước sẽ bị trùng**: Cảnh báo chi tiết cặp trùng và đề xuất **canh slot đồng bộ (Atomic Bundle)** — giữ nguyên TKB hiện tại và đổi toàn bộ sang TKB mẫu ngay khi môn canh có chỗ.
     - **Có môn hết slot nhưng không trùng môn khác**: Hỏi người dùng chọn *Áp dụng ngay các môn còn slot & giữ nguyên môn hết slot* hoặc *Áp dụng ngay các môn còn slot & bật canh slot cho môn hết slot*.
9. **Chế độ Demo**:
   - Cho phép trải nghiệm toàn bộ giao diện, đổi giờ, nhập mẫu và giả lập mở slot ngay cả ngoài đợt đăng ký học phần.
10. **⏰ Hẹn giờ tự đăng ký khi cổng mở (mới — v1.2.0)**:
    - Xếp TKB nháp **ngay cả khi cổng đang đóng** (22h00→06h00, giữa các đợt đăng ký), rồi lưu thành **kế hoạch hẹn giờ**.
    - Tới giờ hẹn, service worker nền tự dò cổng tới khi `trong_thoi_gian_dang_ky = true` rồi thực hiện theo thứ tự **Hủy → Đổi nhóm → Thêm mới**, tự thử lại khi lớp hết chỗ / lỗi mạng.
    - Nguồn danh sách lớp khi cổng đóng: (1) danh sách trực tiếp nếu cổng vẫn trả về; (2) **bộ nhớ đệm** do extension tự lưu ở lần cổng mở gần nhất; (3) tối thiểu là **các môn nhà trường đã đăng ký sẵn** (kèm lịch trên TKB) — vẫn hẹn hủy được và **thêm thủ công mã môn + số nhóm** để đổi/thêm (tra cứu lại lúc cổng mở).
    - 10 phút trước giờ hẹn tự kiểm tra phiên đăng nhập, báo thông báo nếu cần đăng nhập lại; token được tự làm mới (refresh token) và đồng bộ từ tab HUMG.
    - **Nhóm dự phòng (v1.3.0)**: nếu nhóm chính hết chỗ / không tồn tại / bị cổng từ chối lúc cổng mở, extension thử ngay trong cùng lượt các nhóm bạn nhập (theo thứ tự ưu tiên), rồi (chế độ *Tự chọn*) các nhóm khác của môn **còn chỗ & không trùng TKB dự kiến** (các môn đang giữ + môn sắp thêm/đổi trong kế hoạch), ưu tiên nhóm còn nhiều chỗ nhất.

---

## Hướng dẫn cài đặt chi tiết (Chrome / Edge / Cốc Cốc / Brave)

### Cách 1: Cài nhanh không cần Node.js (khuyên dùng cho sinh viên)

Thư mục bản build sẵn `dist/` đã được đính kèm trực tiếp trong repository này.

1. Trên trang GitHub này, bấm nút **`<> Code`** → chọn **`Download ZIP`** và giải nén ra một thư mục cố định (ví dụ: `D:\Extensions\humg-dkhp-helper`).
   *(Hoặc dùng git: `git clone https://github.com/Hieu-NM17/humg-dkhp-helper.git`)*
2. Mở trình duyệt và truy cập:
   - **Chrome**: `chrome://extensions`
   - **Edge**: `edge://extensions`
   - **Cốc Cốc**: `coccoc://extensions`
   - **Brave**: `brave://extensions`
3. Bật công tắc **Developer mode** (*Chế độ dành cho nhà phát triển*).
4. Bấm **Load unpacked** (*Tải tiện ích đã giải nén*).
5. Chọn đúng thư mục **`dist`** nằm bên trong thư mục vừa giải nén (ví dụ: `D:\Extensions\humg-dkhp-helper\dist`).
6. Ghim (Pin) biểu tượng **HUMG ĐKHP Thông Minh** lên thanh công cụ trình duyệt để mở nhanh khi cần.

> **Mẹo khi cập nhật phiên bản mới**: Sau khi tải bản mới ghi đè vào thư mục cũ, hãy vào `chrome://extensions` / `edge://extensions` bấm biểu tượng **↻ (Reload / Tải lại)** trên thẻ tiện ích, sau đó **F5 lại tab `daotaodaihoc.humg.edu.vn`**.

---

### Cách 2: Tự build từ mã nguồn (dành cho nhà phát triển)

Yêu cầu: **Node.js 20+** và **pnpm** (hoặc npm).

```bash
# 1. Clone repo
git clone https://github.com/Hieu-NM17/humg-dkhp-helper.git
cd humg-dkhp-helper

# 2. Cài dependencies
pnpm install

# 3. (Tuỳ chọn) Chạy bản Demo xem trước trên trình duyệt
pnpm run dev

# 4. Kiểm tra TypeScript & Unit Tests
pnpm run typecheck
pnpm run test

# 5. Build Extension ra thư mục dist/
pnpm run build
```

Sau khi build xong, thực hiện bước 2–6 ở **Cách 1** và trỏ tới thư mục `dist/`.

---

## Hướng dẫn sử dụng chi tiết

### 1. Mở giao diện làm việc ở tab riêng
1. Mở [https://daotaodaihoc.humg.edu.vn/](https://daotaodaihoc.humg.edu.vn/) và **đăng nhập** bằng tài khoản sinh viên của bạn.
2. Vào mục **Đăng ký môn học** (hoặc ở bất kỳ trang nào sau khi đăng nhập).
3. Bấm nút nổi **Mở tab ĐKHP Thông Minh** ở góc dưới bên phải màn hình (hoặc bấm biểu tượng Extension trên thanh công cụ).
4. Tiện ích sẽ mở một tab riêng, tự động đồng bộ phiên đăng nhập và hiển thị toàn bộ danh sách học phần + Thời khóa biểu hiện tại của bạn.

> Nếu chưa đăng nhập hoặc ngoài đợt mở đăng ký, bạn có thể bấm **Chế độ Demo** để trải nghiệm trước với dữ liệu mẫu.

### 2. Tìm kiếm, lọc và ướm thử học phần
- Gõ vào ô tìm kiếm (không cần gõ dấu) để lọc theo **tên môn, mã môn, tên giảng viên, phòng học, thứ**.
- Dùng các nút lọc nhanh: **Không trùng lịch**, **Còn slot**, **Thứ T2–CN**, hoặc dropdown phạm vi học phần.
- **Di chuột** lên một nhóm lớp để xem bóng xem trước trực tiếp trên TKB bên phải.
- Bấm **Ướm thử** (hoặc **Ướm đổi giờ**) để đưa học phần vào bản nháp trên TKB Live — **chưa hề gửi lệnh đăng ký lên trường**.
- Bấm **Ẩn DS học phần** / **Hiện DS học phần** để phóng rộng TKB khi cần nhìn tổng quan.

### 3. Đổi khung giờ trực tiếp trên TKB Live
- Bấm vào bất kỳ ô học phần nào đang hiển thị trên lưới TKB.
- Toàn bộ các nhóm lớp khác của môn đó sẽ hiện lên dạng **khối nét đứt màu tím** ở đúng khung thời gian tương ứng.
- Bấm vào một khối nét đứt màu tím để đổi ngay sang khung giờ đó trên bản nháp (nếu khối đó hết chỗ sẽ tự chuyển sang viền **đỏ cảnh báo**).

### 4. Xem nhanh giữa 2 nửa học kỳ
- Trên thanh tiêu đề của Thời khóa biểu, bấm **`Cả kỳ`**, **`Nửa đầu`**, hoặc **`Nửa sau`** (kèm số lượng môn riêng của từng nửa và nhãn tháng tự động suy ra).
- Bấm nút **`⇄ Sang nửa sau` / `⇄ Sang nửa đầu`** để lật nhanh qua lại. Các học phần học xuyên cả kỳ vẫn luôn hiển thị ở cả hai chế độ.

### 5. Xác nhận & Thực thi đăng ký (hoặc Canh slot khi hết chỗ)
1. Khi đã chốt lịch trên TKB Live, kiểm tra thanh tổng kết dưới cùng (Tổng tín chỉ, số môn thêm/đổi/hủy/hết slot).
2. Bấm **Xác nhận & Đăng ký**.
3. Trong hộp thoại đối chiếu:
   - Tick chọn/bỏ chọn từng học phần muốn thực hiện.
   - Với học phần **HẾT SLOT (báo đỏ)**, chọn chế độ theo dõi:
     - **Mặc định (Chế độ B)**: Báo chuông + thông báo hệ thống + nút **Xác nhận ĐK ngay** khi có slot.
     - **Tùy chọn (Chế độ A)**: Tích hộp ủy quyền nếu muốn công cụ tự gửi đăng ký lớp đó ngay khi có chỗ trống.
   - Tích checkbox đồng ý cuối cùng rồi bấm **Đồng ý & Thực hiện**.
4. Nếu có lớp đang canh slot, **giữ tab Extension mở** (có thể thu nhỏ hoặc làm việc trên tab khác) và theo dõi trạng thái qua nút **Canh slot** ở góc dưới bên phải.

### 6. Sao chép & Nhập mẫu TKB
1. Bấm nút **Mẫu TKB** trên thanh tiêu đề.
2. **Tab Sao chép mẫu TKB hiện tại**: Copy đoạn JSON chứa danh sách môn & nhóm lớp hiện tại (không chứa thông tin cá nhân) để gửi bạn bè.
3. **Tab Nhập mẫu & Đăng ký giống mẫu**:
   - Dán đoạn JSON mẫu vào ô nhập (hoặc bấm **Dán từ Clipboard**).
   - Hệ thống tự động đối chiếu với TKB hiện tại và hiển thị đúng phương án an toàn tương ứng (giống hệt / tích chọn môn thêm mới / canh gói đồng bộ khi đổi lẻ gây trùng / áp dụng một phần khi không trùng).
   - Xác nhận đồng ý trước khi áp dụng.

### 7. Chuyển giao diện Sáng / Tối (Bootstrap 6.0)
- Bấm nút **Light** hoặc **Dark** trên thanh tiêu đề để đổi giao diện theo sở thích. Lựa chọn được lưu tự động cho các lần mở sau.

### 8. Hẹn giờ tự đăng ký trước khi cổng mở
1. **Mẹo**: mở tab Extension ít nhất một lần trong lúc cổng đang mở (ví dụ đợt 1) để extension **lưu đệm danh sách lớp** — sau đó bạn xếp lịch thoải mái cả khi cổng đóng.
2. Khi cổng đóng, thanh cảnh báo vàng **“Cổng ĐKHP đang đóng”** hiện ra kèm nguồn dữ liệu đang dùng (đệm / chỉ môn đã ĐK). Chỉnh TKB Live như bình thường (đổi nhóm, thêm, bấm xóa môn).
3. Bấm **Hẹn giờ đăng ký** (nút chính ở góc phải dưới, hoặc nút **Hẹn giờ (n)**):
   - Kiểm tra danh sách thao tác (lấy từ bản nháp). Nếu chưa thấy lớp mong muốn, nhập **Mã môn + Nhóm (+ Tổ)** theo TKB nhà trường công bố rồi bấm **Thêm**.
   - **Nhóm dự phòng** cho từng môn thêm/đổi (mặc định *Tự chọn nhóm không trùng*, đổi được cho tất cả ở ô *Mặc định dự phòng*):
     - *Tự chọn nhóm không trùng*: thử các nhóm bạn gõ ở ô **Nhóm ưu tiên** (ví dụ `03, 05` hoặc `07/2` = nhóm 07 tổ 2) trước, sau đó tự chọn nhóm còn chỗ không trùng lịch. Dòng *“hiện có N nhóm phù hợp”* là ước tính theo dữ liệu hiện tại; lựa chọn thật được tính lại lúc cổng mở.
     - *Chỉ nhóm tôi nhập*: chỉ thử đúng các nhóm đã gõ (nên dùng nếu bạn muốn tránh nhóm ở cơ sở khác / giảng viên khác).
     - *Không dùng*: chờ đúng nhóm chính (thử lại theo số lần đã chọn).
   - Chọn **Giờ mở cổng** theo thông báo của trường (nút nhanh **06:00 gần nhất**), thời gian **chờ tối đa** nếu cổng mở trễ và số lần thử lại mỗi môn.
   - Tick ô **Ủy quyền** rồi bấm **Lưu & hẹn giờ**.
4. Có thể đóng tab Extension, nhưng **giữ trình duyệt mở và máy không ngủ (Sleep/Hibernate)** tại giờ hẹn. Nên để một tab `daotaodaihoc.humg.edu.vn` đã đăng nhập để token luôn được đồng bộ mới.
5. Theo dõi tiến độ / nhật ký trong bảng **Hẹn giờ**; bạn sẽ nhận thông báo hệ thống khi cổng mở và khi hoàn tất. Nút **Chạy ngay** bỏ qua giờ hẹn (hữu ích khi cổng mở sớm), **Hủy kế hoạch** để dừng và xóa token đã lưu.

> [!NOTE]
> Mỗi sinh viên chỉ có 1 kế hoạch hoạt động; lưu kế hoạch mới sẽ thay thế kế hoạch cũ. Thao tác **Hủy môn** chạy trước và không phụ thuộc việc các môn thêm/đổi có thành công hay không — cân nhắc kỹ trước khi hẹn hủy môn.
> Nhóm dự phòng tự chọn chỉ xét **số chỗ còn lại** và **trùng thứ/tiết/ngày học**, không xét cơ sở học hay giảng viên. Nhóm có lịch không đọc được sẽ không được tự chọn.

---

## Kết quả khảo sát tính khả thi (23/12/2026)

Khảo sát trực tiếp trên cổng bằng Playwright (tài khoản sinh viên thật, chỉ gọi API đọc dữ liệu):

| Hạng mục | Kết quả |
|---|---|
| Lịch mở cổng | Theo thông báo của trường: mở **06h00–22h00** mỗi ngày trong từng đợt. Không có API trả về giờ mở (`dkmh/w-thoigiansinhviendkmh` trả rỗng) → người dùng nhập giờ, extension dò cờ `trong_thoi_gian_dang_ky` để biết cổng thật sự mở. |
| Môn nhà trường đã ĐK sẵn | Đọc được qua `dkmh/w-locdskqdkmhsinhvien` (có `id_to_hoc`, nhóm, TKB, `enable_xoa`) và dự phòng qua `sch/w-locdstkbusertheohocky` (API TKB, độc lập với cửa sổ đăng ký). |
| Danh sách lớp mở (`w-locdsnhomto`) | Có đầy đủ khi cổng mở (2094 nhóm lúc khảo sát). Khi cổng đóng: mã nguồn cổng có nhánh xử lý “có danh sách nhưng ngoài giờ”, nhưng chưa xác minh thực tế → extension dùng bộ nhớ đệm / chế độ chỉ môn đã ĐK + nhập thủ công. |
| Thời hạn token | `access_token` có hạn ~3 tháng (`.expires`), kèm `refresh_token` → đủ để hẹn trước nhiều ngày (trừ khi bị đăng xuất). |
| Giới hạn tần suất ĐK | `gioi_han_dkmh_bat = false` lúc khảo sát; extension vẫn tự giãn cách theo cấu hình nếu trường bật. |
| `is_choose` khi ĐK | Mã nguồn cổng cho thấy server đã **lưu xong** rồi mới hỏi “có giữ không” → v1.2.0 coi `is_choose + is_thanh_cong` là thành công (kèm cảnh báo). |

Chạy thử (dry-run, **không gửi lệnh đăng ký**) bộ máy hẹn giờ trên dữ liệu thật: xác thực phiên OK, phân giải đúng `id_to_hoc` theo mã môn + nhóm, thứ tự Hủy → Đổi → Thêm đúng. Với nhóm dự phòng: đặt nhóm chính là một nhóm đã hết chỗ (130/130) → bộ máy loại đúng 2 nhóm trùng lịch, xếp 8 nhóm hợp lệ theo số chỗ và chọn nhóm còn nhiều chỗ nhất.

---

## Cấu trúc thư mục

```text
humg-dkhp-helper/
├── dist/                         # Bản build Chrome/Edge Extension sẵn sàng Load unpacked
├── public/
│   ├── manifest.json             # Cấu hình Manifest V3
│   └── icons/                    # Biểu tượng extension (16, 48, 128)
├── scripts/
│   ├── build.mjs                 # Script build workspace + content script + service worker
│   └── gen-icons.mjs             # Script sinh icon PNG
└── src/
    ├── background/index.ts       # Service Worker: tab riêng, thông báo, cầu nối phiên & bộ chạy hẹn giờ (chrome.alarms)
    ├── content/main.tsx          # Script nhẹ (~3.8 KB) gắn nút nổi & đồng bộ phiên từ HUMG
    ├── workspace/                # Entrypoint cho tab làm việc riêng (workspace.html)
    ├── components/
    │   ├── WorkspaceApp.tsx      # Bố cục chính, polling canh slot & quản lý trạng thái
    │   ├── CourseSidebar.tsx     # Danh sách học phần, tìm kiếm không dấu, bộ lọc & thu gọn
    │   ├── LiveTimetable.tsx     # Lưới TKB Live (06:45, hiện GV, 2 nửa HK, gợi ý đổi giờ)
    │   ├── ConfirmRegistrationModal.tsx # Hộp thoại đối chiếu & xác nhận đồng ý
    │   ├── SlotWatcherPanel.tsx  # Bảng theo dõi slot đơn lẻ & gói TKB mẫu đồng bộ
    │   ├── ScheduledRegistrationPanel.tsx # Bảng Hẹn giờ tự đăng ký khi cổng mở
    │   └── TemplateImportModal.tsx      # Modal Sao chép / Nhập mẫu TKB
    ├── lib/
    │   ├── humgApi.ts            # Giao tiếp API cổng đào tạo HUMG + bridge phiên + dự phòng khi cổng đóng
    │   ├── portalClient.ts       # Client API độc lập môi trường (dùng trong service worker)
    │   ├── scheduler.ts          # Engine kế hoạch hẹn giờ (thuần logic, có unit test)
    │   ├── scheduleStore.ts      # Lưu kế hoạch, token tạm thời & bộ nhớ đệm danh sách lớp
    │   ├── uaHeader.ts           # Sinh header xác thực chống replay của cổng AQTech
    │   ├── tkbParser.ts          # Parse HTML TKB, gộp đợt trùng, phân loại 2 nửa HK
    │   ├── draftEngine.ts        # Engine tính bản nháp, diff và phát hiện xung đột
    │   ├── templateEngine.ts     # Engine xuất/nhập mẫu TKB & phân tích đổi đồng bộ
    │   ├── storage.ts            # Lưu bản nháp, danh sách canh slot & theme
    │   ├── mockData.ts           # Dữ liệu mẫu phục vụ Chế độ Demo
    │   └── __tests__/            # Unit tests (Vitest): core.test.ts, scheduler.test.ts
    ├── styles/app.css            # Hệ thống giao diện Bootstrap 6.0 Light/Dark + Tailwind v4
    └── types/dkmh.ts             # Định nghĩa TypeScript
```

---

## Xử lý sự cố thường gặp

- **Lỗi `Extension context invalidated` sau khi Reload Extension**:
  - Đây là cơ chế bình thường của trình duyệt khi tab cũ chưa được tải lại. Chỉ cần bấm **F5** trên tab `daotaodaihoc.humg.edu.vn`. Bản `1.1.0+` đã tự dừng tiến trình đồng bộ cũ khi phát hiện Extension vừa reload.
- **Báo chưa tìm thấy phiên đăng nhập HUMG**:
  - Kiểm tra bạn đã đăng nhập trên tab `https://daotaodaihoc.humg.edu.vn/` chưa, sau đó bấm **Tải lại** trên tab Extension.
- **Cổng đào tạo yêu cầu xác thực OTP (`HTTP 412`)**:
  - Bấm **Tab đào tạo HUMG**, hoàn tất bước OTP theo yêu cầu của trường rồi quay lại tab Extension thử lại.
- **Có dòng lịch học hiển thị đặc biệt / chưa vào lưới**:
  - Mở **Mẫu TKB** → tab **Sao chép mẫu** → bấm **Copy dữ liệu chẩn đoán parser** (đã ẩn thông tin cá nhân) để gửi khi báo lỗi.
- **Kế hoạch hẹn giờ báo “Kiểm tra trước giờ mở THẤT BẠI” / phiên hết hạn**:
  - Mở `daotaodaihoc.humg.edu.vn`, đăng nhập lại và để tab đó mở vài giây — extension tự cập nhật token mới cho kế hoạch (không cần tạo lại).
- **Kế hoạch “Hết thời gian chờ”**:
  - Cổng không mở trong khoảng chờ đã chọn (hoặc máy ngủ / trình duyệt tắt). Tạo lại kế hoạch với giờ đúng hoặc khoảng chờ dài hơn. Windows: tắt Sleep trong *Settings → System → Power* trước đêm đăng ký.

---

## Đóng góp & Giấy phép

Dự án mã nguồn mở phục vụ cộng đồng sinh viên **HUMG**. Mọi đóng góp, báo lỗi (Issue) hoặc Pull Request đều được hoan nghênh tại [github.com/Hieu-NM17/humg-dkhp-helper](https://github.com/Hieu-NM17/humg-dkhp-helper).
