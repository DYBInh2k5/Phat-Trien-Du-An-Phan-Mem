/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/services/AiAssistantService.js
 * Vai trò: Dịch vụ Trợ lý Học đường AI (Gemini AI + Fallback Quy chế TT22) (PBI-73 / KAN-190)
 * Kiến trúc: Clean Architecture - Application Service
 * Tác giả: Võ Duy Bình (PM & Lead BA)
 * Ngày tạo: 09/12/2026
 * ==============================================================================
 */

/**
 * Dịch vụ tư vấn Quy chế Thông tư 22/2021/TT-BGDĐT và gợi ý nhận xét học bạ tự động.
 */
export class AiAssistantService {
  /**
   * Trả lời câu hỏi quy chế hoặc gợi ý nhận xét học bạ dựa trên Gemini API (nếu có GEMINI_API_KEY)
   * hoặc bộ quy tắc Thông tư 22 tích hợp sẵn.
   * @async
   * @param {Object} params
   * @param {string} params.prompt - Câu hỏi hoặc yêu cầu gợi ý nhận xét
   * @param {Object} [params.studentContext] - Thông tin điểm/hạnh kiểm học sinh (tùy chọn)
   * @returns {Promise<{ reply: string, provider: 'gemini'|'tt22-rule-engine' }>}
   */
  async askAssistant({ prompt, studentContext = null }) {
    const cleanPrompt = String(prompt || '').trim();
    if (!cleanPrompt) {
      throw new Error('Vui lòng nhập nội dung câu hỏi hoặc yêu cầu gợi ý.');
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey) {
      const systemPrompt =
        'Bạn là Trợ lý Học đường THPT HSU am hiểu Thông tư 22/2021/TT-BGDĐT. Trả lời ngắn gọn, chính xác bằng tiếng Việt.';
      const contextText = studentContext ? `\nDữ liệu học sinh: ${JSON.stringify(studentContext)}` : '';
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: `${systemPrompt}\n${cleanPrompt}${contextText}` }] }],
          }),
        }
      );
      if (res.ok) {
        const json = await res.json();
        const reply = json?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (reply) {
          return { reply, provider: 'gemini' };
        }
      }
    }

    // Fallback quy tắc Thông tư 22 khi chưa cấu hình GEMINI_API_KEY
    const lower = cleanPrompt.toLowerCase();
    if (studentContext && (lower.includes('nhận xét') || lower.includes('học bạ'))) {
      const gpa = Number(studentContext.gpa ?? 0);
      const conduct = studentContext.conductRank || 'Tốt';
      const comment =
        gpa >= 8.0
          ? `Học sinh nắm vững kiến thức (ĐTB ${gpa}), tích cực phát biểu và rèn luyện hạnh kiểm ${conduct}. Tiếp tục phát huy thế mạnh.`
          : gpa >= 6.5
          ? `Học sinh có ý thức học tập khá (ĐTB ${gpa}), hạnh kiểm ${conduct}. Cần tăng cường luyện tập các bài vận dụng cao.`
          : `Học sinh cần chú ý ôn tập kiến thức nền tảng (ĐTB ${gpa}), hạnh kiểm ${conduct}, phối hợp thêm với GVBM và gia đình.`;
      return { reply: comment, provider: 'tt22-rule-engine' };
    }

    if (lower.includes('đtbmhk') || lower.includes('trung bình') || lower.includes('hệ số')) {
      return {
        reply:
          'Công thức Thông tư 22: ĐTBmhk = (Tổng ĐĐGtx + 2 × ĐĐGgk + 3 × ĐĐGck) / (Số ĐĐGtx + 5), làm tròn đến 1 chữ số thập phân (hệ số 1 - 2 - 3).',
        provider: 'tt22-rule-engine',
      };
    }

    if (lower.includes('cả năm') || lower.includes('tổng kết')) {
      return {
        reply: 'Theo Thông tư 22/2021/TT-BGDĐT, Điểm trung bình môn Cả năm = (ĐTBmhk1 + 2 × ĐTBmhk2) / 3, làm tròn đến 1 chữ số thập phân.',
        provider: 'tt22-rule-engine',
      };
    }

    if (lower.includes('nhận xét') || lower.includes('đạt') || lower.includes('chưa đạt')) {
      return {
        reply: 'Các môn đánh giá bằng nhận xét (GDTC, Nghệ thuật, HĐTN...) ghi kết quả Đ (Đạt) hoặc CĐ (Chưa đạt). Để đạt mức Tốt/Khá, tất cả môn nhận xét phải đạt mức Đ.',
        provider: 'tt22-rule-engine',
      };
    }

    if (lower.includes('học phí') || lower.includes('sepay') || lower.includes('qr') || lower.includes('thanh toán')) {
      return {
        reply:
          'Phụ huynh có thể vào Cổng Phụ Huynh → Chọn khoản thu → Bấm Thanh toán để quét mã SePay QR. Hệ thống tự động gạch nợ qua Webhook HMAC-SHA256 và cho tải Biên lai PDF A4.',
        provider: 'tt22-rule-engine',
      };
    }

    if (lower.includes('điểm danh') || lower.includes('chuyên cần') || lower.includes('nghỉ phép')) {
      return {
        reply:
          'Hệ thống hỗ trợ điểm danh 2 cấp: GVCN điểm danh đầu giờ (tiết 0) và GVBM điểm danh theo tiết (tiết 1–10). Phụ huynh có thể gửi Đơn xin nghỉ phép online để GVCN duyệt trực tiếp.',
        provider: 'tt22-rule-engine',
      };
    }

    if (lower.includes('thời khóa biểu') || lower.includes('tkb') || lower.includes('xung đột')) {
      return {
        reply:
          'Khi BGH xếp Thời khóa biểu, hệ thống tự động kiểm tra trùng giáo viên và trùng phòng học cùng thứ/tiết/học kỳ và chặn xung đột bằng mã HTTP 409 Conflict.',
        provider: 'tt22-rule-engine',
      };
    }

    return {
      reply:
        'Theo Thông tư 22/2021/TT-BGDĐT: Mức Tốt yêu cầu tất cả môn nhận xét Đạt, tất cả môn điểm >= 6.5 và >= 6 môn >= 8.0; Mức Khá yêu cầu tất cả môn điểm >= 5.0 và >= 6 môn >= 6.5.',
      provider: 'tt22-rule-engine',
    };
  }
}
