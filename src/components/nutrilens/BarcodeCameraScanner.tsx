import { useEffect, useRef, useState } from "react";
import type { IScannerControls } from "@zxing/browser";
import { Button } from "@/components/ui/button";
import { X } from "lucide-react";
import { toast } from "sonner";

/**
 * Live rear-camera barcode scanner. Opens getUserMedia with
 * facingMode "environment", decodes continuously with ZXing's
 * BrowserMultiFormatReader, and calls `onDetected(barcode)` on the first
 * successful decode. The camera track is always released on unmount or close.
 *
 * Client-only: ZXing is imported dynamically inside an effect.
 */
export function BarcodeCameraScanner({
  onDetected,
  onClose,
  onUnavailable,
}: {
  onDetected: (barcode: string) => void;
  onClose: () => void;
  /** Called when the camera can't be used (permission denied / no device). */
  onUnavailable: (reason: "denied" | "no-camera" | "error") => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const handledRef = useRef(false);
  const [starting, setStarting] = useState(true);

  // Stable refs to callbacks so the start effect runs exactly once.
  const onDetectedRef = useRef(onDetected);
  const onUnavailableRef = useRef(onUnavailable);
  onDetectedRef.current = onDetected;
  onUnavailableRef.current = onUnavailable;

  useEffect(() => {
    let cancelled = false;

    function release() {
      try {
        controlsRef.current?.stop();
      } catch {
        // ignore
      }
      controlsRef.current = null;
      // Belt-and-suspenders: stop any tracks still attached to the element.
      const stream = videoRef.current?.srcObject as MediaStream | null;
      stream?.getTracks().forEach((t) => t.stop());
      if (videoRef.current) videoRef.current.srcObject = null;
    }

    (async () => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        onUnavailableRef.current("no-camera");
        return;
      }
      try {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        if (cancelled) return;
        const reader = new BrowserMultiFormatReader();
        const controls = await reader.decodeFromConstraints(
          { video: { facingMode: { ideal: "environment" } }, audio: false },
          videoRef.current ?? undefined,
          (result) => {
            if (handledRef.current || !result) return;
            const text = result.getText().trim();
            if (!text) return;
            handledRef.current = true;
            release(); // stop the stream immediately on a successful decode
            onDetectedRef.current(text);
          },
        );
        if (cancelled) {
          controls.stop();
          return;
        }
        controlsRef.current = controls;
        setStarting(false);
      } catch (err) {
        if (cancelled) return;
        const name = err instanceof DOMException ? err.name : "";
        if (name === "NotAllowedError" || name === "SecurityError") {
          onUnavailableRef.current("denied");
        } else if (name === "NotFoundError" || name === "OverconstrainedError") {
          onUnavailableRef.current("no-camera");
        } else {
          toast.error("Couldn't start the camera.");
          onUnavailableRef.current("error");
        }
      }
    })();

    return () => {
      cancelled = true;
      release();
    };
  }, []);

  return (
    <div className="space-y-3">
      <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-black">
        <video
          ref={videoRef}
          className="h-full w-full object-cover"
          playsInline
          muted
          aria-label="Live camera barcode scanner"
        />

        {/* Viewfinder overlay */}
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <div className="absolute inset-6 rounded-xl border-2 border-white/70" />
          {/* Animated aim line */}
          <div className="absolute inset-x-10 top-1/2 h-0.5 -translate-y-1/2 bg-primary shadow-[0_0_12px_2px] shadow-primary/70 motion-safe:animate-pulse" />
        </div>

        {starting ? (
          <div className="absolute inset-0 flex items-center justify-center bg-black/40 text-sm text-white">
            Starting camera…
          </div>
        ) : null}

        <button
          type="button"
          onClick={onClose}
          aria-label="Close camera"
          className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <p className="text-center text-xs text-muted-foreground">
        Point the rear camera at the barcode. It scans automatically.
      </p>
      <Button variant="outline" className="w-full" onClick={onClose}>
        Cancel
      </Button>
    </div>
  );
}
