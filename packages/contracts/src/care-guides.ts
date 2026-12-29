import { z } from 'zod';

/**
 * Hướng dẫn chăm sóc soạn sẵn (FR-23). Trợ lý chỉ chọn và hiện đúng nội dung ở đây, không tự viết.
 * Mỗi ý phải có trong trang nguồn; số cấp cứu nước ngoài đổi thành 115. Nội dung do nhóm phát triển
 * tóm lại từ nguồn công khai, chưa được người có chuyên môn y tế duyệt.
 */
export const careGuideSourceSchema = z.object({
  publisher: z.string().min(1).max(80),
  title: z.string().min(1).max(160),
  url: z.url().max(500),
  /** Ngày trang nguồn ghi là xem lại lần cuối; null khi trang không ghi. */
  reviewed: z.iso.date().nullable(),
});
export type CareGuideSource = z.infer<typeof careGuideSourceSchema>;

export const careGuideIdSchema = z.enum([
  'sau-nga',
  'dot-quy',
  'dau-nguc',
  'quen-thuoc',
  'phong-nga',
  'nhieu-thuoc',
  'cat-thuoc',
  'do-huyet-ap',
  'nhip-tim',
  'chong-mat',
  'mat-nuoc',
  'nang-nong',
  'giac-ngu',
  'van-dong',
]);
export type CareGuideId = z.infer<typeof careGuideIdSchema>;

export const careGuideSchema = z.object({
  id: careGuideIdSchema,
  title: z.string().min(1).max(80),
  /** Khi nào phải gọi 115 ngay; hiện trên cùng kèm nút gọi. */
  urgent: z.string().min(1).max(200).nullable(),
  steps: z.array(z.string().min(1).max(220)).min(2).max(8),
  avoid: z.array(z.string().min(1).max(220)).max(5),
  sources: z.array(careGuideSourceSchema).min(1).max(4),
});
export type CareGuide = z.infer<typeof careGuideSchema>;

