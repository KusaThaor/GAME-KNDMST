# GDD Trang 3 — Căn cứ bí mật

**Duyệt ngày 10/12/2026** · **Nguồn kịch bản** `Trang 3.docx` (gồm thoại và ảnh đính kèm) · **Ngày ký ức** `d.g07.02` · **Bản đồ** `map_thcs`, biến thể `g07`.

Đầu học kỳ II lớp 7, Player gặp Quân và Hạ ngoài sân rồi đi tìm Châu và Đức. Cả năm gặp nhau ở góc sân cũ gần nhà kho, dọn chỗ họp, đặt luật và chụp tấm biển khai trương. Tiến trình mở Trang qua biển tên và sổ luật bìa xanh ở Hub 2026 dùng kỷ vật `art_m1_03`.

## 1. Luồng chơi

| Bước | Player thực hiện | Chuyển bước |
| --- | --- | --- |
| Tìm Đức và Châu | Từ sân trường, tới tương tác với bong bóng trên đầu Quân. Hạ đứng cùng Quân. | Hết thoại, trả điều khiển. Quân đi trước dẫn đường tới Châu và chờ khi Player tụt lại. Hạ theo Player lệch về một bên. |
| Gặp Châu | Tương tác với bong bóng trên đầu Châu. Châu kể Đức vừa rủ mình đi tìm căn cứ rồi biến mất. | Hết thoại, trả điều khiển. Quân dẫn tiếp tới Đức. Hạ và Châu đi sau Player ở hai bên, lệch nhau một nhịp. |
| Gặp Đức | Tương tác với bong bóng trên đầu Đức tại góc sân cũ. Cảnh thoại và hai lựa chọn chỉ bắt đầu khi cả năm đã có mặt tại căn cứ. | Hai nhánh hội tụ ở câu Đức chốt lập căn cứ và phần Player tự nhắc việc cần làm. |
| Khảo sát | Tự đi xem mái che, gốc cây và thùng giấy. Mỗi điểm dùng câu thoại hiện có. | Đủ ba điểm thì Châu rủ dọn chỗ họp. |
| Dọn căn cứ | Nghe Châu, Hạ và Player phân công. Trong `mg_base_build`, đặt một bàn và năm thùng giấy vào các vị trí dưới mái che theo cơ chế hiện có. | Châu nhận xét đã sạch, Quân tuyên bố từ hôm nay đây là căn cứ của nhóm. Trả điều khiển. |
| Trang trí | Tương tác bong bóng của Hạ. Chọn **Giấy màu**, **Hoa** hoặc **Ảnh**. | Dùng lại lời mời, ba lựa chọn và câu đáp của từng nhánh. Giữ lựa chọn trang trí cho các Trang sau. Trả điều khiển. |
| Đặt luật | Tương tác bong bóng của Châu, nghe cả năm đề xuất luật rồi chơi `mg_rules`. | Giữ cơ chế ghép năm điều. Sau ba câu thoại kết minigame, trả điều khiển và hiện bong bóng của Đức. |
| Treo biển và chụp ảnh | Tương tác với Đức để xem cảnh treo biển. Tự mở khung ngắm theo lời mời của Đức, canh và chụp tấm biển. | Giữ ảnh hợp lệ, lưu vào Album rồi sang đoạn kết. |
| Chọn việc muốn chơi | Nghe Hạ, Châu và Quân kể muốn làm gì tại căn cứ. Player chọn một trong ba câu đáp. | Hiện suy nghĩ cuối Trang, hoàn thành mạch `q_m1_main_03` và đi tiếp theo luồng kết Trang hiện có. |

## 2. Thoại đi tìm Đức

