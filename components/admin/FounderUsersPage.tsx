"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  Download,
  KeyRound,
  Lock,
  Mail,
  Search,
  ShieldAlert,
  Trash2,
  Unlock,
  UserCheck,
  Users,
} from "lucide-react";
import { FounderDangerConfirmModal } from "@/components/admin/FounderDangerConfirmModal";
import { FounderConfirmModal } from "@/components/admin/FounderConfirmModal";
import { FounderPaginationBar } from "@/components/admin/FounderPaginationBar";
import { clampPageIndex } from "@/lib/admin/founderPagination";

export interface FounderAuthUser {
  id: string;
  email: string;
  createdAt: string;
  lastSignInAt: string | null;
  emailConfirmedAt: string | null;
  bannedUntil: string | null;
  isBanned: boolean;
  providers: string[];
  orgId: string | null;
  companyName: string | null;
  planLabel: string | null;
  subscriptionStatus: string | null;
  role: string;
}

function fmtDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function FounderUsersPage({
  authUsers,
  busyAction,
  onRunAction,
  onOpenOrg,
  onOpenEmailModal,
  onDownloadCsv,
}: {
  authUsers: FounderAuthUser[];
  busyAction: boolean;
  onRunAction: (payload: Record<string, unknown>, successMsg: string) => Promise<boolean>;
  onOpenOrg: (orgId: string) => void;
  onOpenEmailModal: (recipients: Array<{ email: string; name?: string }>) => void;
  onDownloadCsv: (filename: string, headers: string[], rows: unknown[][]) => void;
}) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<
    "all" | "verified" | "unconfirmed" | "never_signed_in" | "suspended" | "no_company"
  >("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pendingDeleteUser, setPendingDeleteUser] = useState<FounderAuthUser | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<{
    tone: "danger" | "warn" | "primary";
    title: string;
    description: string;
    confirmButtonLabel: string;
    onConfirm: () => Promise<void> | void;
  } | null>(null);
  const [page, setPage] = useState(1);

  const stats = useMemo(() => {
    const thirtyDaysAgo = Date.now() - 30 * 86400000;
    let active30d = 0;
    let unconfirmed = 0;
    let suspended = 0;
    let noCompany = 0;
    for (const u of authUsers) {
      if (u.lastSignInAt && Date.parse(u.lastSignInAt) >= thirtyDaysAgo) active30d++;
      if (!u.emailConfirmedAt) unconfirmed++;
      if (u.isBanned) suspended++;
      if (!u.orgId) noCompany++;
    }
    return { total: authUsers.length, active30d, unconfirmed, suspended, noCompany };
  }, [authUsers]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return authUsers.filter((u) => {
      if (filter === "verified" && !u.emailConfirmedAt) return false;
      if (filter === "unconfirmed" && u.emailConfirmedAt) return false;
      if (filter === "never_signed_in" && u.lastSignInAt) return false;
      if (filter === "suspended" && !u.isBanned) return false;
      if (filter === "no_company" && u.orgId) return false;
      if (!q) return true;
      return (
        u.email.toLowerCase().includes(q) ||
        (u.companyName || "").toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q)
      );
    });
  }, [authUsers, search, filter]);

  const USERS_PAGE_SIZE = 50;
  const safePage = clampPageIndex(page, filteredUsers.length, USERS_PAGE_SIZE);
  const pagedUsers = useMemo(() => {
    const start = (safePage - 1) * USERS_PAGE_SIZE;
    return filteredUsers.slice(start, start + USERS_PAGE_SIZE);
  }, [filteredUsers, safePage]);

  const toggleId = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="stc-c360-wrap">
      <div className="stc-adm-page-head">
        <div>
          <h1 className="stc-adm-h1">Users &amp; Logins ({filteredUsers.length})</h1>
          <p className="stc-adm-sub">
            Every sign-in across SaaSTaxCalc — confirm emails, send password resets, lock logins, or clean up unused signups
          </p>
        </div>
        <button
          type="button"
          className="stc-adm-btn-secondary"
          onClick={() =>
            onDownloadCsv(
              "saastaxcalc-users.csv",
              ["Email", "Company", "Role", "Email Confirmed", "Suspended", "Last Sign-In", "Joined"],
              filteredUsers.map((u) => [
                u.email,
                u.companyName || "No company",
                u.role,
                u.emailConfirmedAt ? "Yes" : "No",
                u.isBanned ? "Yes" : "No",
                u.lastSignInAt ? u.lastSignInAt.slice(0, 10) : "Never",
                u.createdAt ? u.createdAt.slice(0, 10) : "",
              ])
            )
          }
        >
          <Download size={13} /> Export Users CSV
        </button>
      </div>

      {/* 4-Card Identity Health Strip */}
      <div className="stc-c360-kpi-row">
        <button
          type="button"
          className="stc-adm-kpi-tile clickable"
          onClick={() => setFilter("all")}
        >
          <div className="stc-adm-kpi-top">
            <span>Total Logins</span>
            <Users size={14} color="#5b685c" />
          </div>
          <div className="stc-adm-kpi-val">{stats.total}</div>
          <div className="stc-adm-kpi-sub">All registered accounts</div>
        </button>

        <div className="stc-adm-kpi-tile">
          <div className="stc-adm-kpi-top">
            <span>Active (30 Days)</span>
            <UserCheck size={14} color="#175c34" />
          </div>
          <div className="stc-adm-kpi-val">{stats.active30d}</div>
          <div className="stc-adm-kpi-sub">Signed in recently</div>
        </div>

        <button
          type="button"
          className="stc-adm-kpi-tile clickable"
          onClick={() => setFilter("unconfirmed")}
        >
          <div className="stc-adm-kpi-top">
            <span>Unconfirmed Emails</span>
            <Mail size={14} color={stats.unconfirmed > 0 ? "#825210" : "#5b685c"} />
          </div>
          <div
            className="stc-adm-kpi-val"
            style={{ color: stats.unconfirmed > 0 ? "#825210" : "#111a16" }}
          >
            {stats.unconfirmed}
          </div>
          <div className="stc-adm-kpi-sub">Click to filter &amp; verify</div>
        </button>

        <button
          type="button"
          className="stc-adm-kpi-tile clickable"
          onClick={() => setFilter(stats.suspended > 0 ? "suspended" : "no_company")}
        >
          <div className="stc-adm-kpi-top">
            <span>Suspended / No Company</span>
            <ShieldAlert size={14} color={stats.suspended > 0 ? "#9a291a" : "#5b685c"} />
          </div>
          <div className="stc-adm-kpi-val">
            {stats.suspended} / {stats.noCompany}
          </div>
          <div className="stc-adm-kpi-sub">Locked logins / incomplete signups</div>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="stc-adm-filter-bar">
        <div className="stc-adm-search-wrap">
          <Search size={14} className="stc-adm-search-ico" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search user email, company, or role…"
            className="stc-adm-search-input"
          />
        </div>
        <div className="stc-adm-seg-group">
          {(
            [
              { id: "all", label: "All" },
              { id: "verified", label: "Verified" },
              { id: "unconfirmed", label: "Unconfirmed" },
              { id: "never_signed_in", label: "Never Signed In" },
              { id: "suspended", label: "Suspended" },
              { id: "no_company", label: "No Company" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              className={`stc-adm-seg-btn ${filter === f.id ? "active" : ""}`}
              onClick={() => {
                setFilter(f.id);
                setSelectedIds([]);
                setPage(1);
              }}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Floating Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="stc-adm-bulk-bar">
          <span className="stc-adm-bulk-count">
            {selectedIds.length} user{selectedIds.length === 1 ? "" : "s"} selected
          </span>
          <div className="stc-adm-bulk-actions">
            <button
              type="button"
              disabled={busyAction}
              className="stc-adm-bulk-btn"
              onClick={async () => {
                const ok = await onRunAction(
                  { action: "bulk_confirm_user_emails", userIds: selectedIds },
                  `Confirmed email for ${selectedIds.length} selected user(s).`
                );
                if (ok) setSelectedIds([]);
              }}
            >
              <CheckCircle2 size={12} /> Confirm Email
            </button>
            <button
              type="button"
              disabled={busyAction}
              className="stc-adm-bulk-btn"
              onClick={async () => {
                const emails = authUsers
                  .filter((u) => selectedIds.includes(u.id))
                  .map((u) => u.email);
                setPendingConfirm({
                  tone: "primary",
                  title: "Send password reset emails",
                  description: `Send password reset emails to ${emails.length} selected user${emails.length === 1 ? "" : "s"}?`,
                  confirmButtonLabel: "Send Reset Emails",
                  onConfirm: async () => {
                    const ok = await onRunAction(
                      { action: "bulk_send_password_reset", emails },
                      `Sent password reset links to ${emails.length} user(s).`
                    );
                    setPendingConfirm(null);
                    if (ok) setSelectedIds([]);
                  },
                });
              }}
            >
              <KeyRound size={12} /> Reset Password
            </button>
            <button
              type="button"
              className="stc-adm-bulk-btn accent"
              onClick={() => {
                const picked = authUsers.filter((u) => selectedIds.includes(u.id));
                onOpenEmailModal(
                  picked.map((u) => ({ email: u.email, name: u.companyName || undefined }))
                );
              }}
            >
              <Mail size={12} /> Email Selected
            </button>
            <button
              type="button"
              className="stc-adm-bulk-btn"
              onClick={() => setSelectedIds([])}
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Users Table */}
      <div className="stc-adm-card">
        <div className="stc-adm-table-wrap">
          <table className="stc-adm-table">
            <thead>
              <tr>
                <th style={{ width: 32 }}>
                  <input
                    type="checkbox"
                    className="stc-adm-check"
                    aria-label="Select all visible users"
                    checked={
                      filteredUsers.length > 0 &&
                      filteredUsers.every((u) => selectedIds.includes(u.id))
                    }
                    onChange={(e) => {
                      if (e.target.checked) setSelectedIds(filteredUsers.map((u) => u.id));
                      else setSelectedIds([]);
                    }}
                  />
                </th>
                <th>User Email</th>
                <th>Company &amp; Role</th>
                <th>Login Status</th>
                <th>Last Sign-In</th>
                <th>Joined</th>
                <th style={{ textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {pagedUsers.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: "center", padding: 24, color: "#5b685c" }}>
                    No users match this filter.
                  </td>
                </tr>
              ) : (
                pagedUsers.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <input
                        type="checkbox"
                        className="stc-adm-check"
                        aria-label={`Select ${u.email}`}
                        checked={selectedIds.includes(u.id)}
                        onChange={() => toggleId(u.id)}
                      />
                    </td>
                    <td>
                      <div style={{ fontWeight: 700, color: "#111a16" }}>{u.email}</div>
                      <div style={{ fontSize: 11, color: "#5b685c" }}>
                        Sign-in: {u.providers.join(", ")}
                      </div>
                    </td>
                    <td>
                      {u.orgId && u.companyName ? (
                        <div>
                          <button
                            type="button"
                            onClick={() => onOpenOrg(u.orgId!)}
                            style={{
                              background: "none",
                              border: "none",
                              padding: 0,
                              fontWeight: 700,
                              color: "#17231d",
                              textDecoration: "underline",
                              cursor: "pointer",
                              fontFamily: "inherit",
                            }}
                          >
                            {u.companyName}
                          </button>
                          <div style={{ fontSize: 11, color: "#5b685c" }}>
                            {u.role} · {u.planLabel}
                          </div>
                        </div>
                      ) : (
                        <span className="stc-adm-pill tone-neutral">No company yet</span>
                      )}
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                        {u.isBanned ? (
                          <span className="stc-adm-pill tone-red">Suspended</span>
                        ) : u.emailConfirmedAt ? (
                          <span className="stc-adm-pill tone-green">Verified</span>
                        ) : (
                          <span className="stc-adm-pill tone-amber">Unconfirmed</span>
                        )}
                      </div>
                    </td>
                    <td className="stc-adm-num" style={{ color: "#2b3a30" }}>
                      {u.lastSignInAt ? fmtDate(u.lastSignInAt) : "Never"}
                    </td>
                    <td className="stc-adm-num" style={{ color: "#5b685c" }}>
                      {fmtDate(u.createdAt)}
                    </td>
                    <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      <div style={{ display: "inline-flex", gap: 5 }}>
                        {!u.emailConfirmedAt && (
                          <button
                            type="button"
                            disabled={busyAction}
                            className="stc-adm-btn-approve"
                            onClick={() =>
                              void onRunAction(
                                { action: "confirm_user_email", userId: u.id, orgId: u.orgId || "" },
                                `Confirmed email for ${u.email}.`
                              )
                            }
                          >
                            Confirm
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyAction}
                          className="stc-adm-btn-secondary stc-adm-btn-sm"
                          title="Send password reset email"
                          onClick={() => {
                            setPendingConfirm({
                              tone: "primary",
                              title: "Send password reset",
                              description: `Send a password reset code and link to ${u.email}?`,
                              confirmButtonLabel: "Send Reset Email",
                              onConfirm: async () => {
                                await onRunAction(
                                  { action: "send_password_reset", email: u.email, orgId: u.orgId || "" },
                                  `Sent password reset email to ${u.email}.`
                                );
                                setPendingConfirm(null);
                              },
                            });
                          }}
                        >
                          <KeyRound size={11} /> Reset
                        </button>
                        <button
                          type="button"
                          disabled={busyAction}
                          className={u.isBanned ? "stc-adm-btn-approve" : "stc-adm-btn-danger-soft"}
                          onClick={() => {
                            setPendingConfirm({
                              tone: u.isBanned ? "primary" : "danger",
                              title: u.isBanned ? "Restore login access" : "Suspend login access",
                              description: u.isBanned
                                ? `Restore login access for ${u.email}? They will be able to sign in again right away.`
                                : `Suspend login access for ${u.email}? They will be blocked from signing in until you restore access.`,
                              confirmButtonLabel: u.isBanned ? "Restore Access" : "Suspend Login",
                              onConfirm: async () => {
                                await onRunAction(
                                  {
                                    action: "toggle_user_ban",
                                    userId: u.id,
                                    orgId: u.orgId || "",
                                    email: u.email,
                                    ban: !u.isBanned,
                                  },
                                  u.isBanned ? `Restored login for ${u.email}.` : `Suspended login for ${u.email}.`
                                );
                                setPendingConfirm(null);
                              },
                            });
                          }}
                        >
                          {u.isBanned ? (
                            <>
                              <Unlock size={11} /> Unlock
                            </>
                          ) : (
                            <>
                              <Lock size={11} /> Lock
                            </>
                          )}
                        </button>
                        {!u.orgId && (
                          <button
                            type="button"
                            disabled={busyAction}
                            className="stc-adm-btn-ghost stc-adm-btn-sm"
                            style={{ color: "#9e2f1e" }}
                            title="Delete orphaned signup"
                            onClick={() => setPendingDeleteUser(u)}
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <FounderPaginationBar
          page={safePage}
          pageSize={USERS_PAGE_SIZE}
          totalFiltered={filteredUsers.length}
          itemLabel="users"
          onPageChange={setPage}
        />
      </div>

      <FounderDangerConfirmModal
        open={Boolean(pendingDeleteUser)}
        tone="danger"
        title="Delete unused login permanently?"
        description={
          pendingDeleteUser
            ? `This permanently deletes the sign-in account ${pendingDeleteUser.email}. They will no longer be able to sign in with this email. This cannot be undone.`
            : ""
        }
        targetLabel="Type the login email to unlock"
        expectedText={pendingDeleteUser?.email || ""}
        confirmButtonLabel="Delete unused login"
        busy={busyAction}
        onCancel={() => setPendingDeleteUser(null)}
        onConfirm={async (typedText) => {
          if (!pendingDeleteUser) return;
          const target = pendingDeleteUser;
          const ok = await onRunAction(
            {
              action: "delete_auth_user",
              userId: target.id,
              email: target.email,
              confirmText: typedText,
            },
            `Deleted unused login ${target.email}.`
          );
          if (ok) setPendingDeleteUser(null);
        }}
      />

      <FounderConfirmModal
        open={Boolean(pendingConfirm)}
        tone={pendingConfirm?.tone}
        title={pendingConfirm?.title || ""}
        description={pendingConfirm?.description || ""}
        confirmButtonLabel={pendingConfirm?.confirmButtonLabel || "Confirm"}
        busy={busyAction}
        onCancel={() => setPendingConfirm(null)}
        onConfirm={async () => {
          if (!pendingConfirm) return;
          await pendingConfirm.onConfirm();
        }}
      />
    </div>
  );
}
