"use client";

import React, { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { Button } from "@/components/ui/button";
import { Camera, X } from "lucide-react";

interface QrCameraScannerProps {
  onScanSuccess: (decodedText: string) => void;
  onClose: () => void;
}

export function QrCameraScanner({ onScanSuccess, onClose }: QrCameraScannerProps) {
  const [error, setError] = useState("");
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const regionId = "parkflow-qr-reader";

  useEffect(() => {
    let active = true;
    const html5Qr = new Html5Qrcode(regionId);
    scannerRef.current = html5Qr;

    html5Qr
      .start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          if (!active) return;
          active = false;
          html5Qr
            .stop()
            .catch(() => {})
            .finally(() => {
              onScanSuccess(decodedText);
            });
        },
        () => {
          // Ignore per-frame decode misses
        }
      )
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? `Camera unavailable: ${err.message}`
              : "Camera permission denied or no camera found on this device"
          );
        }
      });

    return () => {
      active = false;
      if (scannerRef.current?.isScanning) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, [onScanSuccess]);

  return (
    <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
          <Camera className="h-4 w-4 text-blue-600" />
          <span>Point camera at Parking QR Ticket</span>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={onClose}>
          <X className="h-3.5 w-3.5" /> Close Camera
        </Button>
      </div>
      {error ? (
        <div className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          {error}
        </div>
      ) : (
        <div id={regionId} className="mx-auto max-w-xs overflow-hidden rounded-md bg-black" />
      )}
    </div>
  );
}
