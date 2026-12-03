"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { QrCode } from "lucide-react";

export function QRCodeDisplay({
  value,
  label,
  size = 136,
}: {
  value: string;
  label?: string;
  size?: number;
}) {
  const [dataUrl, setDataUrl] = useState<string>("");

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 1,
      color: { dark: "#1E293B", light: "#FFFFFF" },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [value, size]);

  return (
    <div className="inline-flex flex-col items-center rounded-2xl border border-orange-200 bg-white p-3 shadow-xs">
      {dataUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={dataUrl}
          alt={`QR code for ${value}`}
          width={size}
          height={size}
          className="rounded-lg"
        />
      ) : (
        <div
          style={{ width: size, height: size }}
          className="flex items-center justify-center rounded-lg bg-slate-100 text-slate-400"
        >
          <QrCode className="h-10 w-10" />
        </div>
      )}
      <span className="mt-2 font-mono text-xs font-bold tracking-wide text-slate-800">
        {value}
      </span>
      {label && (
        <span className="mt-0.5 text-[11px] text-slate-500">{label}</span>
      )}
    </div>
  );
}
