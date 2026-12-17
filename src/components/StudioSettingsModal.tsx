import React, { useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, ShieldCheck, Sparkles, Terminal, Wand2, X } from 'lucide-react';
import {
  isValidInteractionId,
  sanitizeAiStudioPayloadInput,
  type SanitizedAiStudioInput,
} from '../utils/omniPromptBuilder';

declare global {
  interface Window {
    aistudio?: {
      hasSelectedApiKey?: () => Promise<boolean>;
      openSelectKey?: () => Promise<void>;
    };
  }
}

interface StudioCapabilities {
  geminiReady: boolean;
  omniFlashModel: string;
  museApiConfigured: boolean;
}

interface StudioSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeInteractionId?: string;
  activeOmniPrompt: string;
  onApplyExtractedSession: (options: {
    interactionId?: string;
    prompt?: string;
    runImmediately: boolean;
  }) => void;
}

export function StudioSettingsModal({
  isOpen,
  onClose,
  activeInteractionId,
  activeOmniPrompt,
  onApplyExtractedSession,
}: StudioSettingsModalProps) {
  const [capabilities, setCapabilities] = useState<StudioCapabilities | null>(null);
  const [rawPasteText, setRawPasteText] = useState('');
  const [extractedId, setExtractedId] = useState(activeInteractionId || '');
  const [extractedPrompt, setExtractedPrompt] = useState('');
  const [sanitizedNotice, setSanitizedNotice] = useState<SanitizedAiStudioInput | null>(null);
  const [bridgeMessage, setBridgeMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setExtractedId(activeInteractionId || '');
    setBridgeMessage(null);
    fetch('/api/capabilities')
      .then((r) => r.json())
      .then((data: StudioCapabilities) => setCapabilities(data))
      .catch(() => {});
  }, [isOpen, activeInteractionId]);

  if (!isOpen) return null;

  const handlePasteOrChange = (value: string) => {
    const sanitized = sanitizeAiStudioPayloadInput(value);

    // If raw cookies / SAPISIDHASH / keys were detected, immediately scrub them from the input state
    if (sanitized.strippedCredentials) {
      setSanitizedNotice(sanitized);
      if (sanitized.interactionId) {
        setExtractedId(sanitized.interactionId);
      }
      if (sanitized.prompt) {
        setExtractedPrompt(sanitized.prompt);
      }
      const safeDisplayLines = [
        sanitized.interactionId ? `previous_interaction_id: ${sanitized.interactionId}` : '',
        sanitized.prompt ? `prompt: ${sanitized.prompt}` : '',
      ].filter(Boolean);
      setRawPasteText(
        safeDisplayLines.length > 0
          ? safeDisplayLines.join('\n')
          : '[Đã tự động hủy chuỗi Cookie / SAPISIDHASH thô để bảo vệ tài khoản]'
      );
      return;
    }

    setRawPasteText(value);
    setSanitizedNotice(null);
    if (sanitized.interactionId) {
      setExtractedId(sanitized.interactionId);
    }
    if (sanitized.prompt) {
      setExtractedPrompt(sanitized.prompt);
    }
  };

  const handleConnectOfficialAiStudio = async () => {
    try {
      if (window.aistudio?.openSelectKey) {
        await window.aistudio.openSelectKey();
        setBridgeMessage(
          'Đã mở hộp thoại liên kết khóa Google AI Studio chính thức. Mọi lượt tạo video sẽ xác thực an toàn qua máy chủ.'
        );
      } else {
        setBridgeMessage(
          'Máy chủ đang sử dụng biến môi trường GEMINI_API_KEY cấu hình trong mục Settings > Secrets của AI Studio.'
        );
      }
    } catch {
      setBridgeMessage(
        'Vui lòng cấu hình GEMINI_API_KEY trực tiếp trong mục Settings > Secrets của môi trường AI Studio.'
      );
    }
  };

  const validId = extractedId.trim() && isValidInteractionId(extractedId.trim());

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="studio-settings-title"
      data-testid="studio-settings-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[90vh] w-full max-w-[600px] flex-col overflow-hidden rounded-2xl border border-white/[0.12] bg-[#13161D] text-[#F3F4F6] shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FF4D2E]/15 text-[#FF6B4A]">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="studio-settings-title"
                className="font-display text-base font-bold text-white"
              >
                Cài đặt kết nối &amp; Phiên Google AI Studio
              </h2>
              <p className="text-xs text-zinc-400">
                Quản lý kết nối gemini-omni-1.2-flash và bộ lọc phiên CreateInteractionStream an toàn
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="close-settings-modal-btn"
            onClick={onClose}
            aria-label="Đóng cài đặt"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-5">
          {/* 1. Official AI Studio Server Connection Status */}
          <div className="flex flex-col gap-2.5 rounded-xl border border-white/[0.08] bg-[#0B0D11] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white">
                1. Phương thức xác thực Google AI Studio chính thức
              </span>
              <span
                data-testid="settings-server-status-badge"
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${
                  capabilities?.geminiReady !== false
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : 'bg-amber-500/15 text-amber-300'
                }`}
              >
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                <span>
                  {capabilities?.geminiReady !== false
                    ? 'Máy chủ GEMINI_API_KEY: Đã kích hoạt'
                    : 'Chưa cấu hình GEMINI_API_KEY'}
                </span>
              </span>
            </div>

            <p className="text-xs leading-relaxed text-zinc-300">
              Để bảo vệ tài khoản Google của bạn, ứng dụng <strong>không lưu trữ Cookie phiên trình duyệt</strong>{' '}
              (như <code className="text-zinc-200">SID</code>, <code className="text-zinc-200">SAPISID</code>,{' '}
              <code className="text-zinc-200">__Secure-1PSID</code>,{' '}
              <code className="text-zinc-200">SAPISIDHASH</code>) và không nhập khóa API trên giao diện web.
              Toàn bộ yêu cầu tạo video <code className="text-zinc-200">gemini-omni-1.2-flash</code> được ký
              an toàn phía máy chủ qua <code className="text-zinc-200">process.env.GEMINI_API_KEY</code>.
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                data-testid="open-official-aistudio-auth-btn"
                onClick={handleConnectOfficialAiStudio}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#FF4D2E] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#FF6247] cursor-pointer"
              >
                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Liên kết khóa Google AI Studio chính thức</span>
              </button>
              <span className="text-[11px] text-zinc-400">
                hoặc đặt <code className="text-zinc-300">GEMINI_API_KEY</code> trong mục{' '}
                <strong>Settings &gt; Secrets</strong>
              </span>
            </div>

            {bridgeMessage ? (
              <p className="rounded-lg border border-emerald-500/30 bg-emerald-950/30 px-3 py-2 text-xs text-emerald-200">
                {bridgeMessage}
              </p>
            ) : null}
          </div>

          {/* 2. Safe AI Studio DevTools / CreateInteractionStream Session Extractor */}
          <div className="flex flex-col gap-2.5 rounded-xl border border-white/[0.08] bg-[#0B0D11] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Terminal className="h-3.5 w-3.5 text-[#FF6B4A]" aria-hidden="true" />
                <span className="text-xs font-semibold text-white">
                  2. Bộ lọc lệnh cURL / Phiên AI Studio (Tự động xóa Cookie &amp; Header nhạy cảm)
                </span>
              </div>
            </div>

            <p className="text-xs leading-relaxed text-zinc-400">
              Nếu bạn sao chép lệnh <code className="text-zinc-300">CreateInteractionStream</code> từ DevTools
              của Google AI Studio, hãy dán vào ô dưới đây. Hệ thống sẽ <strong>tự động xóa sạch mọi Cookie/SAPISIDHASH</strong>{' '}
              ngay lập tức và chỉ trích xuất mã phiên <code className="text-zinc-300">v1_...</code> cùng nội dung
              chỉnh sửa video để chạy qua SDK máy chủ.
            </p>

            <textarea
              rows={3}
              data-testid="settings-aistudio-payload-input"
              value={rawPasteText}
              onChange={(e) => handlePasteOrChange(e.target.value)}
              placeholder='Dán lệnh curl CreateInteractionStream hoặc mã phiên "v1_ChZNOWNTYTV..." vào đây...'
              className="w-full resize-none rounded-lg border border-white/[0.12] bg-[#13161D] px-3 py-2 font-mono text-xs text-zinc-200 placeholder:text-zinc-500 focus:border-[#FF4D2E] focus:outline-none"
            />

            {sanitizedNotice?.strippedCredentials ? (
              <div
                role="status"
                data-testid="cookie-scrubbed-alert"
                className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-950/35 px-3 py-2 text-xs leading-relaxed text-emerald-200"
              >
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                <span>
                  {sanitizedNotice.detectedCookieOnly
                    ? 'Đã phát hiện và tự động hủy chuỗi Cookie phiên Google thô. Vui lòng sử dụng nút "Liên kết khóa Google AI Studio chính thức" ở mục 1 hoặc dán lệnh CreateInteractionStream có chứa mã phiên v1_...'
                    : 'Đã tự động lọc bỏ và hủy toàn bộ header Authorization (SAPISIDHASH), Cookie và khóa API khỏi dữ liệu dán. Chỉ giữ lại mã phiên v1_... và câu lệnh chỉnh sửa an toàn.'}
                </span>
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 pt-1">
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="settings-extracted-id"
                  className="text-[11px] font-medium text-zinc-400"
                >
                  Mã phiên trích xuất (previous_interaction_id)
                </label>
                <input
                  id="settings-extracted-id"
                  data-testid="settings-extracted-id"
                  type="text"
                  value={extractedId}
                  onChange={(e) => setExtractedId(e.target.value)}
                  placeholder="v1_ChZNOWNTYTVYUU9leUlxdHNQc0k3Nk1B..."
                  className="h-8 rounded-lg border border-white/[0.1] bg-[#13161D] px-2.5 font-mono text-xs text-white placeholder:text-zinc-600 focus:border-[#FF4D2E] focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="settings-extracted-prompt"
                  className="text-[11px] font-medium text-zinc-400"
                >
                  Lệnh tinh chỉnh trích xuất (Prompt)
                </label>
                <input
                  id="settings-extracted-prompt"
                  data-testid="settings-extracted-prompt"
                  type="text"
                  value={extractedPrompt}
                  onChange={(e) => setExtractedPrompt(e.target.value)}
                  placeholder='VD: "hình ảnh bàn phím chưa đồng nhất"'
                  className="h-8 rounded-lg border border-white/[0.1] bg-[#13161D] px-2.5 text-xs text-white placeholder:text-zinc-600 focus:border-[#FF4D2E] focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] bg-[#0B0D11] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 items-center rounded-lg border border-white/[0.12] px-3.5 text-xs font-medium text-zinc-300 hover:bg-white/[0.06] hover:text-white cursor-pointer"
          >
            Đóng
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="settings-save-session-btn"
              disabled={!validId && !extractedPrompt.trim()}
              onClick={() => {
                onApplyExtractedSession({
                  interactionId: validId ? extractedId.trim() : undefined,
                  prompt: extractedPrompt.trim() || undefined,
                  runImmediately: false,
                });
                onClose();
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.16] bg-white/[0.06] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-white/[0.12] disabled:opacity-40 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Nạp phiên vào Studio</span>
            </button>

            <button
              type="button"
              data-testid="settings-run-session-btn"
              disabled={!validId && !extractedPrompt.trim() && !activeOmniPrompt.trim()}
              onClick={() => {
                onApplyExtractedSession({
                  interactionId: validId ? extractedId.trim() : undefined,
                  prompt: extractedPrompt.trim() || undefined,
                  runImmediately: true,
                });
                onClose();
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#FF4D2E] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#FF6247] disabled:opacity-40 cursor-pointer"
            >
              <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Áp dụng &amp; Tạo video ngay</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
