"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Eraser,
  FileCheck2,
  PenTool,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Type,
  Upload,
  X,
} from "lucide-react";
import {
  TRY_SAMPLE_CUSTOMER,
  buildTryHandwrittenSignatureDataUrl,
} from "@/lib/ecm/ecmTryItData";

export interface TryGovFormResult {
  buyerName: string;
  signerName: string;
  signerTitle: string;
  taxId: string;
  signedDate: string;
  signatureImageDataUrl?: string;
  uploadedFileDataUrl?: string;
  uploadedFileName?: string;
  uploadedMimeType?: string;
  uploadedFileSizeBytes?: number;
  extractedFields?: Record<string, unknown>;
  stateCode?: string;
  formNumber?: string;
  expirationDate?: string;
}

interface EcmTryGovFormSignModalProps {
  open: boolean;
  buyerName?: string;
  signerName?: string;
  taxId?: string;
  stateCode?: string;
  formNumber?: string;
  onClose: () => void;
  onComplete: (result: TryGovFormResult) => void;
  onPromptSignup?: () => void;
}

type SignMode = "one_tap" | "draw" | "type" | "upload";

const MAX_TRY_UPLOAD_BYTES = 2 * 1024 * 1024;

/**
 * Brand-themed official California Resale Certificate (Form CDTFA-230) fill & sign
 * experience for /try, followed immediately by a live forest-green compliance scan.
 * Supports 1-tap animated signature, hand-drawn or typed cursive, AND uploading a
 * real PDF/photo certificate scanned via the secured demo OCR endpoint.
 */
