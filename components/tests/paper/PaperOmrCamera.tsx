"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Camera, Check, Loader2, RefreshCcw, X } from "lucide-react";

import { assessOmrCanvas, type OmrFrameAssessment } from "@/components/tests/paper/omr-client";
import { cn } from "@/lib/utils";

function frameToCanvas(video: HTMLVideoElement, maxWidth = 760) {
  const sourceWidth = video.videoWidth || 1;
  const sourceHeight = video.videoHeight || 1;
  const scale = Math.min(1, maxWidth / sourceWidth);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(sourceWidth * scale));
  canvas.height = Math.max(1, Math.round(sourceHeight * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("CAMERA_CANVAS_UNAVAILABLE");
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas;
}

async function captureFile(video: HTMLVideoElement) {
  const sourceWidth = video.videoWidth || 1;
  const sourceHeight = video.videoHeight || 1;
  const scale = Math.min(1, 2400 / Math.max(sourceWidth, sourceHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(sourceWidth * scale));
  canvas.height = Math.max(1, Math.round(sourceHeight * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("CAMERA_CANVAS_UNAVAILABLE");
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  const assessment = assessOmrCanvas(canvas);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((value) => value ? resolve(value) : reject(new Error("CAMERA_CAPTURE_FAILED")), "image/jpeg", 0.95);
  });
  return {
    file: new File([blob], `ghasham-answer-sheet-${Date.now()}.jpg`, { type: "image/jpeg" }),
    previewUrl: URL.createObjectURL(blob),
    assessment,
  };
}

export default function PaperOmrCamera({
  open,
  isArabic,
  onClose,
  onUse,
}: {
  open: boolean;
  isArabic: boolean;
  onClose: () => void;
  onUse: (file: File) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [starting, setStarting] = useState(false);
  const [cameraError, setCameraError] = useState(false);
  const [assessment, setAssessment] = useState<OmrFrameAssessment | null>(null);
  const [capture, setCapture] = useState<{ file: File; previewUrl: string; assessment: OmrFrameAssessment } | null>(null);

  const copy = isArabic ? {
    title: "تصوير ورقة التظليل",
    starting: "جاري تشغيل الكاميرا...",
    cameraError: "تعذر تشغيل الكاميرا. تأكد من السماح بالوصول للكاميرا أو استخدم رفع صورة.",
    ready: "ممتاز — الورقة جاهزة للتصوير",
    portrait: "خلّ الجوال بالطول",
    markers: "أدخل علامات الزوايا الأربع كاملة داخل الإطار",
    far: "قرّب الجوال قليلًا من الورقة",
    close: "أبعد الجوال قليلًا حتى تظهر الورقة كاملة",
    dark: "الإضاءة منخفضة — زِد الإضاءة بدون ظلال",
    glare: "فيه انعكاس قوي — غيّر زاوية الجوال أو الإضاءة",
    blur: "ثبّت الجوال قليلًا حتى تصبح الصورة أوضح",
    capture: "التقاط",
    retake: "إعادة التصوير",
    use: "استخدام الصورة",
    useAnyway: "استخدام على أي حال",
    previewGood: "الصورة مناسبة للتصحيح",
    previewNeedsHelp: "الصورة قد تحتاج تحديد الزوايا يدويًا أثناء التصحيح",
    markersFound: "علامات مكتشفة",
  } : {
    title: "Capture answer sheet",
    starting: "Starting camera...",
    cameraError: "Could not start the camera. Allow camera access or upload an image instead.",
    ready: "Great — the sheet is ready to capture",
    portrait: "Hold the phone in portrait orientation",
    markers: "Keep all four corner markers inside the frame",
    far: "Move a little closer to the sheet",
    close: "Move back slightly so the whole sheet is visible",
    dark: "Lighting is too low — add even light without shadows",
    glare: "Strong glare detected — change the phone or light angle",
    blur: "Hold the phone steady until the image is sharper",
    capture: "Capture",
    retake: "Retake",
    use: "Use image",
    useAnyway: "Use anyway",
    previewGood: "This image is suitable for grading",
    previewNeedsHelp: "This image may need manual corner selection during grading",
    markersFound: "Markers found",
  };

  const guidance = useMemo(() => {
    if (!assessment) return copy.markers;
    return copy[assessment.issue];
  }, [assessment, copy]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let timer = 0;

    const stop = () => {
      if (timer) window.clearTimeout(timer);
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };

    const analyse = () => {
      if (cancelled) return;
      const video = videoRef.current;
      if (video && video.readyState >= 2 && video.videoWidth > 0) {
        try {
          setAssessment(assessOmrCanvas(frameToCanvas(video)));
        } catch {
          // Keep camera running even if a single preview frame fails.
        }
      }
      timer = window.setTimeout(analyse, 500);
    };

    const start = async () => {
      setStarting(true);
      setCameraError(false);
      setAssessment(null);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1920 },
            height: { ideal: 2560 },
          },
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        analyse();
      } catch (error) {
        console.error("OMR camera failed", error);
        if (!cancelled) setCameraError(true);
      } finally {
        if (!cancelled) setStarting(false);
      }
    };

    void start();
    return () => {
      cancelled = true;
      stop();
    };
  }, [open]);

  useEffect(() => () => {
    if (capture?.previewUrl) URL.revokeObjectURL(capture.previewUrl);
  }, [capture]);

  if (!open) return null;

  const close = () => {
    if (capture?.previewUrl) URL.revokeObjectURL(capture.previewUrl);
    setCapture(null);
    onClose();
  };

  const takePhoto = async () => {
    const video = videoRef.current;
    if (!video || video.readyState < 2) return;
    try {
      const next = await captureFile(video);
      if (capture?.previewUrl) URL.revokeObjectURL(capture.previewUrl);
      setCapture(next);
    } catch (error) {
      console.error("OMR capture failed", error);
    }
  };

  const retake = () => {
    if (capture?.previewUrl) URL.revokeObjectURL(capture.previewUrl);
    setCapture(null);
  };

  const useCapture = () => {
    if (!capture) return;
    const file = capture.file;
    URL.revokeObjectURL(capture.previewUrl);
    setCapture(null);
    onUse(file);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/85 p-0 sm:p-4" dir={isArabic ? "rtl" : "ltr"}>
      <div className="flex h-full w-full max-w-4xl flex-col overflow-hidden bg-black sm:h-auto sm:max-h-[94vh] sm:rounded-3xl sm:border sm:border-white/10">
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3 text-white">
          <h2 className="text-sm font-black sm:text-base">{copy.title}</h2>
          <button type="button" onClick={close} className="grid size-9 place-items-center rounded-xl bg-white/10 hover:bg-white/15"><X className="size-4" /></button>
        </div>

        <div className="relative min-h-0 flex-1 overflow-hidden bg-black">
          {capture ? (
            <img src={capture.previewUrl} alt="" className="h-full max-h-[76vh] w-full object-contain" />
          ) : (
            <video ref={videoRef} playsInline muted className="h-full max-h-[76vh] min-h-[55vh] w-full object-cover" />
          )}

          {!capture && !cameraError && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center p-5 sm:p-8">
              <div className={cn("relative h-[88%] max-h-[70vh] w-auto max-w-[92%] rounded-2xl border-2 transition", assessment?.ready ? "border-emerald-400 shadow-[0_0_0_9999px_rgba(0,0,0,.24)]" : "border-white/70 shadow-[0_0_0_9999px_rgba(0,0,0,.32)]")} style={{ aspectRatio: "1000 / 1414" }}>
                <span className="absolute -left-0.5 -top-0.5 size-7 rounded-tl-xl border-l-4 border-t-4 border-current" />
                <span className="absolute -right-0.5 -top-0.5 size-7 rounded-tr-xl border-r-4 border-t-4 border-current" />
                <span className="absolute -bottom-0.5 -left-0.5 size-7 rounded-bl-xl border-b-4 border-l-4 border-current" />
                <span className="absolute -bottom-0.5 -right-0.5 size-7 rounded-br-xl border-b-4 border-r-4 border-current" />
              </div>
            </div>
          )}

          {starting && <div className="absolute inset-0 grid place-items-center bg-black/70 text-white"><div className="flex items-center gap-2 text-sm font-black"><Loader2 className="size-5 animate-spin" />{copy.starting}</div></div>}
          {cameraError && <div className="absolute inset-0 grid place-items-center p-8 text-center text-sm font-bold leading-7 text-white">{copy.cameraError}</div>}
        </div>

        <div className="border-t border-white/10 bg-black px-4 py-4 text-white">
          {capture ? (
            <div className="grid gap-3">
              <div className={cn("flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-sm font-black", capture.assessment.ready ? "bg-emerald-500/15 text-emerald-200" : "bg-amber-500/15 text-amber-100")}>
                <span>{capture.assessment.ready ? copy.previewGood : copy.previewNeedsHelp}</span>
                <span className="shrink-0 text-xs">{copy.markersFound}: {capture.assessment.markerCount}/4</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={retake} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-white/10 text-sm font-black hover:bg-white/15"><RefreshCcw className="size-4" />{copy.retake}</button>
                <button type="button" onClick={useCapture} className={cn("inline-flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-black", capture.assessment.ready ? "bg-emerald-500 text-white" : "bg-brand text-white")}><Check className="size-4" />{capture.assessment.ready ? copy.use : copy.useAnyway}</button>
              </div>
            </div>
          ) : (
            <div className="grid gap-3">
              <div className={cn("rounded-2xl px-4 py-3 text-center text-sm font-black", assessment?.ready ? "bg-emerald-500/15 text-emerald-200" : "bg-white/10 text-white")}>
                {guidance}
                {assessment && <span className="ms-2 text-xs opacity-70">({assessment.markerCount}/4)</span>}
              </div>
              <button type="button" disabled={starting || cameraError} onClick={() => void takePhoto()} className="mx-auto inline-flex h-12 min-w-40 items-center justify-center gap-2 rounded-full bg-white px-6 text-sm font-black text-black disabled:opacity-40">
                <Camera className="size-5" />{copy.capture}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
