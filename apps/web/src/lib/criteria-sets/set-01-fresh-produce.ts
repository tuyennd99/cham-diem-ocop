import type { StaticCriteriaSetConfig } from './types';

const TRADEMARK_ITALIC_NOTE =
  '(trường hợp sản phẩm đã được nhà nước bảo hộ chỉ dẫn địa lý, nhãn hiệu tập thể, nhãn hiệu chứng nhận thì phải có văn bản ghi nhận quyền sử dụng)';

export const CRITERIA_SET_01_FRESH_PRODUCE: StaticCriteriaSetConfig = {
  order: 1,
  categoryKey: 'fresh-produce',
  categoryAliases: ['Rau, củ, quả, hạt tươi'],
  title: '1. Bộ sản phẩm: Rau, củ, quả, hạt tươi',
  groupSubtitle: '(Sản phẩm: Thực phẩm. Nhóm: Thực phẩm tươi sống)',
  disqualificationNote:
    'Hồ sơ bị loại khi: Giả mạo hồ sơ hoặc không tuân thủ đầy đủ các quy định về giấy chứng nhận cơ sở đủ điều kiện an toàn thực phẩm theo quy định; hoặc không đáp ứng về Hồ sơ đăng ký theo quy định',
  opinionBlankLines: 5,
  showStarFootnote: true,
  rows: [
    { kind: 'table-header', label: 'Các tiêu chí', score: 'Thang điểm' },
    {
      kind: 'section',
      code: 'A',
      label: 'Phần A:\nSẢN PHẨM VÀ SỨC MẠNH CỦA CỘNG ĐỒNG (40 Điểm)',
      score: 40,
    },
    { kind: 'criterion', code: '1', label: '1. TỔ CHỨC SẢN XUẤT', score: 18 },
    { kind: 'subcriterion', code: '1.1', label: '1.1. Nguồn gốc sản phẩm', score: 3 },
    { kind: 'note', label: 'Yêu cầu: 100% sản phẩm được trồng trên địa bàn cấp tỉnh' },
    {
      kind: 'option',
      subCode: '1.1',
      label: 'Sản phẩm được trồng trên địa bàn cấp xã, nhưng có tỷ lệ dưới 50%',
      points: 1,
    },
    {
      kind: 'option',
      subCode: '1.1',
      label: 'Sản phẩm được trồng trên địa bàn cấp xã từ 50% đến dưới 75%',
      points: 2,
    },
    {
      kind: 'option',
      subCode: '1.1',
      label: 'Sản phẩm được trồng trên địa bàn cấp xã từ 75% đến 100%',
      points: 3,
    },
    {
      kind: 'subcriterion',
      code: '1.2',
      label: '1.2. Vùng nguyên liệu được cấp chứng nhận chất lượng',
      score: 2,
    },
    {
      kind: 'option',
      subCode: '1.2',
      label: 'Không được cấp giấy chứng nhận chất lượng',
      points: 0,
    },
    {
      kind: 'option',
      subCode: '1.2',
      label: 'Được cấp giấy chứng nhận chất lượng theo tiêu chuẩn quốc gia (VietGAP, hữu cơ,...)',
      points: 1,
    },
    {
      kind: 'option',
      subCode: '1.2',
      label:
        'Được cấp giấy chứng nhận chất lượng theo tiêu chuẩn quốc tế (GlobalGAP, hữu cơ - Organic,...)',
      points: 2,
    },
    { kind: 'subcriterion', code: '1.3', label: '1.3. Gia tăng giá trị', score: 3 },
    {
      kind: 'option',
      subCode: '1.3',
      label: 'Sơ chế (rửa, làm sạch, phân loại, đóng gói...) thủ công',
      points: 1,
    },
    {
      kind: 'option',
      subCode: '1.3',
      label: 'Ứng dụng máy móc trong sơ chế, đóng gói sản phẩm',
      points: 2,
    },
    {
      kind: 'option',
      subCode: '1.3',
      label:
        'Ứng dụng công nghệ tiên tiến trong sơ chế, bảo quản (nâng cao chất lượng sản phẩm/kéo dài thời gian bảo quản và giữ chất lượng ổn định trong quá trình bảo quản...)',
      points: 3,
    },
    {
      kind: 'subcriterion',
      code: '1.4',
      label: '1.4. Năng lực sản xuất đáp ứng yêu cầu phân phối',
      hint: '(Khả năng sản xuất đáp ứng nhu cầu về số lượng/quy mô của thị trường, so sánh với quy mô trung bình ở cùng đối tượng sản xuất tại địa phương về sản lượng hoặc giá trị sản xuất)',
      score: 3,
    },
    {
      kind: 'option',
      subCode: '1.4',
      label: 'Có năng lực, quy mô sản xuất mức độ nhỏ',
      points: 1,
    },
    {
      kind: 'option',
      subCode: '1.4',
      label: 'Có năng lực, quy mô sản xuất trung bình',
      points: 2,
    },
    {
      kind: 'option',
      subCode: '1.4',
      label: 'Có năng lực, quy mô sản xuất lớn',
      points: 3,
    },
    { kind: 'subcriterion', code: '1.5', label: '1.5. Liên kết sản xuất', score: 3 },
    {
      kind: 'option',
      subCode: '1.5',
      label: 'Không có liên kết hoặc có liên kết nhưng không rõ ràng',
      points: 0,
    },
    {
      kind: 'option',
      subCode: '1.5',
      label: 'Có hợp đồng liên kết từ 50% đến dưới 75% sản lượng tiêu thụ',
      points: 1,
    },
    {
      kind: 'option',
      subCode: '1.5',
      label: 'Có hợp đồng liên kết trên 75% sản lượng tiêu thụ',
      points: 2,
    },
    {
      kind: 'option',
      subCode: '1.5',
      label:
        'Có hợp đồng liên kết trên 75% sản lượng tiêu thụ và tổ chức thực hiện hợp đồng ổn định từ 12 tháng trở lên tính đến thời điểm đăng ký đánh giá, phân hạng OCOP',
      points: 3,
    },
    {
      kind: 'subcriterion',
      code: '1.6',
      label: '1.6. Bảo vệ môi trường trong quá trình sản xuất',
      score: 3,
    },
    {
      kind: 'option',
      subCode: '1.6',
      label:
        'Có Hồ sơ, thủ tục về môi trường theo quy định của pháp luật và các quy định khác về bảo vệ môi trường',
      points: 1,
    },
    {
      kind: 'option',
      subCode: '1.6',
      label:
        'Có Hồ sơ, thủ tục về môi trường theo quy định của pháp luật về bảo vệ môi trường và hồ sơ minh chứng về công trình thu gom và xử lý chất thải theo quy định',
      points: 2,
    },
    {
      kind: 'option',
      subCode: '1.6',
      label:
        'Có Hồ sơ, thủ tục về môi trường theo quy định của pháp luật về bảo vệ môi trường; hồ sơ minh chứng về công trình thu gom và xử lý chất thải theo quy định và hồ sơ minh chứng về sử dụng bao gói thân thiện với môi trường',
      points: 3,
    },
    {
      kind: 'subcriterion',
      code: '1.7',
      label: '1.7. Sử dụng công nghệ theo hướng bền vững trong sản xuất',
      score: 1,
    },
    {
      kind: 'option',
      subCode: '1.7',
      label: 'Không sử dụng công nghệ theo hướng bền vững trong sản xuất',
      points: 0,
    },
    {
      kind: 'option',
      subCode: '1.7',
      label:
        'Có áp dụng công nghệ theo hướng bền vững môi trường (công nghệ tiết kiệm nguyên liệu, nhiên liệu; hoạt động xử lý/tái chế chất thải; tận thu tái sử dụng, tái chế phụ phẩm nông nghiệp,...)',
      points: 1,
    },
    { kind: 'criterion', code: '2', label: '2. PHÁT TRIỂN SẢN PHẨM', score: 10 },
    { kind: 'subcriterion', code: '2.1', label: '2.1. Nguồn gốc ý tưởng sản phẩm', score: 3 },
    {
      kind: 'option',
      subCode: '2.1',
      label: 'Sản phẩm được trồng phổ biến ở nhiều tỉnh, thành phố',
      points: 0,
    },
    {
      kind: 'option',
      subCode: '2.1',
      label:
        'Sản phẩm được trồng phổ biến ở nhiều tỉnh, thành phố nhưng có chất lượng nổi trội, khác biệt do điều kiện đất đai, thời tiết, kỹ thuật bản địa',
      points: 1,
    },
    {
      kind: 'option',
      subCode: '2.1',
      label:
        'Sản phẩm được trồng ở nhiều nơi trên địa bàn, là sản phẩm đặc trưng của tỉnh, có chất lượng nổi trội, thương mại gắn với dấu hiệu chỉ dẫn nguồn gốc địa lý ',
      points: 3,
    },
    {
      kind: 'note',
      label:
        'Ghi chú: Không đánh giá những sản phẩm có tính phổ biến của nhóm sản phẩm chủ lực cấp quốc gia, cấp tỉnh mà không có sự nổi trội về chất lượng và đặc sắc.',
    },
    { kind: 'subcriterion', code: '2.2', label: '2.2. Đóng gói, bao bì sản phẩm', score: 3 },
    {
      kind: 'option',
      subCode: '2.2',
      label: 'Đóng gói theo hình thức thông thường, không có bao bì',
      points: 0,
    },
    {
      kind: 'option',
      subCode: '2.2',
      label: 'Đóng gói theo hình thức thông thường, bao bì đơn giản',
      points: 1,
    },
    { kind: 'option', subCode: '2.2', label: 'Đóng gói sáng tạo, bao bì đẹp***', points: 2 },
    {
      kind: 'option',
      subCode: '2.2',
      label: 'Đóng gói sáng tạo, tiện lợi, bao bì đẹp, sang trọng',
      points: 3,
    },
    { kind: 'subcriterion', code: '2.3', label: '2.3. Phong cách, ghi nhãn hàng hóa', score: 3 },
    {
      kind: 'option',
      subCode: '2.3',
      label: 'Có nhãn, ghi nhãn hàng hóa đầy đủ, theo đúng quy định***',
      points: 1,
    },
    {
      kind: 'option',
      subCode: '2.3',
      label:
        'Ghi nhãn hàng hóa đầy đủ, đúng quy định và thể hiện được thông điệp câu chuyện sản phẩm (hình ảnh hoặc lời giới thiệu)',
      points: 2,
    },
    {
      kind: 'option',
      subCode: '2.3',
      label:
        'Ghi nhãn hàng hóa đầy đủ, đúng quy định, đẹp và thể hiện được thông điệp câu chuyện sản phẩm (hình ảnh hoặc lời giới thiệu) và có mã truy xuất nguồn gốc điện tử',
      points: 3,
    },
    {
      kind: 'subcriterion',
      code: '2.4',
      label: '2.4. Ghi nhãn hàng hóa có sử dụng song ngữ',
      regularSuffix: ' (Việt - Anh hoặc ngôn ngữ nước ngoài khác)',
      score: 1,
    },
    {
      kind: 'option',
      subCode: '2.4',
      label: 'Ghi nhãn hàng hóa có sử dụng song ngữ (Việt - Anh hoặc ngôn ngữ nước ngoài khác)',
      points: 1,
    },
    { kind: 'criterion', code: '3', label: '3. SỨC MẠNH CỘNG ĐỒNG', score: 12 },
    {
      kind: 'subcriterion',
      code: '3.1',
      label: '3.1. Loại hình tổ chức sản xuất - kinh doanh',
      score: 3,
    },
    {
      kind: 'option',
      subCode: '3.1',
      label:
        'Hộ sản xuất/hộ gia đình có đăng ký kinh doanh; hoặc trang trại; hoặc tổ hợp tác (có giấy đăng ký kinh doanh theo quy định)',
      points: 1,
    },
    {
      kind: 'option',
      subCode: '3.1',
      label:
        'Công ty TNHH; hoặc doanh nghiệp tư nhân; hoặc công ty cổ phần có vốn góp của cộng đồng người địa phương <51%',
      points: 2,
    },
    {
      kind: 'option',
      subCode: '3.1',
      label:
        'HTX tổ chức, hoạt động theo đúng quy định của pháp luật; hoặc công ty cổ phần có vốn góp của cộng đồng người địa phương ≥ 51%;',
      points: 3,
    },
    {
      kind: 'subcriterion',
      code: '3.2',
      label:
        '3.2. Đại diện pháp luật của chủ thể là nữ; hoặc đồng bào dân tộc thiểu số; hoặc người khuyết tật',
      score: 1,
    },
    {
      kind: 'option',
      subCode: '3.2',
      label:
        'Đại diện pháp luật của chủ thể không phải nữ, không phải là đồng bào dân tộc thiểu số, không phải là người khuyết tật',
      points: 0,
    },
    {
      kind: 'option',
      subCode: '3.2',
      label:
        'Đại diện pháp luật của chủ thể là nữ; hoặc là đồng bào dân tộc thiểu số; hoặc là người khuyết tật',
      points: 1,
    },
    { kind: 'subcriterion', code: '3.3', label: '3.3. Sử dụng lao động địa phương', score: 3 },
    {
      kind: 'option',
      subCode: '3.3',
      label: 'Có sử dụng từ 25% đến dưới 50% lao động là người trên địa bàn cấp xã',
      points: 1,
    },
    {
      kind: 'option',
      subCode: '3.3',
      label: 'Có sử dụng từ 50% đến 75% lao động là người trên địa bàn cấp xã',
      points: 2,
    },
    {
      kind: 'option',
      subCode: '3.3',
      label: 'Có sử dụng ≥ 75% lao động là người trên địa bàn cấp xã',
      points: 3,
    },
    {
      kind: 'subcriterion',
      code: '3.4',
      label: '3.4. Tăng trưởng sản xuất kinh doanh',
      score: 2,
    },
    {
      kind: 'option',
      subCode: '3.4',
      label:
        'Hợp tác xã xếp loại trung bình hoặc năm trước liền kề năm đánh giá có lợi nhuận cao hơn so với năm trước liền kề; các loại hình khác: Năm trước liền kề năm đánh giá có lợi nhuận cao hơn so với năm trước liền kề.',
      points: 1,
    },
    {
      kind: 'option',
      subCode: '3.4',
      label:
        'Hợp tác xã xếp loại khá trở lên hoặc có 02 năm liên tiếp tăng trưởng dương về lợi nhuận tính từ năm trước liền kề năm đánh giá; các loại hình khác: Có 02 năm liên tiếp tăng trưởng dương về lợi nhuận tính từ năm trước liền kề năm đánh giá',
      points: 2,
    },
    { kind: 'subcriterion', code: '3.5', label: '3.5. Sở hữu trí tuệ', score: 3 },
    {
      kind: 'option',
      subCode: '3.5',
      label:
        'Đơn đăng ký nhãn hiệu đã được cơ quan có thẩm quyền chấp nhận hoặc công bố (đã qua vòng thẩm định hình thức)***',
      points: 1,
    },
    {
      kind: 'option',
      subCode: '3.5',
      label: `Các nhãn hiệu sử dụng trên bao bì, nhãn của sản phẩm được cấp Giấy chứng nhận đăng ký nhãn hiệu và sản phẩm có sử dụng dấu hiệu chỉ dẫn nguồn gốc địa lý gắn với cộng đồng địa phương ${TRADEMARK_ITALIC_NOTE}`,
      italicParts: [TRADEMARK_ITALIC_NOTE],
      points: 2,
    },
    {
      kind: 'option',
      subCode: '3.5',
      label: `Các nhãn hiệu sử dụng trên bao bì, nhãn của sản phẩm được cấp Giấy chứng nhận đăng ký nhãn hiệu và sản phẩm có sử dụng dấu hiệu chỉ dẫn nguồn gốc địa lý gắn với cộng đồng địa phương ${TRADEMARK_ITALIC_NOTE} và có Bằng độc quyền kiểu dáng công nghiệp, hoặc Bằng sáng chế, hoặc Bằng độc quyền giải pháp hữu ích, hoặc Giấy chứng nhận đăng ký quyền tác giả (trừ Giấy chứng nhận đăng ký quyền tác giả đối với nhãn hiệu).`,
      italicParts: [TRADEMARK_ITALIC_NOTE],
      points: 3,
    },
    {
      kind: 'section',
      code: 'B',
      label: 'Phần B:\nKHẢ NĂNG TIẾP THỊ (25 Điểm)',
      score: 25,
    },
    { kind: 'criterion', code: '4', label: '4. TIẾP THỊ', score: 13 },
    { kind: 'subcriterion', code: '4.1', label: '4.1. Khu vực phân phối chính', score: 5 },
    { kind: 'option', subCode: '4.1', label: 'Thị trường trong địa bàn cấp xã', points: 1 },
    {
      kind: 'option',
      subCode: '4.1',
      label: 'Thị trường ngoài địa bàn cấp xã, có dưới 5 đại diện/đại lý phân phối***',
      points: 2,
    },
    {
      kind: 'option',
      subCode: '4.1',
      label: 'Thị trường ngoài địa bàn cấp xã, có ≥ 5 đại diện/đại lý phân phối',
      points: 3,
    },
    {
      kind: 'option',
      subCode: '4.1',
      label:
        'Thị trường quốc tế (có hợp đồng và tài liệu minh chứng thực hiện hợp đồng) hoặc phân phối tại các kênh thương mại hiện đại: siêu thị, thương mại điện tử,... (có hợp đồng và tài liệu minh chứng thực hiện hợp đồng, đường dẫn gian hàng điện tử) ',
      points: 5,
    },
    {
      kind: 'subcriterion',
      code: '4.2',
      label: '4.2. Tổ chức phân phối',
      hint: '(Gồm: Tổ chức kinh doanh, phân phối sản phẩm)',
      score: 3,
    },
    {
      kind: 'option',
      subCode: '4.2',
      label: 'Không có người chịu trách nhiệm quản lý phân phối',
      points: 0,
    },
    {
      kind: 'option',
      subCode: '4.2',
      label: 'Có người chịu trách nhiệm quản lý phân phối',
      points: 1,
    },
    {
      kind: 'option',
      subCode: '4.2',
      label: 'Có bộ phận/phòng quản lý phân phối',
      points: 2,
    },
    {
      kind: 'option',
      subCode: '4.2',
      label: 'Có bộ phận/phòng quản lý phân phối, có ứng dụng công nghệ thông tin trong quản lý',
      points: 3,
    },
    { kind: 'subcriterion', code: '4.3', label: '4.3. Quảng bá sản phẩm', score: 5 },
    {
      kind: 'option',
      subCode: '4.3',
      label: 'Không có hoạt động quảng bá sản phẩm',
      points: 0,
    },
    {
      kind: 'option',
      subCode: '4.3',
      label: 'Có 03 hoạt động quảng bá sản phẩm trở xuống',
      points: 1,
    },
    {
      kind: 'option',
      subCode: '4.3',
      label:
        'Có nhiều hơn 03 hoạt động quảng bá sản phẩm, có website của cơ sở (hoặc quảng bá trên mạng xã hội) và có tham gia hoạt động xúc tiến thương mại, hội chợ, triển lãm trong tỉnh',
      points: 2,
    },
    {
      kind: 'option',
      subCode: '4.3',
      label:
        'Có nhiều hơn 03 hoạt động quảng bá sản phẩm, có website của cơ sở (hoặc quảng bá trên mạng xã hội) và có tham gia hoạt động xúc tiến thương mại, hội chợ, triển lãm ngoài tỉnh',
      points: 3,
    },
    {
      kind: 'option',
      subCode: '4.3',
      label:
        'Có nhiều hơn 03 hoạt động quảng bá sản phẩm và có website của cơ sở (hoặc quảng bá trên mạng xã hội hoạt động thường xuyên) và có tham gia hoạt động xúc tiến thương mại, hội chợ, triển lãm ngoài tỉnh và quốc tế',
      points: 5,
    },
    { kind: 'criterion', code: '5', label: '5. CÂU CHUYỆN SẢN PHẨM', score: 12 },
    { kind: 'subcriterion', code: '5.1', label: '5.1. Câu chuyện sản phẩm', score: 5 },
    { kind: 'option', subCode: '5.1', label: 'Không có câu chuyện sản phẩm', points: 0 },
    { kind: 'option', subCode: '5.1', label: 'Có câu chuyện sản phẩm', points: 1 },
    {
      kind: 'option',
      subCode: '5.1',
      label: 'Có câu chuyện sản phẩm được tư liệu hóa và thể hiện trên tờ rơi',
      points: 2,
    },
    {
      kind: 'option',
      subCode: '5.1',
      label:
        'Có câu chuyện sản phẩm được tư liệu hóa, thể hiện trên tờ rơi và website (dưới dạng hình ảnh, clip,...)',
      points: 3,
    },
    {
      kind: 'option',
      subCode: '5.1',
      label:
        'Có câu chuyện sản phẩm được tư liệu hóa, thể hiện trên tờ rơi, website (dưới dạng hình ảnh, clip,...) và đưa vào nội dung truy xuất nguồn gốc điện tử ',
      points: 5,
    },
    { kind: 'subcriterion', code: '5.2', label: '5.2. Cấu trúc câu chuyện sản phẩm', score: 2 },
    { kind: 'note', label: 'Chỉ áp dụng khi có câu chuyện sản phẩm' },
    { kind: 'option', subCode: '5.2', label: 'Đơn giản', points: 0 },
    { kind: 'option', subCode: '5.2', label: 'Ngắn gọn, xúc tích', points: 1 },
    {
      kind: 'option',
      subCode: '5.2',
      label: 'Ngắn gọn, xúc tích và có văn phong kể chuyện',
      points: 2,
    },
    {
      kind: 'subcriterion',
      code: '5.3',
      label: '5.3. Trí tuệ/bản sắc địa phương',
      hint: 'Yêu cầu: Nội dung câu chuyện sản phẩm OCOP phải thể hiện rõ nguồn gốc, tài nguyên bản địa, văn hóa, bản sắc địa phương, giá trị đặc trưng của sản phẩm, có tính truyền cảm và thuyết phục.',
      score: 5,
    },
    {
      kind: 'option',
      subCode: '5.3',
      label: 'Giống với câu chuyện sản phẩm của chủ thể khác, hoặc sản phẩm khác của cùng chủ thể',
      points: 0,
    },
    {
      kind: 'option',
      subCode: '5.3',
      label: 'Có câu chuyện riêng, gắn với nguồn gốc xuất xứ sản phẩm***',
      points: 1,
    },
    {
      kind: 'option',
      subCode: '5.3',
      label:
        'Nội dung câu chuyện mang sắc thái truyền thống, văn hóa địa phương và giá trị đặc trưng của sản phẩm',
      points: 3,
    },
    {
      kind: 'option',
      subCode: '5.3',
      label:
        'Nội dung câu chuyện mang sắc thái truyền thống, văn hóa địa phương, giá trị đặc trưng của sản phẩm, có tính truyền cảm và thuyết phục',
      points: 5,
    },
    {
      kind: 'section',
      code: 'C',
      label: 'Phần C:\nCHẤT LƯỢNG SẢN PHẨM (35 Điểm)',
      score: 35,
    },
    { kind: 'criterion', code: '6', label: '6. CHỈ TIÊU CẢM QUAN', score: 12 },
    { kind: 'subcriterion', code: '6.1', label: '6.1. Kích thước, hình dạng bề ngoài', score: 2 },
    { kind: 'option', subCode: '6.1', label: 'Không đồng đều', points: 0 },
    { kind: 'option', subCode: '6.1', label: 'Không đồng đều, chấp nhận được', points: 1 },
    { kind: 'option', subCode: '6.1', label: 'Đồng đều', points: 2 },
    {
      kind: 'note',
      label:
        'Ghi chú: Không xem xét các chỉ tiêu khác nếu sản phẩm có các tạp chất có nguy cơ ảnh hưởng đến vệ sinh an toàn thực phẩm, như: ruồi bọ, lông, len, cát sỏi ....',
    },
    { kind: 'subcriterion', code: '6.2', label: '6.2. Màu sắc, độ chín', score: 4 },
    { kind: 'option', subCode: '6.2', label: 'Không phù hợp', points: 0 },
    { kind: 'option', subCode: '6.2', label: 'Chấp nhận được', points: 1 },
    { kind: 'option', subCode: '6.2', label: 'Tương đối phù hợp', points: 2 },
    { kind: 'option', subCode: '6.2', label: 'Phù hợp', points: 3 },
    { kind: 'option', subCode: '6.2', label: 'Rất phù hợp', points: 4 },
    { kind: 'subcriterion', code: '6.3', label: '6.3. Mùi/vị', score: 3 },
    { kind: 'option', subCode: '6.3', label: 'Kém', points: 0 },
    { kind: 'option', subCode: '6.3', label: 'Trung bình', points: 1 },
    { kind: 'option', subCode: '6.3', label: 'Tương đối tốt', points: 2 },
    { kind: 'option', subCode: '6.3', label: 'Tốt', points: 3 },
    { kind: 'subcriterion', code: '6.4', label: '6.4. Tính đầy đủ về sản phẩm, sạch', score: 3 },
    { kind: 'option', subCode: '6.4', label: 'Tương đối chấp nhận được', points: 0 },
    { kind: 'option', subCode: '6.4', label: 'Chấp nhận được', points: 1 },
    { kind: 'option', subCode: '6.4', label: 'Tốt', points: 2 },
    { kind: 'option', subCode: '6.4', label: 'Rất tốt', points: 3 },
    {
      kind: 'criterion',
      code: '7',
      label: '7. DINH DƯỠNG',
      hint: '(Chỉ ra hàm lượng của các chỉ tiêu dinh dưỡng như: Protit, Lipid, Vitamin,... (theo phiếu kiểm nghiệm do cơ quan có thẩm quyền cấp))',
      score: 3,
    },
    { kind: 'option', subCode: '7', label: 'Không có', points: 0 },
    { kind: 'option', subCode: '7', label: 'Có 1 - 2 chỉ tiêu', points: 1 },
    { kind: 'option', subCode: '7', label: 'Có trên 2 chỉ tiêu', points: 3 },
    {
      kind: 'criterion',
      code: '8',
      label: '8. TÍNH ĐỘC ĐÁO',
      hint: '(Chất lượng: Có nét riêng, khác biệt, có dấu hiệu nhận biết rõ ràng so với sản phẩm khác, tiềm năng thành thương hiệu của địa phương)',
      score: 5,
    },
    { kind: 'option', subCode: '8', label: 'Trung bình', points: 0 },
    { kind: 'option', subCode: '8', label: 'Tương đối độc đáo', points: 1 },
    { kind: 'option', subCode: '8', label: 'Độc đáo, mang tính đặc trưng', points: 3 },
    { kind: 'option', subCode: '8', label: 'Rất độc đáo và có tính đặc trưng', points: 5 },
    { kind: 'criterion', code: '9', label: '9. CÔNG BỐ CHẤT LƯỢNG SẢN PHẨM', score: 5 },
    { kind: 'option', subCode: '9', label: 'Có công bố chất lượng sản phẩm***', points: 2 },
    {
      kind: 'option',
      subCode: '9',
      label:
        'Có công bố chất lượng sản phẩm theo quy định (trường hợp sản phẩm có quy chuẩn kỹ thuật quốc gia thì bắt buộc áp dụng) và áp dụng các tiêu chuẩn quốc gia',
      points: 4,
    },
    {
      kind: 'option',
      subCode: '9',
      label: 'Có công bố chất lượng sản phẩm theo quy định và áp dụng các tiêu chuẩn quốc tế',
      points: 5,
    },
    {
      kind: 'note',
      label:
        'Ghi chú: Bản Tiêu chuẩn sản phẩm phải có phiếu kiểm nghiệm các chỉ tiêu an toàn thực phẩm',
    },
    { kind: 'criterion', code: '10', label: '10. ĐẢM BẢO CHẤT LƯỢNG SẢN PHẨM', score: 5 },
    {
      kind: 'option',
      subCode: '10',
      label:
        'Cơ sở sơ chế, đóng gói có giấy chứng nhận đủ điều kiện an toàn thực phẩm theo quy định***',
      points: 1,
    },
    {
      kind: 'option',
      subCode: '10',
      label:
        'Cơ sở sơ chế, đóng gói có chứng nhận quản lý chất lượng theo tiêu chuẩn quốc gia (ISO, HACCP,...)',
      points: 3,
    },
    {
      kind: 'option',
      subCode: '10',
      label:
        'Cơ sở sơ chế, đóng gói có chứng nhận quản lý chất lượng theo tiêu chuẩn quốc tế, đủ điều kiện an toàn thực phẩm cho xuất khẩu và các thủ tục pháp lý khác theo yêu cầu của thị trường đích (ISO, HACCP, BRC, Halal, FDA...)',
      points: 5,
    },
    {
      kind: 'criterion',
      code: '11',
      label: '11. HƯỚNG DẪN SỬ DỤNG ĐỂ ĐẢM BẢO SẢN PHẨM CÓ CHẤT LƯỢNG TỐT NHẤT CHO NGƯỜI TIÊU DÙNG',
      score: 2,
    },
    {
      kind: 'option',
      subCode: '11',
      label: 'Có hướng dẫn sử dụng sản phẩm đơn giản',
      points: 1,
    },
    {
      kind: 'option',
      subCode: '11',
      label: 'Có hướng dẫn sử dụng chi tiết, cụ thể để đảm bảo chất lượng sản phẩm',
      points: 2,
    },
    { kind: 'criterion', code: '12', label: '12. CƠ HỘI THỊ TRƯỜNG TOÀN CẦU', score: 3 },
    {
      kind: 'note',
      label:
        'Ghi chú: Đánh giá dựa trên các hợp đồng xuất khẩu đã thực hiện, hoặc các chứng nhận chất lượng đã được cấp, hoặc các thông tin về đánh giá thị trường, kết quả xúc tiến thương mại ở các thị trường tiềm năng.',
    },
    {
      kind: 'option',
      subCode: '12',
      label: 'Có thể xuất khẩu đến thị trường khu vực Đông Nam Á',
      points: 1,
    },
    {
      kind: 'option',
      subCode: '12',
      label: 'Có thể xuất khẩu các thị trường ngoài khu vực Đông Nam Á',
      points: 2,
    },
    {
      kind: 'option',
      subCode: '12',
      label: 'Có thể xuất khẩu đến các thị trường có tiêu chuẩn cao (Mỹ, Nhật, EU...)',
      points: 3,
    },
    { kind: 'total', label: 'TỔNG CỘNG', score: 100 },
  ],
};
