/**
 * Chữ của bảng thông báo, ô đồng ý, bảng nhận tin và dòng trên màn giá (Phụ lục A–D, chủ dự án duyệt 05/12/2026).
 * ĐỔI CHỮ THÌ PHẢI ĐỔI `CONSENT_VERSION` — bằng chứng đồng ý lưu kèm phiên bản này.
 * Chỗ còn [..] là chờ chủ dự án điền; bản build production báo lỗi nếu còn (xem vite.config.ts).
 * Server cũng đọc file này → không import gì.
 */
export const CONSENT_VERSION = '2026-12-05.1';

export const CONSENT_FILL = {
  group: '[TÊN NHÓM]',
  lecturer: '[TÊN GIẢNG VIÊN]',
  email: '[EMAIL LIÊN HỆ]',
  delete_by: '[31/03/2027]',
} as const;

/** Cam kết "Thực hiện theo Luật 91/2025/QH15": chỉ bật sau khi chủ dự án hỏi giảng viên (kế hoạch đã duyệt, câu hỏi 4). */
export const SHOW_LAW_COMMITMENT: boolean = false;

export interface NoticeSection {
  title: string;
  paragraphs?: readonly string[];
  bullets?: readonly string[];
  numbered?: readonly string[];
  after?: readonly string[];
}

export const NOTICE: { title: string; intro: string; sections: readonly NoticeSection[] } = {
  title: 'VÙNG KÝ ỨC: dự án môn học',
  intro: `Đây là sản phẩm thử nghiệm của nhóm sinh viên ${CONSENT_FILL.group}, thực hiện cho môn Khởi nghiệp Đổi mới sáng tạo, Đại học Kinh tế TP. Hồ Chí Minh (UEH). Giảng viên hướng dẫn: ${CONSENT_FILL.lecturer}. Đây không phải sản phẩm thương mại và không phải kênh chính thức của UEH. Thời gian thử nghiệm: 06/12–15/12/2026.`,
  sections: [
    {
      title: 'Nhóm thu thập gì',
      bullets: [
        'Tài khoản: tên đăng nhập và mật khẩu (mật khẩu được mã hóa một chiều, nhóm không đọc được).',
        'Lựa chọn đồng ý của bạn và thời điểm chọn.',
        'Nếu bạn đồng ý chia sẻ dữ liệu nghiên cứu: các bước bạn đã chơi, thời gian chơi, nút và món bạn bấm trong tạp hóa và tiệm, bảng giá bạn xem và xem bao lâu, câu trả lời khảo sát, gắn với tài khoản của bạn.',
        'Nếu bạn tự gửi ở cuối game: Email hoặc số Zalo.',
      ],
      after: [
        'Nhà cung cấp máy chủ xử lý địa chỉ IP để vận hành và chống phá hoại; nhóm không lưu IP.',
        'Nhóm không yêu cầu họ tên thật, giấy tờ tùy thân, thông tin ngân hàng, vị trí, danh bạ hay ảnh trên máy của bạn.',
      ],
    },
    {
      title: 'Dùng để làm gì',
      paragraphs: ['Để quản lý tài khoản, đánh giá mức độ yêu thích và các tính năng, mức giá được quan tâm, hoàn thành báo cáo môn học và cải thiện game. Email/Zalo chỉ dùng để báo tin về bản chính thức của game.'],
    },
    {
      title: 'Lưu ở đâu, bao lâu, ai xem được',
      paragraphs: [`Dữ liệu lưu trên dịch vụ Google Firebase và Vercel; máy chủ có thể đặt ngoài Việt Nam. Chỉ thành viên được phân công của nhóm được truy cập. Báo cáo nộp giảng viên chỉ dùng số liệu tổng hợp, không nêu người cụ thể. Dữ liệu cá nhân được xóa chậm nhất ngày ${CONSENT_FILL.delete_by}.`],
    },
    {
      title: 'Cam kết của nhóm',
      numbered: [
        'Không bán, cho thuê hay trao đổi dữ liệu cá nhân của bạn.',
        'Không dùng dữ liệu cho quảng cáo hoặc mục đích khác ngoài mục đích nêu trên.',
        'Không công khai thông tin có thể nhận ra bạn.',
        'Chỉ thu thập những gì cần thiết, giới hạn người truy cập và mã hóa mật khẩu.',
        'Nếu xảy ra sự cố làm lộ dữ liệu, nhóm sẽ báo cho người bị ảnh hưởng và xử lý theo quy định.',
        ...(SHOW_LAW_COMMITMENT ? ['Thực hiện theo Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 và các quy định liên quan.'] : []),
      ],
    },
    {
      title: 'Quyền của bạn',
      paragraphs: [`Bạn được biết, đồng ý hoặc không đồng ý, xem, sửa, xóa, hạn chế hoặc phản đối việc xử lý dữ liệu, và rút lại đồng ý bất cứ lúc nào. Gửi yêu cầu tới ${CONSENT_FILL.email}, ghi tên đăng nhập, không gửi mật khẩu. Nhóm phản hồi trong 72 giờ.`],
    },
    {
      title: 'Không đồng ý thì sao?',
      paragraphs: ['Bạn vẫn chơi được toàn bộ game. Nhóm chỉ đếm ẩn danh các bước chơi, không gắn với bạn. Nhóm chỉ giữ tên đăng nhập, mật khẩu đã mã hóa nếu bạn tạo tài khoản, và Email/Zalo nếu bạn tự gửi.'],
    },
  ],
};

