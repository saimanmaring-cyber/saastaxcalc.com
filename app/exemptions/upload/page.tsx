"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Clock,
  Eraser,
  FileText,
  PenTool,
  UploadCloud,
} from "lucide-react";
import {
  ALL_US_STATES_51,
  EcmCertificate,
  EcmExemptionType,
  EXEMPTION_TYPE_LABELS,
} from "@/lib/ecm/ecmTypes";
import {
  decodePortalPayload,
  findCustomerByToken,
  submitBuyerUpload,
  submitPortalCertificateToCloud,
} from "@/lib/ecm/ecmWorkflow";
import { validateCertificateSubmission } from "@/lib/ecm/ecmValidator";
import { generateExemptionCertificatePdf } from "@/lib/ecm/ecmPdfGenerator";
import "@/components/ecm/EcmPortalStyles.css";

interface PortalCustomerInfo {
  companyName: string;
  contactName: string;
  contactEmail: string;
  stateCode: string;
  additionalStates?: string[];
  expectedForm: string;
  exemptionType: EcmExemptionType;
  uploadToken: string;
  status?: string;
}

interface PortalVendorInfo {
  companyName: string;
  email: string;
  branding?: {
    logoUrl?: string;
    accentColor?: string;
    portalHeadline?: string;
    portalNote?: string;
    emailFooterSignature?: string;
  };
}

type PortalFlow = "choose" | "upload" | "wizard";

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function getStateName(code: string): string {
  const match = ALL_US_STATES_51.find((s) => s.code === code.toUpperCase());
  return match ? match.name : code;
}

function buildDefaultExemptionReason(exemptionType: EcmExemptionType): string {
  if (exemptionType === "buyer_select") {
    return "Sales tax exemption for qualifying business software and digital services.";
  }
  const label = EXEMPTION_TYPE_LABELS[exemptionType]?.label;
  if (!label) {
    return "Sales tax exemption for qualifying business software and digital services.";
  }
  return `${label} exemption for business software and digital services.`;
}

