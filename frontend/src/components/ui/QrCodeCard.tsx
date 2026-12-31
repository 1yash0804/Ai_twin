"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

interface QrCodeCardProps {
  value: string;
  title: string;
  subtitle: string;
}

export function QrCodeCard({ value, title, subtitle }: QrCodeCardProps) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: 220,
      margin: 2,
      color: { dark: "#06070A", light: "#FFFFFF" },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [value]);

  return (
    <div className="flex flex-col sm:flex-row items-center gap-5 p-5 rounded-2xl bg-[#0B0D13] border border-white/10">
      <div className="w-[180px] h-[180px] shrink-0 rounded-xl bg-white p-2 flex items-center justify-center shadow-lg">
        {dataUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={dataUrl}
            alt={title}
            width={164}
            height={164}
            className="w-full h-full object-contain rounded"
          />
        ) : (
          <div className="w-full h-full rounded bg-slate-200 animate-pulse" />
        )}
      </div>
      <div className="space-y-1.5 text-center sm:text-left">
        <p className="text-sm font-semibold text-white">{title}</p>
        <p className="text-xs text-slate-400 leading-relaxed max-w-sm">
          {subtitle}
        </p>
      </div>
    </div>
  );
}