/** Ba ô chọn trước khi tạo tài khoản. KHÔNG được tích sẵn. */
export const CONSENT_BOXES = {
  age16: 'Mình từ đủ 16 tuổi. (Chưa đủ 16 tuổi: chọn "Chơi thử không cần tài khoản".)',
  account: 'Mình đã đọc thông báo và đồng ý để nhóm lưu tên đăng nhập, mật khẩu đã mã hóa để quản lý tài khoản.',
  research: '(Tùy chọn) Mình đồng ý chia sẻ dữ liệu chơi gắn với tài khoản để nhóm nghiên cứu.',
} as const;
export const CONSENT_BUTTONS = { signup: 'Tạo tài khoản và chơi', guest: 'Chơi thử không cần tài khoản' } as const;

export const SIGNUP_HINTS = {
  username: 'Đặt một biệt danh, đừng dùng họ tên thật hay số điện thoại.',
  password: 'Đừng dùng lại mật khẩu của nơi khác.',
  no_recovery: 'Quên mật khẩu thì không lấy lại được, vì nhóm không hỏi email. Hãy ghi lại ở chỗ của bạn.',
} as const;

export const CONTACT_TEXT = {
  title: 'Bạn muốn biết khi game ra bản chính thức?',
  body: 'Để lại Email hoặc số Zalo. Việc này hoàn toàn tự nguyện.',
  agree: `Mình đồng ý để nhóm lưu thông tin liên hệ này và chỉ dùng để báo tin về game; dữ liệu được xóa chậm nhất ngày ${CONSENT_FILL.delete_by}, hoặc sớm hơn khi mình yêu cầu.`,
  submit: 'Báo mình khi game ra mắt',
  skip: 'Bỏ qua',
} as const;

export const PRICE_DISCLAIMER = 'Bản thử nghiệm của dự án môn học. Không thu tiền, không cần thẻ hay tài khoản ngân hàng. Lựa chọn của bạn chỉ giúp nhóm biết gói nào được quan tâm.';

/** Còn chỗ [..] chưa điền? Build production dùng hàm này để chặn. */
export const unfilledConsent = (): string[] => Object.entries(CONSENT_FILL).filter(([, v]) => /[[\]]/.test(v)).map(([k]) => k);
