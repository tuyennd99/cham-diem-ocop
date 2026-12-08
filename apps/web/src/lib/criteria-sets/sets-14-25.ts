import {
  capacityRows,
  chainRows,
  communitySection3,
  crit,
  devPackagingAndLabelRows,
  DISQUALIFICATION_FOOD,
  envRows,
  globalOpportunityCrit,
  HEADER_ROW,
  note,
  NOTE_2_1_DUPLICATE,
  NOTE_IMPORTED_RAW,
  opt,
  qualityAssuranceCrit,
  rawMaterial1_1,
  SECTION_A,
  SECTION_C,
  sectionBRows,
  stdAnnouncementCrit,
  sub,
  techRows,
  TOTAL_ROW,
  uniquenessCrit,
  usageGuideCrit,
} from './shared-rows';
import type { StaticCriteriaRow, StaticCriteriaSetConfig } from './types';

const DISQ_15_OTHER_ALCOHOL =
  'Hồ sơ bị loại khi: Giả mạo hồ sơ; hoặc không tuân thủ đầy đủ các quy định về giấy chứng nhận cơ sở đủ điều kiện an toàn thực phẩm theo quy định; hoặc không có giấy phép sản xuất theo quy định hoặc không đáp ứng về Hồ sơ đăng ký theo quy định';

const DISQ_17_OTHER_NON_ALCOHOL =
  'Hồ sơ bị loại khi: Giả mạo hồ sơ hoặc không tuân thủ đầy đủ các quy định về giấy chứng nhận cơ sở đủ điều kiện an toàn thực phẩm theo quy định; hoặc giấy phép sản xuất theo quy định hoặc không đáp ứng về Hồ sơ đăng ký theo quy định';

const DISQ_18_FUNCTIONAL =
  'Hồ sơ bị loại khi: Giả mạo hồ sơ hoặc không tuân thủ đầy đủ các quy định về giấy chứng nhận cơ sở đủ điều kiện sản xuất sản phẩm (GMP đối với thực phẩm bảo vệ hoặc tương đương); Hồ sơ đăng ký bản đăng ký công bố chất lượng sản phẩm, ghi nhãn sản phẩm, quảng cáo sản phẩm hoặc không đáp ứng quy định Hồ sơ đăng ký theo quy định';

const DISQ_19_COSMETICS =
  'Bị loại khi: Giả mạo hồ sơ hoặc không có đủ điều kiện bắt buộc để sản xuất sản phẩm theo quy định quản lý chuyên ngành của Bộ Y tế; hoặc không có Bản công bố sản phẩm (hoặc tương đương) hoặc không đáp ứng về Hồ sơ đăng ký theo quy định';

const DISQ_20_OILS_HERBS =
  'Hồ sơ bị loại khi: Giả mạo hồ sơ hoặc không có đủ điều kiện bắt buộc để sản xuất sản phẩm theo quy định quản lý chuyên ngành; hoặc không có Bản công bố sản phẩm (hoặc tương đương); hoặc không đáp ứng về Hồ sơ đăng ký theo quy định';

const DISQ_CRAFT_AND_ORNAMENTAL =
  'Hồ sơ bị loại khi: Giả mạo hồ sơ hoặc không đáp ứng quy định Hồ sơ đăng ký theo quy định';

const NOTE_6_1_LIQUOR_IMPURITY =
  'Ghi chú: Nếu có tạp chất lạ có nguy cơ gây mất an toàn thực phẩm như đất, côn trùng, lông, len ... sẽ không đánh giá các bước tiếp theo.';

const NOTE_6_1_NON_ALCOHOL_IMPURITY =
  'Ghi chú: Nếu có tạp chất lạ có nguy cơ gây mất an toàn thực phẩm như đất, côn trùng, lông, len ... sẽ không đánh giá các bước tiếp theo';

const NOTE_6_4_WATER =
  'Ghi chú: Nếu được 0 điểm tại một trong các chỉ tiêu trên, sẽ không đánh giá các bước tiếp theo.';

const NOTE_6_COSMETICS_DISQ =
  'Ghi chú: Không đánh giá các bước tiếp theo nếu không có Phiếu công bố sản phẩm mỹ phẩm theo quy định';

const NOTE_6_OILS_DISQ =
  'Ghi chú: Không đánh giá các bước tiếp theo nếu không có Phiếu công bố sản phẩm theo quy định';

const NOTE_IP_VIOLATION_OPT = '\nGhi chú: Nếu sản phẩm vi phạm sở hữu trí tuệ, sẽ bị loại bỏ';

function makeStaticSetConfig(params: {
  order: number;
  categoryKey: string;
  categoryAliases: readonly string[];
  title: string;
  groupSubtitle: string;
  disqualificationNote: string;
  rows: readonly StaticCriteriaRow[];
}): StaticCriteriaSetConfig {
  return {
    order: params.order,
    categoryKey: params.categoryKey,
    categoryAliases: params.categoryAliases,
    title: params.title,
    groupSubtitle: params.groupSubtitle,
    disqualificationNote: params.disqualificationNote,
    opinionBlankLines: 5,
    showStarFootnote: true,
    rows: [HEADER_ROW, ...params.rows, TOTAL_ROW],
  };
}

function beverageOrigin2_1(withTraditionalSpecialtyClause = false): StaticCriteriaRow[] {
  return [
    sub('2.1', 'Nguồn gốc ý tưởng sản phẩm', 4),
    opt('2.1', 'Sản phẩm được sản xuất phổ biến ở nhiều tỉnh, thành phố', 0),
    opt(
      '2.1',
      'Sản phẩm được sản xuất phổ biến ở nhiều tỉnh, thành phố nhưng có chất lượng nổi trội, khác biệt do điều kiện về nguyên liệu, kỹ thuật truyền thống',
      1,
    ),
    opt(
      '2.1',
      withTraditionalSpecialtyClause
        ? 'Sản phẩm được sản xuất ở nhiều nơi trên địa bàn, là sản phẩm đặc trưng của tỉnh, có chất lượng nổi trội/sản phẩm mới được chế biến từ nguyên liệu đặc trưng của địa phương'
        : 'Sản phẩm được sản xuất ở nhiều nơi trên địa bàn, là sản phẩm đặc trưng của tỉnh, có chất lượng nổi trội',
      2,
    ),
    opt(
      '2.1',
      withTraditionalSpecialtyClause
        ? 'Sản phẩm là đặc sản, truyền thống, chỉ sản xuất trên địa bàn của xã, có chất lượng đặc sắc, thương mại gắn với chỉ dẫn nguồn gốc địa lý hoặc sản phẩm mới được chế biến từ nguyên liệu đặc trưng của địa phương, được thương mại ổn định ít nhất 36 tháng '
        : 'Sản phẩm là đặc sản, truyền thống, chỉ sản xuất trên địa bàn của xã, có chất lượng đặc sắc, thương mại gắn với chỉ dẫn nguồn gốc địa lý ',
      4,
    ),
  ];
}

function craftBilingual2_3(): StaticCriteriaRow[] {
  return [
    sub('2.3', 'Ghi nhãn hàng hóa có sử dụng song ngữ', 1, {
      regularSuffix: ' (Việt - Anh hoặc ngôn ngữ nước ngoài khác)',
    }),
    opt(
      '2.3',
      'Ghi nhãn hàng hóa có sử dụng song ngữ (Việt - Anh hoặc ngôn ngữ nước ngoài khác)',
      1,
    ),
  ];
}

function herbalCommonPartC_7to14(options: {
  includeSafetyCrit10: boolean;
  usageHasSideEffectsSuffix: boolean;
  usageAliasWithoutSuffix?: boolean;
  omitBrcOnTopAlias?: boolean;
  customUniquenessHint?: string;
}): StaticCriteriaRow[] {
  const uniqCode = options.includeSafetyCrit10 ? '11' : '10';
  const rows: StaticCriteriaRow[] = [
    crit('7', 'CHỈ TIÊU CẢM QUAN', 3, '(Kiểm tra theo tiêu chuẩn công bố)'),
    opt('7', 'Không đạt', 0),
    opt('7', 'Tương đối đạt', 1),
    opt('7', 'Đạt', 3),
    crit('8', 'SỰ TIỆN LỢI KHI SỬ DỤNG, BẢO QUẢN', 5),
    opt('8', 'Không tiện lợi', 0),
    opt('8', 'Tương đối tiện lợi', 1),
    opt('8', 'Tiện lợi', 3),
    opt('8', 'Rất tiện lợi', 5),
    crit(
      '9',
      'HIỆU QUẢ SỬ DỤNG',
      4,
      '(Sử dụng trực tiếp sản phẩm hoặc thông qua tài liệu chính thống/kết quả nghiên cứu, minh chứng người sử dụng)',
    ),
    opt('9', 'Thấp, không rõ', 0),
    opt('9', 'Có hiệu quả tương đối rõ', 1),
    opt('9', 'Hiệu quả tốt', 2),
    opt('9', 'Hiệu quả rất tốt', 4),
  ];

  if (options.includeSafetyCrit10) {
    rows.push(
      crit('10', 'TÍNH AN TOÀN', 3, '(Theo hồ sơ nghiên cứu, thử nghiệm,...)'),
      opt('10', 'Tương đối an toàn', 0),
      opt('10', 'An toàn', 1),
      opt('10', 'Rất an toàn', 3),
      ...uniquenessCrit('11', 'inline-hint', {
        customHint: options.customUniquenessHint,
      }),
    );
  } else {
    // Set 19 has 10. TÍNH ĐỘC ĐÁO then 11. KIỂM TRA ĐỊNH KỲ
    rows.push(
      ...uniquenessCrit(uniqCode, 'inline-hint', {
        customHint: options.customUniquenessHint,
      }),
      crit('11', 'KIỂM TRA ĐỊNH KỲ', 3, '(Hồ sơ kiểm tra định kỳ các chỉ tiêu an toàn)'),
      opt('11', 'Có, nhưng không đạt', 0),
      opt('11', 'Có, đạt nhưng không đủ', 1),
      opt('11', 'Có, đạt đầy đủ', 3),
    );
  }

  rows.push(
    ...qualityAssuranceCrit('12', 'chế biến, đóng gói', {
      omitBrcOnTopAlias: options.omitBrcOnTopAlias,
    }),
    ...usageGuideCrit('13', {
      includeSideEffectsSuffix: options.usageHasSideEffectsSuffix,
      aliasWithoutSuffix: options.usageAliasWithoutSuffix,
    }),
    ...globalOpportunityCrit('14'),
  );
  return rows;
}

