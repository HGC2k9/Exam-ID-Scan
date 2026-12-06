"use client";

import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { X, Camera, AlertCircle } from "lucide-react";

interface QrScannerModalProps {
  open: boolean;
  onClose: () => void;
  onDetected: (questionId: string) => void;
}

function extractQuestionId(rawValue: string): string | null {
  const trimmed = rawValue.trim();
  if (!trimmed) return null;

  try {
    const url = new URL(trimmed);
    const match = url.pathname.match(/\/q\/([^/?#]+)/i);
    if (match?.[1]) {
      return decodeURIComponent(match[1]).toUpperCase();
    }
  } catch {
    // Không phải URL -> xử lý như mã ID trực tiếp
  }

  const pathMatch = trimmed.match(/\/q\/([^/?#]+)/i);
  if (pathMatch?.[1]) {
    return decodeURIComponent(pathMatch[1]).toUpperCase();
  }

  return trimmed.toUpperCase();
}

export function QrScannerModal({ open, onClose, onDetected }: QrScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(true);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    let animationFrameId = 0;
    let stream: MediaStream | null = null;

    const stopStream = () => {
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
        stream = null;
      }
    };

    const startCamera = async () => {
      setError(null);
      setStarting(true);

      if (!navigator.mediaDevices?.getUserMedia) {
        setError(
          "Trình duyệt không hỗ trợ mở camera hoặc trang chưa chạy qua HTTPS (iOS Safari yêu cầu HTTPS để dùng camera)."
        );
        setStarting(false);
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });

        if (cancelled) {
          stopStream();
          return;
        }

        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();
        setStarting(false);

        const scanFrame = () => {
          if (cancelled) return;
          const v = videoRef.current;
          const canvas = canvasRef.current;
          if (v && canvas && v.readyState === v.HAVE_ENOUGH_DATA) {
            const width = v.videoWidth;
            const height = v.videoHeight;
            if (width > 0 && height > 0) {
              canvas.width = width;
              canvas.height = height;
              const ctx = canvas.getContext("2d", { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(v, 0, 0, width, height);
                const imageData = ctx.getImageData(0, 0, width, height);
                const code = jsQR(imageData.data, width, height, {
                  inversionAttempts: "dontInvert",
                });
                if (code?.data) {
                  const id = extractQuestionId(code.data);
                  if (id) {
                    stopStream();
                    onDetected(id);
                    return;
                  }
                }
              }
            }
          }
          animationFrameId = requestAnimationFrame(scanFrame);
        };

        animationFrameId = requestAnimationFrame(scanFrame);
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : "Không thể truy cập camera";
          setError(
            `Không mở được camera (${msg}). Vui lòng cấp quyền Camera trong Cài đặt Safari/iPhone.`
          );
          setStarting(false);
        }
      }
    };

    startCamera();

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [open, onDetected]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-950/95 text-white pt-safe pb-safe"
      role="dialog"
      aria-modal="true"
      aria-label="Quét mã QR câu hỏi"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2">
          <Camera className="h-5 w-5 text-indigo-400" />
          <span className="text-base font-semibold">Quét mã QR trên đề</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white active:bg-white/20"
          aria-label="Đóng camera"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Camera Viewfinder */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden px-4">
        {error ? (
          <div className="max-w-sm rounded-2xl border border-rose-500/40 bg-rose-950/60 p-5 text-center">
            <AlertCircle className="mx-auto h-8 w-8 text-rose-400" />
            <p className="mt-3 text-sm leading-relaxed text-rose-100">{error}</p>
            <button
              type="button"
              onClick={onClose}
              className="mt-4 w-full rounded-xl bg-white px-4 py-3 text-sm font-semibold text-slate-900"
            >
              Đóng
            </button>
          </div>
        ) : (
          <div className="relative aspect-square w-full max-w-sm overflow-hidden rounded-3xl border-2 border-white/20 bg-black">
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className="h-full w-full object-cover"
            />
            <canvas ref={canvasRef} className="hidden" />

            {/* Khung ngắm QR */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="h-52 w-52 rounded-2xl border-2 border-indigo-400 shadow-[0_0_0_9999px_rgba(2,6,23,0.45)]" />
            </div>

            {starting && (
              <div className="absolute inset-0 flex items-center justify-center bg-slate-950/70 text-sm text-slate-200">
                Đang khởi động camera...
              </div>
            )}
          </div>
        )}
      </div>

      <p className="px-6 py-4 text-center text-xs text-slate-300">
        Đưa mã QR cạnh câu hỏi vào giữa khung hình để mở lời giải tự động.
      </p>
    </div>
  );
}
