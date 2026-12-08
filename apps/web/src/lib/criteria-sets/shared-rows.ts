import type { OptionRow, StaticCriteriaRow } from './types';

export const DISQUALIFICATION_FOOD =
  'Hồ sơ bị loại khi: Giả mạo hồ sơ hoặc không tuân thủ đầy đủ các quy định về giấy chứng nhận cơ sở đủ điều kiện an toàn thực phẩm theo quy định; hoặc không đáp ứng về Hồ sơ đăng ký theo quy định';

export const TRADEMARK_ITALIC_SPAN =
  '(trường hợp sản phẩm đã được nhà nước bảo hộ chỉ dẫn địa lý, nhãn hiệu tập thể, nhãn hiệu chứng nhận thì phải có văn bản ghi nhận quyền sử dụng)';

export const PRODUCTION_CAPACITY_HINT =
  '(Khả năng sản xuất đáp ứng nhu cầu về số lượng/quy mô của thị trường, so sánh với quy mô trung bình ở cùng đối tượng sản xuất tại địa phương về sản lượng hoặc giá trị sản xuất)';

export const DISTRIBUTION_HINT = '(Gồm: Tổ chức kinh doanh, phân phối sản phẩm)';

export const STORY_APPLIES_NOTE = 'Chỉ áp dụng khi có câu chuyện sản phẩm';

export const STORY_IDENTITY_HINT =
  'Yêu cầu: Nội dung câu chuyện sản phẩm OCOP phải thể hiện rõ nguồn gốc, tài nguyên bản địa, văn hóa, bản sắc địa phương, giá trị đặc trưng của sản phẩm, có tính truyền cảm và thuyết phục.';

export const UNIQUENESS_HINT =
  '(Chất lượng: Có nét riêng, khác biệt, có dấu hiệu nhận biết rõ ràng so với sản phẩm khác, tiềm năng thành thương hiệu của địa phương)';

export const STD_TEST_NOTE =
  'Ghi chú: Bản Tiêu chuẩn sản phẩm phải có phiếu kiểm nghiệm các chỉ tiêu an toàn thực phẩm';

export const GLOBAL_MARKET_NOTE =
  'Ghi chú: Đánh giá dựa trên các hợp đồng xuất khẩu đã thực hiện, hoặc các chứng nhận chất lượng đã được cấp, hoặc các thông tin về đánh giá thị trường, kết quả xúc tiến thương mại ở các thị trường tiềm năng.';

export const NOTE_IMPORTED_RAW =
  'Ghi chú: Bị loại nếu sử dụng toàn bộ nguyên liệu nhập khẩu hoặc không rõ nguồn gốc';

export const NOTE_2_1_DUPLICATE =
  'Ghi chú: Bị loại nếu phát hiện giống hệt sản phẩm của nhà sản xuất khác, chỉ thay đổi tên sản phẩm, nhà sản xuất';

export const HEADER_ROW: StaticCriteriaRow = {
  kind: 'table-header',
  label: 'Các tiêu chí',
  score: 'Thang điểm',
};

export const SECTION_A: StaticCriteriaRow = {
  kind: 'section',
  code: 'A',
  label: 'Phần A:\nSẢN PHẨM VÀ SỨC MẠNH CỦA CỘNG ĐỒNG (40 Điểm)',
  score: 40,
};

export const SECTION_B: StaticCriteriaRow = {
  kind: 'section',
  code: 'B',
  label: 'Phần B:\nKHẢ NĂNG TIẾP THỊ (25 Điểm)',
  score: 25,
};

export const SECTION_C: StaticCriteriaRow = {
  kind: 'section',
  code: 'C',
  label: 'Phần C:\nCHẤT LƯỢNG SẢN PHẨM (35 Điểm)',
  score: 35,
};

export const TOTAL_ROW: StaticCriteriaRow = { kind: 'total', label: 'TỔNG CỘNG', score: 100 };

export const crit = (
  code: string,
  label: string,
  score: number,
  hint?: string,
  hintSameLine?: boolean,
): StaticCriteriaRow => ({
  kind: 'criterion',
  code,
  label: `${code}. ${label}`,
  ...(hint ? { hint } : {}),
  ...(hintSameLine ? { hintSameLine } : {}),
  score,
});

