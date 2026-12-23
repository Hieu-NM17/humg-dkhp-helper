import React from 'react';
import { createRoot } from 'react-dom/client';
import { CalendarDays, ExternalLink, ShieldCheck } from 'lucide-react';
import '../styles/app.css';

const PopupApp: React.FC = () => {
  const handleOpenPortal = () => {
    chrome.runtime.sendMessage({ type: 'HUMG_OPEN_WORKSPACE' });
    window.close();
  };

  return (
    <div className="w-[330px] p-4 bg-white text-slate-900 space-y-3.5">
      <div className="flex items-center gap-2.5">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-teal-600 text-white flex items-center justify-center shadow-xs">
          <CalendarDays className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-sm font-extrabold text-slate-900 leading-tight">
            HUMG ĐKHP Thông Minh
          </h1>
          <p className="text-[11px] text-slate-500">daotaodaihoc.humg.edu.vn</p>
        </div>
      </div>

      <ul className="text-xs text-slate-600 space-y-1.5 bg-slate-50 p-3 rounded-xl border border-slate-200">
        <li>• <strong>Thời khóa biểu Live</strong> cập nhật tức thì khi chọn môn</li>
        <li>• <strong>Gợi ý & đổi khung giờ</strong> trực tiếp ngay trên lưới TKB</li>
        <li>• <strong>Báo đỏ hết slot</strong> & theo dõi chỗ trống (Option C)</li>
        <li>• <strong>Tìm kiếm & ướm thử</strong> không gửi lệnh khi chưa xác nhận</li>
      </ul>

      <button
        type="button"
        onClick={handleOpenPortal}
        className="w-full py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm cursor-pointer transition"
      >
        <ExternalLink className="w-4 h-4" />
        Mở giao diện ĐKHP trên HUMG
      </button>

      <div className="flex items-center gap-1.5 text-[10.5px] text-emerald-700 bg-emerald-50 px-2.5 py-2 rounded-lg border border-emerald-200">
        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
        <span>An toàn: Mọi đăng ký/thay đổi đều yêu cầu bạn xác nhận trực tiếp.</span>
      </div>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <PopupApp />
  </React.StrictMode>
);
