# Nhật ký phát hành (kỳ đo 06/12–15/12/2026)

Mỗi lần đưa bản mới lên production ghi một dòng, **trước khi** gộp vào `main`. Giờ Việt Nam.
Trong kỳ đo chỉ sửa lỗi, không đổi định nghĩa số, mã khu vực, mã gói hay giá.

| Lần | Giờ lên | Commit trên `main` | Đổi gì | Ảnh hưởng số liệu nào | Ai duyệt | Kiểm sau khi lên |
|---|---|---|---|---|---|---|
| 1 | 07/12/2026 khoảng 07:04 | `ed39656` | Bản đo đầu tiên: game Mốc 1, landing, tài khoản, đo số. Gồm dev đến PR #31 (landing, tài khoản, đồng bộ tiến độ) + 4 sửa Căn cứ: đồi xa không lấn Căn cứ, camera không chui cây, đồ trang trí không rung, đồ đặt lên bàn | Mọi cột bắt đầu từ lần này | Chủ dự án (đẩy theo yêu cầu trong phiên) | |
| 2 | 07/12/2026 khoảng 10:39 | `b416e3b` | PR #33: tab "Danh sách người chơi" (`/api/stats?view=players`), khách tick ô "(Tùy chọn)… phân tích ẩn danh" được mã ngẫu nhiên `khach_xxxxxx`, `CONSENT_VERSION` → `2026-12-07.2` (ai đã đồng ý bản cũ phải đồng ý lại một lần). Khảo sát 2 phần mới (`SURVEY.version mvp-2026-12-07`): Phần A nhận thông báo + Email/Zalo (thay bảng nhận tin riêng), Phần B 9 câu; phiếu rút gọn khi Thoát; hỏi lại người bỏ dở khi quay lại | Cột M/N tính cả phiếu chỉ có Phần A; phiếu `exit` có thêm nguồn `trigger: return`. Phiếu bản cũ (`tam-5-cau-cu`) không so trực tiếp với phiếu mới. Cột L (liên hệ) giữ định nghĩa | Chủ dự án (yêu cầu mở PR 07/12; gộp khi duyệt) | |
| 3 | (điền khi gộp) | (điền khi gộp) | PR #37: tạo tài khoản ở trang giới thiệu và ở bảng Đăng ký trong game cũng chép tiến độ khách đang chơi dở sang tài khoản mới (trước chỉ Menu tạm dừng chép); đổi dòng thông tin trong hộp đăng ký. Không đổi `CONSENT_VERSION` | Không đổi định nghĩa số nào. Không đổi đường đếm | Chủ dự án ("gộp main" 07/12) | |
| 4 | (điền khi gộp) | (điền khi gộp) | Tab "Khảo sát" cho Google Sheet (`/api/stats?view=survey`): mỗi phiếu một dòng, chỉ ngày, không tên/mã người/Email/Zalo; thêm hướng dẫn `docs/HUONG_DAN_LUU_VA_MO_DU_LIEU.md`. Không đổi game, không đổi `CONSENT_VERSION` | Không đổi định nghĩa số nào; chỉ thêm đường xem đáp án khảo sát | Chủ dự án ("push lên main" 07/12) | |
| 5 | 08/12/2026 13:31 | `0c42dd3` | PR #46/#47: sửa khách đồng ý nghiên cứu bị 401 ở `/api/collect`; ghi lý do khi server từ chối hoặc tracker bỏ dữ liệu | Số của khách tick đầy đủ trở lại từ giờ này (xem Sự cố). Không đổi định nghĩa số | Chủ dự án (merge #47) | `/api/health` báo `0c42dd3` ở cả hai tên miền; Preview chơi tới màn kết: mọi request 200, đủ page1–4 |
| 6 | 09/12/2026 00:33 | `3afa910` | Khảo sát `mvp-2026-12-09`: câu kỷ niệm đổi từ 1–5 sao sang thang 1–10; thêm câu sẵn lòng giới thiệu (1–10, không bắt buộc, bộ cuối game) | Điểm kỷ niệm trước và sau bản này khác thang, nằm ở hai cột riêng trên tab Khảo sát. Hai cột mới ở cuối bảng | Chủ dự án ("push lên main luôn" 09/12) | `/api/health` production báo `3afa910` |

## Sự cố trong kỳ đo
Ghi cả lúc không phải do mình (hết hạn mức Firestore, Vercel lỗi…), vì nó giải thích chỗ số bị hụt.

| Từ | Đến | Chuyện gì | Cột bị ảnh hưởng |
|---|---|---|---|
| 07/12/2026 khoảng 10:41 (`b416e3b`) | 08/12/2026 13:31 (`0c42dd3`) | **07/12/2026: khách đồng ý nghiên cứu mất số liệu (401 ở `/api/collect`).** Lô chỉ có event, không có tally, nên server coi người gửi là người có tài khoản và trả 401; tracker gặp 401 thì dừng và xóa hàng đợi. Khách tick "phân tích ẩn danh" bị mất phần dữ liệu sau. Khách không tick và tài khoản không bị. Phiếu khảo sát vẫn ghi được. Trên Sheet: dòng `khach_…` trong khoảng này có ngày vào game và có thể có khảo sát, nhưng trống cột màn và trống phút chơi; ô "Tỷ lệ hoàn thành khảo sát" ngày 07/12 ra 1/0 cũng do lỗi này. Không điền bù; khi tính phễu khách thì loại khoảng thời gian này. Sửa: server coi lô không có tally là khách nếu có cookie khách; ghi log khi từ chối; tracker ghi lý do khi bỏ lô và không xóa hàng đợi của khách khi gặp 401. Lưu ý: khách bị lỗi mà quay lại chơi tiếp sau bản sửa có thể có màn sau nhưng thiếu màn trước. | Với khách tick: page1–4, phút chơi, khu vực (gồm bảng giá/Tiệm), event thô sau lô đầu. Phễu khách. Ô "Tỷ lệ hoàn thành khảo sát" ngày 07/12. Phiếu khảo sát và tài khoản không bị |

## Quay lại bản trước
Vercel → dự án `kndmst` → Deployments → chọn bản trước → **Instant Rollback**. Dữ liệu Firestore không mất.
Lần phát hành 1 không có bản game nào để quay về (bản trước đó là trang trống).