export const sub = (
  code: string,
  label: string,
  score: number,
  extra?: { hint?: string; hintSameLine?: boolean; regularSuffix?: string },
): StaticCriteriaRow => ({
  kind: 'subcriterion',
  code,
  label: `${code}. ${label}`,
  ...(extra?.hint ? { hint: extra.hint } : {}),
  ...(extra?.hintSameLine ? { hintSameLine: extra.hintSameLine } : {}),
  ...(extra?.regularSuffix ? { regularSuffix: extra.regularSuffix } : {}),
  score,
});

export const opt = (
  subCode: string,
  label: string,
  points: number | null,
  extra?: Omit<OptionRow, 'kind' | 'subCode' | 'label' | 'points'>,
): OptionRow => ({
  kind: 'option',
  subCode,
  label,
  points,
  ...extra,
});

export const note = (label: string): StaticCriteriaRow => ({ kind: 'note', label });

export function chainRows(code: string, maxScore: 3 | 4 = 3): StaticCriteriaRow[] {
  return [
    sub(code, 'Liên kết chuỗi trong sản xuất', maxScore),
    opt(code, 'Không có liên kết hoặc có liên kết nhưng không rõ ràng', 0),
    opt(code, 'Có hợp đồng liên kết từ 50% đến dưới 75% sản lượng tiêu thụ', 1),
    opt(code, 'Có hợp đồng liên kết trên 75% sản lượng tiêu thụ', 2),
    opt(
      code,
      'Có hợp đồng liên kết trên 75% sản lượng tiêu thụ và tổ chức thực hiện hợp đồng ổn định từ 12 tháng trở lên tính đến thời điểm đăng ký đánh giá, phân hạng OCOP',
      maxScore,
    ),
  ];
}

export function envRows(code: string, maxScore: 3 | 4 = 3): StaticCriteriaRow[] {
  return [
    sub(code, 'Bảo vệ môi trường trong quá trình sản xuất', maxScore),
    opt(
      code,
      'Có Hồ sơ, thủ tục về môi trường theo quy định của pháp luật và các quy định khác về bảo vệ môi trường',
      1,
    ),
    opt(
      code,
      'Có Hồ sơ, thủ tục về môi trường theo quy định của pháp luật về bảo vệ môi trường và hồ sơ minh chứng về công trình thu gom và xử lý chất thải theo quy định',
      2,
    ),
    opt(
      code,
      'Có Hồ sơ, thủ tục về môi trường theo quy định của pháp luật về bảo vệ môi trường; hồ sơ minh chứng về công trình thu gom và xử lý chất thải theo quy định và hồ sơ minh chứng về sử dụng bao gói thân thiện với môi trường',
      maxScore,
    ),
  ];
}

export function techRows(
  code: string,
  options?: { matchWasteAlias?: boolean },
): StaticCriteriaRow[] {
  return [
    sub(code, 'Sử dụng công nghệ theo hướng bền vững trong sản xuất', 1),
    opt(code, 'Không sử dụng công nghệ theo hướng bền vững trong sản xuất', 0),
    opt(
      code,
      'Có áp dụng công nghệ theo hướng bền vững môi trường (công nghệ tiết kiệm nguyên liệu, nhiên liệu; hoạt động xử lý/tái chế chất thải; tận thu tái sử dụng, tái chế phụ phẩm nông nghiệp,...)',
      1,
      options?.matchWasteAlias
        ? {
            matchAliases: [
              'Có áp dụng công nghệ theo hướng bền vững môi trường (công nghệ tiết kiệm nguyên liệu, nhiên liệu; hoạt động xử lý/tái chế chất thải; tận thu tái sử dụng, tái chế phế phẩm nông nghiệp,...)',
            ],
          }
        : undefined,
    ),
  ];
}

export function capacityRows(code: string, inlineHint: boolean): StaticCriteriaRow[] {
  return inlineHint
    ? [
        sub(code, 'Năng lực sản xuất để đáp ứng yêu cầu phân phối', 3, {
          hint: PRODUCTION_CAPACITY_HINT,
        }),
        opt(code, 'Có năng lực, quy mô sản xuất mức độ nhỏ', 1),
        opt(code, 'Có năng lực, quy mô sản xuất trung bình', 2),
        opt(code, 'Có năng lực, quy mô sản xuất lớn', 3),
      ]
    : [
        sub(code, 'Năng lực sản xuất để đáp ứng yêu cầu phân phối', 3),
        note(PRODUCTION_CAPACITY_HINT),
        opt(code, 'Có năng lực, quy mô sản xuất mức độ nhỏ', 1),
        opt(code, 'Có năng lực, quy mô sản xuất trung bình', 2),
        opt(code, 'Có năng lực, quy mô sản xuất lớn', 3),
      ];
}