export function EcmTryGovFormSignModal({
  open,
  buyerName = TRY_SAMPLE_CUSTOMER.companyName,
  signerName: initialSignerName = TRY_SAMPLE_CUSTOMER.contactName,
  taxId = TRY_SAMPLE_CUSTOMER.taxId,
  stateCode = TRY_SAMPLE_CUSTOMER.stateCode,
  formNumber = TRY_SAMPLE_CUSTOMER.formNumber,
  onClose,
  onComplete,
  onPromptSignup,
}: EcmTryGovFormSignModalProps) {
  const [phase, setPhase] = useState<"sign" | "scanning">("sign");
  const [signMode, setSignMode] = useState<SignMode>("one_tap");
  const [signerName, setSignerName] = useState(initialSignerName);
  const [signerTitle] = useState("VP of Finance");
  const [oneTapApplied, setOneTapApplied] = useState(false);
  const [oneTapDataUrl, setOneTapDataUrl] = useState<string | undefined>(undefined);
  const [hasDrawnInk, setHasDrawnInk] = useState(false);
  const [scanCheckCount, setScanCheckCount] = useState(0);
  const [uploadedFile, setUploadedFile] = useState<{
    name: string;
    mimeType: string;
    size: number;
    dataUrl: string;
  } | null>(null);
  const [uploadScanning, setUploadScanning] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadLimitHit, setUploadLimitHit] = useState(false);

  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const isDrawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const finalPayloadRef = useRef<TryGovFormResult | null>(null);

  const todayYmd = new Date().toISOString().slice(0, 10);

  // Reset modal state whenever opened
  useEffect(() => {
    if (!open) return;
    setPhase("sign");
    setSignMode("one_tap");
    setSignerName(initialSignerName);
    setOneTapApplied(false);
    setOneTapDataUrl(undefined);
    setHasDrawnInk(false);
    setScanCheckCount(0);
    setUploadedFile(null);
    setUploadScanning(false);
    setUploadError(null);
    setUploadLimitHit(false);
    finalPayloadRef.current = null;
  }, [open, initialSignerName]);

  // Configure HiDPI canvas whenever Draw mode is active
  useEffect(() => {
    if (!open || phase !== "sign" || signMode !== "draw") return;
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(260, Math.round(rect.width || 420));
    const h = Math.max(92, Math.round(rect.height || 104));
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.scale(dpr, dpr);
      ctx.strokeStyle = "#102a63";
      ctx.lineWidth = 2.4;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
    }
    setHasDrawnInk(false);
  }, [open, phase, signMode]);

  // Scanning animation sequence
  useEffect(() => {
    if (!open || phase !== "scanning") return;
    setScanCheckCount(0);
    const t1 = window.setTimeout(() => setScanCheckCount(1), 420);
    const t2 = window.setTimeout(() => setScanCheckCount(2), 860);
    const t3 = window.setTimeout(() => setScanCheckCount(3), 1300);
    const t4 = window.setTimeout(() => setScanCheckCount(4), 1740);
    const done = window.setTimeout(() => {
      const payload = finalPayloadRef.current || {
        buyerName,
        signerName: signerName.trim() || initialSignerName,
        signerTitle,
        taxId,
        signedDate: todayYmd,
        signatureImageDataUrl: oneTapDataUrl,
      };
      onComplete(payload);
    }, 2350);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
      window.clearTimeout(done);
    };
  }, [
    open,
    phase,
    buyerName,
    signerName,
    initialSignerName,
    signerTitle,
    taxId,
    todayYmd,
    oneTapDataUrl,
    onComplete,
  ]);

  const handleApplyOneTapSign = useCallback(() => {
    const cleanName = signerName.trim() || initialSignerName;
    const imgUrl = buildTryHandwrittenSignatureDataUrl(cleanName);
    setOneTapDataUrl(imgUrl);
    setOneTapApplied(true);
  }, [signerName, initialSignerName]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handleDrawDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getCanvasPoint(e);
    isDrawingRef.current = true;
    lastPtRef.current = pt;
    const ctx = drawCanvasRef.current?.getContext("2d");
    if (ctx) {
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
      ctx.lineTo(pt.x + 0.5, pt.y + 0.5);
      ctx.stroke();
    }
    setHasDrawnInk(true);
  };

  const handleDrawMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    e.preventDefault();
    const pt = getCanvasPoint(e);
    const prev = lastPtRef.current || pt;
    const ctx = drawCanvasRef.current?.getContext("2d");
    if (ctx) {
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.quadraticCurveTo(prev.x, prev.y, (prev.x + pt.x) / 2, (prev.y + pt.y) / 2);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
    }
    lastPtRef.current = pt;
  };

  const handleDrawUp = () => {
    isDrawingRef.current = false;
    lastPtRef.current = null;
  };

  const handleClearCanvas = () => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    }
    setHasDrawnInk(false);
  };

  const buildTypedSignaturePng = (nameText: string): string | undefined => {
    if (typeof document === "undefined") return undefined;
    try {
      const c = document.createElement("canvas");
      c.width = 520;
      c.height = 120;
      const ctx = c.getContext("2d");
      if (!ctx) return undefined;
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.fillStyle = "#102a63";
      ctx.font = "italic 52px 'Snell Roundhand', 'Brush Script MT', 'Segoe Script', Georgia, serif";
      ctx.textBaseline = "middle";
      ctx.fillText(nameText.trim() || initialSignerName, 18, 60);
      return c.toDataURL("image/png");
    } catch {
      return undefined;
    }
  };

  const handleSelectUploadFile = (file: File) => {
    setUploadError(null);
    setUploadLimitHit(false);
    if (!/\.(pdf|png|jpe?g|webp)$/i.test(file.name) && file.type !== "application/pdf" && !file.type.startsWith("image/")) {
      setUploadError("Please upload a PDF, PNG, JPG, or WebP certificate.");
      return;
    }
    if (file.size > MAX_TRY_UPLOAD_BYTES) {
      setUploadError("Demo uploads are limited to 2 MB. Pick a smaller file or use 1-Tap Sign.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setUploadedFile({
        name: file.name,
        mimeType: file.type || (file.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "image/png"),
        size: file.size,
        dataUrl: String(reader.result || ""),
      });
    };
    reader.onerror = () => setUploadError("Could not read that file. Please try another one.");
    reader.readAsDataURL(file);
  };

  const isSignedReady =
    (signMode === "one_tap" && oneTapApplied) ||
    (signMode === "draw" && hasDrawnInk) ||
    (signMode === "type" && signerName.trim().length >= 2) ||
    (signMode === "upload" && Boolean(uploadedFile) && !uploadScanning);

  const handleSubmitSignedCert = async () => {
    const cleanName = signerName.trim() || initialSignerName;
    if (signMode === "upload" && uploadedFile) {
      setUploadScanning(true);
      setUploadError(null);
      setUploadLimitHit(false);
      try {
        const res = await fetch("/api/ecm/ocr-certificate/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            demoMode: true,
            fileName: uploadedFile.name,
            mimeType: uploadedFile.mimeType,
            fileBase64: uploadedFile.dataUrl,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          code?: string;
          error?: string;
          extracted?: Record<string, unknown>;
        };
        if (!res.ok || !data.ok || !data.extracted) {
          if (res.status === 429 || data.code === "demo_scan_limit") {
            setUploadLimitHit(true);
          }
          setUploadError(
            data.error || "Could not scan that file right now. You can also try 1-Tap Sign."
          );
          setUploadScanning(false);
          return;
        }
        const ex = data.extracted;
        finalPayloadRef.current = {
          buyerName: String(ex.buyerLegalName || ex.buyerCompanyName || buyerName),
          signerName: String(ex.signerName || cleanName),
          signerTitle,
          taxId: String(ex.taxId || ex.permitNumber || taxId),
          signedDate: String(ex.signedDate || todayYmd),
          uploadedFileDataUrl: uploadedFile.dataUrl,
          uploadedFileName: uploadedFile.name,
          uploadedMimeType: uploadedFile.mimeType,
          uploadedFileSizeBytes: uploadedFile.size,
          extractedFields: ex,
          stateCode: typeof ex.stateCode === "string" && ex.stateCode ? ex.stateCode : stateCode,
          formNumber: typeof ex.formNumber === "string" && ex.formNumber ? ex.formNumber : formNumber,
          expirationDate: typeof ex.expirationDate === "string" ? ex.expirationDate : undefined,
        };
        setUploadScanning(false);
        setPhase("scanning");
        return;
      } catch {
        setUploadError("Network error while scanning your file. Please try again or use 1-Tap Sign.");
        setUploadScanning(false);
        return;
      }
    }

    let sigDataUrl: string | undefined;
    if (signMode === "one_tap") {
      sigDataUrl = oneTapDataUrl || buildTryHandwrittenSignatureDataUrl(cleanName);
    } else if (signMode === "draw" && drawCanvasRef.current && hasDrawnInk) {
      sigDataUrl = drawCanvasRef.current.toDataURL("image/png");
    } else if (signMode === "type") {
      sigDataUrl = buildTypedSignaturePng(cleanName);
    }

    finalPayloadRef.current = {
      buyerName,
      signerName: cleanName,
      signerTitle,
      taxId,
      signedDate: todayYmd,
      signatureImageDataUrl: sigDataUrl,
    };
    setPhase("scanning");
  };

  if (!open) return null;

  const scanChecks = [
    { label: `Buyer legal entity: ${buyerName}`, done: scanCheckCount >= 1 },
    { label: `Official state form: ${stateCode} ${formNumber}`, done: scanCheckCount >= 2 },
    { label: `Seller's permit #: ${taxId}`, done: scanCheckCount >= 3 },
    { label: `Authorized handwritten signature & date (${todayYmd})`, done: scanCheckCount >= 4 },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sign and scan official California exemption certificate"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 10040,
        background: "rgba(23, 35, 29, 0.56)",
        backdropFilter: "blur(5px)",
        WebkitBackdropFilter: "blur(5px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "12px",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && phase === "sign") onClose();
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: phase === "sign" ? "660px" : "470px",
          maxHeight: "92dvh",
          display: "flex",
          flexDirection: "column",
          borderRadius: "16px",
          background: "#faf8f3",
          border: "1px solid #d5dcc9",
          boxShadow: "0 24px 64px rgba(17, 34, 24, 0.34)",
          overflow: "hidden",
          transition: "max-width 280ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      >
        {/* Top Brand Bar */}
        <div
          style={{
            padding: "13px 16px",
            background: "linear-gradient(135deg, #193b25 0%, #235336 100%)",
            color: "#ffffff",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "10px",
            flexShrink: 0,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "9px", minWidth: 0 }}>
            <span
              style={{
                width: "30px",
                height: "30px",
                borderRadius: "8px",
                background: "rgba(255, 255, 255, 0.14)",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              {phase === "sign" ? <FileCheck2 size={16} /> : <ScanLine size={16} />}
            </span>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: "14px", fontWeight: 800, lineHeight: 1.2 }}>
                {phase === "sign"
                  ? `Official ${stateCode} Resale Certificate (${formNumber})`
                  : "Scanning Signed Government Certificate"}
              </div>
              <div style={{ fontSize: "11.5px", color: "#d4e6d8", marginTop: "2px" }}>
                {phase === "sign"
                  ? `Pre-filled for ${buyerName} · Sign below to submit`
                  : "Extracting fields and verifying state compliance rules…"}
              </div>
            </div>
          </div>

          {phase === "sign" && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close form"
              style={{
                background: "rgba(255, 255, 255, 0.12)",
                border: "none",
                borderRadius: "8px",
                color: "#ffffff",
                width: "30px",
                height: "30px",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                flexShrink: 0,
              }}
            >
              <X size={15} />
            </button>
          )}
        </div>

        {phase === "sign" ? (
          <>
            {/* Scrollable Official Government Paper Form */}
            <div
              style={{
                padding: "14px 16px",
                overflowY: "auto",
                display: "flex",
                flexDirection: "column",
                gap: "12px",
              }}
            >
              {/* Crisp White Official Government Document Sheet */}
              <div
                style={{
                  background: "#ffffff",
                  border: "1.5px solid #26322b",
                  borderRadius: "8px",
                  padding: "14px 16px",
                  boxShadow: "0 2px 10px rgba(23, 35, 29, 0.06)",
                  color: "#111827",
                }}
              >
                {/* Gov Header */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    justifyContent: "space-between",
                    gap: "10px",
                    paddingBottom: "10px",
                    borderBottom: "2px solid #17231d",
                    flexWrap: "wrap",
                  }}
                >
                  <div>
                    <div style={{ fontSize: "9.5px", fontWeight: 800, letterSpacing: "0.05em", color: "#374151" }}>
                      STATE OF CALIFORNIA · DEPARTMENT OF TAX AND FEE ADMINISTRATION
                    </div>
                    <div style={{ fontSize: "16px", fontWeight: 900, letterSpacing: "-0.01em", color: "#111827", marginTop: "2px" }}>
                      GENERAL RESALE CERTIFICATE
                    </div>
                    <div style={{ fontSize: "10.5px", color: "#4b5563" }}>
                      Cal. Rev. &amp; Tax. Code § 6092 · Blanket Exemption
                    </div>
                  </div>
                  <div
                    style={{
                      border: "1.2px solid #17231d",
                      padding: "4px 10px",
                      textAlign: "center",
                      borderRadius: "4px",
                      background: "#f8faf8",
                    }}
                  >
                    <div style={{ fontSize: "8.5px", fontWeight: 700, color: "#4b5563" }}>OFFICIAL FORM</div>
                    <div style={{ fontSize: "13px", fontWeight: 800, fontFamily: "monospace", color: "#111827" }}>
                      {formNumber}
                    </div>
                  </div>
                </div>

                {/* Pre-filled Buyer Details Grid */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
                    gap: "8px",
                    marginTop: "10px",
                  }}
                >
                  <div style={{ padding: "7px 9px", border: "1px solid #d1d5db", borderRadius: "4px", background: "#f9fafb" }}>
                    <div style={{ fontSize: "8.5px", fontWeight: 700, color: "#6b7280" }}>NAME OF PURCHASER</div>
                    <div style={{ fontSize: "12.5px", fontWeight: 800, color: "#102a63", marginTop: "2px" }}>
                      {buyerName}
                    </div>
                  </div>
                  <div style={{ padding: "7px 9px", border: "1px solid #d1d5db", borderRadius: "4px", background: "#f9fafb" }}>
                    <div style={{ fontSize: "8.5px", fontWeight: 700, color: "#6b7280" }}>SELLER&apos;S PERMIT NUMBER</div>
                    <div style={{ fontSize: "12.5px", fontWeight: 800, fontFamily: "monospace", color: "#102a63", marginTop: "2px" }}>
                      {taxId}
                    </div>
                  </div>
                  <div style={{ padding: "7px 9px", border: "1px solid #d1d5db", borderRadius: "4px", background: "#f9fafb" }}>
                    <div style={{ fontSize: "8.5px", fontWeight: 700, color: "#6b7280" }}>BUSINESS ADDRESS</div>
                    <div style={{ fontSize: "11.5px", fontWeight: 600, color: "#102a63", marginTop: "2px" }}>
                      548 Market St, Ste 41200, San Francisco, CA 94104
                    </div>
                  </div>
                  <div style={{ padding: "7px 9px", border: "1px solid #d1d5db", borderRadius: "4px", background: "#f9fafb" }}>
                    <div style={{ fontSize: "8.5px", fontWeight: 700, color: "#6b7280" }}>AUTHORIZED SIGNER &amp; TITLE</div>
                    <div style={{ fontSize: "12px", fontWeight: 700, color: "#102a63", marginTop: "2px" }}>
                      {signerName || initialSignerName} · {signerTitle}
                    </div>
                  </div>
                </div>

                {/* Declaration line */}
                <div style={{ fontSize: "11px", color: "#374151", lineHeight: 1.45, marginTop: "10px" }}>
                  <strong>I HEREBY CERTIFY:</strong> I hold a valid California seller&apos;s permit and will resell the cloud software subscriptions purchased from <strong>Northstar Cloud Corp.</strong> in the regular course of business.
                </div>

                {/* Signature Box directly on the Official Form */}
                <div
                  style={{
                    marginTop: "12px",
                    padding: "10px 12px",
                    borderRadius: "8px",
                    border: isSignedReady ? "1.5px solid #1e6b45" : "1.5px dashed #8fa394",
                    background: isSignedReady ? "#f5faf6" : "#fafbf8",
                    transition: "border-color 180ms ease, background 180ms ease",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "8px",
                      flexWrap: "wrap",
                      marginBottom: "8px",
                    }}
                  >
                    <span style={{ fontSize: "10px", fontWeight: 800, letterSpacing: "0.04em", color: "#193b25" }}>
                      AUTHORIZED HANDWRITTEN SIGNATURE
                    </span>
                    <div
                      role="tablist"
                      aria-label="Signature style"
                      style={{
                        display: "inline-flex",
                        flexWrap: "wrap",
                        background: "#eef2e4",
                        borderRadius: "12px",
                        padding: "3px",
                        gap: "3px",
                        maxWidth: "100%",
                      }}
                    >
                      {(
                        [
                          { id: "one_tap", label: "1-Tap Sign", icon: Sparkles },
                          { id: "draw", label: "Draw", icon: PenTool },
                          { id: "type", label: "Type", icon: Type },
                          { id: "upload", label: "Upload PDF", icon: Upload },
                        ] as const
                      ).map((tab) => {
                        const Icon = tab.icon;
                        const active = signMode === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => {
                              setSignMode(tab.id);
                              setUploadError(null);
                            }}
                            style={{
                              border: "none",
                              borderRadius: "999px",
                              padding: "5px 9px",
                              fontSize: "11px",
                              fontWeight: 700,
                              cursor: "pointer",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "4px",
                              background: active ? "#193b25" : "transparent",
                              color: active ? "#ffffff" : "#3a4b3f",
                              transition: "background 160ms ease, color 160ms ease",
                            }}
                          >
                            <Icon size={11} />
                            <span>{tab.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {signMode === "upload" && (
                    <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                      <input
                        ref={uploadInputRef}
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
                        style={{ display: "none" }}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.target.value = "";
                          if (f) handleSelectUploadFile(f);
                        }}
                      />
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => uploadInputRef.current?.click()}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            uploadInputRef.current?.click();
                          }
                        }}
                        style={{
                          minHeight: "88px",
                          borderRadius: "8px",
                          border: uploadedFile ? "1.5px solid #1e6b45" : "1.5px dashed #8fa394",
                          background: uploadedFile ? "#f5faf6" : "#ffffff",
                          padding: "12px 14px",
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: "5px",
                          textAlign: "center",
                          cursor: "pointer",
                        }}
                      >
                        <Upload size={18} color="#193b25" />
                        {uploadedFile ? (
                          <>
                            <div style={{ fontSize: "12.5px", fontWeight: 700, color: "#193b25", wordBreak: "break-word" }}>
                              {uploadedFile.name}
                            </div>
                            <div style={{ fontSize: "11px", color: "#506055" }}>
                              {(uploadedFile.size / 1024).toFixed(0)} KB · Tap to pick a different file
                            </div>
                          </>
                        ) : (
                          <>
                            <div style={{ fontSize: "12.5px", fontWeight: 700, color: "#193b25" }}>
                              Upload your own certificate (PDF or photo)
                            </div>
                            <div style={{ fontSize: "11px", color: "#506055" }}>
                              PDF, PNG, JPG, or WebP up to 2 MB · Live AI scan included (2 free demo scans/day)
                            </div>
                          </>
                        )}
                      </div>
                      {uploadError && (
                        <div
                          style={{
                            padding: "8px 10px",
                            borderRadius: "7px",
                            background: "#fef2f2",
                            border: "1px solid #fecaca",
                            color: "#991b1b",
                            fontSize: "11.5px",
                            lineHeight: 1.4,
                            display: "flex",
                            flexDirection: "column",
                            gap: "6px",
                          }}
                        >
                          <span>{uploadError}</span>
                          {uploadLimitHit && (
                            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                              <button
                                type="button"
                                onClick={() => {
                                  setSignMode("one_tap");
                                  setUploadError(null);
                                }}
                                style={{
                                  padding: "4px 9px",
                                  borderRadius: "6px",
                                  border: "1px solid #cbd5c2",
                                  background: "#ffffff",
                                  color: "#193b25",
                                  fontSize: "11px",
                                  fontWeight: 700,
                                  cursor: "pointer",
                                }}
                              >
                                Use 1-Tap Sample Instead
                              </button>
                              {onPromptSignup && (
                                <button
                                  type="button"
                                  onClick={onPromptSignup}
                                  style={{
                                    padding: "4px 9px",
                                    borderRadius: "6px",
                                    border: "none",
                                    background: "#193b25",
                                    color: "#ffffff",
                                    fontSize: "11px",
                                    fontWeight: 700,
                                    cursor: "pointer",
                                  }}
                                >
                                  Start 14-Day Free Trial
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {signMode === "one_tap" && (
                    <div
                      style={{
                        minHeight: "88px",
                        borderRadius: "6px",
                        border: "1px solid #dce4d6",
                        background: "#ffffff",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "12px",
                        padding: "10px 14px",
                        flexWrap: "wrap",
                      }}
                    >
                      {oneTapApplied && oneTapDataUrl ? (
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", gap: "10px", flexWrap: "wrap" }}>
                          <img
                            src={oneTapDataUrl}
                            alt={`Handwritten signature of ${signerName}`}
                            style={{
                              height: "58px",
                              maxWidth: "260px",
                              objectFit: "contain",
                              animation: "ecmSigReveal 420ms ease-out",
                            }}
                          />
                          <div style={{ textAlign: "right", fontSize: "11px", color: "#1e6b45", fontWeight: 700 }}>
                            <div>Signed {todayYmd}</div>
                            <button
                              type="button"
                              onClick={() => setOneTapApplied(false)}
                              style={{
                                marginTop: "3px",
                                border: "none",
                                background: "transparent",
                                color: "#5c6c61",
                                fontSize: "11px",
                                textDecoration: "underline",
                                cursor: "pointer",
                                padding: 0,
                              }}
                            >
                              Clear
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div style={{ fontSize: "12px", color: "#506055", lineHeight: 1.4 }}>
                            Tap once to sign as <strong>{signerName}</strong> in natural fountain-pen handwriting, or switch to Draw / Type.
                          </div>
                          <button
                            type="button"
                            data-try-target="try-one-tap-sign"
                            onClick={handleApplyOneTapSign}
                            style={{
                              padding: "9px 15px",
                              borderRadius: "9px",
                              border: "none",
                              background: "#193b25",
                              color: "#ffffff",
                              fontSize: "12.5px",
                              fontWeight: 800,
                              cursor: "pointer",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "6px",
                              boxShadow: "0 4px 12px rgba(25, 59, 37, 0.24)",
                              flexShrink: 0,
                            }}
                          >
                            <PenTool size={13} /> Sign in 1 Tap
                          </button>
                        </>
                      )}
                    </div>
                  )}

                  {signMode === "draw" && (
                    <div>
                      <div
                        style={{
                          position: "relative",
                          borderRadius: "6px",
                          border: "1px solid #cfd9c7",
                          background: "#ffffff",
                          overflow: "hidden",
                        }}
                      >
                        <canvas
                          ref={drawCanvasRef}
                          onPointerDown={handleDrawDown}
                          onPointerMove={handleDrawMove}
                          onPointerUp={handleDrawUp}
                          onPointerCancel={handleDrawUp}
                          style={{
                            width: "100%",
                            height: "104px",
                            display: "block",
                            cursor: "crosshair",
                            touchAction: "none",
                          }}
                        />
                        {!hasDrawnInk && (
                          <div
                            style={{
                              position: "absolute",
                              inset: 0,
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              pointerEvents: "none",
                              fontSize: "12px",
                              color: "#8a988e",
                            }}
                          >
                            Draw your signature here with mouse or finger
                          </div>
                        )}
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "6px" }}>
                        <span style={{ fontSize: "11px", color: "#5c6c61" }}>Date: {todayYmd}</span>
                        <button
                          type="button"
                          onClick={handleClearCanvas}
                          style={{
                            border: "1px solid #d5dcc9",
                            background: "#ffffff",
                            color: "#3a4b3f",
                            borderRadius: "6px",
                            padding: "4px 9px",
                            fontSize: "11px",
                            fontWeight: 700,
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "4px",
                          }}
                        >
                          <Eraser size={11} /> Clear
                        </button>
                      </div>
                    </div>
                  )}

                  {signMode === "type" && (
                    <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                      <input
                        type="text"
                        value={signerName}
                        onChange={(e) => setSignerName(e.target.value)}
                        placeholder="Type your full name"
                        style={{
                          width: "100%",
                          height: "38px",
                          padding: "0 12px",
                          borderRadius: "8px",
                          border: "1px solid #cbd5c2",
                          background: "#ffffff",
                          color: "#17231d",
                          fontSize: "15px",
                          outline: "none",
                        }}
                      />
                      <div
                        style={{
                          minHeight: "64px",
                          borderRadius: "6px",
                          border: "1px solid #dce4d6",
                          background: "#ffffff",
                          padding: "8px 14px",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                        }}
                      >
                        <span
                          style={{
                            fontFamily: "'Snell Roundhand', 'Brush Script MT', 'Segoe Script', Georgia, serif",
                            fontStyle: "italic",
                            fontSize: "30px",
                            color: "#102a63",
                            lineHeight: 1.15,
                          }}
                        >
                          {signerName.trim() || "Your Signature"}
                        </span>
                        <span style={{ fontSize: "11px", color: "#5c6c61", fontFamily: "monospace" }}>
                          {todayYmd}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Footer Action Bar */}
            <div
              style={{
                padding: "12px 16px calc(12px + env(safe-area-inset-bottom, 0px))",
                background: "#eef2e4",
                borderTop: "1px solid #dfe4d6",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "10px",
                flexWrap: "wrap",
                flexShrink: 0,
              }}
            >
              <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "11.5px", color: "#3d4f43", fontWeight: 600 }}>
                <ShieldCheck size={14} color="#1e6b45" />
                <span>{signMode === "upload" ? "Live demo AI scan (not saved to cloud)" : "ESIGN Act electronic record"}</span>
              </div>
              <div style={{ display: "inline-flex", flexWrap: "wrap", alignItems: "center", gap: "8px", marginLeft: "auto" }}>
                <button
                  type="button"
                  onClick={onClose}
                  style={{
                    height: "38px",
                    padding: "0 14px",
                    borderRadius: "9px",
                    border: "1px solid #cbd3bf",
                    background: "#ffffff",
                    color: "#35453b",
                    fontSize: "12.5px",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  data-try-target="try-submit-signed-cert"
                  disabled={!isSignedReady}
                  onClick={() => void handleSubmitSignedCert()}
                  style={{
                    height: "38px",
                    padding: "0 16px",
                    borderRadius: "9px",
                    border: "none",
                    background: isSignedReady ? "#193b25" : "#aeb9b0",
                    color: "#ffffff",
                    fontSize: "13px",
                    fontWeight: 800,
                    cursor: isSignedReady ? "pointer" : "not-allowed",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "7px",
                    boxShadow: isSignedReady ? "0 6px 16px rgba(25, 59, 37, 0.24)" : "none",
                  }}
                >
                  <Upload size={14} />
                  <span>
                    {uploadScanning
                      ? "Scanning Certificate…"
                      : signMode === "upload"
                      ? "Upload & Scan Certificate"
                      : "Submit & Scan Signed Certificate"}
                  </span>
                </button>
              </div>
            </div>
          </>
        ) : (
          /* Phase B: Live Forest-Green Compliance Scan */
          <div style={{ padding: "18px 20px" }}>
            <div
              style={{
                position: "relative",
                borderRadius: "12px",
                border: "1px solid #cfd9c7",
                background: "#ffffff",
                padding: "14px 16px",
                marginBottom: "14px",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  height: "3px",
                  background: "linear-gradient(90deg, transparent, #1e6b45, #52b788, #1e6b45, transparent)",
                  boxShadow: "0 0 14px rgba(30, 107, 69, 0.7)",
                  animation: "ecmTryScanSweep 1.3s ease-in-out infinite",
                }}
              />
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                <span style={{ fontSize: "10px", fontWeight: 800, letterSpacing: "0.05em", color: "#193b25" }}>
                  CALIFORNIA RESALE CERTIFICATE · {formNumber}
                </span>
                <span
                  style={{
                    fontSize: "10px",
                    fontWeight: 700,
                    color: "#1e6b45",
                    background: "#e7f5ec",
                    padding: "2px 8px",
                    borderRadius: "999px",
                  }}
                >
                  Scanning…
                </span>
              </div>
              <div style={{ fontSize: "13.5px", fontWeight: 800, color: "#17231d" }}>{buyerName}</div>
              <div style={{ fontSize: "11.5px", color: "#4e5e53", marginTop: "3px", fontFamily: "monospace" }}>
                Permit #{taxId} · Signed by {signerName} ({todayYmd})
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {scanChecks.map((item) => (
                <div
                  key={item.label}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "9px",
                    padding: "8px 11px",
                    borderRadius: "9px",
                    background: item.done ? "#edf7f0" : "#f2f4ee",
                    border: `1px solid ${item.done ? "#b7dfc4" : "#dfe4d6"}`,
                    color: item.done ? "#193b25" : "#667367",
                    fontSize: "12.5px",
                    fontWeight: item.done ? 700 : 500,
                    transition: "all 220ms ease",
                  }}
                >
                  <CheckCircle2
                    size={16}
                    style={{
                      color: item.done ? "#1e6b45" : "#9aa69b",
                      flexShrink: 0,
                      transform: item.done ? "scale(1.05)" : "scale(0.92)",
                      transition: "transform 220ms ease, color 220ms ease",
                    }}
                  />
                  <span>{item.label}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <style jsx>{`
        @keyframes ecmTryScanSweep {
          0% {
            top: 0%;
          }
          50% {
            top: calc(100% - 3px);
          }
          100% {
            top: 0%;
          }
        }
        @keyframes ecmSigReveal {
          0% {
            opacity: 0;
            clip-path: inset(0 100% 0 0);
          }
          100% {
            opacity: 1;
            clip-path: inset(0 0 0 0);
          }
        }
      `}</style>
    </div>
  );
}

/**
 * Brand-palette celebratory confetti burst triggered when a Try-It user validates
 * and approves their first exemption certificate.
 */
export function EcmTryConfettiBurst({ active }: { active: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!active) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const colors = ["#193b25", "#1e6b45", "#52b788", "#d4a34a", "#f0b429", "#eef2e4", "#ffffff"];
    const pieces = Array.from({ length: 120 }, () => ({
      x: canvas.width * (0.2 + Math.random() * 0.6),
      y: canvas.height * 0.32 + (Math.random() - 0.5) * 80,
      vx: (Math.random() - 0.5) * 14,
      vy: -Math.random() * 12 - 4,
      size: 6 + Math.random() * 6,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.22,
      color: colors[Math.floor(Math.random() * colors.length)],
      alpha: 1,
    }));

    let rafId = 0;
    const started = performance.now();
    const tick = (now: number) => {
      const elapsed = now - started;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of pieces) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.3;
        p.rot += p.vrot;
        if (elapsed > 1700) p.alpha = Math.max(0, p.alpha - 0.024);
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
        ctx.restore();
      }
      if (elapsed < 2800) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [active]);

  if (!active) return null;
  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 10060,
        pointerEvents: "none",
      }}
    />
  );
}

