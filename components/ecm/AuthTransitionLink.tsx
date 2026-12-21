"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export type AuthTransitionDirection = "to-signup" | "to-login";

const STORAGE_KEY = "stc_auth_transition_dir";

export function setPendingAuthTransition(dir: AuthTransitionDirection) {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, dir);
  } catch {}
}

export function consumePendingAuthTransition(): AuthTransitionDirection | null {
  try {
    const val = window.sessionStorage.getItem(STORAGE_KEY);
    if (val === "to-signup" || val === "to-login") {
      window.sessionStorage.removeItem(STORAGE_KEY);
      return val;
    }
  } catch {}
  return null;
}

/**
 * Hook used by Login and Signup pages to apply a smooth GPU-composited
 * directional entrance transition when switching between Login and Signup.
 */
export function useAuthPageTransition() {
  const [enterDir, setEnterDir] = useState<AuthTransitionDirection | null>(null);
  const [exitingDir, setExitingDir] = useState<AuthTransitionDirection | null>(null);

  useEffect(() => {
    const dir = consumePendingAuthTransition();
    if (dir) {
      setEnterDir(dir);
    }
  }, []);

  const transitionClass = exitingDir
    ? `stc-auth-exit-${exitingDir}`
    : enterDir
      ? `stc-auth-enter-${enterDir}`
      : "stc-auth-enter-default";

  return { transitionClass, setExitingDir };
}

interface AuthTransitionLinkProps {
  href: string;
  direction: AuthTransitionDirection;
  className?: string;
  onBeginExit?: (dir: AuthTransitionDirection) => void;
  children: React.ReactNode;
}

/**
 * Smooth directional transition link between Login <-> Signup.
 * Preserves Cmd/Ctrl-click new-tab behavior and respects prefers-reduced-motion.
 */
export function AuthTransitionLink({
  href,
  direction,
  className,
  onBeginExit,
  children,
}: AuthTransitionLinkProps) {
  const router = useRouter();

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (
      e.defaultPrevented ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      e.button !== 0
    ) {
      return;
    }

    e.preventDefault();
    setPendingAuthTransition(direction);

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      router.push(href);
      return;
    }

    const docWithVT = document as Document & {
      startViewTransition?: (cb: () => void) => unknown;
    };

    if (typeof docWithVT.startViewTransition === "function") {
      docWithVT.startViewTransition(() => {
        router.push(href);
      });
      return;
    }

    onBeginExit?.(direction);
    window.setTimeout(() => {
      router.push(href);
    }, 170);
  };

  return (
    <Link href={href} className={className} onClick={handleClick}>
      {children}
    </Link>
  );
}