const ORNAMENTAL_4_1: readonly StaticCriteriaRow[] = [
  sub('4.1', 'Khu vực phân phối chính', 5),
  opt('4.1', 'Thị trường trong địa bàn cấp xã', 1),
  opt('4.1', 'Thị trường ngoài thị trường cấp xã', 2),
  opt('4.1', 'Thị trường trong địa bàn cấp tỉnh', 3),
  opt('4.1', 'Thị trường ngoài địa bàn cấp tỉnh', 4),
  opt('4.1', 'Thị trường quốc tế (có hợp đồng và minh chứng thực hiện hợp đồng)', 5),
];

export const CRITERIA_SET_14_WHITE_LIQUOR: StaticCriteriaSetConfig = makeStaticSetConfig({
  order: 14,
  categoryKey: 'white-liquor',
  categoryAliases: ['Rượu trắng', 'Bộ sản phẩm: Rượu trắng'],
  title: '14. Bộ sản phẩm: Rượu trắng',
  groupSubtitle: '(Sản phẩm: Đồ uống. Nhóm: Đồ uống có cồn)',
  disqualificationNote: DISQUALIFICATION_FOOD,
  rows: [
    SECTION_A,
    crit('1', 'TỔ CHỨC SẢN XUẤT', 17),
    ...rawMaterial1_1({ pointsTuple: [1, 2, 4], firstStar: true, includeImportedNote: true }),
    sub('1.2', 'Gia tăng giá trị', 3),
    opt('1.2', 'Chế biến thông thường', 1),
    opt('1.2', 'Sử dụng kỹ thuật thủ công để nâng cao chất lượng sản phẩm', 2),
    opt('1.2', 'Áp dụng công nghệ để nâng cao chất lượng sản phẩm', 3),
    ...capacityRows('1.3', true),
    ...chainRows('1.4'),
    ...envRows('1.5'),
    ...techRows('1.6'),
    crit('2', 'PHÁT TRIỂN SẢN PHẨM', 11),
    ...beverageOrigin2_1(),
    note(NOTE_2_1_DUPLICATE),
    ...devPackagingAndLabelRows(),
    ...communitySection3(),
    ...sectionBRows({ inline4_2Hint: true }),
    SECTION_C,
    crit('6', 'CHỈ TIÊU CẢM QUAN', 15),
    sub('6.1', 'Tạp chất lạ', 2),
    opt('6.1', 'Có tạp chất', 0),
    opt('6.1', 'Có rất ít tạp chất/có cặn, chấp nhận được', 1),
    opt('6.1', 'Sạch, không phát hiện tạp chất/cặn', 2),
    sub('6.2', 'Màu sắc', 3),
    opt('6.2', 'Không trong suốt, chấp nhận được', 0),
    opt('6.2', 'Tương đối trong suốt', 1),
    opt('6.2', 'Trong suốt, không màu', 3),
    sub('6.3', 'Mùi', 5),
    opt('6.3', 'Khác thường hoặc không rõ mùi', 0),
    opt('6.3', 'Mùi nhẹ, phù hợp (với đặc trưng nguyên liệu sử dụng, loại sản phẩm)', 1),
    opt('6.3', 'Mùi mạnh, phù hợp', 2),
    opt('6.3', 'Mùi mạnh, phù hợp, hấp dẫn', 3),
    opt('6.3', 'Mùi mạnh, phù hợp, rất hấp dẫn', 5),
    sub('6.4', 'Vị', 5),
    opt('6.4', 'Vị khác thường hoặc không rõ vị', 0),
    opt('6.4', 'Tương đối rõ, chấp nhận được', 1),
    opt('6.4', 'Vị đậm, phù hợp (với đặc trưng nguyên liệu sử dụng, loại sản phẩm)', 2),
    opt('6.4', 'Vị đậm, dịu, phù hợp', 3),
    opt('6.4', 'Vị đậm, dịu, phù hợp, hấp dẫn', 5),
    ...uniquenessCrit('7', 'inline-hint'),
    ...stdAnnouncementCrit('8', 'CÔNG BỐ CHẤT LƯỢNG SẢN PHẨM'),
    ...qualityAssuranceCrit('9', 'chế biến, đóng gói'),
    ...globalOpportunityCrit('10', [1, 3, 5]),
  ],
});

export const CRITERIA_SET_15_OTHER_ALCOHOLIC_DRINKS: StaticCriteriaSetConfig = makeStaticSetConfig({
  order: 15,
  categoryKey: 'other-alcoholic-drinks',
  categoryAliases: ['Đồ uống có cồn khác', 'Bộ sản phẩm: Đồ uống có cồn khác'],
  title: '15. Bộ sản phẩm: Đồ uống có cồn khác',
  groupSubtitle: '(Sản phẩm: Đồ uống. Nhóm: Đồ uống có cồn)',
  disqualificationNote: DISQ_15_OTHER_ALCOHOL,
  rows: [
    SECTION_A,
    crit('1', 'TỔ CHỨC SẢN XUẤT', 17),
    ...rawMaterial1_1({ pointsTuple: [1, 2, 4], firstStar: true, includeImportedNote: true }),
    sub('1.2', 'Gia tăng giá trị', 3),
    opt('1.2', 'Chế biến thông thường', 1),
    opt('1.2', 'Sử dụng kỹ thuật thủ công để nâng cao chất lượng sản phẩm', 2),
    opt('1.2', 'Áp dụng công nghệ để nâng cao chất lượng sản phẩm', 3),
    ...capacityRows('1.3', true),
    ...chainRows('1.4'),
    ...envRows('1.5'),
    ...techRows('1.6'),
    crit('2', 'PHÁT TRIỂN SẢN PHẨM', 11),
    ...beverageOrigin2_1(),
    ...devPackagingAndLabelRows(),
    ...communitySection3(),
    ...sectionBRows({ inline4_2Hint: true }),
    SECTION_C,
    crit('6', 'CHỈ TIÊU CẢM QUAN', 15),
    sub('6.1', 'Tạp chất lạ', 2),
    opt('6.1', 'Có tạp chất', 0),
    opt('6.1', 'Có rất ít tạp chất/có cặn, chấp nhận được', 1),
    opt('6.1', 'Sạch, không phát hiện tạp chất/cặn', 2),
    note(NOTE_6_1_LIQUOR_IMPURITY),
    sub('6.2', 'Màu sắc', 3),
    opt('6.2', 'Màu sắc không phù hợp với đặc tính sản phẩm', 0),
    opt('6.2', 'Màu sắc phù hợp với đặc tính sản phẩm', 1),
    opt('6.2', 'Màu sắc đẹp, rất phù hợp với đặc tính sản phẩm', 3),
    sub('6.3', 'Mùi', 5),
    opt('6.3', 'Khác thường hoặc không rõ mùi', 0),
    opt('6.3', 'Mùi nhẹ, phù hợp (với đặc trưng nguyên liệu sử dụng, loại sản phẩm)', 1),
    opt('6.3', 'Mùi mạnh, phù hợp', 2),
    opt('6.3', 'Mùi mạnh, phù hợp, hấp dẫn', 3),
    opt('6.3', 'Mùi mạnh, phù hợp, rất hấp dẫn', 5),
    sub('6.4', 'Vị', 5),
    opt('6.4', 'Vị khác thường hoặc không rõ vị', 0),
    opt('6.4', 'Tương đối rõ, chấp nhận được', 1),
    opt('6.4', 'Vị đậm, phù hợp (với đặc trưng nguyên liệu sử dụng, loại sản phẩm)', 2),
    opt('6.4', 'Vị đậm, dịu, phù hợp, không sốc', 3),
    opt('6.4', 'Vị đậm, dịu, phù hợp, không sốc, hấp dẫn', 5),
    ...uniquenessCrit('7', 'inline-hint'),
    ...stdAnnouncementCrit('8', 'CÔNG BỐ CHẤT LƯỢNG SẢN PHẨM'),
    ...qualityAssuranceCrit('9', 'chế biến, đóng gói'),
    ...globalOpportunityCrit('10', [1, 3, 5]),
  ],
});