Xưng hô theo [Phụ lục E của kịch bản gốc](scripts/KICH_BAN_DEMO_M1_M2_v1.md#e-xưng-hô-chủ-dự-án-chỉ-đạo-1911) và [quy tắc xưng hô của GDD gốc](01_NARRATIVE_AND_SCENES.md#23-quy-tắc-xưng-hô-confirmed-1911--thay-quy-tắc-cậu--tớ-cho-cả-nhóm). Từ Trang 3, Đức dùng **tao – mày** với cả nhóm khi xưng hô trực tiếp. Quân dùng **tớ – cậu**. Hạ xưng **Hạ**, gọi bạn bằng tên. Châu xưng **tui**, gọi Player là **ông** nếu Player nam, **bà** nếu Player nữ. Player dùng **tao – mày** với Đức, **tui – bà** với Châu, **tớ – cậu** với Quân, **tớ** và gọi tên **Hạ** khi nói với Hạ. Khi nói với cả nhóm hoặc tự nhủ, Player dùng **mình**.

### Gặp Quân và Hạ

- **Player** “Êi, cậu có thấy thằng Tí Nổ và Châu ở đâu không?”
- **Quân** “Tớ cũng không biết nữa. Tớ với Hạ cũng đang đi kiếm nè.”
- **Hạ** “Hình như nãy Hạ nghe Châu nói gì với Đức mà đi kiếm chỗ bí mật gì đó.”
- **Quân** “Êi, căn cứ bí mật hả?! Vậy thì tớ nghĩ tớ biết hai người đó đi đâu rồi!”
- **Player** “Sao mà cậu biết?”
- **Quân** “Thì tại tớ cũng mới biết ngay hôm qua mà.”
- **Hạ** “Vậy mọi người cùng đi kiếm Đức và Châu đi.”
- **Quân** “Đi theo tớ đi. Mà chỗ đó hơi khó đi. Cậu với Hạ đi cẩn thận nha.”

Quân bắt đầu đi về lối sân sau ngay sau câu cuối. Khi Player tụt lại, Quân đứng chờ và quay nhìn. Player vẫn tự điều khiển. Hạ đi sau lệch một bên, Châu nhập vào phía còn lại sau cuộc gặp.

### Gặp Châu

- **Player** “Sao bà chui ra tít tận đây vậy? Tí Nổ đâu?”
- **Châu** “Tui cũng không biết. Ông Đức rủ tui đi kiếm căn cứ bí mật. Mà tới đây cái ổng mất tiêu. Chắc ổng ở đâu đó quanh đây thôi, tui cũng đang ngó nè.”

### Gặp Đức ở góc sân cũ

**Đức** “Êi, sao mày ra đây rồi! Tao chuẩn bị quay lại rủ tụi mày nè. Đây sẽ là căn cứ bí mật để tụi mình bàn chuyện trọng đại.”

**Lựa chọn 1 của Player** “Là sao…? Mà đây là đâu?”

- **Quân** “Đây là góc sân cũ của trường đó, mà tớ với Đức nghe đồn trường đang bỏ trống để bàn giao lại cho xã để xây công viên.”
- **Đức** “Tao nghe Quân nói vậy thôi, chứ tao cũng không biết. Nhưng đây sẽ là căn cứ bí mật của tụi mình.”
- **Châu** “Sao mà được, chỗ này ở trong trường mà. Chơi ở đây rồi cổng trường đóng sao ra?”
- **Hạ** “Châu nói đúng rồi. Ở đây thì khi tan trường mọi người không chơi với nhau được…”
- **Quân** “Yên tâm, có một mảng tường đổ để ra ngoài luôn. Hôm qua tớ với Tí Nổ đã đi thám thính rồi.”

**Lựa chọn 2 của Player** “Được đó, mà sao mày kiếm ra được chỗ này?”

- **Đức** “Tuyệt vời, vậy đây sẽ là căn cứ bí mật của tụi mình.”
- **Châu** “Nhưng đây là đâu? Với lại đây trong trường mà. Chơi ở đây rồi cổng trường đóng sao ra?”
- **Hạ** “Châu nói đúng rồi. Ở đây thì khi tan trường mọi người không chơi với nhau được…”
- **Quân** “Đây là góc sân cũ của trường đó, mà tớ với Đức nghe đồn trường đang bỏ trống để bàn giao lại cho xã để xây công viên.”
- **Đức** “Còn chỗ ra thì hãy tin tao. Nhà chiến lược gia đại tài. Hôm qua tao với Quân đã đi thám thính khắp chỗ này rồi.”

**Đức, đoạn chung** “Vậy chốt đây sẽ là căn cứ của tụi mình, mau đi khai phá địa bàn thôi.”

**Player, lời dẫn nhiệm vụ** “Bây giờ mình phải đi kiếm vị trí để tụ họp. Bên kia thấy có mái che, bàn để họp và mấy cái thùng giấy. Đi kiếm thử xem sao.”

## 3. Khảo sát, dọn dẹp và trang trí

Sau lời dẫn, trả điều khiển. Dùng ba điểm tương tác và lời thoại khảo sát hiện có.

| Điểm khảo sát | Thoại |
| --- | --- |
| Mái che | **Đức** “Có mái che nè, mưa xuống cũng khỏi sợ ướt!” |
| Gốc cây | **Châu** “Gốc cây này ngồi mát thiệt. Hạ nói đúng.” |
| Thùng giấy | **Đức** “Mấy thùng giấy này xếp lại làm ghế ngồi được nè!” |

Ba bạn phân công trước minigame dọn dẹp.

- **Châu** “Cũng đủ đồ rồi, mấy người dọn dẹp với tui nha. Dơ quá, Hạ sẽ không thích đâu.”
- **Hạ** “Hì hì, cảm ơn Châu. Để Hạ giúp Châu dọn đồ nha.”
- **Player** “Để mình phụ sắp xếp bàn ghế cho.”

Châu và Quân chốt việc dọn dẹp sau minigame.

- **Châu** “Sạch sẽ gọn gàng, được rồi đó.”
- **Quân** “Vậy từ hôm nay, đây chính là căn cứ của tụi mình.”

Trả điều khiển. Khi Player tương tác với Hạ, dùng lời mời hiện có “Căn cứ còn trống quá, {player_name} chọn kiểu trang trí giùm Hạ nha.”

| Lựa chọn | Thoại |
| --- | --- |
| Giấy màu | **Đức** “Cờ giấy với hạc giấy nè! Treo lên nhìn như sắp mở tiệc vậy!” |
| Hoa | **Hạ** “Thêm lọ hoa dại vô nhìn chỗ này dịu hẳn lên nè.” |
| Ảnh | **Châu** “Dây kẹp ảnh nhìn hay đó. Mà chưa có tấm nào đủ năm đứa.” |

## 4. Luật căn cứ và treo biển

Trả điều khiển sau lựa chọn trang trí. Khi Player tương tác với bong bóng của Châu, hiện lần lượt các câu sau.

| Người nói | Thoại |
| --- | --- |
| Châu | “Được rồi, đã là căn cứ thì phải có luật.” |
| Châu | “Điều 1: Không tự lấy đồ của người khác.” |
| Đức | “Điều 2: Đứa nào ăn hết đồ ăn thì tự giác mua thêm!” |
| Player | Lựa chọn thoại “Sao lúc nào mày cũng nghĩ đến chuyện ăn vậy?” |
| Quân | “...Ai tới trước thì dọn chỗ ngồi.” (Điều 3) |
| Hạ | “Và ở căn cứ, mọi người không được cãi nhau nha.” (Điều 4) |
| Player | “Điều 5: Chụp ảnh phải có đủ người.” |

Minigame dùng cơ chế ghép câu hiện có. Nội dung ghép của Điều 4 và câu chữ Điều 5 khớp với lời thoại trên. Sau minigame, giữ nguyên ba câu thoại sau đây.

1. **Đức** “Chốt! Sổ luật viết xong rồi, ai vô Căn cứ cũng phải tuân thủ!”
2. **Châu, nói với Đức** “Ông nói như có cả trăm người muốn vô vậy.”
3. **Đức** “Biết đâu sau này tụi mình nổi tiếng thiệt!”

Trả điều khiển và hiện bong bóng trên đầu Đức. Khi Player tương tác, chạy đoạn treo biển đã có trong các ảnh của file Word.

1. **Đức** “Tên tao trên biển phải viết to nhất!”
2. **Châu** “Không có chuyện đó. Ai cũng bằng nhau.”
3. **Hạ** “Đức mà viết to nhất là tên Quân bị chen mất đó.”
4. **Đức** “Mới thành lập đã bị cắt quyền lợi rồi!”
5. **Quân** “Vậy từ nay có chỗ gặp nhau rồi.”
6. **Đức** “Đây là địa bàn của tụi mình!”
7. **Châu** “Đừng gọi là địa bàn. Nghe ghê quá.”
8. **Đức** “{player_name} ơi, chụp tấm biển khai trương giùm tao nha!”

## 5. Chụp ảnh và kết Trang

- Sau lời mời của Đức, mở khung ngắm chụp tay tại căn cứ. Player tự kéo để canh hướng, chỉnh zoom và bấm **Chụp**. Ảnh xem lại phản ánh góc và khung ngắm lúc bấm chụp.
- Ảnh bắt buộc của Trang 3 là tấm biển Căn cứ. Player canh cho cả biển nằm trong khung và nhìn rõ chữ. Nếu thiếu biển hoặc bị cắt, cho **Chụp lại** từ góc vừa canh. Khi ảnh đạt và Player chọn **Giữ ảnh này**, lưu vào `alb.d.g07.02.01`. Ảnh hẹn giờ đủ năm người thuộc Trang 4.
- Sau khi giữ ảnh, **Hạ** nói “Đẹp ghê, vậy sau này Hạ sẽ ra đây vẽ tranh.” **Châu** nói “Tui sẽ chơi ô ăn quan.” **Quân** nói “Tớ với Đức đá cầu.”
- **Player** “Mình sẽ chơi…”
  1. “Ô ăn quan với Châu.”
  2. “Đá cầu chung với Quân và Đức.”
  3. “Mình sẽ chụp ảnh mọi người lại.”
- Cả ba lựa chọn dẫn đến suy nghĩ “Vậy là hôm nay tụi mình có căn cứ bí mật rồi.” Hoàn thành Trang, ghi ảnh và kỷ vật vào Album, đặt biển và sổ luật ở Hub 2026, mở Khu Vui Chơi Tuổi Thơ theo tiến trình hiện có.

## 6. Các quyết định đã duyệt

| Chi tiết | Quyết định |
| --- | --- |
| Lời dẫn nhắc bàn họp, còn bước khảo sát hiện có dùng gốc cây | Giữ bàn họp trong lời dẫn của Player và giữ gốc cây làm điểm khảo sát để dùng lại nguyên ba câu khi tìm đồ. |
| Player trêu Đức sau Điều 2 | Hiện một lựa chọn thoại. File Word cung cấp một câu tại vị trí này. |
| Điều kiện giữ ảnh | Yêu cầu thấy trọn tấm biển và đọc được chữ để tiếp tục. |
| Lựa chọn đá cầu ghi “Tí và Đức” | Dùng **Quân và Đức** theo câu ngay trước đó của Quân. Tí Nổ là biệt danh của Đức. |
| Ba lựa chọn kết Trang | Dùng làm câu đáp của Player rồi hội tụ về suy nghĩ cuối. File Word chuyển thẳng từ danh sách lựa chọn sang suy nghĩ cuối. |

## 7. Tiêu chí nghiệm thu sau khi duyệt

- Đi theo thứ tự Quân → Châu → Đức. Xác nhận từng bong bóng xuất hiện đúng lượt, Quân dẫn trước và chờ nếu Player dừng. Hạ và Châu giữ khoảng cách ở hai bên. Đủ năm người khi cảnh Đức bắt đầu.
- Thử cả hai nhánh tại Đức. Hai nhánh có thoại riêng rồi cùng chuyển sang ba điểm khảo sát. Kiểm tra từng lời thoại khảo sát, lời thoại mới trước và sau dọn dẹp, ba lựa chọn trang trí, và các lần trả điều khiển giữa Hạ, Châu và Đức.
- Đối chiếu xưng hô theo người nói và người nghe ở cả hai nhánh. Kiểm tra tên Player trong lời thoại của Hạ và Đức. Với cả Player nam và nữ, câu “Ông nói như có cả trăm người muốn vô vậy” vẫn gọi Đức.
- Kiểm tra Điều 1–5 theo đúng người nói, câu trêu Đức ngay sau Điều 2, nội dung ghép khớp lời thoại và đủ ba câu sau minigame. Xác nhận tám câu ở cảnh treo biển xuất hiện sau khi tương tác với Đức.
- Canh ảnh trên máy tính và cảm ứng. Thử chụp lệch biển rồi chụp lại, giữ ảnh đạt và kiểm ảnh thật trong ô Album. Thử cả ba lựa chọn kết, kiểm tra hoàn thành Trang, Hub và khả năng tiếp tục từ mốc lưu giữa Trang.
