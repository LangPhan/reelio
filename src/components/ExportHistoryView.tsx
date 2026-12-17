import type { ExportedVideo } from '../types/studio';
import { Download, Film } from 'lucide-react';

interface ExportHistoryViewProps {
  exportsList: ExportedVideo[];
  onBackToStudio: () => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ExportHistoryView({ exportsList, onBackToStudio }: ExportHistoryViewProps) {
  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 py-8 sm:px-6">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white">
            Lịch sử xuất video review
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Xem lại và tải xuống các video dọc 9:16 đã kết xuất trong phiên làm việc hiện tại.
          </p>
        </div>
        <button
          type="button"
          onClick={onBackToStudio}
          className="inline-flex h-9 items-center rounded-lg border border-white/[0.12] px-3.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.06] cursor-pointer whitespace-nowrap"
        >
          Quay lại Studio
        </button>
      </div>

      {exportsList.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-white/[0.08] bg-[#13161D] px-6 py-16 text-center">
          <Film className="h-9 w-9 text-zinc-500" aria-hidden="true" />
          <h2 className="mt-4 font-display text-base font-semibold text-white">
            Chưa có video nào được xuất
          </h2>
          <p className="mt-1.5 max-w-md text-sm text-zinc-400">
            Dán link sản phẩm Shopee hoặc TikTok Shop trong Studio, chọn thời lượng 15–60 giây và
            bấm “Xuất video review” để lưu file video tại đây.
          </p>
          <button
            type="button"
            onClick={onBackToStudio}
            className="mt-5 inline-flex h-10 items-center rounded-lg bg-[#FF4D2E] px-4 text-sm font-semibold text-white hover:bg-[#FF6247] cursor-pointer"
          >
            Tạo video review đầu tiên
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {exportsList.map((item) => (
            <article
              key={item.id}
              className="flex flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#13161D]"
            >
              <div className="aspect-[9/12] w-full bg-[#0B0D11]">
                <video
                  src={item.blobUrl}
                  poster={item.thumbnailUrl}
                  controls
                  playsInline
                  className="h-full w-full object-contain"
                />
              </div>
              <div className="flex flex-col gap-3 p-4">
                <div>
                  <h2 className="font-display text-sm font-semibold text-white line-clamp-1">
                    {item.projectTitle}
                  </h2>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-zinc-400 font-mono tabular-nums">
                    <span>{item.platform === 'shopee' ? 'Shopee' : 'TikTok Shop'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.durationSec.toFixed(0)}s</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.resolution}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatFileSize(item.fileSizeBytes)}</span>
                  </div>
                </div>

                <a
                  href={item.blobUrl}
                  download={`review-${item.platform}-${item.durationSec}s.${item.fileExtension}`}
                  className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-[#FF4D2E] px-3 text-xs font-semibold text-white hover:bg-[#FF6247] whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Tải file .{item.fileExtension}</span>
                </a>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
