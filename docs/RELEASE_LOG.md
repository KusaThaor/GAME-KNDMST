# Nhật ký phát hành (kỳ đo 06/12–15/12/2026)

Mỗi lần đưa bản mới lên production ghi một dòng, **trước khi** gộp vào `main`. Giờ Việt Nam.
Trong kỳ đo chỉ sửa lỗi, không đổi định nghĩa số, mã khu vực, mã gói hay giá.

| Lần | Giờ lên | Commit trên `main` | Đổi gì | Ảnh hưởng số liệu nào | Ai duyệt | Kiểm sau khi lên |
|---|---|---|---|---|---|---|
| 1 | 07/12/2026 khoảng 07:04 | `ed39656` | Bản đo đầu tiên: game Mốc 1, landing, tài khoản, đo số. Gồm dev đến PR #31 (landing, tài khoản, đồng bộ tiến độ) + 4 sửa Căn cứ: đồi xa không lấn Căn cứ, camera không chui cây, đồ trang trí không rung, đồ đặt lên bàn | Mọi cột bắt đầu từ lần này | Chủ dự án (đẩy theo yêu cầu trong phiên) | |
| 2 | 07/12/2026 khoảng 10:39 | `b416e3b` | PR #33: tab "Danh sách người chơi" (`/api/stats?view=players`), khách tick ô "(Tùy chọn)… phân tích ẩn danh" được mã ngẫu nhiên `khach_xxxxxx`, `CONSENT_VERSION` → `2026-12-07.2` (ai đã đồng ý bản cũ phải đồng ý lại một lần). Khảo sát 2 phần mới (`SURVEY.version mvp-2026-12-07`): Phần A nhận thông báo + Email/Zalo (thay bảng nhận tin riêng), Phần B 9 câu; phiếu rút gọn khi Thoát; hỏi lại người bỏ dở khi quay lại | Cột M/N tính cả phiếu chỉ có Phần A; phiếu `exit` có thêm nguồn `trigger: return`. Phiếu bản cũ (`tam-5-cau-cu`) không so trực tiếp với phiếu mới. Cột L (liên hệ) giữ định nghĩa | Chủ dự án (yêu cầu mở PR 07/12; gộp khi duyệt) | |
| 3 | (điền khi gộp) | (điền khi gộp) | PR #37: tạo tài khoản ở trang giới thiệu và ở bảng Đăng ký trong game cũng chép tiến độ khách đang chơi dở sang tài khoản mới (trước chỉ Menu tạm dừng chép); đổi dòng thông tin trong hộp đăng ký. Không đổi `CONSENT_VERSION` | Không đổi định nghĩa số nào. Không đổi đường đếm | Chủ dự án ("gộp main" 07/12) | |
| 4 | (điền khi gộp) | (điền khi gộp) | Tab "Khảo sát" cho Google Sheet (`/api/stats?view=survey`): mỗi phiếu một dòng, chỉ ngày, không tên/mã người/Email/Zalo; thêm hướng dẫn `docs/HUONG_DAN_LUU_VA_MO_DU_LIEU.md`. Không đổi game, không đổi `CONSENT_VERSION` | Không đổi định nghĩa số nào; chỉ thêm đường xem đáp án khảo sát | Chủ dự án ("push lên main" 07/12) | |

## Sự cố trong kỳ đo
Ghi cả lúc không phải do mình (hết hạn mức Firestore, Vercel lỗi…), vì nó giải thích chỗ số bị hụt.

| Từ | Đến | Chuyện gì | Cột bị ảnh hưởng |
|---|---|---|---|

## Quay lại bản trước
Vercel → dự án `kndmst` → Deployments → chọn bản trước → **Instant Rollback**. Dữ liệu Firestore không mất.
Lần phát hành 1 không có bản game nào để quay về (bản trước đó là trang trống).
