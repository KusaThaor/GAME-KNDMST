/**
 * Chữ của bảng thông báo, ô đồng ý, bảng nhận tin và dòng trên màn giá (Phụ lục A–D, chủ dự án duyệt 05/12/2026; bản 06/12 thêm màn giới thiệu + Nghị định 13/2023/NĐ-CP; bản 07/12: thông báo do chủ dự án viết lại + đồng bộ tiến độ tài khoản + trang điều khoản).
 * ĐỔI CHỮ THÌ PHẢI ĐỔI `CONSENT_VERSION` — bằng chứng đồng ý lưu kèm phiên bản này.
 * Chủ dự án đã điền tên nhóm, email, ngày xóa (06/12/2026). Chỗ còn [..] thì bản build production báo lỗi (xem vite.config.ts).
 * Server cũng đọc file này → không import gì.
 */
export const CONSENT_VERSION = '2026-12-07.2';

export const CONSENT_FILL = {
  group: 'Memoria',
  email: 'kusathaor1206@gmail.com',
  delete_by: '31/03/2027',
} as const;

/** Cam kết "Thực hiện theo Luật 91/2025/QH15": chỉ bật khi chủ dự án xác nhận được áp dụng (kế hoạch đã duyệt, câu hỏi 4). */
export const SHOW_LAW_COMMITMENT: boolean = false;

export interface NoticeSection {
  title: string;
  paragraphs?: readonly string[];
  bullets?: readonly string[];
  numbered?: readonly string[];
  after?: readonly string[];
}

export const NOTICE: { title: string; intro: readonly string[]; sections: readonly NoticeSection[] } = {
  title: 'MEMORIA - VÙNG KÝ ỨC',
  intro: [
    'Đây là sản phẩm game thử nghiệm nằm trong phạm vi dự án môn học của nhóm sinh viên Đại học Kinh tế TP. Hồ Chí Minh (UEH).',
    'Thông báo này được lập theo Nghị định 13/2023/NĐ-CP về bảo vệ dữ liệu cá nhân, nhằm đảm bảo quyền và sự đồng thuận của người chơi. Đây không phải sản phẩm thương mại và không phải kênh chính thức của UEH. Thời gian thử nghiệm của game: 06/12-15/12/2026.',
  ],
  sections: [
    {
      title: 'Nhóm sẽ thu thập dữ liệu gì trong game?',
      bullets: [
        'Tài khoản: tên đăng nhập và mật khẩu (mật khẩu được mã hóa một chiều, nhóm không đọc được).',
        'Nếu bạn tạo tài khoản: tiến độ chơi (các Ngày đã chơi, lựa chọn trong game, tên nhân vật bạn đặt, chữ bạn tự gõ trong game) để bạn chơi tiếp trên thiết bị khác. Ảnh chụp trong game chỉ lưu trên máy của bạn.',
        'Lựa chọn đồng ý của bạn và thời điểm bạn đồng ý.',
      ],
      after: [
        'Nếu bạn đồng ý chia sẻ dữ liệu nghiên cứu, chúng mình sẽ thu thập được: các bước bạn đã chơi, thời gian chơi, các nút bấm (button) và đồ vật bạn bấm trong game, bảng giá bạn xem và xem bao lâu, câu trả lời khảo sát, gắn với tài khoản của bạn. Nếu bạn chơi không tài khoản và tick ô đồng ý theo dõi, dữ liệu này gắn với một mã ngẫu nhiên lưu trên trình duyệt của bạn (không có tên, không nối được sang thiết bị khác).',
        'Nếu bạn có mong muốn chơi bản hoàn chỉnh, bạn có thể để lại Email hoặc số Zalo ở cuối game, chúng mình sẽ rất vui nếu bạn có nhu cầu muốn chơi bản hoàn chỉnh.',
        'Nhà cung cấp máy chủ sẽ xử lý địa chỉ IP để vận hành và chống phá hoại; nhóm không lưu IP.',
        'Nhóm không yêu cầu họ tên thật, giấy tờ tùy thân, thông tin ngân hàng, vị trí, danh bạ hay ảnh trên máy của bạn.',
      ],
    },
    {
      title: 'Nhóm sẽ dùng những dữ liệu trên để làm gì?',
      paragraphs: ['Để quản lý tài khoản, đánh giá mức độ yêu thích và các tính năng, mức giá được quan tâm từ người chơi để hoàn thành báo cáo môn học và cải thiện game. Email/Zalo chỉ dùng để báo tin về bản chính thức của game (nếu có), nhóm cam kết không gửi tin nhắn/spam làm phiền. Tiến độ chơi chỉ dùng để đồng bộ giữa các thiết bị của bạn, không dùng để phân tích.'],
    },
    {
      title: 'Nhóm sẽ lưu dữ liệu ở đâu, bao lâu, ai sẽ xem được?',
      paragraphs: [`Dữ liệu được lưu trên dịch vụ Google Firebase và Vercel; máy chủ có thể đặt ngoài Việt Nam. Chỉ thành viên được phân công của nhóm được truy cập. Báo cáo môn học chỉ dùng số liệu tổng hợp, không nêu người cụ thể. Dữ liệu cá nhân (gồm cả tiến độ chơi) được xóa chậm nhất ngày ${CONSENT_FILL.delete_by}.`],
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
      paragraphs: [`Bạn được biết, đồng ý hoặc không đồng ý, xem, sửa, xóa, hạn chế hoặc phản đối việc xử lý dữ liệu, và rút lại sự đồng ý bất cứ lúc nào. Gửi yêu cầu tới ${CONSENT_FILL.email} nếu bạn có vấn đề, thắc mắc hay khiếu nại khi chơi game. Nhóm sẽ phản hồi chậm nhất trong 72 giờ.`],
    },
    {
      title: 'Nếu bạn không đồng ý thì sao?',
      paragraphs: ['Bạn vẫn chơi được toàn bộ game. Nhóm chỉ đếm ẩn danh các bước chơi, không gắn dữ liệu với bạn. Nhóm chỉ giữ tên đăng nhập, mật khẩu đã mã hóa và tiến độ chơi nếu bạn tạo tài khoản, và Email/Zalo nếu bạn tự gửi.'],
    },
  ],
};

