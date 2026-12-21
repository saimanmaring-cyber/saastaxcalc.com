"use client";

import React from "react";
import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";

export function FounderPaginationBar({
  page,
  pageSize,
  totalFiltered,
  loadedCount,
  serverTotal,
  itemLabel = "items",
  loadingMore = false,
  onPageChange,
  onLoadMore,
}: {
  page: number;
  pageSize: number;
  totalFiltered: number;
  loadedCount?: number;
  serverTotal?: number;
  itemLabel?: string;
  loadingMore?: boolean;
  onPageChange: (nextPage: number) => void;
  onLoadMore?: () => void;
}) {
  const totalPages = Math.max(1, Math.ceil(totalFiltered / Math.max(1, pageSize)));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const hasServerMore =
    typeof serverTotal === "number" &&
    typeof loadedCount === "number" &&
    serverTotal > loadedCount;

  if (totalFiltered <= pageSize && !hasServerMore) {
    return null;
  }

  const startIdx = totalFiltered === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(totalFiltered, safePage * pageSize);
  const remainingServer = hasServerMore ? serverTotal! - loadedCount! : 0;

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
        flexWrap: "wrap",
        padding: "10px 14px",
        borderTop: "1px solid #e6ebde",
        background: "#f8faf4",
        fontSize: 12,
        color: "#5b685c",
      }}
    >
      <div className="stc-adm-num">
        Showing{" "}
        <strong style={{ color: "#111a16" }}>
          {startIdx}–{endIdx}
        </strong>{" "}
        of <strong style={{ color: "#111a16" }}>{totalFiltered.toLocaleString()}</strong>{" "}
        {itemLabel}
        {hasServerMore && (
          <span>
            {" "}
            ({loadedCount!.toLocaleString()} of {serverTotal!.toLocaleString()} loaded from database)
          </span>
        )}
      </div>

      <div style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
        {hasServerMore && onLoadMore && (
          <button
            type="button"
            disabled={loadingMore}
            className="stc-adm-btn-secondary stc-adm-btn-sm"
            onClick={onLoadMore}
          >
            <RefreshCw size={11} />
            {loadingMore
              ? "Loading…"
              : `Load more (${remainingServer.toLocaleString()} remaining)`}
          </button>
        )}

        {totalPages > 1 && (
          <>
            <button
              type="button"
              disabled={safePage <= 1}
              className="stc-adm-btn-secondary stc-adm-btn-sm"
              onClick={() => onPageChange(safePage - 1)}
            >
              <ChevronLeft size={12} /> Prev
            </button>
            <span className="stc-adm-num" style={{ fontWeight: 600, color: "#17231d", padding: "0 4px" }}>
              Page {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              className="stc-adm-btn-secondary stc-adm-btn-sm"
              onClick={() => onPageChange(safePage + 1)}
            >
              Next <ChevronRight size={12} />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
