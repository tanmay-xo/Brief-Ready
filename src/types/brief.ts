export type Verified = { verified: boolean };

export type TextSpan = {
  start: number;
  end: number;
};

export type Confirmed = {
  id: string;
  requirement: string;
  quote: string;
  category?: "platform" | "budget" | "deadline" | "count" | "feature";
  start?: number;
  end?: number;
  occurrences?: TextSpan[];
} & Verified;

export type Unclear = {
  id: string;
  quote: string;
  reason: string;
  risk: string;
  question?: string;
  clarification: string;
  optionChips?: string[];
  start?: number;
  end?: number;
  occurrences?: TextSpan[];
  importance?: number;
} & Verified;

export type Missing = {
  id: string;
  category: string;
  prompt: string;
  answer: string;
  resolved: boolean;
  optionChips?: string[];
  importance?: number;
};

export type Deliverable = {
  id: string;
  label: string;
  status: "CONFIRMED" | "TBC_CHECKPOINT";
  done: boolean;
};

export type Question = {
  id: string;
  text: string;
};

export type Brief = {
  original: string;
  confirmed: Confirmed[];
  unclear: Unclear[];
  missing: Missing[];
  deliverables: Deliverable[];
  questions: Question[];
  mode: "rules" | "manual" | "ai";
};

export interface RawConfirmed {
  id?: string;
  requirement: string;
  quote: string;
}

export interface RawUnclear {
  id?: string;
  quote: string;
  reason: string;
  risk: string;
  optionChips?: string[];
}

export interface RawMissing {
  id?: string;
  category: string;
  prompt: string;
  optionChips?: string[];
}

export interface RawDeliverable {
  id?: string;
  label: string;
  status: "CONFIRMED" | "TBC_CHECKPOINT";
}

export interface RawQuestion {
  id?: string;
  text: string;
}

export interface RawAnalysisResponse {
  confirmed: RawConfirmed[];
  unclear: RawUnclear[];
  missing: RawMissing[];
  deliverables: RawDeliverable[];
  questions: RawQuestion[];
}

export interface ActiveHighlight {
  quote: string;
  kind: "confirmed" | "unclear";
  pinned: boolean;
  sourceId: string;
}

export interface PersistedWorkspaceState {
  version: 1;
  draftInput: string;
  replies: string[];
  brief: Brief | null;
  lastErrorBanner: string | null;
  sentBriefLocalId?: string | null;
}

export type UserRole = "freelancer" | "client";

export interface FreelancerProfile {
  skills: string[];
  platforms: string[];
  budgetTier: string;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
  isDemo?: boolean;
  profile?: FreelancerProfile;
}

export interface ClientSignOff {
  signedBy: string;
  signedById: string;
  signedAt: string;
}

export interface ContradictionWarning {
  id: string;
  title: string;
  detail: string;
  severity: "high" | "medium";
}

export type ProjectStage =
  | "DRAFT"
  | "MATCHED"
  | "IN_PROGRESS"
  | "DELIVERED"
  | "CHANGE_REQUESTED"
  | "PROJECT_CLOSED";

export interface MatchCriteria {
  skills: string[];
  platform: string;
  budgetTier: string;
}

export interface ChangeRequest {
  id: string;
  summary: string;
  diffVsOriginal: string[];
  status: "PENDING" | "ACCEPTED" | "DISCUSS";
  freelancerNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SharedBriefRecord extends Brief {
  id: string;
  shareCode: string;
  title: string;
  freelancerId: string;
  freelancerName: string;
  clientIds: string[];
  invitedClientEmails: string[];
  replies: string[];
  piiMaskedCount: number;
  stage: ProjectStage;
  matchCriteria?: MatchCriteria | null;
  changeRequests: ChangeRequest[];
  clientSignOff: ClientSignOff | null;
  createdAt: string;
  updatedAt: string;
}
