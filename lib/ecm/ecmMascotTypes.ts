// Workspace actions and structured types for the AI Mascot Guide.
// Shared between EcmMascotGuide, /api/ecm/mascot-chat, and the ECM dashboard.

export type MascotAgentAction =
  | {
      type: "navigate_view";
      view:
        | "dashboard"
        | "customers"
        | "certificates"
        | "forms"
        | "compliance"
        | "reports"
        | "alerts"
        | "audit"
        | "settings";
      settingsTab?: "overview" | "general" | "branding" | "billing" | "team" | "contact";
      label?: string;
    }
  | {
      type: "add_customer";
      companyName: string;
      contactEmail: string;
      stateCode: string;
      exemptionType?: "resale" | "nonprofit" | "government" | "manufacturing" | "rd_software" | "agricultural" | "direct_pay";
      contactName?: string;
      sendEmailNow?: boolean;
    }
  | {
      type: "edit_customer";
      customerId?: string;
      customerName: string;
      newCompanyName?: string;
      newEmail?: string;
      newStateCode?: string;
      newExemptionType?: "resale" | "nonprofit" | "government" | "manufacturing" | "rd_software" | "agricultural" | "direct_pay";
      addCcEmail?: string;
      addLabel?: string;
      internalNotes?: string;
    }
  | {
      type: "delete_customer";
      customerId?: string;
      customerName: string;
      label?: string;
    }
  | {
      type: "copy_portal_link";
      customerId?: string;
      customerName: string;
    }
  | {
      type: "approve_certificate";
      customerId?: string;
      customerName: string;
      notes?: string;
      label?: string;
    }
  | {
      type: "request_certificate_fix";
      customerId?: string;
      customerName: string;
      reason: string;
      label?: string;
    }
  | {
      type: "run_auto_check";
    }
  | {
      type: "send_reminders";
      stateCode?: string;
      customerName?: string;
      scheduledAtIso?: string;
      scheduledLabel?: string;
      label?: string;
    }
  | {
      type: "toggle_auto_reminders";
      enabled: boolean;
      hour?: string;
      minute?: string;
      meridiem?: "AM" | "PM";
      timeZone?: string;
    }
  | {
      type: "update_nexus_states";
      states: string[];
      mode: "add" | "remove" | "set";
    }
  | {
      type: "filter_customers";
      status?: "ALL" | "valid" | "missing" | "pending_review" | "expiring_soon" | "expired" | "needs_fix";
      stateCode?: string;
      search?: string;
    }
  | {
      type: "open_modal";
      modal: "add_customer" | "csv_import" | "remind_campaign" | "auto_reminders" | "nexus_states";
    }
  | {
      type: "open_review";
      customerName?: string;
    }
  | {
      type: "export_audit_zip";
      stateCode?: string;
    }
  | {
      type: "export_customers_csv";
    }
  | {
      type: "export_audit_csv";
    }
  | {
      type: "open_forms_filter";
      mode?: "ALL" | "NEXUS" | "UPLOAD_ONLY" | "SST" | "NO_TAX";
      search?: string;
    }
  | {
      type: "update_org_profile";
      companyName?: string;
      replyToEmail?: string;
    }
  | {
      type: "update_branding";
      accentColor?: string;
      portalHeadline?: string;
      portalNote?: string;
      emailFooterSignature?: string;
    }
  | {
      type: "invite_team_member";
      name: string;
      email: string;
      role: "owner" | "reviewer" | "operator" | "viewer";
    }
  | {
      type: "remove_team_member";
      memberId?: string;
      name: string;
      email?: string;
      label?: string;
    }
  | {
      type: "manage_entity";
      mode: "create" | "switch";
      companyName: string;
    };

export interface MascotChatActionChip {
  label: string;
  action: MascotAgentAction;
  requiresConfirmation?: boolean;
  confirmMessage?: string;
  variant?: "primary" | "secondary" | "danger";
}

export interface MascotChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  actions?: MascotChatActionChip[];
  attachmentName?: string;
  isError?: boolean;
  retryText?: string;
  createdAt?: string;
}

export interface MascotWorkspaceSummary {
  orgId?: string;
  companyName?: string;
  planTier?: string;
  isDemo?: boolean;
  role?: "owner" | "reviewer" | "operator" | "viewer";
  totalCustomers: number;
  validCount: number;
  pendingReviewCount: number;
  expiringSoonCount: number;
  expiredCount: number;
  missingCount: number;
  needsFixCount: number;
  nexusStates: string[];
  pendingReviewCustomers?: Array<{ companyName: string; stateCode: string }>;
  attentionCustomers?: Array<{ companyName: string; stateCode: string; status: string }>;
}