export const CRITERIA_SET_16_BOTTLED_WATER: StaticCriteriaSetConfig = makeStaticSetConfig({
  order: 16,
  categoryKey: 'bottled-water',
  categoryAliases: [
    'Nước khoáng thiên nhiên, nước uống đóng chai',
    'Bộ sản phẩm: Nước khoáng thiên nhiên, nước uống đóng chai',
  ],
  title: '16. Bộ sản phẩm: Nước khoáng thiên nhiên, nước uống đóng chai',
  groupSubtitle: '(Sản phẩm: Đồ uống. Nhóm: Đồ uống không cồn)',
  disqualificationNote: DISQUALIFICATION_FOOD,
  rows: [
    SECTION_A,
    crit('1', 'TỔ CHỨC SẢN XUẤT', 17),
    ...rawMaterial1_1({ pointsTuple: [1, 2, 4], firstStar: true, includeImportedNote: false }),
    sub('1.2', 'Gia tăng giá trị', 3),
    opt('1.2', 'Tinh chế', 1),
    opt('1.2', 'Ứng dụng công nghệ cao trong tinh chế', 2),
    opt('1.2', 'Ứng dụng công nghệ cao trong tinh chế, đóng gói', 3),
    ...capacityRows('1.3', true),
    ...chainRows('1.4'),
    ...envRows('1.5'),
    ...techRows('1.6'),
    crit('2', 'PHÁT TRIỂN SẢN PHẨM', 11),
    ...beverageOrigin2_1(),
    ...devPackagingAndLabelRows(),
    ...communitySection3({ set16_3_5_dbAlias: true }),
    ...sectionBRows({ inline4_2Hint: true }),
    SECTION_C,
    crit('6', 'CHỈ TIÊU CẢM QUAN', 15),
    sub('6.1', 'Tạp chất lạ', 3),
    opt('6.1', 'Có tạp chất', 0),
    opt('6.1', 'Sạch, không phát hiện tạp chất/cặn', 3),
    sub('6.2', 'Màu sắc', 3),
    opt('6.2', 'Có màu', 0),
    opt('6.2', 'Trong suốt, không màu', 3),
    sub('6.3', 'Mùi', 4),
    opt('6.3', 'Có mùi', 0),
    opt('6.3', 'Có mùi nhẹ, tự nhiên, chấp nhận được', 2),
    opt('6.3', 'Không có mùi', 4),
    sub('6.4', 'Vị', 5),
    opt('6.4', 'Có vị lạ', 0),
    opt('6.4', 'Tương đối phù hợp với sản phẩm', 1),
    opt('6.4', 'Phù hợp với sản phẩm', 3),
    opt('6.4', 'Phù hợp với sản phẩm, "ấn tượng", sảng khoái sau uống', 5),
    note(NOTE_6_4_WATER),
    ...uniquenessCrit('7', 'inline-hint'),
    ...stdAnnouncementCrit('8', 'CÔNG BỐ CHẤT LƯỢNG SẢN PHẨM'),
    crit('9', 'ĐIỀU KIỆN ĐẢM BẢO AN TOÀN CHẤT LƯỢNG SẢN PHẨM', 5),
    opt(
      '9',
      'Có giấy chứng nhận cơ sở đủ điều kiện an toàn sản xuất sản phẩm (hoặc tương đương) theo đúng quy định (do cơ quan có thẩm quyền cấp, còn hiệu lực)',
      1,
    ),
    opt(
      '9',
      'Có giấy chứng nhận cơ sở đủ điều kiện an toàn sản xuất sản phẩm (hoặc tương đương) theo đúng quy định (do cơ quan có thẩm quyền cấp, còn hiệu lực) và được kiểm tra, đánh giá của cơ quan có thẩm quyền sau cấp giấy',
      3,
    ),
    opt(
      '9',
      'Có giấy chứng nhận cơ sở đủ điều kiện an toàn sản xuất sản phẩm (hoặc tương đương) theo đúng quy định (do cơ quan có thẩm quyền cấp, còn hiệu lực); được kiểm tra, đánh giá của cơ quan có thẩm quyền sau cấp giấy và có tài liệu chứng minh áp dụng dây chuyền sản xuất tiên tiến, hiện đại.',
      5,
    ),
    ...globalOpportunityCrit('10', [1, 3, 5]),
  ],
});

export const CRITERIA_SET_17_OTHER_NON_ALCOHOLIC_DRINKS: StaticCriteriaSetConfig =
  makeStaticSetConfig({
    order: 17,
    categoryKey: 'other-non-alcoholic-drinks',
    categoryAliases: ['Đồ uống không cồn khác', 'Bộ sản phẩm: Đồ uống không cồn khác'],
    title: '17. Bộ sản phẩm: Đồ uống không cồn khác',
    groupSubtitle: '(Sản phẩm: Đồ uống. Nhóm: Đồ uống không cồn)',
    disqualificationNote: DISQ_17_OTHER_NON_ALCOHOL,
    rows: [
      SECTION_A,
      crit('1', 'TỔ CHỨC SẢN XUẤT', 17),
      ...rawMaterial1_1({ pointsTuple: [1, 2, 4], firstStar: true, includeImportedNote: false }),
      sub('1.2', 'Gia tăng giá trị', 3),
      opt('1.2', 'Chế biến thông thường', 1),
      opt('1.2', 'Sử dụng kỹ thuật thủ công để nâng cao chất lượng sản phẩm', 2),
      opt('1.2', 'Áp dụng công nghệ để nâng cao chất lượng sản phẩm', 3),
      ...capacityRows('1.3', true),
      ...chainRows('1.4'),
      ...envRows('1.5'),
      ...techRows('1.6'),
      crit('2', 'PHÁT TRIỂN SẢN PHẨM', 11),
      ...beverageOrigin2_1(),
      ...devPackagingAndLabelRows(),
      ...communitySection3(),
      ...sectionBRows({ inline4_2Hint: true }),
      SECTION_C,
      crit('6', 'CHỈ TIÊU CẢM QUAN', 15),
      sub('6.1', 'Tạp chất lạ', 3),
      opt('6.1', 'Có tạp chất', 0),
      opt('6.1', 'Có rất ít tạp chất, chấp nhận được', 1),
      opt('6.1', 'Sạch, không phát hiện tạp chất/cặn', 3),
      note(NOTE_6_1_NON_ALCOHOL_IMPURITY),
      sub('6.2', 'Màu sắc', 4),
      opt('6.2', 'Màu sắc không phù hợp với đặc tính sản phẩm', 0),
      opt('6.2', 'Màu sắc phù hợp với đặc tính sản phẩm', 2),
      opt('6.2', 'Màu sắc đẹp, rất phù hợp với đặc tính sản phẩm', 4),
      sub('6.3', 'Mùi', 5),
      opt('6.3', 'Khác thường hoặc không rõ mùi', 0),
      opt('6.3', 'Mùi nhẹ, phù hợp (với đặc trưng nguyên liệu sử dụng, loại sản phẩm)', 1),
      opt('6.3', 'Mùi mạnh, phù hợp', 2),
      opt('6.3', 'Mùi mạnh, phù hợp, hấp dẫn', 3),
      opt('6.3', 'Mùi mạnh, phù hợp, rất hấp dẫn', 5),
      sub('6.4', 'Vị', 3),
      opt('6.4', 'Có vị lạ', 0),
      opt('6.4', 'Tương đối phù hợp với sản phẩm', 1),
      opt('6.4', 'Phù hợp với sản phẩm', 2),
      opt('6.4', 'Phù hợp với sản phẩm, "ấn tượng", hấp dẫn', 3),
      ...uniquenessCrit('7', 'inline-hint'),
      ...stdAnnouncementCrit('8', 'CÔNG BỐ CHẤT LƯỢNG SẢN PHẨM'),
      ...qualityAssuranceCrit('9', 'chế biến, đóng gói'),
      ...globalOpportunityCrit('10', [1, 3, 5]),
    ],
  });