export function rawMaterial1_1(options: {
  pointsTuple?: [number, number, number];
  firstStar?: boolean;
  includeImportedNote?: boolean;
}): StaticCriteriaRow[] {
  const [p1, p2, p3] = options.pointsTuple ?? [1, 2, 3];
  return [
    sub('1.1', 'Nguồn nguyên liệu', p3),
    opt(
      '1.1',
      `Có sử dụng nguyên liệu có nguồn gốc trong tỉnh, nhưng có tỷ lệ dưới 50%${options.firstStar ? '***' : ''}`,
      p1,
    ),
    opt(
      '1.1',
      `Sử dụng nguyên liệu có nguồn gốc trong tỉnh từ 50% đến dưới 75%${options.firstStar ? '' : '***'}`,
      p2,
    ),
    opt('1.1', 'Sử dụng nguyên liệu có nguồn gốc trong tỉnh từ 75% đến 100%', p3),
    ...(options.includeImportedNote ? [note(NOTE_IMPORTED_RAW)] : []),
  ];
}

export function devPackagingAndLabelRows(options?: {
  labelingAliasOnOpt1?: boolean;
  customOpt1LabelFor2_3?: string;
}): StaticCriteriaRow[] {
  const opt1Label =
    options?.customOpt1LabelFor2_3 ?? 'Có nhãn, ghi nhãn hàng hóa đầy đủ, theo đúng quy định***';
  return [
    sub('2.2', 'Đóng gói, bao bì sản phẩm', 3),
    opt('2.2', 'Đóng gói theo hình thức thông thường, không có bao bì', 0),
    opt('2.2', 'Đóng gói theo hình thức thông thường, bao bì đơn giản', 1),
    opt('2.2', 'Đóng gói sáng tạo, bao bì đẹp***', 2),
    opt('2.2', 'Đóng gói sáng tạo, tiện lợi, bao bì đẹp, sang trọng', 3),
    sub('2.3', 'Phong cách, ghi nhãn hàng hóa', 3),
    opt(
      '2.3',
      opt1Label,
      1,
      options?.labelingAliasOnOpt1
        ? {
            matchAliases: ['Có nhãn, ghi nhãn hàng hóa đầy đủ, đúng quy định***'],
          }
        : undefined,
    ),
    opt(
      '2.3',
      'Ghi nhãn hàng hóa đầy đủ, đúng quy định và thể hiện được thông điệp câu chuyện sản phẩm (hình ảnh hoặc lời giới thiệu)',
      2,
    ),
    opt(
      '2.3',
      'Ghi nhãn hàng hóa đầy đủ, đúng quy định, đẹp và thể hiện được thông điệp câu chuyện sản phẩm (hình ảnh hoặc lời giới thiệu) và có mã truy xuất nguồn gốc điện tử',
      3,
    ),
    sub('2.4', 'Ghi nhãn hàng hóa có sử dụng song ngữ', 1, {
      regularSuffix: ' (Việt - Anh hoặc ngôn ngữ nước ngoài khác)',
    }),
    opt(
      '2.4',
      'Ghi nhãn hàng hóa có sử dụng song ngữ (Việt - Anh hoặc ngôn ngữ nước ngoài khác)',
      1,
    ),
  ];
}

export interface PartBOptions {
  /** Set 7 DB typo: 3.1 opt 2 has points=1 in JSON instead of PDF points=2 */
  set7_3_1_dbPointsBug?: boolean;
  /** Set 5 DB omits 'phải' twice in 3.2 opt 0 */
  set5_3_2_dbAlias?: boolean;
  /** Set 4 DB typo: 'đường dân' vs 'đường dẫn' */
  set4_4_1_dbAlias?: boolean;
  /** Set 16 DB OCR typo: 'đăng độc quyền' vs 'Bằng độc quyền' */
  set16_3_5_dbAlias?: boolean;
  /** True for Sets 4-25 (inline hint in 4.2); false for Sets 2-3 */
  inline4_2Hint?: boolean;
  /** Set 13 shifts 4.2 scores [0,1,3,4] and 4.3 max [4] */
  dist4_2Points?: [number, number, number, number];
  promo4_3Points?: [number, number, number, number, number];
  /** Override 4.1 for Sets 24-25 (ornamental-plants / ornamental-animals) */
  custom4_1?: readonly StaticCriteriaRow[];
}