export const CARE_GUIDES: readonly CareGuide[] = [
  {
    id: 'sau-nga',
    title: 'Người thân vừa bị ngã',
    urgent: 'Gọi 115 nếu có thể bị thương ở đầu, cổ, lưng, hông hoặc không đứng dậy được.',
    steps: [
      'Bình tĩnh, hỏi xem đau ở đâu trước khi cho đứng dậy.',
      'Tự đứng dậy được thì đỡ từ từ, đừng vội.',
      'Không đứng dậy được thì để nằm thoải mái, giữ ấm và chờ người tới giúp.',
      'Bị va đầu thì đi khám ngay, nhất là khi đang dùng thuốc chống đông máu.',
    ],
    avoid: ['Đừng tự nhấc người bị ngã lên.'],
    sources: [
      { publisher: 'NHS', title: 'Falls', url: 'https://www.nhs.uk/conditions/falls/', reviewed: '2025-03-06' },
      { publisher: 'CDC', title: 'Facts About Older Adult Falls', url: 'https://www.cdc.gov/falls/data-research/facts-stats/index.html', reviewed: '2026-09-08' },
    ],
  },
  {
    id: 'dot-quy',
    title: 'Nghi đột quỵ',
    urgent: 'Chỉ cần một dấu hiệu là gọi 115 ngay, nói rõ “có người nghi bị đột quỵ”.',
    steps: [
      'Dấu hiệu đột ngột: méo mặt, tê hoặc yếu một bên người, nói khó, nhìn mờ, mất thăng bằng, đau đầu dữ dội.',
      'Ghi lại giờ bắt đầu có dấu hiệu để báo bác sĩ.',
      'Còn tỉnh: cho nằm nơi thoáng, kê cao đầu khoảng 30 độ. Nôn hoặc hôn mê: cho nằm nghiêng.',
      'Nới lỏng quần áo, tháo răng giả nếu có.',
    ],
    avoid: [
      'Không cho ăn, uống gì, kể cả nước và thuốc huyết áp.',
      'Không chích máu đầu ngón tay.',
      'Không chờ tự hết, không chở bằng xe máy.',
    ],
    sources: [
      { publisher: 'Bệnh viện Bạch Mai', title: 'Sơ cứu đột quỵ tại nhà', url: 'https://bachmai.gov.vn/bai-viet/so-cuu-dot-quy-tai-nha-nhung-thao-tac-%E2%80%9Csong-con%E2%80%9D-ban-can-biet?id=66dbd998-49e4-4350-b1c7-042985aa42e0', reviewed: '2026-01-08' },
      { publisher: 'CDC', title: 'Signs and Symptoms of Stroke', url: 'https://www.cdc.gov/stroke/signs-symptoms/index.html', reviewed: '2026-12-15' },
    ],
  },
  {
    id: 'dau-nguc',
    title: 'Đau ngực, khó thở',
    urgent: 'Có thể là cơn đau tim. Gọi 115 ngay, càng sớm càng dễ cứu.',
    steps: [
      'Dấu hiệu hay gặp: đau hoặc tức ngực, khó thở, choáng hoặc muốn ngất.',
      'Có thể đau lan ra hàm, cổ, lưng, vai hoặc tay.',
      'Người đã học sơ cứu có thể ép tim hoặc dùng máy sốc tim trong lúc chờ.',
    ],
    avoid: [],
    sources: [
      { publisher: 'CDC', title: 'About Heart Attack Symptoms, Risk, and Recovery', url: 'https://www.cdc.gov/heart-disease/about/heart-attack.html', reviewed: '2024-10-24' },
    ],
  },
  {
    id: 'quen-thuoc',
    title: 'Quên uống thuốc',
    urgent: null,
    steps: [
      'Đọc phần “quên thuốc” trong tờ hướng dẫn ở hộp thuốc.',
      'Không chắc thì gọi hỏi dược sĩ hoặc bác sĩ trước khi uống.',
      'Lần khám tới, hỏi sẵn bác sĩ: lỡ quên một lần thì làm gì.',
      'Uống thuốc cùng một việc quen mỗi ngày và đặt lịch nhắc.',
    ],
    avoid: ['Đừng uống gấp đôi để bù lần đã quên.'],
    sources: [
      { publisher: 'MedlinePlus', title: 'Taking medicine at home - create a routine', url: 'https://medlineplus.gov/ency/patientinstructions/000613.htm', reviewed: '2026-07-15' },
      { publisher: 'NHS', title: 'Antibiotics', url: 'https://www.nhs.uk/medicines/antibiotics/', reviewed: '2022-11-11' },
    ],
  },
  {
    id: 'phong-nga',
    title: 'Phòng ngã trong nhà',
    urgent: null,
    steps: [
      'Dọn dây điện, thảm rời và đồ để dưới sàn.',
      'Lắp tay vịn ở nhà tắm, cạnh bồn cầu và hai bên cầu thang; trải thảm chống trượt chỗ tắm.',
      'Để đèn sáng, nhất là lối từ giường tới nhà vệ sinh.',
      'Đi giày dép vừa chân, gót thấp, đế cao su.',
      'Dùng giường thấp, ngồi mép giường chân chạm sàn.',
      'Tập cho chân khỏe, giữ thăng bằng tốt; khám mắt mỗi năm.',
      'Nhờ bác sĩ hoặc dược sĩ xem thuốc nào gây chóng mặt, buồn ngủ.',
    ],
    avoid: [],
    sources: [
      { publisher: 'MedlinePlus', title: 'Preventing falls', url: 'https://medlineplus.gov/ency/patientinstructions/000052.htm', reviewed: '2026-04-09' },
      { publisher: 'CDC', title: 'Preventing Falls and Hip Fractures', url: 'https://www.cdc.gov/falls/prevention/index.html', reviewed: '2026-01-27' },
      { publisher: 'Bệnh viện Nguyễn Tri Phương', title: 'Phòng té ngã cho người cao tuổi', url: 'https://bvnguyentriphuong.com.vn/lao-khoa/phong-te-nga-cho-nguoi-cao-tuoi', reviewed: null },
    ],
  },
  {
    id: 'nhieu-thuoc',
    title: 'Uống nhiều loại thuốc',
    urgent: null,
    steps: [
      'Ghi danh sách mọi thuốc đang uống, mang theo khi đi khám.',
      'Dùng hộp chia thuốc theo buổi.',
      'Kẻ bảng tên thuốc và giờ uống, uống xong đánh dấu; hoặc đặt lịch nhắc.',
      'Thấy tác dụng lạ thì báo bác sĩ.',
    ],
    avoid: ['Đừng tự ngưng thuốc khi bác sĩ chưa bảo.'],
    sources: [
      { publisher: 'MedlinePlus', title: 'Taking multiple medicines safely', url: 'https://medlineplus.gov/ency/patientinstructions/000883.htm', reviewed: '2026-07-22' },
      { publisher: 'MedlinePlus', title: 'Taking medicine at home - create a routine', url: 'https://medlineplus.gov/ency/patientinstructions/000613.htm', reviewed: '2026-07-15' },
    ],
  },
  {
    id: 'cat-thuoc',
    title: 'Cất giữ thuốc',
    urgent: null,
    steps: [
      'Để nơi khô, mát, giữ nguyên trong hộp hoặc lọ cũ.',
      'Để xa tầm tay và tầm mắt trẻ em.',
      'Bỏ thuốc hết hạn, đổi màu, đổi mùi, dính, nứt hoặc vỡ.',
      'Thuốc thừa thì mang ra nhà thuốc hỏi cách bỏ.',
    ],
    avoid: ['Đừng để trong nhà tắm hay trong xe: nóng ẩm làm hỏng thuốc.'],
    sources: [
      { publisher: 'MedlinePlus', title: 'Storing your medicines', url: 'https://medlineplus.gov/ency/patientinstructions/000534.htm', reviewed: '2026-01-14' },
    ],
  },
  {
    id: 'do-huyet-ap',
    title: 'Đo huyết áp tại nhà',
    urgent: null,
    steps: [
      'Trước khi đo 30 phút không ăn, không uống; đi vệ sinh trước.',
      'Ngồi ghế tựa lưng, nghỉ ít nhất 5 phút.',
      'Hai chân đặt phẳng trên sàn, không bắt chéo.',
      'Tay đặt trên bàn ngang ngực, quấn vòng đo vừa khít lên bắp tay trần.',
      'Đo ít nhất hai lần, cách nhau 1–2 phút, vào cùng giờ mỗi ngày.',
    ],
    avoid: ['Đừng nói chuyện trong lúc đo.'],
    sources: [
      { publisher: 'CDC', title: 'Measuring Your Blood Pressure', url: 'https://www.cdc.gov/high-blood-pressure/measure/index.html', reviewed: '2026-10-13' },
    ],
  },
  {
    id: 'nhip-tim',
    title: 'Nhịp tim lúc nghỉ',
    urgent: 'Gọi 115 nếu nhịp tim đột nhiên rất cao hoặc rất thấp, kèm đau ngực hay khó thở.',
    steps: [
      'Người lớn lúc nghỉ thường từ 60 đến 100 nhịp/phút. Đây là mức chung, không phải kết luận cho người thân của bạn.',
      'Đo khi ngồi hoặc nằm, đang bình tĩnh và thấy khỏe.',
      'Đặt nhẹ hai ngón tay lên cổ tay, đếm đủ 60 giây.',
      'Trời nóng, vừa đứng dậy, vận động, lo lắng, đau và một số thuốc làm nhịp tim thay đổi.',
      'Thấy nhanh hoặc chậm hơn thường ngày thì báo bác sĩ.',
    ],
    avoid: [],
    sources: [
      { publisher: 'Hội Tim mạch Hoa Kỳ', title: 'All About Heart Rate', url: 'https://www.heart.org/en/health-topics/high-blood-pressure/the-facts-about-high-blood-pressure/all-about-heart-rate-pulse', reviewed: '2024-05-13' },
    ],
  },
  {
    id: 'chong-mat',
    title: 'Chóng mặt khi đứng dậy',
    urgent: null,
    steps: [
      'Đứng dậy chậm. Ra khỏi giường thì ngồi một lúc rồi mới đứng.',
      'Uống thêm nước, chia nhỏ bữa ăn.',
      'Hay chóng mặt hoặc bị ngất thì đi khám.',
    ],
    avoid: ['Đừng đứng hoặc ngồi quá lâu.', 'Đừng cúi xuống hay đổi tư thế đột ngột.', 'Đừng uống nhiều rượu bia.'],
    sources: [
      { publisher: 'NHS', title: 'Low blood pressure (hypotension)', url: 'https://www.nhs.uk/conditions/low-blood-pressure-hypotension/', reviewed: '2023-07-11' },
    ],
  },
  {
    id: 'mat-nuoc',
    title: 'Uống đủ nước',
    urgent: 'Gọi 115 nếu lơ mơ, lú lẫn, khó thở, da lạnh hoặc tái.',
    steps: [
      'Mời uống nước trong bữa ăn và uống cùng cho vui; người già có thể không nhận ra mình uống ít.',
      'Luôn để nước trong tầm tay, thêm món nhiều nước.',
      'Dấu hiệu thiếu nước: khát, nước tiểu vàng sẫm, khô miệng, mắt trũng.',
      'Mệt lả, đứng dậy chóng mặt mãi không hết, tiểu ít hẳn thì đi khám ngay.',
    ],
    avoid: [],
    sources: [
      { publisher: 'NHS', title: 'Dehydration', url: 'https://www.nhs.uk/conditions/dehydration/', reviewed: '2026-05-01' },
    ],
  },
  {
    id: 'nang-nong',
    title: 'Mệt vì nắng nóng',
    urgent: 'Gọi 115 nếu nghỉ mát 30 phút vẫn mệt, sốt rất cao, da nóng mà không ra mồ hôi, co giật hoặc ngất.',
    steps: [
      'Dấu hiệu: mệt, chóng mặt, đau đầu, chuột rút, vã mồ hôi, da tái và ẩm.',
      'Đưa vào chỗ mát, cởi bớt áo.',
      'Cho uống nhiều nước hoặc nước bù điện giải.',
      'Lau hoặc xịt nước mát lên da rồi quạt.',
      'Ở bên cạnh tới khi khỏe lại.',
    ],
    avoid: [],
    sources: [
      { publisher: 'NHS', title: 'Heat exhaustion and heatstroke', url: 'https://www.nhs.uk/conditions/heat-exhaustion-heatstroke/', reviewed: '2026-05-28' },
    ],
  },
  {
    id: 'giac-ngu',
    title: 'Ngủ ngon hơn',
    urgent: null,
    steps: [
      'Người từ 65 tuổi cần khoảng 7–8 giờ ngủ mỗi ngày.',
      'Đi ngủ và thức dậy đúng một giờ mỗi ngày.',
      'Phòng ngủ yên, tối, mát; cất điện thoại, tắt tivi trước khi ngủ ít nhất 30 phút.',
      'Vận động đều vào ban ngày.',
      'Khó ngủ thường xuyên thì hỏi bác sĩ.',
    ],
    avoid: ['Đừng ăn no, uống rượu bia sát giờ ngủ; đừng uống trà, cà phê từ giữa chiều.'],
    sources: [
      { publisher: 'CDC', title: 'About Sleep', url: 'https://www.cdc.gov/sleep/about/index.html', reviewed: '2024-05-15' },
    ],
  },
  {
    id: 'van-dong',
    title: 'Vận động cho người từ 65 tuổi',
    urgent: null,
    steps: [
      'Mỗi tuần ít nhất 150 phút vận động vừa sức, ví dụ đi bộ nhanh.',
      'Ít nhất 2 ngày mỗi tuần tập cho cơ khỏe.',
      'Tập giữ thăng bằng: đi nối gót, đứng lên từ ghế.',
      'Có bệnh mạn tính thì tập theo sức mình; ít vẫn hơn không.',
    ],
    avoid: [],
    sources: [
      { publisher: 'CDC', title: 'Older Adult Activity: An Overview', url: 'https://www.cdc.gov/physical-activity-basics/guidelines/older-adults.html', reviewed: '2025-12-04' },
    ],
  },
];

export function careGuide(id: CareGuideId): CareGuide {
  return CARE_GUIDES.find((guide) => guide.id === id)!;
}
