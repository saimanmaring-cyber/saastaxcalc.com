"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  CreditCard,
  FileText,
  Home,
  PlayCircle,
  SlidersHorizontal,
  X,
} from "lucide-react";
import "@/components/layout/MobileNavDrawer.css";

interface MobileNavDrawerProps {
  open: boolean;
  onClose: () => void;
}

const TOOL_ROUTES = [
  "/readiness-check",
  "/california-saas-sales-tax-calculator",
  "/colorado-saas-sales-tax-calculator",
  "/avalara-certcapture-alternative",
];

export function MobileNavDrawer({ open, onClose }: MobileNavDrawerProps) {
  const pathname = usePathname() || "/";
  const isOnToolRoute = TOOL_ROUTES.some((route) => pathname.startsWith(route));
  const [toolsOpen, setToolsOpen] = useState(isOnToolRoute);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (open) {
      setToolsOpen(isOnToolRoute);
    }
  }, [open, isOnToolRoute]);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  const isRouteActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname.startsWith(href.replace(/\/$/, ""));
  };

  const handleTouchStart = (event: React.TouchEvent<HTMLElement>) => {
    const touch = event.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (event: React.TouchEvent<HTMLElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    const touch = event.changedTouches[0];
    if (!start || !touch) return;

    const deltaX = touch.clientX - start.x;
    const deltaY = Math.abs(touch.clientY - start.y);

    // Close smoothly on an intentional left swipe without interfering with vertical scroll
    if (deltaX < -64 && deltaY < 56) {
      onClose();
    }
  };

  const primaryLinks = [
    { href: "/", label: "Home", icon: Home },
    { href: "/try/", label: "Try the live demo", icon: PlayCircle },
    { href: "/pricing/", label: "Pricing", icon: CreditCard },
    { href: "/learn/", label: "State tax guides", icon: BookOpen },
    { href: "/blog/", label: "Blog", icon: FileText },
  ];

  const toolLinks = [
    { href: "/readiness-check/", label: "2027 tax readiness check" },
    { href: "/california-saas-sales-tax-calculator/", label: "California tax calculator" },
    { href: "/colorado-saas-sales-tax-calculator/", label: "Colorado tax calculator" },
    { href: "/avalara-certcapture-alternative/", label: "Avalara comparison" },
  ];

  return (
    <div
      className={`stc-mnav-root${open ? " is-open" : ""}`}
      aria-hidden={!open}
      inert={!open ? true : undefined}
    >
      {/* Dimmed Backdrop */}
      <div className="stc-mnav-backdrop" onClick={onClose} />

      {/* Slide-Over Drawer Panel */}
      <aside
        className="stc-mnav-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Site navigation"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {/* Top Sage-Cream Header matching Homepage Wordmark */}
        <div className="stc-mnav-header">
          <Link href="/" className="stc-mnav-brand" onClick={onClose}>
            SaaSTaxCalc
          </Link>
          <button
            type="button"
            className="stc-mnav-close"
            onClick={onClose}
            aria-label="Close navigation menu"
          >
            <X size={18} strokeWidth={2.1} />
          </button>
        </div>

        {/* Main Navigation List */}
        <nav className="stc-mnav-body" aria-label="Mobile and tablet navigation">
          <div className="stc-mnav-list">
            {primaryLinks.map((item, idx) => {
              const Icon = item.icon;
              const active = isRouteActive(item.href);
              return (
                <div
                  key={item.href}
                  className="stc-mnav-row-wrap"
                  style={{ transitionDelay: open ? `${36 + idx * 28}ms` : "0ms" }}
                >
                  <Link
                    href={item.href}
                    className={`stc-mnav-item${active ? " is-active" : ""}`}
                    onClick={onClose}
                  >
                    <span className="stc-mnav-item-left">
                      <Icon size={18} strokeWidth={1.85} className="stc-mnav-ico" />
                      <span>{item.label}</span>
                    </span>
                    <ChevronRight size={16} strokeWidth={1.9} className="stc-mnav-arrow" />
                  </Link>
                </div>
              );
            })}

            {/* One Clean Collapsible Group for Free Tax Tools */}
            <div
              className="stc-mnav-row-wrap stc-mnav-row-wrap--tools"
              style={{ transitionDelay: open ? "180ms" : "0ms" }}
            >
              <button
                type="button"
                className={`stc-mnav-item${toolsOpen ? " is-expanded" : ""}`}
                aria-expanded={toolsOpen}
                onClick={() => setToolsOpen((prev) => !prev)}
              >
                <span className="stc-mnav-item-left">
                  <SlidersHorizontal size={18} strokeWidth={1.85} className="stc-mnav-ico" />
                  <span>Free tax tools</span>
                </span>
                <ChevronDown
                  size={16}
                  strokeWidth={1.9}
                  className={`stc-mnav-arrow${toolsOpen ? " is-rotated" : ""}`}
                />
              </button>

              <div className={`stc-mnav-sub-shell${toolsOpen ? " is-expanded" : ""}`}>
                <div className="stc-mnav-sub-inner">
                  <div className="stc-mnav-sub-list">
                    {toolLinks.map((tool) => {
                      const active = isRouteActive(tool.href);
                      return (
                        <Link
                          key={tool.href}
                          href={tool.href}
                          className={`stc-mnav-sub-link${active ? " is-active" : ""}`}
                          onClick={onClose}
                        >
                          <span>{tool.label}</span>
                          <ChevronRight size={14} strokeWidth={1.85} />
                        </Link>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </nav>

        {/* Clean Bottom Action Footer */}
        <div
          className="stc-mnav-footer"
          style={{ transitionDelay: open ? "150ms" : "0ms" }}
        >
          <Link
            href="https://app.saastaxcalc.com/signup/"
            className="stc-mnav-primary-cta"
            onClick={onClose}
          >
            Start 14-day free trial
          </Link>
          <div className="stc-mnav-footer-row">
            <Link
              href="https://app.saastaxcalc.com/login/"
              className="stc-mnav-secondary-link"
              onClick={onClose}
            >
              Log in
            </Link>
            <span className="stc-mnav-footer-sep" aria-hidden="true" />
            <Link
              href="/contact/"
              className="stc-mnav-secondary-link"
              onClick={onClose}
            >
              Contact us
            </Link>
          </div>
        </div>
      </aside>
    </div>
  );
}