export const CRITERIA_SET_18_HERBAL_FUNCTIONAL_PRODUCTS: StaticCriteriaSetConfig =
  makeStaticSetConfig({
    order: 18,
    categoryKey: 'herbal-functional-products',
    categoryAliases: [
      'Thực phẩm chức năng, thuốc dược liệu, thuốc cổ truyền',
      'Bộ sản phẩm: Thực phẩm chức năng, thuốc dược liệu, thuốc cổ truyền',
    ],
    title: '18. Bộ sản phẩm: Thực phẩm chức năng, thuốc dược liệu, thuốc cổ truyền',
    groupSubtitle:
      '(Sản phẩm: Dược liệu. Nhóm: Thực phẩm chức năng, thuốc từ dược liệu, thuốc cổ truyền)',
    disqualificationNote: DISQ_18_FUNCTIONAL,
    rows: [
      SECTION_A,
      crit('1', 'TỔ CHỨC SẢN XUẤT', 18),
      ...rawMaterial1_1({ firstStar: true, includeImportedNote: true }),
      sub('1.2', 'Vùng nguyên liệu được cấp chứng nhận chất lượng', 2),
      opt('1.2', 'Không được cấp giấy chứng nhận chất lượng', 0),
      opt(
        '1.2',
        'Được cấp giấy chứng nhận chất lượng theo tiêu chuẩn quốc gia (VietGAP, hữu cơ,...)',
        1,
      ),
      opt(
        '1.2',
        'Được cấp giấy chứng nhận chất lượng theo tiêu chuẩn quốc tế (GACP-WHO, GlobalGAP, hữu cơ-Organic,...)',
        2,
      ),
      sub('1.3', 'Gia tăng giá trị', 3),
      opt('1.3', 'Phân loại, sơ chế', 0),
      opt('1.3', 'Chế biến đơn giản', 1),
      opt('1.3', 'Chế biến', 2),
      opt(
        '1.3',
        'Chế biến sâu từ vùng nguyên liệu địa phương (tạo ra sản phẩm chất lượng cao theo nhu cầu của thị trường)',
        3,
      ),
      ...capacityRows('1.4', true),
      ...chainRows('1.5'),
      ...envRows('1.6'),
      ...techRows('1.7'),
      crit('2', 'PHÁT TRIỂN SẢN PHẨM', 10),
      sub('2.1', 'Nguồn gốc ý tưởng sản phẩm', 3),
      opt('2.1', 'Sản phẩm được sản xuất phổ biến ở nhiều tỉnh, thành phố', 0),
      opt(
        '2.1',
        'Sản phẩm được sản xuất phổ biến ở nhiều tỉnh, thành phố nhưng có chất lượng nổi trội, khác biệt do điều kiện về nguyên liệu, kỹ thuật truyền thống',
        1,
      ),
      opt(
        '2.1',
        'Sản phẩm được sản xuất ở nhiều nơi trên địa bàn, là sản phẩm đặc trưng của tỉnh, có chất lượng nổi trội/sản phẩm mới được chế biến từ nguyên liệu đặc trưng của địa phương',
        2,
      ),
      opt(
        '2.1',
        'Sản phẩm là đặc sản, truyền thống, chỉ sản xuất trên địa bàn của xã, có chất lượng đặc sắc, thương mại gắn với chỉ dẫn nguồn gốc địa lý hoặc sản phẩm mới được chế biến từ nguyên liệu đặc trưng của địa phương, được thương mại ổn định ít nhất 36 tháng ',
        3,
      ),
      ...devPackagingAndLabelRows(),
      ...communitySection3(),
      ...sectionBRows({ inline4_2Hint: true }),
      SECTION_C,
      crit('6', 'CHẤT LƯỢNG AN TOÀN THỰC PHẨM', 5),
      opt(
        '6',
        'Có giấy chứng nhận cơ sở đủ điều kiện an toàn sản xuất sản phẩm (GMP đối với thực phẩm chức năng hoặc tương đương) theo đúng quy định (do cơ quan có thẩm quyền cấp, còn hiệu lực).***',
        1,
      ),
      opt(
        '6',
        'Có giấy chứng nhận cơ sở đủ điều kiện an toàn sản xuất sản phẩm (GMP đối với thực phẩm chức năng hoặc tương đương) theo đúng quy định (do cơ quan có thẩm quyền cấp, còn hiệu lực) và được kiểm tra, đánh giá của cơ quan có thẩm quyền sau cấp giấy.',
        3,
      ),
      opt(
        '6',
        'Có giấy chứng nhận cơ sở đủ điều kiện an toàn sản xuất sản phẩm (GMP đối với thực phẩm chức năng hoặc tương đương) theo đúng quy định (do cơ quan có thẩm quyền cấp, còn hiệu lực); được kiểm tra, đánh giá của cơ quan có thẩm quyền sau cấp giấy và có tài liệu chứng minh áp dụng dây chuyền sản xuất tiên tiến, hiện đại.',
        5,
      ),
      crit('7', 'CÔNG BỐ CHẤT LƯỢNG SẢN PHẨM', 4),
      opt(
        '7',
        'Có Bản đăng ký công bố chất lượng sản phẩm; ghi nhãn sản phẩm; quảng cáo sản phẩm (nếu có) theo đúng quy định (do cơ quan có thẩm quyền cấp, còn hiệu lực)',
        2,
      ),
      opt(
        '7',
        'Có Bản đăng ký công bố chất lượng sản phẩm; ghi nhãn sản phẩm; quảng cáo thực phẩm (nếu có) theo đúng quy định (do cơ quan có thẩm quyền cấp, còn hiệu lực) và có đủ hồ sơ lưu trữ theo đúng quy định.',
        4,
      ),
      crit('8', 'SỰ TIỆN LỢI KHI SỬ DỤNG, BẢO QUẢN', 5),
      opt('8', 'Không tiện lợi', 0),
      opt('8', 'Tương đối tiện lợi', 1),
      opt('8', 'Tiện lợi', 3),
      opt('8', 'Rất tiện lợi', 5),
      crit(
        '9',
        'HIỆU QUẢ SỬ DỤNG',
        3,
        '(Sử dụng trực tiếp sản phẩm hoặc thông qua tài liệu chính thống/kết quả nghiên cứu, minh chứng người sử dụng)',
      ),
      opt('9', 'Thấp, không rõ', 0),
      opt('9', 'Có hiệu quả tương đối rõ', 1),
      opt('9', 'Hiệu quả tốt', 2),
      opt('9', 'Hiệu quả rất tốt', 3),
      crit('10', 'KIỂM TRA ĐỊNH KỲ', 3, '(Hồ sơ kiểm tra định kỳ các chỉ tiêu an toàn)'),
      opt(
        '10',
        'Có kết quả kiểm nghiệm các chỉ tiêu an toàn sản phẩm trong hồ sơ Bản đăng ký công bố chất lượng sản phẩm theo quy định.',
        1,
      ),
      opt(
        '10',
        'Có kết quả kiểm nghiệm các chỉ tiêu an toàn sản phẩm trong hồ sơ Bản đăng ký công bố chất lượng sản phẩm theo quy định và kết quả kiểm nghiệm định kỳ các chỉ tiêu an toàn sản phẩm đối với sản phẩm theo quy định.',
        3,
      ),
      ...uniquenessCrit('11', 'inline-hint'),
      crit('12', 'ĐẢM BẢO CHẤT LƯỢNG SẢN PHẨM', 3),
      opt('12', 'Không có hoạt động kiểm soát chất lượng sản phẩm', 0),
      opt('12', 'Có kế hoạch kiểm soát nội bộ chất lượng sản phẩm', 1),
      opt('12', 'Có kế hoạch kiểm soát nội bộ gắn với truy xuất nguồn gốc theo quy định', 3),
      ...usageGuideCrit('13', { includeSideEffectsSuffix: false }),
      ...globalOpportunityCrit('14', [1, 3, 5]),
    ],
  });

export const CRITERIA_SET_19_HERBAL_COSMETICS: StaticCriteriaSetConfig = makeStaticSetConfig({
  order: 19,
  categoryKey: 'herbal-cosmetics',
  categoryAliases: [
    'Mỹ phẩm có thành phần từ dược liệu',
    'Bộ sản phẩm: Mỹ phẩm có thành phần từ dược liệu',
  ],
  title: '19. Bộ sản phẩm: Mỹ phẩm có thành phần từ dược liệu',
  groupSubtitle: '(Sản phẩm: Dược liệu. Nhóm: Mỹ phẩm)',
  disqualificationNote: DISQ_19_COSMETICS,
  rows: [
    SECTION_A,
    crit('1', 'TỔ CHỨC SẢN XUẤT', 17),
    ...rawMaterial1_1({ pointsTuple: [1, 2, 4], firstStar: true, includeImportedNote: true }),
    sub('1.2', 'Gia tăng giá trị', 3),
    opt('1.2', 'Phân loại, sơ chế', 0),
    opt('1.2', 'Chế biến đơn giản', 1),
    opt('1.2', 'Chế biến', 2),
    opt(
      '1.2',
      'Chế biến sâu từ vùng nguyên liệu địa phương (tạo ra sản phẩm chất lượng cao theo nhu cầu của thị trường)',
      3,
    ),
    ...capacityRows('1.3', true),
    ...chainRows('1.4'),
    ...envRows('1.5'),
    ...techRows('1.6'),
    crit('2', 'PHÁT TRIỂN SẢN PHẨM', 11),
    ...beverageOrigin2_1(true),
    ...devPackagingAndLabelRows({
      customOpt1LabelFor2_3:
        'Đơn đăng ký nhãn hiệu đã được cơ quan có thẩm quyền chấp nhận hoặc công bố (đã qua vòng thẩm định hình thức)***',
    }),
    ...communitySection3(),
    ...sectionBRows({ inline4_2Hint: true }),
    SECTION_C,
    crit('6', 'CÔNG BỐ CHẤT LƯỢNG', 5),
    opt('6', 'Không có hồ sơ công bố tiêu chuẩn sản phẩm', 0),
    opt('6', 'Có hồ sơ công bố tiêu chuẩn sản phẩm', 1),
    opt(
      '6',
      'Có hồ sơ công bố tiêu chuẩn sản phẩm; tiêu chuẩn nguyên liệu/tiêu chuẩn bao bì sản phẩm',
      3,
    ),
    opt(
      '6',
      'Có hồ sơ công bố tiêu chuẩn sản phẩm; tiêu chuẩn nguyên liệu; tiêu chuẩn bao bì; phiếu kiểm nghiệm theo tiêu chuẩn tại cơ quan kiểm nghiệm độc lập',
      5,
    ),
    note(NOTE_6_COSMETICS_DISQ),
    ...herbalCommonPartC_7to14({
      includeSafetyCrit10: false,
      usageHasSideEffectsSuffix: true,
      usageAliasWithoutSuffix: true,
    }),
  ],
});