export function communitySection3(opts: PartBOptions = {}): StaticCriteriaRow[] {
  return [
    crit('3', 'SỨC MẠNH CỘNG ĐỒNG', 12),
    sub('3.1', 'Loại hình tổ chức sản xuất - kinh doanh', 3),
    opt(
      '3.1',
      'Hộ sản xuất/hộ gia đình có đăng ký kinh doanh; hoặc trang trại; hoặc tổ hợp tác (có giấy đăng ký kinh doanh theo quy định)',
      1,
    ),
    opt(
      '3.1',
      'Công ty TNHH; hoặc doanh nghiệp tư nhân; hoặc công ty cổ phần có vốn góp của cộng đồng người địa phương <51%',
      2,
      opts.set7_3_1_dbPointsBug ? { dbPoints: 1 } : undefined,
    ),
    opt(
      '3.1',
      'HTX tổ chức, hoạt động theo đúng quy định của pháp luật; hoặc công ty cổ phần có vốn góp của cộng đồng người địa phương ≥ 51%',
      3,
    ),
    sub(
      '3.2',
      'Đại diện pháp luật của chủ thể là nữ; hoặc đồng bào dân tộc thiểu số; hoặc người khuyết tật',
      1,
    ),
    opt(
      '3.2',
      'Đại diện pháp luật của chủ thể không phải nữ, không phải là đồng bào dân tộc thiểu số, không phải là người khuyết tật',
      0,
      opts.set5_3_2_dbAlias
        ? {
            matchAliases: [
              'Đại diện pháp luật của chủ thể không phải nữ, không là đồng bào dân tộc thiểu số, không là người khuyết tật',
            ],
          }
        : undefined,
    ),
    opt(
      '3.2',
      'Đại diện pháp luật của chủ thể là nữ; hoặc là đồng bào dân tộc thiểu số; hoặc là người khuyết tật',
      1,
    ),
    sub('3.3', 'Sử dụng lao động địa phương', 3),
    opt('3.3', 'Có sử dụng từ 25% đến dưới 50% lao động là người trên địa bàn cấp xã', 1),
    opt('3.3', 'Có sử dụng từ 50% đến 75% lao động là người trên địa bàn cấp xã', 2),
    opt('3.3', 'Có sử dụng ≥ 75% lao động là người trên địa bàn cấp xã', 3),
    sub('3.4', 'Tăng trưởng sản xuất kinh doanh', 2),
    opt(
      '3.4',
      'Hợp tác xã xếp loại trung bình hoặc năm trước liền kề năm đánh giá có lợi nhuận cao hơn so với năm trước liền kề; các loại hình khác: Năm trước liền kề năm đánh giá có lợi nhuận cao hơn so với năm trước liền kề.',
      1,
    ),
    opt(
      '3.4',
      'Hợp tác xã xếp loại khá trở lên hoặc có 02 năm liên tiếp tăng trưởng dương về lợi nhuận tính từ năm trước liền kề năm đánh giá; các loại hình khác: Có 02 năm liên tiếp tăng trưởng dương về lợi nhuận tính từ năm trước liền kề năm đánh giá',
      2,
    ),
    sub('3.5', 'Sở hữu trí tuệ', 3),
    opt(
      '3.5',
      'Đơn đăng ký nhãn hiệu đã được cơ quan có thẩm quyền chấp nhận hoặc công bố (đã qua vòng thẩm định hình thức)***',
      1,
    ),
    opt(
      '3.5',
      `Các nhãn hiệu sử dụng trên bao bì, nhãn của sản phẩm được cấp Giấy chứng nhận đăng ký nhãn hiệu và sản phẩm có sử dụng dấu hiệu chỉ dẫn nguồn gốc địa lý gắn với cộng đồng địa phương ${TRADEMARK_ITALIC_SPAN}`,
      2,
      { italicParts: [TRADEMARK_ITALIC_SPAN] },
    ),
    opt(
      '3.5',
      `Các nhãn hiệu sử dụng trên bao bì, nhãn của sản phẩm được cấp Giấy chứng nhận đăng ký nhãn hiệu và sản phẩm có sử dụng dấu hiệu chỉ dẫn nguồn gốc địa lý gắn với cộng đồng địa phương ${TRADEMARK_ITALIC_SPAN} và có Bằng độc quyền kiểu dáng công nghiệp, hoặc Bằng sáng chế, hoặc Bằng độc quyền giải pháp hữu ích, hoặc Giấy chứng nhận đăng ký quyền tác giả (trừ Giấy chứng nhận đăng ký quyền tác giả đối với nhãn hiệu).`,
      3,
      {
        italicParts: [TRADEMARK_ITALIC_SPAN],
        ...(opts.set16_3_5_dbAlias
          ? {
              matchAliases: [
                `Các nhãn hiệu sử dụng trên bao bì, nhãn của sản phẩm được cấp Giấy chứng nhận đăng ký nhãn hiệu và sản phẩm có sử dụng dấu hiệu chỉ dẫn nguồn gốc địa lý gắn với cộng đồng địa phương ${TRADEMARK_ITALIC_SPAN} và có đăng độc quyền kiểu dáng công nghiệp, hoặc Bằng sáng chế, hoặc Bằng độc quyền giải pháp hữu ích, hoặc Giấy chứng nhận đăng ký quyền tác giả (trừ Giấy chứng nhận đăng ký quyền tác giả đối với nhãn hiệu).`,
              ],
            }
          : {}),
      },
    ),
  ];
}