export const TRY_HANDWRITTEN_SAMPLE_PDF = {
  url: "/forms/demo/demo_try_apex_ca_cdtfa230_handwritten.pdf",
  fileName: "Apex_Cloud_Systems_CA_CDTFA-230.pdf",
  mimeType: "application/pdf",
  fileSizeBytes: 109985,
  buyerName: "Apex Cloud Systems Inc.",
  signerName: "Sarah Jenkins",
  signerTitle: "VP of Finance",
  stateCode: "CA",
  formNumber: "CDTFA-230",
  taxId: "SR-KH-104-882910",
  signedDate: "2026-12-15",
  expirationDate: "Blanket / No Expiration",
  confidence: 98,
} as const;

export interface EcmTryLiveScanOverlayProps {
  open: boolean;
  buyerName?: string;
  formNumber?: string;
  stateCode?: string;
  taxId?: string;
  signerName?: string;
  fileName?: string;
  onComplete: () => void;
}

export function EcmTryLiveScanOverlay({
  open,
  buyerName = TRY_HANDWRITTEN_SAMPLE_PDF.buyerName,
  formNumber = TRY_HANDWRITTEN_SAMPLE_PDF.formNumber,
  stateCode = TRY_HANDWRITTEN_SAMPLE_PDF.stateCode,
  taxId = TRY_HANDWRITTEN_SAMPLE_PDF.taxId,
  signerName = TRY_HANDWRITTEN_SAMPLE_PDF.signerName,
  fileName = TRY_HANDWRITTEN_SAMPLE_PDF.fileName,
  onComplete,
}: EcmTryLiveScanOverlayProps) {
  const [checkedCount, setCheckedCount] = useState(0);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const steps = [
    {
      label: "Official Government Form Detected",
      detail: `${stateCode} ${formNumber} (General Resale Certificate)`,
      score: 26,
    },
    {
      label: "Buyer Legal Name Matched",
      detail: buyerName,
      score: 52,
    },
    {
      label: "Seller's Permit / Tax ID Read",
      detail: taxId,
      score: 76,
    },
    {
      label: "Handwritten Signature & Date Confirmed",
      detail: `${signerName} · Ink signature verified`,
      score: 92,
    },
    {
      label: "Good-Faith Audit Score Calculated",
      detail: "98 / 100 · Ready for Review",
      score: 98,
    },
  ];

  useEffect(() => {
    if (!open) {
      setCheckedCount(0);
      return;
    }
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const stepDelay = reduced ? 160 : 440;
    const finishPause = reduced ? 240 : 540;

    setCheckedCount(0);
    const timers: number[] = [];
    for (let i = 1; i <= 5; i++) {
      timers.push(window.setTimeout(() => setCheckedCount(i), i * stepDelay));
    }
    timers.push(
      window.setTimeout(() => {
        onCompleteRef.current();
      }, 5 * stepDelay + finishPause)
    );
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [open]);

  if (!open) return null;

  const liveScore = checkedCount === 0 ? 12 : steps[Math.min(checkedCount - 1, steps.length - 1)].score;
  const allDone = checkedCount >= steps.length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Live certificate verification scan"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 10080,
        background: "rgba(15, 29, 21, 0.56)",
        backdropFilter: "blur(5px)",
        WebkitBackdropFilter: "blur(5px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "12px",
        boxSizing: "border-box",
      }}
    >
      <div
        style={{
          width: "min(440px, calc(100vw - 24px))",
          maxHeight: "88dvh",
          overflowY: "auto",
          background: "#faf8f3",
          border: "1.5px solid #1e6b45",
          borderRadius: "16px",
          boxShadow: "0 24px 60px rgba(15, 29, 21, 0.34)",
          padding: "16px 16px calc(16px + env(safe-area-inset-bottom, 0px))",
          boxSizing: "border-box",
        }}
      >
        {/* Top Badge + Title */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap", marginBottom: "10px" }}>
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "5px",
              fontSize: "10.5px",
              fontWeight: 800,
              color: "#193b25",
              background: "#eef2e4",
              border: "1px solid #cdd8c0",
              borderRadius: "999px",
              padding: "3px 9px",
            }}
          >
            <Sparkles size={12} />
            <span>{allDone ? "Checked · Ready for Review" : "Live AI Verification"}</span>
          </span>
          <span
            style={{
              fontSize: "11px",
              fontWeight: 700,
              color: "#1e6b45",
            }}
          >
            0 AI credits used (Sample)
          </span>
        </div>

        <div style={{ fontSize: "15.5px", fontWeight: 800, color: "#17231d", lineHeight: 1.25, marginBottom: "3px" }}>
          {allDone ? "Handwritten Certificate Verified" : "Scanning Handwritten Official PDF…"}
        </div>
        <div
          style={{
            fontSize: "12px",
            color: "#556256",
            marginBottom: "12px",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {fileName}
        </div>

        {/* Visual Mini-Preview with Sweeping Green Scan Beam */}
        <div
          style={{
            position: "relative",
            borderRadius: "10px",
            border: "1px solid #d5ddd0",
            background: "#ffffff",
            padding: "10px 12px",
            marginBottom: "12px",
            overflow: "hidden",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "10px", fontWeight: 700, color: "#475569", marginBottom: "6px" }}>
            <span>STATE OF CALIFORNIA · {formNumber}</span>
            <span style={{ color: "#1e6b45" }}>OFFICIAL PDF</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px", fontSize: "11.5px" }}>
            <div>
              <div style={{ fontSize: "9.5px", color: "#64748b", textTransform: "uppercase", letterSpacing: "0.03em" }}>Purchaser</div>
              <div style={{ fontFamily: "'Segoe Script', 'Bradley Hand', 'Comic Sans MS', cursive", color: "#163a70", fontWeight: 700, fontSize: "12.5px" }}>
                {buyerName}
              </div>
            </div>
            <div>
              <div style={{ fontSize: "9.5px", color: "#64748b", textTransform: "uppercase", letterSpacing: "0.03em" }}>Seller&apos;s Permit</div>
              <div style={{ fontFamily: "'Segoe Script', 'Bradley Hand', 'Comic Sans MS', cursive", color: "#163a70", fontWeight: 700, fontSize: "12.5px" }}>
                {taxId}
              </div>
            </div>
            <div style={{ gridColumn: "1 / -1", borderTop: "1px dashed #e2e8f0", paddingTop: "5px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: "9.5px", color: "#64748b", textTransform: "uppercase" }}>Signature</span>
              <span style={{ fontFamily: "'Brush Script MT', 'Segoe Script', cursive", color: "#102f63", fontSize: "16px", fontStyle: "italic" }}>
                {signerName}
              </span>
            </div>
          </div>
          {!allDone && (
            <div
              aria-hidden="true"
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                height: "3px",
                background: "linear-gradient(90deg, transparent 0%, #1e6b45 20%, #22c55e 50%, #1e6b45 80%, transparent 100%)",
                boxShadow: "0 0 14px 3px rgba(34, 197, 94, 0.45)",
                animation: "ecmTryScanSweep 1.35s ease-in-out infinite",
              }}
            />
          )}
        </div>

        {/* Live Audit Readiness Score Meter */}
        <div style={{ marginBottom: "12px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "5px" }}>
            <span style={{ fontSize: "11.5px", fontWeight: 700, color: "#17231d" }}>Audit-Readiness Score</span>
            <span style={{ fontSize: "14px", fontWeight: 800, color: "#1e6b45", fontVariantNumeric: "tabular-nums" }}>
              {liveScore} / 100
            </span>
          </div>
          <div style={{ height: "7px", borderRadius: "999px", background: "#e5eadf", overflow: "hidden" }}>
            <div
              style={{
                height: "100%",
                width: `${liveScore}%`,
                borderRadius: "999px",
                background: "linear-gradient(90deg, #193b25 0%, #1e6b45 65%, #22c55e 100%)",
                transition: "width 360ms cubic-bezier(0.22, 1, 0.36, 1)",
              }}
            />
          </div>
        </div>

        {/* Sequential Live Tick-Mark Checklist */}
        <div style={{ display: "flex", flexDirection: "column", gap: "7px" }}>
          {steps.map((step, idx) => {
            const done = checkedCount > idx;
            const active = checkedCount === idx;
            return (
              <div
                key={step.label}
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: "9px",
                  padding: "7px 9px",
                  borderRadius: "9px",
                  background: done ? "#edf7f0" : active ? "#f4f6f1" : "transparent",
                  border: done
                    ? "1px solid #b7e4c7"
                    : active
                      ? "1px solid #d5ddd0"
                      : "1px solid transparent",
                  opacity: done || active ? 1 : 0.48,
                  transition: "all 240ms ease",
                }}
              >
                <div
                  style={{
                    flexShrink: 0,
                    marginTop: "1px",
                    width: "18px",
                    height: "18px",
                    borderRadius: "50%",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    background: done ? "#1e6b45" : active ? "#eef2e4" : "#e5e7eb",
                    color: done ? "#ffffff" : "#64748b",
                    transform: done ? "scale(1)" : "scale(0.88)",
                    transition: "transform 220ms cubic-bezier(0.34, 1.56, 0.64, 1), background 200ms ease",
                  }}
                >
                  {done ? (
                    <CheckCircle2 size={13} />
                  ) : (
                    <span
                      style={{
                        width: "6px",
                        height: "6px",
                        borderRadius: "50%",
                        background: active ? "#1e6b45" : "#94a3b8",
                      }}
                    />
                  )}
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: "12.5px", fontWeight: 700, color: done ? "#143522" : "#334155", lineHeight: 1.25 }}>
                    {step.label}
                  </div>
                  <div style={{ fontSize: "11.5px", color: done ? "#1e6b45" : "#64748b", lineHeight: 1.3, overflowWrap: "break-word" }}>
                    {step.detail}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <style>{`
          @keyframes ecmTryScanSweep {
            0% { top: 6%; opacity: 0.45; }
            50% { top: 88%; opacity: 1; }
            100% { top: 6%; opacity: 0.45; }
          }
          @media (prefers-reduced-motion: reduce) {
            @keyframes ecmTryScanSweep {
              0%, 100% { top: 50%; opacity: 0.6; }
            }
          }
        `}</style>
      </div>
    </div>
  );
}