export const CRITERIA_SET_20_ESSENTIAL_OILS_AND_HERBS: StaticCriteriaSetConfig =
  makeStaticSetConfig({
    order: 20,
    categoryKey: 'essential-oils-and-herbs',
    categoryAliases: ['Tinh dầu và dược liệu khác', 'Bộ sản phẩm: Tinh dầu và dược liệu khác'],
    title: '20. Bộ sản phẩm: Tinh dầu và dược liệu khác',
    // Sửa lỗi in gốc trên PDF ("Dược dược khác") -> "Dược liệu khác" theo AC #142
    groupSubtitle: '(Sản phẩm: Dược liệu. Nhóm: Dược liệu khác)',
    disqualificationNote: DISQ_20_OILS_HERBS,
    rows: [
      SECTION_A,
      crit('1', 'TỔ CHỨC SẢN XUẤT', 17),
      ...rawMaterial1_1({ pointsTuple: [1, 2, 4], firstStar: true, includeImportedNote: true }),
      sub('1.2', 'Gia tăng giá trị', 3),
      opt('1.2', 'Phân loại, sơ chế', 0),
      opt('1.2', 'Chế biến đơn giản', 1),
      opt('1.2', 'Chế biến', 2),
      opt(
        '1.2',
        'Chế biến sâu từ vùng nguyên liệu địa phương (tạo ra sản phẩm chất lượng cao theo nhu cầu của thị trường)',
        3,
      ),
      ...capacityRows('1.3', true),
      ...chainRows('1.4'),
      ...envRows('1.5'),
      ...techRows('1.6'),
      crit('2', 'PHÁT TRIỂN SẢN PHẨM', 11),
      ...beverageOrigin2_1(true),
      ...devPackagingAndLabelRows({ labelingAliasOnOpt1: true }),
      ...communitySection3(),
      ...sectionBRows({ inline4_2Hint: true }),
      SECTION_C,
      crit('6', 'CÔNG BỐ CHẤT LƯỢNG', 5),
      opt('6', 'Có hồ sơ công bố tiêu chuẩn sản phẩm', 1),
      opt('6', 'Có hồ sơ công bố tiêu chuẩn sản phẩm; tiêu chuẩn nguyên liệu', 3),
      opt(
        '6',
        'Có hồ sơ công bố tiêu chuẩn sản phẩm; tiêu chuẩn nguyên liệu; phiếu kiểm nghiệm theo tiêu chuẩn tại cơ quan kiểm nghiệm độc lập',
        5,
      ),
      note(NOTE_6_OILS_DISQ),
      ...herbalCommonPartC_7to14({
        includeSafetyCrit10: true,
        usageHasSideEffectsSuffix: true,
        omitBrcOnTopAlias: true,
        customUniquenessHint:
          'Chất lượng (mùi thơm, màu sắc, chất lượng sử dụng...): Có nét riêng, khác biệt, có dấu hiệu nhận biết rõ ràng so với sản phẩm khác, tiềm năng thành thương hiệu của địa phương',
      }),
    ],
  });

export const CRITERIA_SET_21_HANDICRAFT: StaticCriteriaSetConfig = makeStaticSetConfig({
  order: 21,
  categoryKey: 'handicraft',
  categoryAliases: [
    'Thủ công mỹ nghệ',
    'Thủ công mỹ nghệ gia dụng, trang trí',
    'Bộ sản phẩm: Thủ công mỹ nghệ gia dụng, trang trí',
  ],
  title: '21. Bộ sản phẩm: Thủ công mỹ nghệ gia dụng, trang trí',
  groupSubtitle: '(Sản phẩm: Thủ công mỹ nghệ, Nhóm: Thủ công mỹ nghệ gia dụng, trang trí)',
  disqualificationNote: DISQ_CRAFT_AND_ORNAMENTAL,
  rows: [
    SECTION_A,
    crit('1', 'TỔ CHỨC SẢN XUẤT', 19),
    ...rawMaterial1_1({ pointsTuple: [1, 2, 4], firstStar: true, includeImportedNote: false }),
    sub('1.2', 'Gia tăng giá trị', 3),
    opt('1.2', 'Phân loại, chế tác giản đơn', 1),
    opt('1.2', 'Chế tác/tạo dựng gắn với kỹ năng nghề truyền thống', 2),
    opt(
      '1.2',
      'Ứng dụng công nghệ phù hợp gắn với kỹ năng nghề truyền thống, tạo ra sản phẩm tinh xảo, chất lượng cao hơn',
      3,
    ),
    ...capacityRows('1.3', true),
    ...chainRows('1.4', 4),
    ...envRows('1.5', 4),
    ...techRows('1.6'),
    crit('2', 'PHÁT TRIỂN SẢN PHẨM', 9),
    ...beverageOrigin2_1(true),
    sub('2.2', 'Bao bì, ghi nhãn sản phẩm', 4),
    opt('2.2', 'Có nhãn, ghi nhãn hàng hóa đầy đủ, theo đúng quy định***', 1),
    opt(
      '2.2',
      'Ghi nhãn hàng hóa đầy đủ, đúng quy định và thể hiện được thông điệp câu chuyện sản phẩm (hình ảnh hoặc lời giới thiệu)',
      3,
    ),
    opt(
      '2.2',
      'Ghi nhãn hàng hóa đầy đủ, đúng quy định, đẹp và thể hiện được thông điệp câu chuyện sản phẩm (hình ảnh hoặc lời giới thiệu) và có mã truy xuất nguồn gốc điện tử',
      4,
    ),
    ...craftBilingual2_3(),
    ...communitySection3(),
    ...sectionBRows({ inline4_2Hint: true }),
    SECTION_C,
    crit('6', 'CÁC CHỈ TIÊU', 21),
    sub('6.1', 'Mức độ tinh xảo/sắc nét của sản phẩm', 5),
    opt('6.1', 'Không khéo léo/nhã nhặn, không thể bán được', 0),
    opt('6.1', 'Khá khéo léo/nhã nhặn, có thể bán được', 1),
    opt('6.1', 'Khéo léo/nhã nhặn, có thể bán được, có giá trị mỹ thuật, kỹ thuật', 3),
    opt(
      '6.1',
      'Tinh xảo, có giá trị mỹ thuật, kỹ thuật, có thể bán được trong các cửa hàng lớn và xuất khẩu',
      5,
    ),
    sub('6.2', 'Thiết kế độc đáo', 5),
    opt('6.2', 'Phong cách thiết kế phổ biến', 1),
    opt('6.2', 'Phong cách độc đáo riêng, nhưng là dạng thông thường', 3),
    opt('6.2', `Phong cách độc đáo riêng, thể hiện trí tuệ địa phương${NOTE_IP_VIOLATION_OPT}`, 5, {
      italicParts: [NOTE_IP_VIOLATION_OPT.trimStart()],
    }),
    sub('6.3', 'Các yếu tố tích hợp lên giá trị của sản phẩm', 3, {
      hint: '(Kiểu dáng, hoa văn hài hòa, cân đối; màu sắc đều, đẹp mắt; kết cấu cân đối, chắc chắn, bền vững; kích thước, tỷ lệ phù hợp;...)',
    }),
    opt('6.3', 'Không thể hiện rõ nét về giá trị sản phẩm', 0),
    opt('6.3', 'Giá trị sản phẩm được tích hợp hài hòa, phù hợp', 1),
    opt('6.3', 'Giá trị sản phẩm được tích hợp hài hòa, phù hợp các yếu tố văn hóa, dân tộc', 2),
    opt(
      '6.3',
      'Giá trị sản phẩm được tích hợp hài hòa, phù hợp các yếu tố văn hóa, dân tộc truyền thống, hình thành sản phẩm đặc trưng',
      3,
    ),
    sub('6.4', 'Các tính năng của sản phẩm', 3, {
      hint: '(Giá trị sử dụng của sản phẩm: Tranh ảnh trang trí; túi đựng mỹ phẩm; lắc tay;...)',
    }),
    opt('6.4', 'Sản phẩm không có các tính năng cơ bản', 0),
    opt('6.4', 'Sản phẩm có đủ các tính năng cơ bản để bán ở thị trường địa phương', 1),
    opt('6.4', 'Sản phẩm có đủ các tính năng cơ bản để bán ở thị trường trong nước', 2),
    opt('6.4', 'Sản phẩm có đủ các tính năng cơ bản để xuất khẩu', 3),
    sub('6.5', 'Chất lượng của nguyên liệu/thành phần', 5),
    opt(
      '6.5',
      'Nguyên liệu/thành phần không rõ nguồn gốc, không bảo đảm an toàn theo quy định pháp luật hoặc vi phạm quy định về bảo vệ môi trường, khai thác tài nguyên.',
      0,
    ),
    opt(
      '6.5',
      'Vật liệu/nguyên liệu xanh, thân thiện môi trường, có giá trị bảo tồn đa dạng sinh học, cải thiện sinh kế cho người dân',
      3,
    ),
    opt(
      '6.5',
      'Vật liệu/nguyên liệu xanh, thân thiện môi trường, có giá trị bảo tồn đa dạng sinh học, cải thiện sinh kế cho người dân, có chứng chỉ quản lý vùng nguyên liệu bền vững',
      5,
    ),
    crit(
      '7',
      'CÔNG BỐ CHẤT LƯỢNG SẢN PHẨM',
      4,
      'Áp dụng bắt buộc đối với các sản phẩm phải công bố chất lượng theo quy định; khuyến khích các sản phẩm còn lại để nâng cao chất lượng sản phẩm.',
    ),
    opt('7', 'Có công bố chất lượng sản phẩm***', 1),
    opt(
      '7',
      'Có công bố chất lượng sản phẩm theo quy định (trường hợp sản phẩm có quy chuẩn kỹ thuật quốc gia thì bắt buộc áp dụng) và áp dụng các tiêu chuẩn quốc gia',
      2,
    ),
    opt('7', 'Có công bố chất lượng sản phẩm theo quy định và áp dụng các tiêu chuẩn quốc tế', 4),
    note(
      'Ghi chú: Bản Tiêu chuẩn sản phẩm phải có phiếu kiểm nghiệm các chỉ tiêu an toàn thực phẩm',
    ),
    ...qualityAssuranceCrit('8', 'chế biến, đóng gói', { omitBrc: true }),
    ...globalOpportunityCrit('9', [1, 3, 5]),
  ],
});

