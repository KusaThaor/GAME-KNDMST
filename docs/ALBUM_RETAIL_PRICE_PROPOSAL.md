# Giá bán lẻ Cửa hàng trang trí sổ — ĐÃ CHỐT cho bản demo

11/12/2026. Chủ dự án chốt giá; chỉ áp dụng cho **bản demo** (không thanh toán tiền thật). Nguồn giá duy nhất: `src/ui/game/panels/albumCatalog.ts` (`IAP_PACKS` cho gói, `retail` trên từng món). Thẻ, ô món, vùng "món đang chọn" và hộp xác nhận đều đọc từ đây. Tên file giữ nguyên để không gãy liên kết cũ.

## Giá gói (giữ nguyên)
| Gói | Giá |
|---|---|
| Bộ Sticker Độc Quyền (7 sticker + 2 washi) | 350 Xu |
| Bộ Giấy & Bìa Thanh Xuân (3 màu + 2 kiểu + 1 bìa) | 65 Tem |
| Combo Sổ Trọn Bộ (hai gói trên + bìa Viền Vàng) | 95 Tem |

## Giá lẻ (16 món)
| Món | Thuộc | Giá lẻ |
|---|---|---|
| Sticker Vương miện, Lấp lánh, Mèo con, Bướm xanh, Băng cát-xét, Polaroid mini, Dấu kỷ niệm (7) | Gói Sticker | 60 Xu / cái |
| Washi Kim tuyến vàng, Hồng anh đào (2) | Gói Sticker | 50 Xu / cuộn |
| Màu giấy Hồng phấn, Tím oải hương, Đêm sao trời (3) | Gói Giấy & Bìa | 15 Tem / màu |
| Kiểu giấy Bầu trời sao, Hoa văn cổ (2) | Gói Giấy & Bìa | 12 Tem / kiểu |
| Bìa Hoa anh đào | Gói Giấy & Bìa | 25 Tem |
| Bìa Viền vàng VIP | chỉ Combo | 40 Tem |

Quy đổi 10 Xu = 1 Tem (`ex_100`): mua lẻ trọn bộ ≈ 140 Tem, Combo 95 Tem rẻ khoảng 32%, mức giảm ngang hai gói kia. Giữ nguyên.
Món miễn phí và món mở theo mốc trang không bán.

## Luồng mua demo (hai lần xác nhận)
1. "Mở khóa" ở vùng món đang chọn → **Hộp 1**: tên món, giá, loại tiền, số dư trước/sau → "Tiếp tục" / "Hủy". Thiếu tiền: báo thiếu đúng loại tiền ngay ở hộp 1, không sang được hộp 2.
2. "Tiếp tục" → **Hộp 2**: "Xác nhận mua? (bản demo, không thanh toán tiền thật)" → "Mua" / "Hủy".
3. Chỉ sau "Mua": trừ `save.wallet` (đúng Xu hoặc Tem), cấp quyền sở hữu, lưu save, ô món thành "Đã có", hiện "Đã mua (bản demo)". Hủy ở hộp nào cũng không trừ, không cấp.
4. Chống bấm đôi: nút của hộp mới hiện chỉ nhận chạm sau ≥ 400 ms; một lần "Mua" chỉ chạy một giao dịch; gọi lại cùng món trả "Đã có", không trừ thêm.

## Lưu quyền sở hữu
- Gói: `save.album_iap_packs` (như cũ). Món lẻ: `save.album_iap_items` (mã dạng `sticker:crown`, `paperColor:blush`, `coverTheme:gold`...). Save cũ thiếu trường này coi là rỗng.
- Combo (`pack_vip`) mở mọi món; mua một gói thì mọi món trong gói thành "Đã có".
- **Mua gói khi đã có vài món lẻ trong gói: vẫn trả đủ giá gói, không trừ phần đã có.** (Chủ ý đơn giản cho demo; đổi sau nếu cần.)
- Không đụng Tiệm Ký Ức đo MVP (`ShopDemoPanel.tsx`, `shopDemo.ts`): mã và giá ở đó giữ nguyên.
