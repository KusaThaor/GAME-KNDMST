const closing = 'Thân mến,';
const signature = 'Memoria.Stu';

export const THANKS_LETTERS = {
  page1: {
    greeting: 'Gửi cậu,',
    paragraphs: [
      'Cảm ơn cậu đã dừng lại một chút để chia sẻ cảm nhận sau Trang 1 của Vùng Ký Ức. Từng dấu tick của cậu đều giúp tụi mình chăm chút thế giới này trọn vẹn hơn.',
    ],
    guidance: 'Tụi mình đã mở khóa và áp dụng chủ đề phòng “Đêm Đom Đóm Ấm Áp” làm quà cảm ơn cho cậu. Nếu muốn đổi lại, cậu vào Trang trí phòng → Chủ đề phòng → Phòng Trọ 2026 nhé!',
    closing,
    signature,
    close: 'Lật sang Trang 2',
  },
  demo_end: {
    greeting: 'Gửi cậu,',
    paragraphs: [
      'Chúng mình là Memoria.Stu, một nhóm sinh viên đến từ Đại học Kinh tế TP.HCM. Cảm ơn bạn đã dành thời gian chơi Vùng Ký Ức và kể cho tụi mình nghe cảm nhận của bạn.',
      'Tụi mình làm trò chơi này từ những chuyện hồi đi học mà lúc đó thấy bình thường lắm. Giờ ra chơi chạy xuống căn tin mua bịch bánh tráng, lên tới lớp đã có mấy đứa chìa tay xin. Tan học gặp mưa, hai đứa nép dưới mái hiên trước cổng trường, đứng chờ mưa tạnh mà vẫn còn chuyện để nói. Vậy mà mấy năm sau, chỉ cần nghe tiếng trống trường đâu đó là tụi mình lại nhớ.',
      'Hy vọng chơi Vùng Ký Ức xong, bạn cũng chợt nhớ tới một đứa bạn cũ hay một buổi tan trường mà giờ nghĩ lại vẫn thấy vui. Biết đâu sau này, bạn cũng sẽ nhớ về những ngày này vì một chuyện nhỏ nào đó. Còn chuyện gì đang làm bạn nản thì cứ từ từ nha. Mệt thì nghỉ một chút. Mai mình thử lại cũng được.',
    ],
    guidance: 'Đừng quên chủ đề phòng “Đêm Đom Đóm Ấm Áp” vẫn luôn sẵn sàng trong mục Trang trí phòng → Chủ đề phòng (cậu có thể chuyển đổi qua lại với Phòng Trọ 2026 bất cứ lúc nào nhé).',
    closing,
    signature,
    close: 'Khép lại cuốn lưu bút',
  },
} as const;