export const CRITERIA_SET_22_TEXTILES_APPAREL: StaticCriteriaSetConfig = makeStaticSetConfig({
  order: 22,
  categoryKey: 'textiles-apparel',
  categoryAliases: ['Vải, may mặc', 'Bộ sản phẩm: Vải, may mặc'],
  title: '22. Bộ sản phẩm: Vải, may mặc',
  groupSubtitle: '(Sản phẩm: Hàng thủ công mỹ nghệ. Nhóm: Vải, may mặc)',
  disqualificationNote: DISQ_CRAFT_AND_ORNAMENTAL,
  rows: [
    SECTION_A,
    crit('1', 'TỔ CHỨC SẢN XUẤT', 18),
    ...rawMaterial1_1({ pointsTuple: [1, 2, 4], firstStar: true, includeImportedNote: false }),
    sub('1.2', 'Gia tăng giá trị', 3),
    opt('1.2', 'Phân loại, chế tác giản đơn', 1),
    opt('1.2', 'Chế tác/tạo dựng gắn với kỹ năng nghề truyền thống', 2),
    opt(
      '1.2',
      'Ứng dụng công nghệ phù hợp gắn với kỹ năng nghề truyền thống, tạo ra sản phẩm tinh xảo, chất lượng cao hơn',
      3,
    ),
    ...capacityRows('1.3', true),
    ...chainRows('1.4', 4),
    ...envRows('1.5'),
    ...techRows('1.6'),
    crit('2', 'PHÁT TRIỂN SẢN PHẨM', 10),
    sub('2.1', 'Nguồn gốc ý tưởng sản phẩm', 4),
    opt('2.1', 'Sản phẩm được sản xuất phổ biến ở nhiều tỉnh, thành phố', 0),
    opt(
      '2.1',
      'Sản phẩm được sản xuất phổ biến ở nhiều tỉnh, thành phố nhưng có chất lượng nổi trội, khác biệt do điều kiện về nguyên liệu, kỹ thuật truyền thống',
      1,
      {
        matchAliases: [
          'Sản phẩm được sản xuất phổ biến ở nhiều tỉnh, thành phố nhưng có chất lượng nổi trội, khác biệt do điều kiện về nguyên liệu, kỹ thuật truyền thông',
        ],
      },
    ),
    opt(
      '2.1',
      'Sản phẩm được sản xuất ở nhiều nơi trên địa bàn, là sản phẩm đặc trưng của tỉnh, có chất lượng nổi trội/sản phẩm mới được chế biến từ nguyên liệu đặc trưng của địa phương',
      2,
    ),
    opt(
      '2.1',
      'Sản phẩm là đặc sản, truyền thống, chỉ sản xuất trên địa bàn của xã, có chất lượng đặc sắc, thương mại gắn với chỉ dẫn nguồn gốc địa lý hoặc sản phẩm mới được chế biến từ nguyên liệu đặc trưng của địa phương, được thương mại ổn định ít nhất 36 tháng ',
      4,
    ),
    sub('2.2', 'Bao bì, ghi nhãn sản phẩm', 5),
    opt('2.2', 'Có nhãn, ghi nhãn hàng hóa đầy đủ, theo đúng quy định***', 1),
    opt(
      '2.2',
      'Ghi nhãn hàng hóa đầy đủ, đúng quy định và thể hiện được thông điệp câu chuyện sản phẩm (hình ảnh hoặc lời giới thiệu)',
      3,
    ),
    opt(
      '2.2',
      'Ghi nhãn hàng hóa đầy đủ, đúng quy định, đẹp và thể hiện được thông điệp câu chuyện sản phẩm (hình ảnh hoặc lời giới thiệu) và có mã truy xuất nguồn gốc điện tử',
      5,
    ),
    ...craftBilingual2_3(),
    ...communitySection3(),
    ...sectionBRows({ inline4_2Hint: true }),
    SECTION_C,
    crit('6', 'CÁC CHỈ TIÊU', 24),
    sub('6.1', 'Mức độ tinh xảo/sắc nét của sản phẩm', 5),
    opt('6.1', 'Không khéo léo/nhã nhặn, không thể bán được', 0),
    opt('6.1', 'Khá khéo léo/nhã nhặn, có thể bán được', 1),
    opt('6.1', 'Khéo léo/nhã nhặn, có thể bán được, có giá trị mỹ thuật, kỹ thuật', 3),
    opt(
      '6.1',
      'Tinh xảo, có giá trị mỹ thuật, kỹ thuật, có thể bán được trong các cửa hàng lớn và xuất khẩu',
      5,
    ),
    sub('6.2', 'Thiết kế độc đáo', 5, {
      hint: '(Chất lượng: Có nét riêng, khác biệt, không lẫn với sản phẩm khác, ...)',
    }),
    opt('6.2', 'Phong cách thiết kế phổ biến', 1),
    opt('6.2', 'Phong cách độc đáo riêng, nhưng là dạng thông thường', 3),
    opt('6.2', `Phong cách độc đáo riêng, thể hiện trí tuệ địa phương${NOTE_IP_VIOLATION_OPT}`, 5, {
      italicParts: [NOTE_IP_VIOLATION_OPT.trimStart()],
    }),
    sub('6.3', 'Các yếu tố tích hợp lên giá trị của sản phẩm', 5, {
      hint: '(Kiểu dáng, hoa văn hài hòa, cân đối; màu sắc đều, đẹp mắt; kết cấu cân đối, chắc chắn, bền vững; kích thước, tỷ lệ phù hợp;...)',
    }),
    opt('6.3', 'Không thể hiện rõ nét về giá trị sản phẩm', 0),
    opt('6.3', 'Giá trị sản phẩm được tích hợp hài hòa, phù hợp', 1),
    opt('6.3', 'Giá trị sản phẩm được tích hợp hài hòa, phù hợp các yếu tố văn hóa, dân tộc', 3),
    opt(
      '6.3',
      'Giá trị sản phẩm được tích hợp hài hòa, phù hợp các yếu tố văn hóa, dân tộc truyền thống, hình thành sản phẩm đặc trưng',
      5,
    ),
    sub('6.4', 'Các tính năng của sản phẩm', 4, {
      hint: '(Giá trị sử dụng của sản phẩm: Tranh ảnh trang trí; túi đựng mỹ phẩm; lắc tay;...)',
    }),
    opt('6.4', 'Sản phẩm không có các tính năng cơ bản', 0),
    opt('6.4', 'Sản phẩm có đủ các tính năng cơ bản để bán ở thị trường địa phương', 1),
    opt('6.4', 'Sản phẩm có đủ các tính năng cơ bản để bán ở thị trường trong nước', 2),
    opt('6.4', 'Sản phẩm có đủ các tính năng cơ bản để xuất khẩu', 4),
    sub('6.5', 'Chất lượng của nguyên liệu/thành phần', 5),
    opt(
      '6.5',
      'Nguyên liệu/thành phần không rõ nguồn gốc, không bảo đảm an toàn theo quy định pháp luật hoặc vi phạm quy định về bảo vệ môi trường, khai thác tài nguyên',
      0,
    ),
    opt(
      '6.5',
      'Vật liệu/nguyên liệu xanh, thân thiện môi trường, có giá trị bảo tồn đa dạng sinh học, cải thiện sinh kế cho đồng bào dân tộc',
      3,
    ),
    opt(
      '6.5',
      'Vật liệu/nguyên liệu xanh, thân thiện môi trường, có giá trị bảo tồn đa dạng sinh học, cải thiện sinh kế cho đồng bào dân tộc, có chứng chỉ quản lý vùng nguyên liệu bền vững',
      5,
    ),
    crit('7', 'CÔNG BỐ CHẤT LƯỢNG SẢN PHẨM', 3),
    opt('7', 'Có công bố chất lượng sản phẩm***', 1),
    opt(
      '7',
      'Có công bố chất lượng sản phẩm theo quy định (trường hợp sản phẩm có quy chuẩn kỹ thuật quốc gia thì bắt buộc áp dụng) và áp dụng các tiêu chuẩn quốc gia',
      2,
    ),
    opt('7', 'Có công bố chất lượng sản phẩm theo quy định và áp dụng các tiêu chuẩn quốc tế', 3),
    crit(
      '8',
      'HƯỚNG DẪN SỬ DỤNG ĐỂ ĐẢM BẢO SẢN PHẨM CÓ CHẤT LƯỢNG TỐT NHẤT CHO NGƯỜI TIÊU DÙNG',
      3,
    ),
    opt('8', 'Có hướng dẫn sử dụng sản phẩm đơn giản', 1),
    opt('8', 'Có hướng dẫn sử dụng chi tiết, cụ thể để sử dụng đúng tính năng của sản phẩm', 2),
    opt(
      '8',
      'Có hướng dẫn sử dụng chi tiết, cụ thể để sử dụng đúng tính năng của sản phẩm, phát huy các giá trị văn hóa, chất lượng sản phẩm',
      3,
    ),
    ...globalOpportunityCrit('9', [1, 3, 5]),
  ],
});