function BuyerUploadInner() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";
  const expParam = searchParams.get("exp") || "";
  const encodedPayload = searchParams.get("p");

  const [portalCustomer, setPortalCustomer] = useState<PortalCustomerInfo | null>(null);
  const [portalVendor, setPortalVendor] = useState<PortalVendorInfo | null>(null);
  const [lookupSource, setLookupSource] = useState<"cloud" | "local" | null>(null);
  const [revisionNote, setRevisionNote] = useState<string | null>(null);
  const [portalBlockReason, setPortalBlockReason] = useState<{
    kind: "inactive" | "expired" | "already_submitted";
    message: string;
    submittedAt?: string | null;
  } | null>(null);
  const [checked, setChecked] = useState(false);

  // Step-by-step navigation:
  // Step 1 = choose path ("upload" or "wizard")
  // Upload path: Step 2 (Attach file) -> Step 3 (Confirm details) -> Step 4 (Your info & send)
  // Wizard path: Step 2 (Company & Tax ID) -> Step 3 (Address & reason) -> Step 4 (Signer details) -> Step 5 (Dedicated signature & send)
  const [flow, setFlow] = useState<PortalFlow>("choose");
  const [step, setStep] = useState<number>(1);

  // File Upload State
  const [fileName, setFileName] = useState("");
  const [mimeType, setMimeType] = useState("application/pdf");
  const [fileSize, setFileSize] = useState(0);
  const [fileDataUrl, setFileDataUrl] = useState<string | undefined>(undefined);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Shared Form Fields
  const [buyerLegalName, setBuyerLegalName] = useState("");
  const [stateCode, setStateCode] = useState("CA");
  const [formNumber, setFormNumber] = useState("");
  const [taxId, setTaxId] = useState("");
  const [hasSignature, setHasSignature] = useState(true);
  const [signedDate, setSignedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expirationDate, setExpirationDate] = useState("");

  // Guided Fill & Sign Fields
  const [buyerAddress, setBuyerAddress] = useState("");
  const [buyerCity, setBuyerCity] = useState("");
  const [buyerZip, setBuyerZip] = useState("");
  const [exemptionReason, setExemptionReason] = useState("");
  const [signerName, setSignerName] = useState("");
  const [signerTitle, setSignerTitle] = useState("");
  const [submitterName, setSubmitterName] = useState("");
  const [submitterEmail, setSubmitterEmail] = useState("");
  const [signatureMode, setSignatureMode] = useState<"draw" | "type">("draw");

  // Signature Canvas
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSubmittingUpload, setIsSubmittingUpload] = useState(false);
  const [submittedCert, setSubmittedCert] = useState<EcmCertificate | null>(null);

  useEffect(() => {
    const decoded = decodePortalPayload(encodedPayload);
    if (decoded?.rv === 1 && decoded.fr?.trim()) {
      setRevisionNote(decoded.fr.trim());
    } else {
      setRevisionNote(null);
    }
  }, [encodedPayload]);

  useEffect(() => {
    let cancelled = false;
    const applyCustomerDefaults = (cust: PortalCustomerInfo) => {
      setBuyerLegalName(cust.companyName);
      setStateCode((cust.stateCode || "CA").toUpperCase());
      setFormNumber(cust.expectedForm || "State Exemption Certificate");
      setSignerName(cust.contactName || "");
      setSubmitterName(cust.contactName || "");
      setSubmitterEmail(cust.contactEmail || "");
      setExemptionReason(buildDefaultExemptionReason(cust.exemptionType));
    };

    async function loadPortal() {
      if (!token.trim()) {
        if (!cancelled) setChecked(true);
        return;
      }

      try {
        const qs = new URLSearchParams({ token: token.trim() });
        if (expParam) qs.set("exp", expParam);
        const res = await fetch(`/api/ecm/portal-lookup/?${qs.toString()}`, {
          cache: "no-store",
        });
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          found?: boolean;
          vendor_inactive?: boolean;
          portal_disabled?: boolean;
          expired?: boolean;
          already_submitted?: boolean;
          submitted_at?: string | null;
          error?: string;
          customer?: PortalCustomerInfo;
          vendor?: PortalVendorInfo;
        } | null;

        if (!cancelled && data?.found) {
          if (res.status === 402 || data.vendor_inactive || res.status === 403 || data.portal_disabled) {
            setPortalBlockReason({
              kind: "inactive",
              message:
                data.error ||
                "This upload page is currently closed. Reach out to the sender directly for help.",
            });
            setChecked(true);
            return;
          }
          if (res.status === 410 || data.expired) {
            setPortalBlockReason({
              kind: "expired",
              message:
                data.error ||
                "This upload link has expired. Ask the sender for a new link.",
            });
            setChecked(true);
            return;
          }
          if (data.customer && data.vendor) {
            setPortalCustomer(data.customer);
            setPortalVendor(data.vendor);
            setLookupSource("cloud");
            applyCustomerDefaults(data.customer);
            if (data.already_submitted) {
              setPortalBlockReason({
                kind: "already_submitted",
                message: "We already received a certificate through this link.",
                submittedAt: data.submitted_at || null,
              });
            }
            setChecked(true);
            return;
          }
        }
      } catch {
        // Fall through to local workspace lookup if network is unavailable
      }

      if (cancelled) return;
      const localFound = findCustomerByToken(token);
      if (localFound) {
        const cust: PortalCustomerInfo = {
          companyName: localFound.customer.companyName,
          contactName: localFound.customer.contactName || "",
          contactEmail: localFound.customer.contactEmail,
          stateCode: localFound.customer.stateCode,
          additionalStates: localFound.customer.additionalStates,
          expectedForm: localFound.customer.expectedForm,
          exemptionType: localFound.customer.exemptionType,
          uploadToken: localFound.customer.uploadToken,
          status: localFound.customer.status,
        };
        setPortalCustomer(cust);
        setPortalVendor({
          companyName: localFound.ws.org.companyName,
          email: localFound.ws.org.replyToEmail,
          branding: localFound.ws.branding,
        });
        setLookupSource("local");
        applyCustomerDefaults(cust);
      }
      setChecked(true);
    }

    void loadPortal();
    return () => {
      cancelled = true;
    };
  }, [token, expParam]);

  // Signature Canvas Drawing Helpers
  const getScaledCanvasPoint = (
    canvas: HTMLCanvasElement,
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    const rect = canvas.getBoundingClientRect();
    const clientX = "touches" in e ? e.touches[0].clientX : e.clientX;
    const clientY = "touches" in e ? e.touches[0].clientY : e.clientY;
    const scaleX = rect.width > 0 ? canvas.width / rect.width : 1;
    const scaleY = rect.height > 0 ? canvas.height / rect.height : 1;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  };

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { x, y } = getScaledCanvasPoint(canvas, e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.strokeStyle = "#16201a";
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    setIsDrawing(true);
    setHasDrawn(true);
    setError(null);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { x, y } = getScaledCanvasPoint(canvas, e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    setIsDrawing(false);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  // File Selection & Drag-and-Drop
  const acceptSelectedFile = (file: File | undefined) => {
    if (!file) return;
    const allowedMime = new Set(["application/pdf", "image/png", "image/jpeg", "image/jpg", "image/webp"]);
    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    const allowedExt = new Set(["pdf", "png", "jpg", "jpeg", "webp"]);
    const mimeOk = file.type ? allowedMime.has(file.type.toLowerCase()) : allowedExt.has(ext);
    if (!mimeOk) {
      setError("Choose a PDF, PNG, JPG, or WebP file.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("That file is larger than 10 MB. Try a smaller scan or PDF.");
      return;
    }
    setError(null);
    setFileName(file.name);
    const normalizedMime =
      file.type === "image/jpg"
        ? "image/jpeg"
        : file.type || (ext === "pdf" ? "application/pdf" : `image/${ext === "jpg" ? "jpeg" : ext}`);
    setMimeType(normalizedMime);
    setFileSize(file.size);

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setFileDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    acceptSelectedFile(e.target.files?.[0]);
  };

  const handleFileDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    acceptSelectedFile(e.dataTransfer.files?.[0]);
  };

  const clearSelectedFile = () => {
    setFileName("");
    setFileSize(0);
    setFileDataUrl(undefined);
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const submitToBackendAndLocal = async (params: {
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
    fileDataUrl?: string;
    buyerLegalName: string;
    stateCode: string;
    formNumber: string;
    taxId: string;
    hasSignature: boolean;
    signedDate: string;
    expirationDate: string;
    submittedByName?: string;
    submittedByEmail?: string;
  }): Promise<{ ok: boolean; alreadyUsed?: boolean; cert?: EcmCertificate; error?: string }> => {
    if (!portalCustomer) return { ok: false, error: "This upload link could not be found." };
    const validation = validateCertificateSubmission({
      buyerLegalName: params.buyerLegalName,
      stateCode: params.stateCode,
      expectedStateCode: portalCustomer.stateCode,
      exemptionType: portalCustomer.exemptionType,
      formNumber: params.formNumber || portalCustomer.expectedForm,
      taxId: params.taxId,
      hasSignature: params.hasSignature,
      signedDate: params.signedDate,
      expirationDate: params.expirationDate,
    });

    const cert: EcmCertificate = {
      id: `cert_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      customerId: portalCustomer.uploadToken,
      fileName: params.fileName,
      mimeType: params.mimeType,
      fileSizeBytes: params.fileSizeBytes,
      fileDataUrl: params.fileDataUrl,
      formNumber: params.formNumber || portalCustomer.expectedForm,
      buyerLegalName: params.buyerLegalName.trim(),
      stateCode: params.stateCode,
      taxId: params.taxId.trim(),
      hasSignature: params.hasSignature,
      signedDate: params.signedDate,
      expirationDate: params.expirationDate || "",
      validationScore: validation.score,
      validationIssues: validation.issues,
      reviewStatus: "pending_review",
      uploadedAt: new Date().toISOString(),
      ...(params.submittedByName?.trim() ? { submittedByName: params.submittedByName.trim() } : {}),
      ...(params.submittedByEmail?.trim() ? { submittedByEmail: params.submittedByEmail.trim().toLowerCase() } : {}),
    };

    const effectiveBuyerEmail = (params.submittedByEmail || portalCustomer.contactEmail || "").trim().toLowerCase();
    const effectiveBuyerName = (params.submittedByName || portalCustomer.contactName || "").trim();

    if (lookupSource === "cloud") {
      const cloudRes = await submitPortalCertificateToCloud({
        token,
        buyerEmail: effectiveBuyerEmail,
        buyerName: effectiveBuyerName || undefined,
        certificate: cert,
      });
      if (!cloudRes.ok) {
        return {
          ok: false,
          alreadyUsed: cloudRes.alreadyUsed,
          error: cloudRes.error || "Something went wrong while sending your certificate. Try again.",
        };
      }
    }

    if (findCustomerByToken(token)) {
      submitBuyerUpload({
        token,
        fileName: params.fileName,
        mimeType: params.mimeType,
        fileSizeBytes: params.fileSizeBytes,
        fileDataUrl: params.fileDataUrl,
        buyerLegalName: params.buyerLegalName,
        stateCode: params.stateCode,
        formNumber: params.formNumber,
        taxId: params.taxId,
        hasSignature: params.hasSignature,
        signedDate: params.signedDate,
        expirationDate: params.expirationDate,
        submittedByName: effectiveBuyerName || undefined,
        submittedByEmail: effectiveBuyerEmail || undefined,
      });
    }

    return { ok: true, cert };
  };

  // Step transitions with validation
  const goBack = () => {
    setError(null);
    if (step <= 2) {
      setFlow("choose");
      setStep(1);
    } else {
      setStep((prev) => prev - 1);
    }
  };

  const handleChooseFlow = (chosen: "upload" | "wizard") => {
    setError(null);
    setFlow(chosen);
    setStep(2);
  };

  const handleUploadContinue = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (step === 2) {
      if (!fileName || !fileDataUrl) {
        setError("Attach your certificate file before continuing.");
        return;
      }
      setStep(3);
      return;
    }

    if (step === 3) {
      if (!buyerLegalName.trim()) {
        setError("Enter your company legal name.");
        return;
      }
      if (!formNumber.trim()) {
        setError("Enter the certificate form name or number.");
        return;
      }
      setStep(4);
      return;
    }

    void submitUploadFinal();
  };

  const submitUploadFinal = async () => {
    setError(null);
    if (!fileName) {
      setStep(2);
      setError("Attach your certificate file first.");
      return;
    }

    setIsSubmittingUpload(true);
    try {
      const res = await submitToBackendAndLocal({
        fileName,
        mimeType,
        fileSizeBytes: fileSize,
        fileDataUrl,
        buyerLegalName,
        stateCode,
        formNumber,
        taxId,
        hasSignature,
        signedDate,
        expirationDate,
        submittedByName: submitterName.trim() || undefined,
        submittedByEmail: submitterEmail.trim() || undefined,
      });
      if (!res.ok || !res.cert) {
        if (res.alreadyUsed) {
          setPortalBlockReason({
            kind: "already_submitted",
            message: "We already received a certificate through this link.",
          });
          return;
        }
        setError(res.error || "Could not send your certificate. Try again.");
        return;
      }
      setSubmittedCert(res.cert);
    } finally {
      setIsSubmittingUpload(false);
    }
  };

  const handleWizardContinue = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (step === 2) {
      if (!buyerLegalName.trim()) {
        setError("Enter your company legal name.");
        return;
      }
      if (!taxId.trim()) {
        setError("Enter your State Tax ID or Sales Tax Permit number.");
        return;
      }
      setStep(3);
      return;
    }

    if (step === 3) {
      if (!formNumber.trim()) {
        setError("Enter the certificate type or form number.");
        return;
      }
      setStep(4);
      return;
    }

    if (step === 4) {
      if (!signerName.trim()) {
        setError("Enter the full name of the person signing.");
        return;
      }
      setStep(5);
      return;
    }

    void submitWizardFinal();
  };

  const submitWizardFinal = async () => {
    setError(null);
    if (!portalCustomer || !portalVendor) return;

    if (!buyerLegalName.trim() || !taxId.trim()) {
      setStep(2);
      setError("Enter your company legal name and State Tax ID.");
      return;
    }
    if (!signerName.trim()) {
      setStep(4);
      setError("Enter the full name of the person signing.");
      return;
    }

    let signatureDataUrl: string | undefined = undefined;
    if (signatureMode === "draw") {
      if (!hasDrawn) {
        setError("Draw your signature in the box below, or switch to Type name.");
        return;
      }
      const canvas = canvasRef.current;
      if (canvas) {
        signatureDataUrl = canvas.toDataURL("image/png");
      }
    }

    setIsGenerating(true);
    try {
      const generated = await generateExemptionCertificatePdf({
        sellerCompanyName: portalVendor.companyName,
        sellerEmail: portalVendor.email,
        buyerLegalName,
        buyerAddress,
        buyerCity,
        buyerState: stateCode,
        buyerZip,
        buyerTaxId: taxId,
        exemptionType: formNumber || portalCustomer.expectedForm || "Resale Exemption",
        exemptionReason,
        signerName,
        signerTitle: signerTitle.trim() || "Authorized Representative",
        signedDate,
        expirationDate,
        signatureDataUrl,
      });

      const res = await submitToBackendAndLocal({
        fileName: generated.fileName,
        mimeType: "application/pdf",
        fileSizeBytes: generated.pdfBytes.length,
        fileDataUrl: generated.dataUrl,
        buyerLegalName,
        stateCode,
        formNumber: formNumber || portalCustomer.expectedForm,
        taxId,
        hasSignature: true,
        signedDate,
        expirationDate,
        submittedByName: signerName.trim() || submitterName.trim() || undefined,
        submittedByEmail: submitterEmail.trim() || undefined,
      });

      if (!res.ok || !res.cert) {
        if (res.alreadyUsed) {
          setPortalBlockReason({
            kind: "already_submitted",
            message: "We already received a certificate through this link.",
          });
          return;
        }
        setError(res.error || "Could not send your signed certificate. Try again.");
        return;
      }
      setSubmittedCert(res.cert);
    } catch (err) {
      setError((err as Error).message || "Could not create your signed PDF. Try again.");
    } finally {
      setIsGenerating(false);
    }
  };

  if (!checked) {
    return (
      <div className="ecm-portal-canvas">
        <div className="ecm-portal-shell">
          <div className="ecm-portal-card">
            <div className="ecm-portal-body">
              <p className="ecm-portal-step-desc">Opening your upload link…</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const portalAccent =
    portalVendor?.branding?.accentColor && /^#[0-9a-fA-F]{6}$/.test(portalVendor.branding.accentColor.trim())
      ? portalVendor.branding.accentColor.trim()
      : "#193b25";
  const portalCanvasStyle = { "--portal-accent": portalAccent } as React.CSSProperties;

  // Blocked states (already submitted, expired, portal disabled/inactive)
  if (portalBlockReason) {
    const isAlready = portalBlockReason.kind === "already_submitted";
    const isExpired = portalBlockReason.kind === "expired";
    return (
      <div className="ecm-portal-canvas" style={portalCanvasStyle}>
        <div className="ecm-portal-shell">
          {portalVendor && (
            <header className="ecm-portal-header">
              {portalVendor.branding?.logoUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={portalVendor.branding.logoUrl} alt={portalVendor.companyName} className="ecm-portal-logo" />
              )}
              <h1 className="ecm-portal-vendor-name">{portalVendor.companyName}</h1>
            </header>
          )}
          <section className="ecm-portal-card">
            <div className="ecm-portal-body">
              <div className={`ecm-portal-status-icon ${isAlready ? "is-success" : "is-warn"}`}>
                {isAlready ? <CheckCircle2 size={22} /> : isExpired ? <Clock size={22} /> : <AlertTriangle size={22} />}
              </div>
              <div className="ecm-portal-step-head">
                <h2 className="ecm-portal-step-title">
                  {isAlready
                    ? "Certificate already received"
                    : isExpired
                      ? "This upload link has expired"
                      : "This upload page is closed"}
                </h2>
                <p className="ecm-portal-step-desc">
                  {portalBlockReason.message}
                  {portalBlockReason.submittedAt
                    ? ` Received on ${new Date(portalBlockReason.submittedAt).toLocaleDateString()}.`
                    : ""}
                </p>
              </div>
              {portalVendor?.email && (
                <p className="ecm-portal-step-desc">
                  Need to send a different copy? Email{" "}
                  <a href={`mailto:${portalVendor.email}`} className="ecm-portal-link">
                    {portalVendor.email}
                  </a>
                  .
                </p>
              )}
            </div>
          </section>
        </div>
      </div>
    );
  }

  // Invalid / missing token
  if (!portalCustomer || !portalVendor) {
    return (
      <div className="ecm-portal-canvas">
        <div className="ecm-portal-shell">
          <section className="ecm-portal-card">
            <div className="ecm-portal-body">
              <div className="ecm-portal-status-icon is-neutral">
                <AlertTriangle size={22} />
              </div>
              <div className="ecm-portal-step-head">
                <h1 className="ecm-portal-step-title">We couldn&apos;t find this link</h1>
                <p className="ecm-portal-step-desc">
                  This upload link isn&apos;t valid or is no longer active. Ask the company that emailed you to send a fresh link.
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>
    );
  }

  const customer = portalCustomer;
  const vendor = portalVendor;

  // Confirmation screen (validation score intentionally hidden from buyer)
  if (submittedCert) {
    const visibleIssues = submittedCert.validationIssues.filter((i) => i.code !== "__CHECKLIST_META__");
    const hasWarnings = visibleIssues.length > 0;
    return (
      <div className="ecm-portal-canvas" style={portalCanvasStyle}>
        <div className="ecm-portal-shell">
          <header className="ecm-portal-header">
            {vendor.branding?.logoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={vendor.branding.logoUrl} alt={vendor.companyName} className="ecm-portal-logo" />
            )}
            <h1 className="ecm-portal-vendor-name">{vendor.companyName}</h1>
          </header>

          <section className="ecm-portal-card">
            <div className="ecm-portal-body">
              <div className="ecm-portal-status-icon is-success">
                <CheckCircle2 size={22} />
              </div>

              <div className="ecm-portal-step-head">
                <h2 className="ecm-portal-step-title">Certificate sent</h2>
                <p className="ecm-portal-step-desc">
                  Thanks — we&apos;ve delivered your certificate to {vendor.companyName}. They&apos;ll review it and reach out only if anything else is needed.
                </p>
              </div>

              <div className="ecm-portal-review-strip">
                <div className="ecm-portal-review-row">
                  <span>File</span>
                  <strong>{submittedCert.fileName}</strong>
                </div>
                <div className="ecm-portal-review-row">
                  <span>Company</span>
                  <strong>{submittedCert.buyerLegalName}</strong>
                </div>
                <div className="ecm-portal-review-row">
                  <span>State</span>
                  <strong>{getStateName(submittedCert.stateCode)}</strong>
                </div>
              </div>

              {hasWarnings && (
                <div className="ecm-portal-notes-box">
                  <strong>A quick note for your records</strong>
                  {visibleIssues.map((iss, idx) => (
                    <div key={idx}>{iss.message}</div>
                  ))}
                </div>
              )}

              <p className="ecm-portal-step-desc">
                You can close this tab now. Need to make a change? Email{" "}
                <a href={`mailto:${vendor.email}`} className="ecm-portal-link">
                  {vendor.email}
                </a>
                .
              </p>
            </div>
          </section>
        </div>
      </div>
    );
  }

  const totalSteps = flow === "upload" ? 4 : flow === "wizard" ? 5 : 1;
  const progressPct = flow === "choose" ? 0 : Math.round((step / totalSteps) * 100);

  return (
    <div className="ecm-portal-canvas" style={portalCanvasStyle}>
      <div className="ecm-portal-shell">
        <header className="ecm-portal-header">
          {vendor.branding?.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={vendor.branding.logoUrl} alt={vendor.companyName} className="ecm-portal-logo" />
          )}
          <h1 className="ecm-portal-vendor-name">
            {vendor.branding?.portalHeadline || vendor.companyName}
          </h1>
          <p className="ecm-portal-vendor-sub">
            {vendor.branding?.portalNote ||
              `Send your ${getStateName(customer.stateCode)} sales tax exemption certificate to ${vendor.companyName}. No account needed.`}
          </p>
        </header>

        <section className="ecm-portal-card">
          {flow !== "choose" && (
            <div className="ecm-portal-progress-track" aria-hidden="true">
              <div className="ecm-portal-progress-fill" style={{ width: `${progressPct}%` }} />
            </div>
          )}

          <div className="ecm-portal-body">
            {flow !== "choose" && (
              <div className="ecm-portal-step-nav">
                <button type="button" className="ecm-portal-back-btn" onClick={goBack}>
                  <ArrowLeft size={15} /> Back
                </button>
                <span className="ecm-portal-step-counter">
                  Step {step} of {totalSteps}
                </span>
              </div>
            )}

            {error && (
              <div className="ecm-portal-error" role="alert" aria-live="polite">
                {error}
              </div>
            )}

            {/* STEP 1: TWO-CARD CHOICE SCREEN */}
            {flow === "choose" && (
              <div className="ecm-portal-step-panel">
                <div className="ecm-portal-step-head">
                  <h2 className="ecm-portal-step-title">How would you like to send your certificate?</h2>
                  <p className="ecm-portal-step-desc">
                    Pick the option that&apos;s easiest for you. It takes about a minute.
                  </p>
                </div>

                <div className="ecm-portal-context-bar">
                  <span>
                    For <strong>{customer.companyName}</strong>
                  </span>
                  <span>
                    {getStateName(customer.stateCode)} ({customer.stateCode})
                  </span>
                </div>

                {revisionNote && (
                  <div className="ecm-portal-notice">
                    <strong>Note from {vendor.companyName}</strong>
                    {revisionNote}
                  </div>
                )}

                <div className="ecm-portal-choices">
                  <button
                    type="button"
                    className="ecm-portal-choice-card"
                    onClick={() => handleChooseFlow("upload")}
                  >
                    <span className="ecm-portal-choice-icon" aria-hidden="true">
                      <UploadCloud size={19} />
                    </span>
                    <span className="ecm-portal-choice-copy">
                      <span className="ecm-portal-choice-title">Upload a file I already have</span>
                      <span className="ecm-portal-choice-sub">
                        Attach a signed PDF or photo of your exemption certificate.
                      </span>
                    </span>
                    <ChevronRight size={18} className="ecm-portal-choice-chevron" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    className="ecm-portal-choice-card"
                    onClick={() => handleChooseFlow("wizard")}
                  >
                    <span className="ecm-portal-choice-icon" aria-hidden="true">
                      <PenTool size={19} />
                    </span>
                    <span className="ecm-portal-choice-copy">
                      <span className="ecm-portal-choice-title">Fill out and sign one here</span>
                      <span className="ecm-portal-choice-sub">
                        Answer a few quick questions and sign online. We&apos;ll create the PDF for you.
                      </span>
                    </span>
                    <ChevronRight size={18} className="ecm-portal-choice-chevron" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {/* PATH A: UPLOAD AN EXISTING CERTIFICATE (STEPS 2–4) */}
            {flow === "upload" && (
              <form className="ecm-portal-form" onSubmit={handleUploadContinue} noValidate>
                {step === 2 && (
                  <div className="ecm-portal-step-panel">
                    <div className="ecm-portal-step-head">
                      <h2 className="ecm-portal-step-title">Attach your certificate</h2>
                      <p className="ecm-portal-step-desc">
                        Drop your signed file below, or click to choose one from your device.
                      </p>
                    </div>

                    {fileName ? (
                      <div className="ecm-portal-file-pill">
                        <div className="ecm-portal-file-info">
                          <span className="ecm-portal-dropzone-icon" aria-hidden="true">
                            <FileText size={19} />
                          </span>
                          <div style={{ minWidth: 0 }}>
                            <div className="ecm-portal-file-name">{fileName}</div>
                            <div className="ecm-portal-file-size">{formatFileSize(fileSize)}</div>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="ecm-portal-text-btn"
                          onClick={clearSelectedFile}
                        >
                          Remove
                        </button>
                      </div>
                    ) : (
                      <div
                        className={`ecm-portal-dropzone ${isDraggingFile ? "is-dragover" : ""}`}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setIsDraggingFile(true);
                        }}
                        onDragLeave={() => setIsDraggingFile(false)}
                        onDrop={handleFileDrop}
                      >
                        <span className="ecm-portal-dropzone-icon" aria-hidden="true">
                          <UploadCloud size={20} />
                        </span>
                        <span className="ecm-portal-dropzone-title">
                          Click to choose a file or drag it here
                        </span>
                        <span className="ecm-portal-dropzone-hint">
                          PDF, PNG, JPG, or WebP up to 10 MB
                        </span>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept=".pdf,image/png,image/jpeg,image/webp"
                          onChange={handleFileChange}
                          className="ecm-portal-file-input"
                          aria-label="Choose your exemption certificate file"
                        />
                      </div>
                    )}

                    <div className="ecm-portal-actions">
                      <button type="submit" className="ecm-portal-btn-primary">
                        Continue
                      </button>
                    </div>
                  </div>
                )}

                {step === 3 && (
                  <div className="ecm-portal-step-panel">
                    <div className="ecm-portal-step-head">
                      <h2 className="ecm-portal-step-title">Check the certificate details</h2>
                      <p className="ecm-portal-step-desc">
                        We filled in what we already had. Update anything that looks different on your form.
                      </p>
                    </div>

                    <div className="ecm-portal-field">
                      <label htmlFor="up-legal" className="ecm-portal-label">
                        Company legal name
                      </label>
                      <input
                        id="up-legal"
                        type="text"
                        required
                        className="ecm-portal-input"
                        value={buyerLegalName}
                        onChange={(e) => setBuyerLegalName(e.target.value)}
                        placeholder="Acme Technologies Inc."
                      />
                    </div>

                    <div className="ecm-portal-grid-2">
                      <div className="ecm-portal-field">
                        <label htmlFor="up-state" className="ecm-portal-label">
                          State
                        </label>
                        <select
                          id="up-state"
                          className="ecm-portal-input"
                          value={stateCode}
                          onChange={(e) => setStateCode(e.target.value)}
                        >
                          {ALL_US_STATES_51.map((st) => (
                            <option key={st.code} value={st.code}>
                              {st.name} ({st.code})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="ecm-portal-field">
                        <label htmlFor="up-taxid" className="ecm-portal-label">
                          State tax ID
                          <span className="ecm-portal-optional">Optional</span>
                        </label>
                        <input
                          id="up-taxid"
                          type="text"
                          className="ecm-portal-input"
                          placeholder="e.g. SR-EH-104-882910"
                          value={taxId}
                          onChange={(e) => setTaxId(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="ecm-portal-field">
                      <label htmlFor="up-form" className="ecm-portal-label">
                        Certificate type or form number
                      </label>
                      <input
                        id="up-form"
                        type="text"
                        required
                        className="ecm-portal-input"
                        placeholder="e.g. CDTFA-230, ST-120"
                        value={formNumber}
                        onChange={(e) => setFormNumber(e.target.value)}
                      />
                    </div>

                    <div className="ecm-portal-grid-2">
                      <div className="ecm-portal-field">
                        <label htmlFor="up-signed" className="ecm-portal-label">
                          Date signed
                          <span className="ecm-portal-optional">Optional</span>
                        </label>
                        <input
                          id="up-signed"
                          type="date"
                          className="ecm-portal-input"
                          value={signedDate}
                          onChange={(e) => setSignedDate(e.target.value)}
                        />
                      </div>

                      <div className="ecm-portal-field">
                        <label htmlFor="up-exp" className="ecm-portal-label">
                          Expiration date
                          <span className="ecm-portal-optional">Optional</span>
                        </label>
                        <input
                          id="up-exp"
                          type="date"
                          className="ecm-portal-input"
                          value={expirationDate}
                          onChange={(e) => setExpirationDate(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="ecm-portal-actions">
                      <button type="submit" className="ecm-portal-btn-primary">
                        Continue
                      </button>
                    </div>
                  </div>
                )}

                {step === 4 && (
                  <div className="ecm-portal-step-panel">
                    <div className="ecm-portal-step-head">
                      <h2 className="ecm-portal-step-title">Almost done</h2>
                      <p className="ecm-portal-step-desc">
                        Add your name and email in case {vendor.companyName} has a question about this certificate.
                      </p>
                    </div>

                    <div className="ecm-portal-field">
                      <label htmlFor="up-sub-name" className="ecm-portal-label">
                        Your name
                        <span className="ecm-portal-optional">Optional</span>
                      </label>
                      <input
                        id="up-sub-name"
                        type="text"
                        className="ecm-portal-input"
                        placeholder="Alex Rivera"
                        value={submitterName}
                        onChange={(e) => setSubmitterName(e.target.value)}
                      />
                    </div>

                    <div className="ecm-portal-field">
                      <label htmlFor="up-sub-email" className="ecm-portal-label">
                        Your email
                        <span className="ecm-portal-optional">Optional</span>
                      </label>
                      <input
                        id="up-sub-email"
                        type="email"
                        className="ecm-portal-input"
                        placeholder="alex@company.com"
                        value={submitterEmail}
                        onChange={(e) => setSubmitterEmail(e.target.value)}
                      />
                    </div>

                    <label className="ecm-portal-check">
                      <input
                        type="checkbox"
                        checked={hasSignature}
                        onChange={(e) => setHasSignature(e.target.checked)}
                      />
                      <span>
                        This certificate is signed by someone authorized to sign for our company.
                      </span>
                    </label>

                    <div className="ecm-portal-actions">
                      <button
                        type="submit"
                        disabled={isSubmittingUpload}
                        className="ecm-portal-btn-primary"
                      >
                        {isSubmittingUpload ? "Sending certificate…" : "Send certificate"}
                      </button>
                    </div>
                  </div>
                )}
              </form>
            )}

            {/* PATH B: FILL OUT AND SIGN HERE (STEPS 2–5, DEDICATED SIGNATURE STEP) */}
            {flow === "wizard" && (
              <form className="ecm-portal-form" onSubmit={handleWizardContinue} noValidate>
                {step === 2 && (
                  <div className="ecm-portal-step-panel">
                    <div className="ecm-portal-step-head">
                      <h2 className="ecm-portal-step-title">Your company details</h2>
                      <p className="ecm-portal-step-desc">
                        Start with your legal business name and state tax permit number.
                      </p>
                    </div>

                    <div className="ecm-portal-field">
                      <label htmlFor="wiz-legal" className="ecm-portal-label">
                        Company legal name
                      </label>
                      <input
                        id="wiz-legal"
                        type="text"
                        required
                        className="ecm-portal-input"
                        value={buyerLegalName}
                        onChange={(e) => setBuyerLegalName(e.target.value)}
                        placeholder="Acme Technologies Inc."
                      />
                    </div>

                    <div className="ecm-portal-field">
                      <label htmlFor="wiz-state" className="ecm-portal-label">
                        State
                      </label>
                      <select
                        id="wiz-state"
                        className="ecm-portal-input"
                        value={stateCode}
                        onChange={(e) => setStateCode(e.target.value)}
                      >
                        {ALL_US_STATES_51.map((st) => (
                          <option key={st.code} value={st.code}>
                            {st.name} ({st.code})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="ecm-portal-field">
                      <label htmlFor="wiz-taxid" className="ecm-portal-label">
                        State tax ID or permit number
                      </label>
                      <input
                        id="wiz-taxid"
                        type="text"
                        required
                        className="ecm-portal-input"
                        value={taxId}
                        onChange={(e) => setTaxId(e.target.value)}
                        placeholder="e.g. SR-EH-104-882910"
                      />
                    </div>

                    <div className="ecm-portal-actions">
                      <button type="submit" className="ecm-portal-btn-primary">
                        Continue
                      </button>
                    </div>
                  </div>
                )}

                {step === 3 && (
                  <div className="ecm-portal-step-panel">
                    <div className="ecm-portal-step-head">
                      <h2 className="ecm-portal-step-title">Business address and exemption</h2>
                      <p className="ecm-portal-step-desc">
                        These go directly onto your certificate PDF.
                      </p>
                    </div>

                    <div className="ecm-portal-field">
                      <label htmlFor="wiz-address" className="ecm-portal-label">
                        Street address
                        <span className="ecm-portal-optional">Optional</span>
                      </label>
                      <input
                        id="wiz-address"
                        type="text"
                        className="ecm-portal-input"
                        value={buyerAddress}
                        onChange={(e) => setBuyerAddress(e.target.value)}
                        placeholder="500 Howard Street, Suite 400"
                      />
                    </div>

                    <div className="ecm-portal-grid-city">
                      <div className="ecm-portal-field">
                        <label htmlFor="wiz-city" className="ecm-portal-label">
                          City
                          <span className="ecm-portal-optional">Optional</span>
                        </label>
                        <input
                          id="wiz-city"
                          type="text"
                          className="ecm-portal-input"
                          value={buyerCity}
                          onChange={(e) => setBuyerCity(e.target.value)}
                          placeholder="San Francisco"
                        />
                      </div>
                      <div className="ecm-portal-field">
                        <label htmlFor="wiz-zip" className="ecm-portal-label">
                          ZIP code
                          <span className="ecm-portal-optional">Optional</span>
                        </label>
                        <input
                          id="wiz-zip"
                          type="text"
                          className="ecm-portal-input"
                          value={buyerZip}
                          onChange={(e) => setBuyerZip(e.target.value)}
                          placeholder="94105"
                        />
                      </div>
                    </div>

                    <div className="ecm-portal-field">
                      <label htmlFor="wiz-form" className="ecm-portal-label">
                        Certificate type
                      </label>
                      <input
                        id="wiz-form"
                        type="text"
                        required
                        className="ecm-portal-input"
                        value={formNumber}
                        onChange={(e) => setFormNumber(e.target.value)}
                        placeholder="e.g. Resale Certificate, CDTFA-400-DP"
                      />
                    </div>

                    <div className="ecm-portal-field">
                      <label htmlFor="wiz-reason" className="ecm-portal-label">
                        Reason for exemption
                      </label>
                      <textarea
                        id="wiz-reason"
                        rows={2}
                        className="ecm-portal-input"
                        value={exemptionReason}
                        onChange={(e) => setExemptionReason(e.target.value)}
                        placeholder="Briefly describe why this purchase is tax-exempt"
                      />
                    </div>

                    <div className="ecm-portal-actions">
                      <button type="submit" className="ecm-portal-btn-primary">
                        Continue
                      </button>
                    </div>
                  </div>
                )}

                {step === 4 && (
                  <div className="ecm-portal-step-panel">
                    <div className="ecm-portal-step-head">
                      <h2 className="ecm-portal-step-title">Who is signing?</h2>
                      <p className="ecm-portal-step-desc">
                        Enter the details of the person authorized to sign for {buyerLegalName || customer.companyName}.
                      </p>
                    </div>

                    <div className="ecm-portal-field">
                      <label htmlFor="wiz-signer" className="ecm-portal-label">
                        Full name
                      </label>
                      <input
                        id="wiz-signer"
                        type="text"
                        required
                        className="ecm-portal-input"
                        value={signerName}
                        onChange={(e) => setSignerName(e.target.value)}
                        placeholder="Jane Doe"
                      />
                    </div>

                    <div className="ecm-portal-field">
                      <label htmlFor="wiz-title" className="ecm-portal-label">
                        Job title
                        <span className="ecm-portal-optional">Optional</span>
                      </label>
                      <input
                        id="wiz-title"
                        type="text"
                        className="ecm-portal-input"
                        value={signerTitle}
                        onChange={(e) => setSignerTitle(e.target.value)}
                        placeholder="Controller, VP Finance, or Authorized Officer"
                      />
                    </div>

                    <div className="ecm-portal-field">
                      <label htmlFor="wiz-sub-email" className="ecm-portal-label">
                        Email
                        <span className="ecm-portal-optional">Optional</span>
                      </label>
                      <input
                        id="wiz-sub-email"
                        type="email"
                        className="ecm-portal-input"
                        value={submitterEmail}
                        onChange={(e) => setSubmitterEmail(e.target.value)}
                        placeholder="jane.doe@company.com"
                      />
                    </div>

                    <div className="ecm-portal-actions">
                      <button type="submit" className="ecm-portal-btn-primary">
                        Continue to signature
                      </button>
                    </div>
                  </div>
                )}

                {step === 5 && (
                  <div className="ecm-portal-step-panel">
                    <div className="ecm-portal-step-head">
                      <h2 className="ecm-portal-step-title">Add your signature</h2>
                      <p className="ecm-portal-step-desc">
                        Sign below to finish and send your certificate to {vendor.companyName}.
                      </p>
                    </div>

                    <div className="ecm-portal-review-strip">
                      <div className="ecm-portal-review-row">
                        <span>Company</span>
                        <strong>{buyerLegalName}</strong>
                      </div>
                      <div className="ecm-portal-review-row">
                        <span>State and tax ID</span>
                        <strong>
                          {stateCode}, {taxId}
                        </strong>
                      </div>
                      <div className="ecm-portal-review-row">
                        <span>Signer</span>
                        <strong>{signerName}</strong>
                      </div>
                    </div>

                    <div className="ecm-portal-sig-box">
                      <div className="ecm-portal-sig-head">
                        <span className="ecm-portal-label" style={{ margin: 0 }}>
                          Signature
                        </span>
                        <div className="ecm-portal-sig-toggle" role="tablist" aria-label="Signature method">
                          <button
                            type="button"
                            role="tab"
                            aria-selected={signatureMode === "draw"}
                            className={`ecm-portal-sig-tab ${signatureMode === "draw" ? "is-active" : ""}`}
                            onClick={() => {
                              setSignatureMode("draw");
                              setError(null);
                            }}
                          >
                            Draw
                          </button>
                          <button
                            type="button"
                            role="tab"
                            aria-selected={signatureMode === "type"}
                            className={`ecm-portal-sig-tab ${signatureMode === "type" ? "is-active" : ""}`}
                            onClick={() => {
                              setSignatureMode("type");
                              setError(null);
                            }}
                          >
                            Type name
                          </button>
                        </div>
                      </div>

                      {signatureMode === "draw" ? (
                        <div>
                          <canvas
                            ref={canvasRef}
                            width={520}
                            height={128}
                            onMouseDown={startDrawing}
                            onMouseMove={draw}
                            onMouseUp={stopDrawing}
                            onMouseLeave={stopDrawing}
                            onTouchStart={startDrawing}
                            onTouchMove={draw}
                            onTouchEnd={stopDrawing}
                            className="ecm-portal-sig-canvas"
                          />
                          <div className="ecm-portal-sig-meta">
                            <span>Use your mouse, trackpad, or finger.</span>
                            <button type="button" onClick={clearCanvas} className="ecm-portal-sig-clear">
                              <Eraser size={13} /> Clear
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="ecm-portal-sig-typed">
                          /s/ {signerName || "Authorized Representative"}
                        </div>
                      )}
                    </div>

                    <div className="ecm-portal-actions">
                      <button
                        type="submit"
                        disabled={isGenerating}
                        className="ecm-portal-btn-primary"
                      >
                        {isGenerating ? "Creating and sending…" : "Sign and send"}
                      </button>
                    </div>
                  </div>
                )}
              </form>
            )}
          </div>
        </section>

        <p className="ecm-portal-foot">
          Secure certificate upload powered by SaaSTaxCalc
        </p>
      </div>
    </div>
  );
}

export default function BuyerUploadPage() {
  return (
    <Suspense
      fallback={
        <div className="ecm-portal-canvas">
          <div className="ecm-portal-shell">
            <div className="ecm-portal-card">
              <div className="ecm-portal-body">
                <p className="ecm-portal-step-desc">Opening your upload link…</p>
              </div>
            </div>
          </div>
        </div>
      }
    >
      <BuyerUploadInner />
    </Suspense>
  );
}