export function sectionBRows(opts: PartBOptions = {}): StaticCriteriaRow[] {
  const [d0, d1, d2, d3] = opts.dist4_2Points ?? [0, 1, 2, 3];
  const [p0, p1, p2, p3, p4] = opts.promo4_3Points ?? [0, 1, 2, 3, 5];
  const distScore = opts.dist4_2Points ? 4 : 3;
  const promoScore = opts.promo4_3Points ? p4 : 5;
  const rows4_1: readonly StaticCriteriaRow[] = opts.custom4_1 ?? [
    sub('4.1', 'Khu vực phân phối chính', 5),
    opt('4.1', 'Thị trường trong địa bàn cấp xã', 1),
    opt('4.1', 'Thị trường ngoài địa bàn cấp xã, có dưới 5 đại diện/đại lý phân phối***', 2),
    opt('4.1', 'Thị trường ngoài địa bàn cấp xã, có ≥ 5 đại diện/đại lý phân phối', 3),
    opt(
      '4.1',
      'Thị trường quốc tế (có hợp đồng và tài liệu minh chứng thực hiện hợp đồng) hoặc phân phối tại các kênh thương mại hiện đại: siêu thị, thương mại điện tử,... (có hợp đồng và tài liệu minh chứng thực hiện hợp đồng, đường dẫn gian hàng điện tử) ',
      5,
      opts.set4_4_1_dbAlias
        ? {
            matchAliases: [
              'Thị trường quốc tế (có hợp đồng và tài liệu minh chứng thực hiện hợp đồng) hoặc phân phối tại các kênh thương mại hiện đại: siêu thị, thương mại điện tử,... (có hợp đồng và tài liệu minh chứng thực hiện hợp đồng, đường dân gian hàng điện tử)',
            ],
          }
        : undefined,
    ),
  ];

  return [
    SECTION_B,
    crit('4', 'TIẾP THỊ', 13),
    ...rows4_1,
    ...(opts.inline4_2Hint
      ? [sub('4.2', 'Tổ chức phân phối', distScore, { hint: DISTRIBUTION_HINT })]
      : [sub('4.2', 'Tổ chức phân phối', distScore), note(DISTRIBUTION_HINT)]),
    opt('4.2', 'Không có người chịu trách nhiệm quản lý phân phối', d0),
    opt('4.2', 'Có người chịu trách nhiệm quản lý phân phối', d1),
    opt('4.2', 'Có bộ phận/phòng quản lý phân phối', d2),
    opt(
      '4.2',
      'Có bộ phận/phòng quản lý phân phối, có ứng dụng công nghệ thông tin trong quản lý',
      d3,
    ),
    sub('4.3', 'Quảng bá sản phẩm', promoScore),
    opt('4.3', 'Không có hoạt động quảng bá sản phẩm', p0),
    opt('4.3', 'Có 03 hoạt động quảng bá sản phẩm trở xuống', p1),
    opt(
      '4.3',
      'Có nhiều hơn 03 hoạt động quảng bá sản phẩm, có website của cơ sở (hoặc quảng bá trên mạng xã hội) và có tham gia hoạt động xúc tiến thương mại, hội chợ, triển lãm trong tỉnh',
      p2,
    ),
    opt(
      '4.3',
      'Có nhiều hơn 03 hoạt động quảng bá sản phẩm, có website của cơ sở (hoặc quảng bá trên mạng xã hội) và có tham gia hoạt động xúc tiến thương mại, hội chợ, triển lãm ngoài tỉnh',
      p3,
    ),
    opt(
      '4.3',
      'Có nhiều hơn 03 hoạt động quảng bá sản phẩm và có website của cơ sở (hoặc quảng bá trên mạng xã hội hoạt động thường xuyên) và có tham gia hoạt động xúc tiến thương mại, hội chợ, triển lãm ngoài tỉnh và quốc tế',
      p4,
    ),
    crit('5', 'CÂU CHUYỆN VỀ SẢN PHẨM', 12),
    sub('5.1', 'Câu chuyện sản phẩm', 5),
    opt('5.1', 'Không có câu chuyện sản phẩm', 0),
    opt('5.1', 'Có câu chuyện sản phẩm', 1),
    opt('5.1', 'Có câu chuyện sản phẩm được tư liệu hóa và thể hiện trên tờ rơi', 2),
    opt(
      '5.1',
      'Có câu chuyện sản phẩm được tư liệu hóa, thể hiện trên tờ rơi và website (dưới dạng hình ảnh, clip,...)',
      3,
    ),
    opt(
      '5.1',
      'Có câu chuyện sản phẩm được tư liệu hóa, thể hiện trên tờ rơi, website (dưới dạng hình ảnh, clip,...) và đưa vào nội dung truy xuất nguồn gốc điện tử ',
      5,
    ),
    sub('5.2', 'Cấu trúc câu chuyện sản phẩm', 2),
    note(STORY_APPLIES_NOTE),
    opt('5.2', 'Đơn giản', 0),
    opt('5.2', 'Ngắn gọn, xúc tích', 1),
    opt('5.2', 'Ngắn gọn, xúc tích và có văn phong kể chuyện', 2),
    sub('5.3', 'Trí tuệ/bản sắc địa phương', 5, { hint: STORY_IDENTITY_HINT }),
    opt(
      '5.3',
      'Giống với câu chuyện sản phẩm của chủ thể khác, hoặc sản phẩm khác của cùng chủ thể',
      0,
    ),
    opt('5.3', 'Có câu chuyện riêng, gắn với nguồn gốc xuất xứ sản phẩm***', 1),
    opt(
      '5.3',
      'Nội dung câu chuyện mang sắc thái truyền thống, văn hóa địa phương và giá trị đặc trưng của sản phẩm',
      3,
    ),
    opt(
      '5.3',
      'Nội dung câu chuyện mang sắc thái truyền thống, văn hóa địa phương, giá trị đặc trưng của sản phẩm, có tính truyền cảm và thuyết phục',
      5,
    ),
  ];
}