/** Trang /dieu-khoan (footer landing). Chủ dự án duyệt cùng kế hoạch 07/12/2026. */
export const TERMS: { title: string; paragraphs: readonly string[] } = {
  title: 'Điều khoản chơi thử',
  paragraphs: [
    'Vùng Ký Ức là bản thử nghiệm miễn phí cho dự án môn học, chơi từ 06/12 đến 15/12/2026.',
    'Mọi giá, gói và nút thanh toán trong game chỉ để khảo sát mức giá: không có giao dịch thật, không thu tiền.',
    'Tiến độ và dữ liệu có thể bị đặt lại khi nhóm sửa lỗi.',
    'Không dùng tên đăng nhập là họ tên thật, số điện thoại hay lời lẽ xúc phạm; nhóm có thể xóa tài khoản vi phạm.',
    `Nội dung, hình ảnh, nhân vật thuộc nhóm ${CONSENT_FILL.group}.`,
    `Mọi thắc mắc gửi tới ${CONSENT_FILL.email}.`,
  ],
};

/** Ba ô chọn trước khi tạo tài khoản. KHÔNG được tích sẵn. */
export const CONSENT_BOXES = {
  age16: 'Mình từ đủ 16 tuổi. (Chưa đủ 16 tuổi: chọn "Chơi trên thiết bị này".)',
  account: 'Mình đã đọc thông báo và đồng ý để nhóm lưu tên đăng nhập, mật khẩu đã mã hóa và tiến độ chơi để quản lý tài khoản và cho mình chơi tiếp trên thiết bị khác.',
  research: '(Tùy chọn) Mình đồng ý chia sẻ dữ liệu chơi gắn với tài khoản để nhóm nghiên cứu.',
} as const;
export const CONSENT_BUTTONS = { signup: 'Tạo tài khoản và chơi', guest: 'Chơi trên thiết bị này' } as const;

/** Màn giới thiệu + đồng ý hiện sau nút "Chơi ngay" (trước khi vào game). Hai ô KHÔNG được tích sẵn. */
export const INTRO_CONSENT = {
  title: 'Trước khi chơi',
  about: `Vùng Ký Ức là dự án môn học của nhóm sinh viên ${CONSENT_FILL.group}, Đại học Kinh tế TP. Hồ Chí Minh (UEH). Đây là bản thử nghiệm, không phải sản phẩm thương mại và không phải kênh chính thức của UEH.`,
  law: 'Khi bạn chơi, nhóm xử lý một số dữ liệu của bạn theo Nghị định 13/2023/NĐ-CP về bảo vệ dữ liệu cá nhân. Mời bạn đọc thông báo bên dưới.',
  read: 'Mình đã đọc phần giới thiệu dự án và thông báo xử lý dữ liệu.',
  agree: 'Mình đồng ý để nhóm xử lý dữ liệu chơi theo thông báo trên, theo Nghị định 13/2023/NĐ-CP.',
  missing: 'Bạn cần tích cả hai ô trên để tiếp tục.',
  research: '(Tùy chọn) Mình đồng ý để nhóm theo dõi các bước mình chơi, gắn với một mã ngẫu nhiên (không có tên) để nghiên cứu. Không tick thì nhóm chỉ đếm ẩn danh.',
  next: 'Tiếp tục',
} as const;

/** Màn chọn cách lưu tiến độ, hiện trong game cho người chưa có tài khoản / chưa chọn cách chơi. */
export const ACCOUNT_GATE = {
  title: 'Bạn muốn lưu tiến độ thế nào?',
  skip: 'Chơi trên thiết bị này',
  skip_note: 'Tiến độ sẽ lưu trên máy này.',
  signup: 'Tạo tài khoản',
  signup_note: 'Giữ tiến độ khi đổi thiết bị.',
  login: 'Đăng nhập',
} as const;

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
