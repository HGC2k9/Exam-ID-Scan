"use client";

import { useState } from "react";
import { ZoomIn, X, Type } from "lucide-react";
import { MathText } from "@/components/MathText";
import { SafeImage } from "@/components/SafeImage";

interface QuestionStemProps {
  shortId: string;
  contentLatex: string;
  imageUrls?: string[];
  isAiGenerated?: boolean;
}

/**
 * Hiển thị đề dẫn câu hỏi:
 * - Với câu từ đề PDF upload có ảnh cắt vùng đề (imageUrls[0] & !isAiGenerated): ưu tiên hiển thị ảnh gốc sắc nét + phóng to, tùy chọn mở văn bản OCR.
 * - Với câu AI sinh hoặc câu không có ảnh cắt: hiển thị MathText + hình minh họa bổ trợ.
 */
export function QuestionStem({
  shortId,
  contentLatex,
  imageUrls = [],
  isAiGenerated = true,
}: QuestionStemProps) {
  const [zoomSrc, setZoomSrc] = useState<string | null>(null);
  const [showOcrText, setShowOcrText] = useState(false);

  const hasCroppedStem = !isAiGenerated && imageUrls.length > 0;

  return (
    <div>
      {hasCroppedStem ? (
        <div className="space-y-2">
          <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-white p-2 shadow-2xs">
            <button
              type="button"
              onClick={() => setZoomSrc(imageUrls[0])}
              aria-label={`Phóng to ảnh đề câu ${shortId}`}
              className="block w-full text-left"
            >
              <SafeImage
                src={imageUrls[0]}
                alt={contentLatex || `Ảnh đề câu hỏi ${shortId}`}
                className="mx-auto w-full rounded-lg"
              />
            </button>
            <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-1.5 text-[11px] text-slate-500">
              <button
                type="button"
                onClick={() => setZoomSrc(imageUrls[0])}
                className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline"
              >
                <ZoomIn className="h-3.5 w-3.5" /> Chạm để phóng to ảnh đề
              </button>
              {contentLatex && (
                <button
                  type="button"
                  onClick={() => setShowOcrText((v) => !v)}
                  className="inline-flex items-center gap-1 font-medium text-slate-500 hover:text-slate-800"
                >
                  <Type className="h-3.5 w-3.5" />
                  {showOcrText ? "Ẩn bản chữ" : "Xem bản chữ"}
                </button>
              )}
            </div>
          </div>

          {showOcrText && contentLatex && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm leading-relaxed text-slate-700">
              <MathText text={contentLatex} />
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="text-[15px] leading-relaxed text-slate-900 sm:text-base">
            <MathText text={contentLatex} />
          </div>
          {imageUrls.length > 0 && (
            <div className="mt-3.5 flex flex-col items-center gap-2.5">
              {imageUrls.map((src, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setZoomSrc(src)}
                  aria-label={`Phóng to hình minh họa ${shortId}`}
                  className="overflow-hidden rounded-xl border border-slate-200 bg-white p-2 shadow-2xs transition hover:border-blue-300"
                >
                  <SafeImage
                    src={src}
                    alt={`Hình minh họa ${shortId}`}
                    className="max-h-72 w-auto"
                  />
                </button>
              ))}
            </div>
          )}
        </>
      )}

      {zoomSrc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Phóng to hình câu hỏi"
          onClick={() => setZoomSrc(null)}
        >
          <div
            className="relative max-h-[90dvh] w-full max-w-3xl overflow-auto rounded-2xl bg-white p-3 shadow-2xl sm:p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="rounded-md bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-700">
                {shortId}
              </span>
              <button
                type="button"
                onClick={() => setZoomSrc(null)}
                aria-label="Đóng ảnh phóng to"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <SafeImage src={zoomSrc} alt={`Ảnh phóng to ${shortId}`} className="mx-auto w-full" />
          </div>
        </div>
      )}
    </div>
  );
}
