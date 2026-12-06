# Nhật ký phát hành (kỳ đo 06/12–15/12/2026)

Mỗi lần đưa bản mới lên production ghi một dòng, **trước khi** gộp vào `main`. Giờ Việt Nam.
Trong kỳ đo chỉ sửa lỗi, không đổi định nghĩa số, mã khu vực, mã gói hay giá.

| Lần | Giờ lên | Commit trên `main` | Đổi gì | Ảnh hưởng số liệu nào | Ai duyệt | Kiểm sau khi lên |
|---|---|---|---|---|---|---|
| 1 | *(chưa lên)* | | Bản đo đầu tiên: game Mốc 1, landing, tài khoản, đo số | Mọi cột bắt đầu từ lần này | *(chờ chủ dự án)* | |

## Sự cố trong kỳ đo
Ghi cả lúc không phải do mình (hết hạn mức Firestore, Vercel lỗi…), vì nó giải thích chỗ số bị hụt.

| Từ | Đến | Chuyện gì | Cột bị ảnh hưởng |
|---|---|---|---|

## Quay lại bản trước
Vercel → dự án `kndmst` → Deployments → chọn bản trước → **Instant Rollback**. Dữ liệu Firestore không mất.
Lần phát hành 1 không có bản game nào để quay về (bản trước đó là trang trống).