export const CRITERIA_SET_23_FLOWERS: StaticCriteriaSetConfig = makeStaticSetConfig({
  order: 23,
  categoryKey: 'flowers',
  categoryAliases: ['Hoa', 'Bộ sản phẩm: Hoa'],
  title: '23. Bộ sản phẩm: Hoa',
  groupSubtitle: '(Sản phẩm: Sinh vật cảnh)',
  disqualificationNote: DISQ_CRAFT_AND_ORNAMENTAL,
  rows: [
    SECTION_A,
    crit('1', 'TỔ CHỨC SẢN XUẤT', 19),
    sub('1.1', 'Nguồn gốc sản phẩm', 4),
    note('Yêu cầu: 100% sản phẩm được trồng trên địa bàn cấp tỉnh'),
    opt('1.1', 'Có sản phẩm được trồng trên địa bàn cấp xã, nhưng tỷ lệ dưới 50%', 1),
    opt('1.1', 'Sản phẩm được trồng trên địa bàn cấp xã từ 50% đến dưới 75%', 2),
    opt('1.1', 'Sản phẩm được trồng trên địa bàn cấp xã từ 75% đến 100%', 4),
    sub('1.2', 'Gia tăng giá trị', 4),
    opt('1.2', 'Sơ chế (làm sạch, phân loại, đóng gói...) thủ công', 1),
    opt('1.2', 'Ứng dụng máy móc trong đóng gói, bảo quản sản phẩm', 2),
    opt(
      '1.2',
      'Ứng dụng công nghệ cao trong sơ chế, bảo quản (nâng cao chất lượng sản phẩm/kéo dài thời gian bảo quản và giữ chất lượng ổn định trong quá trình bảo quản...)',
      4,
    ),
    ...capacityRows('1.3', true),
    ...chainRows('1.4', 4),
    ...envRows('1.5'),
    ...techRows('1.6'),
    crit('2', 'PHÁT TRIỂN SẢN PHẨM', 9),
    sub('2.1', 'Nguồn gốc ý tưởng sản phẩm', 5),
    opt('2.1', 'Sản phẩm được sản xuất phổ biến ở nhiều tỉnh, thành phố', 0),
    opt(
      '2.1',
      'Sản phẩm được sản xuất phổ biến ở nhiều tỉnh, thành phố nhưng có chất lượng nổi trội, khác biệt do điều kiện về nguyên liệu, kỹ thuật truyền thống',
      1,
    ),
    opt(
      '2.1',
      'Sản phẩm được sản xuất ở nhiều nơi trên địa bàn, là sản phẩm đặc trưng của tỉnh, có chất lượng nổi trội/sản phẩm mới được chế biến từ nguyên liệu đặc trưng của địa phương',
      3,
    ),
    opt(
      '2.1',
      'Sản phẩm là đặc sản, truyền thống, chỉ sản xuất trên địa bàn của xã, có chất lượng đặc sắc, thương mại gắn với chỉ dẫn nguồn gốc địa lý hoặc sản phẩm mới được chế biến từ nguyên liệu đặc trưng của địa phương, được thương mại ổn định ít nhất 36 tháng ',
      5,
    ),
    sub('2.2', 'Bao bì, ghi nhãn sản phẩm', 4),
    opt('2.2', 'Có nhãn, ghi nhãn hàng hóa đầy đủ, theo đúng quy định***', 1),
    opt(
      '2.2',
      'Ghi nhãn hàng hóa đầy đủ, đúng quy định và thể hiện được thông điệp câu chuyện sản phẩm (hình ảnh hoặc lời giới thiệu)',
      3,
    ),
    opt(
      '2.2',
      'Ghi nhãn hàng hóa đầy đủ, đúng quy định, đẹp và thể hiện được thông điệp câu chuyện sản phẩm (hình ảnh hoặc lời giới thiệu) và có mã truy xuất nguồn gốc điện tử',
      4,
    ),
    ...communitySection3(),
    ...sectionBRows({ inline4_2Hint: true }),
    SECTION_C,
    crit('6', 'CHẤT LƯỢNG SẢN PHẨM', 14),
    sub('6.1', 'Kích thước, hình dạng bề ngoài', 5),
    opt('6.1', 'Không đồng đều', 0),
    opt('6.1', 'Không đồng đều, chấp nhận được', 1),
    opt('6.1', 'Tương đối đồng đều', 2),
    opt('6.1', 'Đồng đều', 5),
    sub('6.2', 'Màu sắc', 5),
    // PDF gốc trang 132 ghi điểm 0; seed JSON có lỗi ghi nhận 1 -> giữ in 0 và khớp dbPoints: 1
    opt('6.2', 'Chấp nhận được', 0, { dbPoints: 1 }),
    opt('6.2', 'Phù hợp với đặc tính sản phẩm', 1),
    opt('6.2', 'Đẹp, bắt mắt so với đặc tính sản phẩm', 3),
    opt('6.2', 'Rất đẹp, bắt mắt và ấn tượng so với đặc tính sản phẩm', 5),
    sub('6.3', 'Thiết kế sản phẩm', 4, {
      hint: '(bao gói, chậu trồng, ...)',
      hintSameLine: true,
    }),
    opt('6.3', 'Thiết kế sản phẩm đơn giản, phổ biến', 1),
    opt('6.3', 'Thiết kế đẹp, phù hợp với sản phẩm', 2),
    opt('6.3', 'Thiết kế ấn tượng, sử dụng vật liệu thân thiện môi trường', 4),
    ...uniquenessCrit('7', 'inline-hint', {
      customHint:
        'Chất lượng (màu sắc, mùi thơm,...): Có nét riêng, khác biệt, có dấu hiệu nhận biết rõ ràng so với sản phẩm khác, tiềm năng thành thương hiệu của địa phương',
      pointsTuple: [2, 4, 6, 8],
    }),
    crit('8', 'ĐẢM BẢO CHẤT LƯỢNG SẢN PHẨM', 4),
    opt('8', 'Không có hoạt động kiểm soát chất lượng sản phẩm', 0),
    opt('8', 'Có kế hoạch kiểm soát nội bộ chất lượng sản phẩm', 2),
    opt('8', 'Có kế hoạch kiểm soát nội bộ gắn với truy xuất nguồn gốc theo quy định***', 4),
    crit(
      '9',
      'HƯỚNG DẪN SỬ DỤNG ĐỂ ĐẢM BẢO SẢN PHẨM CÓ CHẤT LƯỢNG TỐT NHẤT CHO NGƯỜI TIÊU DÙNG',
      4,
    ),
    opt('9', 'Có hướng dẫn sử dụng sản phẩm đơn giản', 2),
    opt(
      '9',
      'Có hướng dẫn sử dụng chi tiết, cụ thể để kéo dài thời gian, duy trì chất lượng sản phẩm',
      4,
    ),
    ...globalOpportunityCrit('10', [1, 3, 5]),
  ],
});

export const CRITERIA_SET_24_ORNAMENTAL_PLANTS: StaticCriteriaSetConfig = makeStaticSetConfig({
  order: 24,
  categoryKey: 'ornamental-plants',
  categoryAliases: ['Cây cảnh', 'Bộ sản phẩm: Cây cảnh'],
  title: '24. Bộ sản phẩm: Cây cảnh',
  groupSubtitle: '(Sản phẩm: Sinh vật cảnh)',
  disqualificationNote: DISQ_CRAFT_AND_ORNAMENTAL,
  rows: [
    SECTION_A,
    crit('1', 'TỔ CHỨC SẢN XUẤT', 19),
    sub('1.1', 'Nguồn gốc sản phẩm', 4),
    note('Yêu cầu: 100% sản phẩm được trồng trên địa bàn cấp tỉnh'),
    opt('1.1', 'Có sản phẩm được trồng trên địa bàn cấp xã, nhưng tỷ lệ dưới 50%', 1),
    opt('1.1', 'Sản phẩm được trồng trên địa bàn cấp xã từ 50% đến dưới 75%', 2),
    opt('1.1', 'Sản phẩm được trồng trên địa bàn cấp xã từ 75% đến 100%', 4),
    sub('1.2', 'Gia tăng giá trị', 4),
    opt('1.2', 'Trồng, chăm sóc đơn giản', 1),
    opt('1.2', 'Trồng, chăm sóc, cắt tỉa', 2),
    opt('1.2', 'Trồng, chăm sóc, cắt tỉa, tạo dáng kỹ thuật tay nghề cao', 4),
    ...capacityRows('1.3', true),
    ...chainRows('1.4', 4),
    ...envRows('1.5'),
    ...techRows('1.6'),
    crit('2', 'PHÁT TRIỂN SẢN PHẨM', 9),
    sub('2.1', 'Nguồn gốc ý tưởng sản phẩm', 5),
    opt('2.1', 'Sản phẩm được sản xuất phổ biến ở nhiều tỉnh, thành phố', 0),
    opt(
      '2.1',
      'Sản phẩm được sản xuất phổ biến ở nhiều tỉnh, thành phố nhưng có chất lượng nổi trội, khác biệt do điều kiện về nguyên liệu, kỹ thuật truyền thống',
      1,
    ),
    opt(
      '2.1',
      'Sản phẩm được sản xuất ở nhiều nơi trên địa bàn, là sản phẩm đặc trưng của tỉnh, có chất lượng nổi trội/sản phẩm mới được chế biến từ nguyên liệu đặc trưng của địa phương',
      3,
    ),
    opt(
      '2.1',
      'Sản phẩm là đặc sản, truyền thống, chỉ sản xuất trên địa bàn của xã, có chất lượng đặc sắc, thương mại gắn với chỉ dẫn nguồn gốc địa lý hoặc sản phẩm mới được chế biến từ nguyên liệu đặc trưng của địa phương, được thương mại ổn định ít nhất 36 tháng ',
      5,
    ),
    sub('2.2', 'Phong cách, ghi nhãn sản phẩm', 4, {
      hint: '(tem, nhãn gắn trên sản phẩm)',
      hintSameLine: true,
    }),
    opt('2.2', 'Thông tin/thuyết minh về sản phẩm đầy đủ***', 1),
    opt(
      '2.2',
      'Thông tin/thuyết minh đầy đủ, thể hiện được thông điệp câu chuyện sản phẩm (hình ảnh hoặc lời giới thiệu)',
      3,
    ),
    opt(
      '2.2',
      'Thông tin/thuyết minh đầy đủ, ấn tượng, thể hiện được thông điệp câu chuyện sản phẩm (hình ảnh hoặc lời giới thiệu), có mã truy xuất nguồn gốc điện tử',
      4,
    ),
    ...communitySection3(),
    ...sectionBRows({ inline4_2Hint: true, custom4_1: ORNAMENTAL_4_1 }),
    SECTION_C,
    crit('6', 'CHẤT LƯỢNG SẢN PHẨM', 17),
    sub('6.1', 'Hình dáng so với loại sản phẩm', 5),
    opt('6.1', 'Trung bình', 1),
    opt('6.1', 'Đẹp, ấn tượng', 3),
    opt('6.1', 'Rất đẹp và ấn tượng', 5),
    sub('6.2', 'Màu sắc', 4),
    opt('6.2', 'Phù hợp với đặc tính sản phẩm', 1),
    opt('6.2', 'Đẹp, bắt mắt so với đặc tính sản phẩm', 2),
    opt('6.2', 'Rất đẹp, bắt mắt và ấn tượng so với đặc tính sản phẩm', 4),
    sub('6.3', 'Kiểu dáng, tạo hình, mỹ thuật', 5),
    opt('6.3', 'Tạo hình, kiểu dáng trung bình', 1),
    opt('6.3', 'Tạo hình, kiểu dáng khéo léo/đẹp mắt', 2),
    opt('6.3', 'Tạo hình, kiểu dáng khéo léo, có giá trị mỹ thuật, kỹ thuật', 3),
    opt(
      '6.3',
      'Tạo hình tinh xảo, có giá trị mỹ thuật, kỹ thuật, thể hiện thông điệp truyền tải',
      5,
    ),
    sub('6.4', 'Thiết kế sản phẩm', 3, {
      hint: '(chậu trồng, phụ kiện kèm theo...)',
      hintSameLine: true,
    }),
    opt('6.4', 'Thiết kế sản phẩm đơn giản, phổ biến', 1),
    opt('6.4', 'Thiết kế đẹp, phù hợp với sản phẩm', 2),
    opt('6.4', 'Thiết kế ấn tượng, sử dụng vật liệu thân thiện môi trường', 3),
    ...uniquenessCrit('7', 'inline-hint', {
      customHint:
        'Chất lượng: Có nét riêng, khác biệt, có dấu hiệu nhận biết rõ ràng so với sản phẩm khác, tiềm năng thành thương hiệu của địa phương',
      pointsTuple: [2, 4, 6, 9],
    }),
    crit('8', 'ĐẢM BẢO CHẤT LƯỢNG SẢN PHẨM', 4),
    opt('8', 'Không có hoạt động kiểm soát chất lượng sản phẩm', 0),
    opt('8', 'Có kế hoạch kiểm soát nội bộ chất lượng sản phẩm', 2),
    opt('8', 'Có kế hoạch kiểm soát nội bộ gắn với truy xuất nguồn gốc theo quy định***', 4),
    ...globalOpportunityCrit('9', [1, 3, 5]),
  ],
});

