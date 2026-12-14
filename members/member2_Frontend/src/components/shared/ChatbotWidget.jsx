/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member2_Frontend/src/components/shared/ChatbotWidget.jsx
 * Vai trò: Bong bóng Chatbot Trợ lý Học đường AI (PBI-73 / KAN-190)
 * Kiến trúc: Shared UI Component - Gọi POST /api/ai/assistant (Gemini AI + TT22 Fallback)
 * Tác giả: Võ Duy Bình (PM & Lead BA)
 * Ngày tạo: 12/12/2026
 * Mô tả:
 *   - Hiển thị nút mở Chatbot nổi ở góc dưới bên phải trong MainLayout cho 5 vai trò.
 *   - Cung cấp danh sách câu hỏi gợi ý nhanh (Quick Prompts) phù hợp từng vai trò.
 *   - Hiển thị nguồn phản hồi rõ ràng (Gemini AI hoặc TT22 Rule Engine).
 * ==============================================================================
 */

import { useState, useRef, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { askTT22Assistant } from '../../api/stubs.js';

/** Icon SVG nội tuyến nhẹ, không phụ thuộc thư viện icon ngoài */
const ChatBubbleIcon = ({ className = 'h-5 w-5' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
  </svg>
);

const CloseIcon = ({ className = 'h-4 w-4' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M18 6 6 18M6 6l12 12" />
  </svg>
);

const SendIcon = ({ className = 'h-4 w-4' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="m22 2-7 20-4-9-9-4Z" />
    <path d="M22 2 11 13" />
  </svg>
);

const BotIcon = ({ className = 'h-4 w-4' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect width="18" height="12" x="3" y="8" rx="2" />
    <path d="M12 8V4H8" />
    <path d="M9 14h.01M15 14h.01" />
  </svg>
);

const TrashIcon = ({ className = 'h-4 w-4' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
  </svg>
);

/**
 * Danh sách câu hỏi gợi ý nhanh theo từng vai trò người dùng.
 * @type {Record<string, string[]>}
 */
const QUICK_PROMPTS_BY_ROLE = {
  BGH: [
    'Điều kiện xếp loại Tốt/Khá theo Thông tư 22?',
    'Cơ chế chống xung đột Thời khóa biểu hoạt động thế nào?',
    'Cách tính ĐTBmhk và tổng kết cả năm TT22?',
  ],
  GVCN: [
    'Gợi ý nhận xét học bạ cho học sinh đạt Tốt',
    'Quy trình điểm danh 2 cấp và duyệt đơn nghỉ phép?',
    'Điều kiện xếp loại Tốt/Khá theo Thông tư 22?',
  ],
  GV: [
    'Công thức tính ĐTBmhk hệ số 1-2-3 theo TT22?',
    'Quy định môn đánh giá nhận xét Đạt/Chưa đạt?',
    'Cách tính điểm tổng kết cả năm học?',
  ],
  HS: [
    'Điều kiện để đạt danh hiệu Tốt hoặc Khá?',
    'Cách tính ĐTBmhk và điểm tổng kết cả năm?',
    'Môn đánh giá Đ/CĐ ảnh hưởng xếp loại thế nào?',
  ],
  PH: [
    'Hướng dẫn thanh toán học phí qua SePay QR?',
    'Cách gửi đơn xin nghỉ phép online cho con?',
    'Điều kiện xếp loại học lực Tốt theo Thông tư 22?',
  ],
};

/**
 * Tạo tin nhắn chào mừng ban đầu theo tên và vai trò người dùng.
 * @param {{ fullName?: string, role?: string } | null} user - Thông tin người dùng đang đăng nhập
 * @returns {{ id: string, sender: 'bot', text: string, provider: string }}
 */
function createWelcomeMessage(user) {
  const name = user?.fullName || 'bạn';
  return {
    id: 'welcome',
    sender: 'bot',
    text: `Xin chào ${name}! Tôi là Trợ lý Học đường HTQLLH. Tôi có thể giải đáp quy chế Thông tư 22, cách tính điểm, điểm danh, thời khóa biểu và học phí SePay QR.`,
    provider: 'tt22-rule-engine',
  };
}

/**
 * Component ChatbotWidget - Cửa sổ trợ lý AI nổi ở góc dưới bên phải màn hình.
 * @component
 * @returns {JSX.Element}
 */
export default function ChatbotWidget() {
  const { user } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [messages, setMessages] = useState(() => [createWelcomeMessage(user)]);
  const messagesEndRef = useRef(null);
  const drag = useRef(null);
  const suppressClick = useRef(false);
  // Lưu vị trí theo tỷ lệ vùng kéo để nút vẫn nằm trong khung nhìn khi đổi kích thước.
  const [position, setPosition] = useState(() => {
    try {
      const point = JSON.parse(localStorage.getItem('htqllh_chat_position'));
      if ([point?.x, point?.y].every(n => Number.isFinite(n) && n >= 0 && n <= 1)) return point;
    } catch { /* Bộ nhớ trình duyệt có thể bị chặn. */ }
    return { x: 1, y: 1 };
  });

  /**
   * Ghi nhận vị trí con trỏ và khóa sự kiện vào nút kéo đang thao tác.
   * @param {import("react").PointerEvent<HTMLButtonElement>} event - Sự kiện bắt đầu kéo.
   * @returns {void}
   */
  function startDrag(event) {
    if (!event.isPrimary || event.button !== 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY,
      offsetX: event.clientX - rect.left, offsetY: event.clientY - rect.top };
    suppressClick.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  /**
   * Cập nhật vị trí nút chatbot khi vượt ngưỡng chuyển động để phân biệt kéo với nhấn.
   * @param {import("react").PointerEvent<HTMLButtonElement>} event - Tọa độ con trỏ đang kéo.
   * @returns {void}
   */
  function moveDrag(event) {
    const start = drag.current;
    if (!start || start.id !== event.pointerId) return;
    if (!start.point && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 5) return;
    const button = event.currentTarget;
    const area = button.parentElement.getBoundingClientRect();
    /**
     * Quy đổi tọa độ kéo sang tỉ lệ 0–1 để vị trí giữ được khi khung thay đổi kích thước.
     * @param {number} offset - Khoảng cách đến mép khung.
     * @param {number} range - Chiều dài có thể kéo.
     * @returns {number} Tọa độ chuẩn hóa.
     */
    const ratio = (offset, range) => Math.max(0, Math.min(1, offset / Math.max(1, range)));
    start.point = {
      x: ratio(event.clientX - area.left - start.offsetX, area.width - button.offsetWidth),
      y: ratio(event.clientY - area.top - start.offsetY, area.height - button.offsetHeight),
    };
    suppressClick.current = true;
    setPosition(start.point);
  }

  /**
   * Kết thúc thao tác kéo và lưu tọa độ vào bộ nhớ trình duyệt.
   * @param {import("react").PointerEvent<HTMLButtonElement>} event - Sự kiện kết thúc thao tác kéo.
   * @returns {void}
   */
  function finishDrag(event) {
    const start = drag.current;
    if (!start || start.id !== event.pointerId) return;
    if (start.point) {
      try { localStorage.setItem('htqllh_chat_position', JSON.stringify(start.point)); } catch { /* Vẫn dùng vị trí trong phiên. */ }
    }
    drag.current = null;
  }

  const role = user?.role || 'HS';
  const quickPrompts = QUICK_PROMPTS_BY_ROLE[role] || QUICK_PROMPTS_BY_ROLE.HS;

  // Tự động cuộn xuống tin nhắn mới nhất khi mở khung chat hoặc có phản hồi mới
  useEffect(() => {
    if (isOpen && messagesEndRef.current?.scrollIntoView) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  /**
   * Gửi câu hỏi tới API /api/ai/assistant và cập nhật lịch sử hội thoại.
   * @async
   * @param {string} promptText - Nội dung câu hỏi người dùng nhập hoặc chọn nhanh
   */
  const handleSend = async (promptText) => {
    const trimmed = String(promptText ?? input).trim();
    if (!trimmed || isLoading) return;

    const userMsg = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: trimmed,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);

    try {
      // Truyền kèm ngữ cảnh cơ bản khi giáo viên hỏi gợi ý nhận xét học bạ
      const studentContext =
        role === 'GVCN' || role === 'GV'
          ? { gpa: 8.2, conductRank: 'Tốt', role }
          : { role };
      const res = await askTT22Assistant({ prompt: trimmed, studentContext });
      setMessages((prev) => [
        ...prev,
        {
          id: `bot-${Date.now()}`,
          sender: 'bot',
          text: res?.reply || 'Không có nội dung phản hồi.',
          provider: res?.provider || 'tt22-rule-engine',
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: 'bot',
          text: err?.message || 'Không thể kết nối Trợ lý AI lúc này. Vui lòng thử lại.',
          provider: 'error',
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Xử lý sự kiện submit form nhập tin nhắn.
   * @param {import('react').FormEvent} e
   */
  const handleSubmit = (e) => {
    e.preventDefault();
    handleSend(input);
  };

  /**
   * Đặt lại cuộc trò chuyện về tin nhắn chào mừng ban đầu.
   */
  const handleReset = () => {
    setMessages([createWelcomeMessage(user)]);
  };

  return (
    <div className="pointer-events-none fixed inset-3 z-40 sm:inset-5">
      {isOpen && (
        <div
          role="dialog"
          aria-label="Trợ lý Học đường AI HTQLLH"
          style={{ left: position.x * 100 + '%', transform: 'translateX(-' + position.x * 100 + '%)',
            [position.y >= 0.5 ? 'bottom' : 'top']: 'calc(' + (position.y >= 0.5 ? 1 - position.y : position.y) * 100 + '% + 3.75rem)',
            maxHeight: 'calc(' + Math.max(position.y, 1 - position.y) * 100 + '% - 3.75rem)' }}
          className="pointer-events-auto absolute flex h-[480px] w-[360px] max-w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        >
          {/* Thanh tiêu đề Chatbot chuẩn màu HSU Navy */}
          <div className="flex items-center justify-between bg-[#1B365D] px-4 py-3 text-white">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#D4AF37] text-[#1B365D]">
                <BotIcon className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold leading-tight">Trợ lý Học đường AI</h3>
                <p className="text-[11px] text-slate-200">Thông tư 22 &amp; Hỗ trợ học vụ ({role})</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleReset}
                title="Làm mới cuộc trò chuyện"
                aria-label="Làm mới cuộc trò chuyện"
                className="rounded-lg p-1.5 text-slate-200 transition hover:bg-white/15 hover:text-white"
              >
                <TrashIcon className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Đóng Trợ lý AI"
                aria-label="Đóng Trợ lý AI"
                className="rounded-lg p-1.5 text-slate-200 transition hover:bg-white/15 hover:text-white"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Danh sách tin nhắn */}
          <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-3">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-sm ${
                    msg.sender === 'user'
                      ? 'rounded-br-sm bg-[#1B365D] text-white'
                      : msg.provider === 'error'
                      ? 'rounded-bl-sm border border-red-200 bg-red-50 text-red-700'
                      : 'rounded-bl-sm border border-slate-200 bg-white text-slate-800'
                  }`}
                >
                  {msg.text}
                </div>
                {msg.sender === 'bot' && msg.provider !== 'error' && (
                  <span className="mt-1 flex items-center gap-1 px-1 text-[10px] text-slate-400">
                    <span className="text-[#D4AF37]">✦</span>
                    {msg.provider === 'groq'
                      ? 'Groq AI'
                      : msg.provider === 'gemini'
                      ? 'Gemini 2.0 Flash'
                      : 'TT22 Rule Engine'}
                  </span>
                )}
              </div>
            ))}
            {isLoading && (
              <div className="flex items-start">
                <div className="rounded-2xl rounded-bl-sm border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-500 shadow-sm">
                  Đang tra cứu quy chế Thông tư 22...
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Gợi ý câu hỏi nhanh theo vai trò */}
          <div className="flex gap-1.5 overflow-x-auto border-t border-slate-100 bg-white px-3 py-2">
            {quickPrompts.map((q) => (
              <button
                key={q}
                type="button"
                disabled={isLoading}
                onClick={() => handleSend(q)}
                className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-700 transition hover:border-[#1B365D] hover:bg-blue-50 hover:text-[#1B365D] disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Ô nhập câu hỏi */}
          <form onSubmit={handleSubmit} className="flex items-center gap-2 border-t border-slate-200 bg-white p-2.5">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Nhập câu hỏi học vụ hoặc TT22..."
              aria-label="Nhập câu hỏi cho Trợ lý AI"
              className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-[#1B365D]"
            />
            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              aria-label="Gửi câu hỏi"
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1B365D] text-white transition hover:bg-[#142947] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <SendIcon className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      )}

      {/* Đo nút theo nội dung để khoảng trống cạnh mép phải không làm co biểu tượng hoặc ngắt dòng. */}
      <button
        type="button"
        style={{ left: position.x * 100 + '%', top: position.y * 100 + '%',
          transform: `translate(-${position.x * 100}%, -${position.y * 100}%)`,
          pointerEvents: 'auto', touchAction: 'none', position: 'absolute', userSelect: 'none', cursor: 'grab' }}
        title="Bấm để mở hoặc đóng. Kéo để di chuyển."
        onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={finishDrag}
        onPointerCancel={finishDrag} onLostPointerCapture={finishDrag}
        onClick={event => {
          if (!suppressClick.current || event.detail === 0) setIsOpen(prev => !prev);
          suppressClick.current = false;
        }}
        aria-label={isOpen ? 'Thu gọn Trợ lý Học đường AI' : 'Mở Trợ lý Học đường AI'}
        className="flex w-max items-center gap-2 whitespace-nowrap rounded-full bg-[#1B365D] px-4 py-3 text-sm font-medium text-white shadow-lg transition-colors hover:bg-[#142947] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
      >
        {isOpen ? <CloseIcon className="h-5 w-5" /> : <ChatBubbleIcon className="h-5 w-5 text-[#D4AF37]" />}
        <span className="hidden sm:inline">{isOpen ? 'Đóng Trợ lý' : 'Trợ lý AI'}</span>
      </button>
    </div>
  );
}