export function uniquenessCrit(
  code: string,
  hintPlacement: 'separate-note' | 'inline-hint',
  options?: {
    customHint?: string;
    pointsTuple?: [number, number, number, number];
  },
): StaticCriteriaRow[] {
  const [p0, p1, p2, p3] = options?.pointsTuple ?? [0, 1, 3, 5];
  const hint = options?.customHint ?? UNIQUENESS_HINT;
  return [
    crit(code, 'TÍNH ĐỘC ĐÁO', p3, hintPlacement === 'inline-hint' ? hint : undefined),
    ...(hintPlacement === 'separate-note' ? [note(hint)] : []),
    opt(code, 'Trung bình', p0),
    opt(code, 'Tương đối độc đáo', p1),
    opt(code, 'Độc đáo, mang tính đặc trưng', p2),
    opt(code, 'Rất độc đáo và có tính đặc trưng', p3),
  ];
}

export function stdAnnouncementCrit(code: string, heading: string): StaticCriteriaRow[] {
  return [
    crit(code, heading, 5),
    opt(code, 'Có công bố chất lượng sản phẩm***', 2),
    opt(
      code,
      'Có công bố chất lượng sản phẩm theo quy định (trường hợp sản phẩm có quy chuẩn kỹ thuật quốc gia thì bắt buộc áp dụng) và áp dụng các tiêu chuẩn quốc gia',
      4,
    ),
    opt(code, 'Có công bố chất lượng sản phẩm theo quy định và áp dụng các tiêu chuẩn quốc tế', 5),
    note(STD_TEST_NOTE),
  ];
}