export const CRITERIA_SET_25_ORNAMENTAL_ANIMALS: StaticCriteriaSetConfig = makeStaticSetConfig({
  order: 25,
  categoryKey: 'ornamental-animals',
  categoryAliases: ['Động vật cảnh', 'Bộ sản phẩm: Động vật cảnh'],
  title: '25. Bộ sản phẩm: Động vật cảnh',
  groupSubtitle: '(Sản phẩm: Sinh vật cảnh)',
  disqualificationNote: DISQ_CRAFT_AND_ORNAMENTAL,
  rows: [
    SECTION_A,
    crit('1', 'TỔ CHỨC SẢN XUẤT', 19),
    sub('1.1', 'Nguồn gốc sản phẩm', 4),
    note('Yêu cầu: 100% sản phẩm được nuôi trên địa bàn cấp tỉnh'),
    opt('1.1', 'Có sản phẩm được nuôi trên địa bàn cấp xã, nhưng tỷ lệ dưới 50%', 1),
    opt('1.1', 'Sản phẩm được nuôi trên địa bàn cấp xã từ 50% đến dưới 75%', 2),
    opt('1.1', 'Sản phẩm được nuôi trên địa bàn cấp xã từ 75% đến 100%', 4),
    sub('1.2', 'Gia tăng giá trị', 4),
    opt('1.2', 'Nuôi, chăm sóc đơn giản', 1),
    opt('1.2', 'Nuôi, chăm sóc, lựa chọn', 2),
    opt('1.2', 'Nuôi, chăm sóc, lựa chọn với kỹ thuật tay nghề cao', 4),
    ...capacityRows('1.3', true),
    ...chainRows('1.4', 4),
    ...envRows('1.5'),
    ...techRows('1.6'),
    crit('2', 'PHÁT TRIỂN SẢN PHẨM', 9),
    sub('2.1', 'Nguồn gốc ý tưởng sản phẩm', 5),
    opt('2.1', 'Sản phẩm được sản xuất phổ biến ở nhiều tỉnh, thành phố', 0),
    opt(
      '2.1',
      'Sản phẩm được sản xuất phổ biến ở nhiều tỉnh, thành phố nhưng có chất lượng nổi trội, khác biệt do điều kiện về nguyên liệu, kỹ thuật truyền thống',
      1,
    ),
    opt(
      '2.1',
      'Sản phẩm được sản xuất ở nhiều nơi trên địa bàn, là sản phẩm đặc trưng của tỉnh, có chất lượng nổi trội/sản phẩm mới được chế biến từ nguyên liệu đặc trưng của địa phương',
      3,
    ),
    opt(
      '2.1',
      'Sản phẩm là đặc sản, truyền thống, chỉ sản xuất trên địa bàn của xã, có chất lượng đặc sắc, thương mại gắn với chỉ dẫn nguồn gốc địa lý ',
      5,
    ),
    sub('2.2', 'Phong cách, ghi nhãn sản phẩm', 4, {
      hint: '(tem, nhãn gắn trên sản phẩm)',
      hintSameLine: true,
    }),
    opt('2.2', 'Thông tin/thuyết minh về sản phẩm đầy đủ***', 1),
    opt(
      '2.2',
      'Thông tin/thuyết minh đầy đủ, thể hiện được thông điệp câu chuyện sản phẩm (hình ảnh hoặc lời giới thiệu)',
      3,
    ),
    opt(
      '2.2',
      'Thông tin/thuyết minh đầy đủ, ấn tượng, thể hiện được thông điệp câu chuyện sản phẩm (hình ảnh hoặc lời giới thiệu), có mã truy xuất nguồn gốc điện tử',
      4,
    ),
    ...communitySection3(),
    ...sectionBRows({ inline4_2Hint: true, custom4_1: ORNAMENTAL_4_1 }),
    SECTION_C,
    crit('6', 'CHẤT LƯỢNG SẢN PHẨM', 15),
    sub('6.1', 'Hình dáng so với loại sản phẩm', 5),
    opt('6.1', 'Trung bình', 1),
    opt('6.1', 'Đẹp, ấn tượng', 3),
    opt('6.1', 'Rất đẹp và ấn tượng', 5),
    sub('6.2', 'Màu sắc', 5),
    opt('6.2', 'Phù hợp với đặc tính sản phẩm', 1),
    opt('6.2', 'Đẹp, bắt mắt so với đặc tính sản phẩm', 3),
    opt('6.2', 'Rất đẹp, bắt mắt và ấn tượng so với đặc tính sản phẩm', 5),
    sub('6.3', 'Kích thước, hình dạng bề ngoài', 5),
    opt('6.3', 'Không đồng đều', 0),
    opt('6.3', 'Không đồng đều, chấp nhận được', 1),
    opt('6.3', 'Tương đối đồng đều', 3),
    opt('6.3', 'Đồng đều', 5),
    ...uniquenessCrit('7', 'inline-hint', {
      customHint:
        'Chất lượng: Có nét riêng, khác biệt, có dấu hiệu nhận biết rõ ràng so với sản phẩm khác, tiềm năng thành thương hiệu của địa phương',
      pointsTuple: [2, 5, 7, 10],
    }),
    crit('8', 'ĐẢM BẢO CHẤT LƯỢNG SẢN PHẨM', 5),
    opt('8', 'Không có hoạt động kiểm soát chất lượng sản phẩm', 0),
    opt('8', 'Có kế hoạch kiểm soát nội bộ chất lượng sản phẩm', 3),
    opt('8', 'Có kế hoạch kiểm soát nội bộ gắn với truy xuất nguồn gốc theo quy định***', 5),
    ...globalOpportunityCrit('9', [1, 3, 5]),
  ],
});

export const CRITERIA_SETS_14_25: readonly StaticCriteriaSetConfig[] = [
  CRITERIA_SET_14_WHITE_LIQUOR,
  CRITERIA_SET_15_OTHER_ALCOHOLIC_DRINKS,
  CRITERIA_SET_16_BOTTLED_WATER,
  CRITERIA_SET_17_OTHER_NON_ALCOHOLIC_DRINKS,
  CRITERIA_SET_18_HERBAL_FUNCTIONAL_PRODUCTS,
  CRITERIA_SET_19_HERBAL_COSMETICS,
  CRITERIA_SET_20_ESSENTIAL_OILS_AND_HERBS,
  CRITERIA_SET_21_HANDICRAFT,
  CRITERIA_SET_22_TEXTILES_APPAREL,
  CRITERIA_SET_23_FLOWERS,
  CRITERIA_SET_24_ORNAMENTAL_PLANTS,
  CRITERIA_SET_25_ORNAMENTAL_ANIMALS,
];