export function qualityAssuranceCrit(
  code: string,
  facilityVerb: 'sơ chế, đóng gói' | 'chế biến, đóng gói',
  options?: { omitBrc?: boolean; omitBrcOnTopAlias?: boolean },
): StaticCriteriaRow[] {
  const omitBrcText = Boolean(options?.omitBrc || options?.omitBrcOnTopAlias);
  return [
    crit(code, 'ĐẢM BẢO CHẤT LƯỢNG SẢN PHẨM', 5),
    opt(
      code,
      `Cơ sở ${facilityVerb} có giấy chứng nhận đủ điều kiện an toàn thực phẩm theo quy định***`,
      1,
    ),
    opt(
      code,
      `Cơ sở ${facilityVerb} có chứng nhận quản lý chất lượng theo tiêu chuẩn quốc gia (ISO, HACCP,...)`,
      3,
    ),
    opt(
      code,
      `Cơ sở ${facilityVerb} có chứng nhận quản lý chất lượng theo tiêu chuẩn quốc tế, đủ điều kiện an toàn thực phẩm cho xuất khẩu và các thủ tục pháp lý khác theo yêu cầu của thị trường đích (${omitBrcText ? 'ISO, HACCP, Halal, FDA...' : 'ISO, HACCP, BRC, Halal, FDA...'})`,
      5,
      options?.omitBrcOnTopAlias
        ? {
            matchAliases: [
              `Cơ sở ${facilityVerb} có chứng nhận quản lý chất lượng theo tiêu chuẩn quốc tế, đủ điều kiện an toàn thực phẩm cho xuất khẩu và các thủ tục pháp lý khác theo yêu cầu của thị trường đích (ISO, HACCP, BRC, Halal, FDA...)`,
            ],
          }
        : undefined,
    ),
  ];
}

export function usageGuideCrit(
  code: string,
  options?: { includeSideEffectsSuffix?: boolean; aliasWithoutSuffix?: boolean },
): StaticCriteriaRow[] {
  const detailLabel = options?.includeSideEffectsSuffix
    ? 'Có hướng dẫn sử dụng chi tiết, cụ thể để đảm bảo chất lượng sản phẩm, tránh tác dụng phụ (nếu có)'
    : 'Có hướng dẫn sử dụng chi tiết, cụ thể để đảm bảo chất lượng sản phẩm';
  return [
    crit(
      code,
      'HƯỚNG DẪN SỬ DỤNG ĐỂ ĐẢM BẢO SẢN PHẨM CÓ CHẤT LƯỢNG TỐT NHẤT CHO NGƯỜI TIÊU DÙNG',
      2,
    ),
    opt(code, 'Có hướng dẫn sử dụng sản phẩm đơn giản', 1),
    opt(
      code,
      detailLabel,
      2,
      options?.aliasWithoutSuffix
        ? { matchAliases: ['Có hướng dẫn sử dụng chi tiết, cụ thể để đảm bảo chất lượng sản phẩm'] }
        : undefined,
    ),
  ];
}

export function globalOpportunityCrit(
  code: string,
  pointsTuple: [number, number, number] = [1, 2, 3],
  noteText: string = GLOBAL_MARKET_NOTE,
): StaticCriteriaRow[] {
  const [p1, p2, p3] = pointsTuple;
  return [
    crit(code, 'CƠ HỘI THỊ TRƯỜNG TOÀN CẦU', p3),
    note(noteText),
    opt(code, 'Có thể xuất khẩu đến thị trường khu vực Đông Nam Á', p1),
    opt(code, 'Có thể xuất khẩu các thị trường ngoài khu vực Đông Nam Á', p2),
    opt(code, 'Có thể xuất khẩu đến các thị trường có tiêu chuẩn cao (Mỹ, Nhật, EU...)', p3),
  ];
}
