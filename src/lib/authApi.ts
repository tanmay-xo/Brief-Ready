import type { AuthUser, Brief, SharedBriefRecord, UserRole } from "../types/brief";

export interface AuthSessionResponse {
  token: string;
  user: AuthUser;
}

async function parseJsonError(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string };
    return data?.error || fallback;
  } catch {
    return fallback;
  }
}

export async function registerAccount(input: {
  name: string;
  email: string;
  password: string;
  role: UserRole;
}): Promise<AuthSessionResponse> {
  const res = await fetch("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    throw new Error(await parseJsonError(res, "Could not create account."));
  }
  return (await res.json()) as AuthSessionResponse;
}

export async function loginAccount(input: {
  email: string;
  password: string;
  role?: UserRole;
}): Promise<AuthSessionResponse> {
  const res = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    throw new Error(await parseJsonError(res, "Could not sign in."));
  }
  return (await res.json()) as AuthSessionResponse;
}

export async function demoSignIn(role: UserRole): Promise<AuthSessionResponse> {
  const res = await fetch("/api/auth/demo", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role }),
  });
  if (!res.ok) {
    throw new Error(await parseJsonError(res, "Could not start demo session."));
  }
  return (await res.json()) as AuthSessionResponse;
}

export async function fetchUserBriefs(token: string): Promise<SharedBriefRecord[]> {
  const res = await fetch("/api/briefs", {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error(await parseJsonError(res, "Could not load saved briefs."));
  }
  const data = (await res.json()) as { briefs: SharedBriefRecord[] };
  return data.briefs ?? [];
}

export async function createSharedBrief(
  token: string,
  payload: {
    title: string;
    invitedClientEmails: string[];
    replies: string[];
    brief: Brief;
    piiMaskedCount?: number;
  }
): Promise<SharedBriefRecord> {
  const res = await fetch("/api/briefs", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      title: payload.title,
      invitedClientEmails: payload.invitedClientEmails,
      original: payload.brief.original,
      replies: payload.replies,
      confirmed: payload.brief.confirmed,
      unclear: payload.brief.unclear,
      missing: payload.brief.missing,
      deliverables: payload.brief.deliverables,
      questions: payload.brief.questions,
      mode: payload.brief.mode,
      piiMaskedCount: payload.piiMaskedCount ?? 0,
    }),
  });
  if (!res.ok) {
    throw new Error(await parseJsonError(res, "Could not save brief."));
  }
  const data = (await res.json()) as { brief: SharedBriefRecord };
  return data.brief;
}

export async function updateSharedBrief(
  token: string,
  briefId: string,
  payload: {
    title?: string;
    invitedClientEmails?: string[];
    replies?: string[];
    brief?: Brief;
  }
): Promise<SharedBriefRecord> {
  const res = await fetch(`/api/briefs/${encodeURIComponent(briefId)}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      title: payload.title,
      invitedClientEmails: payload.invitedClientEmails,
      replies: payload.replies,
      ...(payload.brief
        ? {
            confirmed: payload.brief.confirmed,
            unclear: payload.brief.unclear,
            missing: payload.brief.missing,
            deliverables: payload.brief.deliverables,
            questions: payload.brief.questions,
            mode: payload.brief.mode,
          }
        : {}),
    }),
  });
  if (!res.ok) {
    throw new Error(await parseJsonError(res, "Could not sync brief changes."));
  }
  const data = (await res.json()) as { brief: SharedBriefRecord };
  return data.brief;
}

export async function deleteSharedBrief(token: string, briefId: string): Promise<void> {
  const res = await fetch(`/api/briefs/${encodeURIComponent(briefId)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error(await parseJsonError(res, "Could not delete brief."));
  }
}

export async function joinBriefWithCode(
  token: string,
  code: string
): Promise<SharedBriefRecord> {
  const res = await fetch("/api/briefs/join", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ code }),
  });
  if (!res.ok) {
    throw new Error(await parseJsonError(res, "Invalid access code."));
  }
  const data = (await res.json()) as { brief: SharedBriefRecord };
  return data.brief;
}

export async function submitClientPortalUpdate(
  token: string,
  briefId: string,
  payload: {
    missingAnswers?: Record<string, string>;
    unclearClarifications?: Record<string, string>;
    appendReply?: string;
    signOff?: boolean;
  }
): Promise<SharedBriefRecord> {
  const res = await fetch(`/api/briefs/${encodeURIComponent(briefId)}/client-response`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await parseJsonError(res, "Could not submit your response."));
  }
  const data = (await res.json()) as { brief: SharedBriefRecord };
  return data.brief;
}

export async function updateFreelancerProfile(
  token: string,
  profile: { skills: string[]; platforms: string[]; budgetTier: string }
): Promise<AuthUser> {
  const res = await fetch("/api/auth/profile", {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(profile),
  });
  if (!res.ok) {
    throw new Error(await parseJsonError(res, "Could not update profile."));
  }
  const data = (await res.json()) as { user: AuthUser };
  return data.user;
}

export async function matchFreelancer(
  token: string,
  briefId: string,
  criteria: { skills: string[]; platform: string; budgetTier: string }
): Promise<{ brief: SharedBriefRecord; matchNote: string }> {
  const res = await fetch(`/api/briefs/${encodeURIComponent(briefId)}/match`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(criteria),
  });
  if (!res.ok) {
    throw new Error(await parseJsonError(res, "Could not match freelancer."));
  }
  return (await res.json()) as { brief: SharedBriefRecord; matchNote: string };
}

export async function transitionBriefStage(
  token: string,
  briefId: string,
  stage: "IN_PROGRESS" | "DELIVERED" | "PROJECT_CLOSED"
): Promise<SharedBriefRecord> {
  const res = await fetch(`/api/briefs/${encodeURIComponent(briefId)}/stage`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ stage }),
  });
  if (!res.ok) {
    throw new Error(await parseJsonError(res, "Could not update project stage."));
  }
  const data = (await res.json()) as { brief: SharedBriefRecord };
  return data.brief;
}

export async function submitChangeRequest(
  token: string,
  briefId: string,
  summary: string
): Promise<SharedBriefRecord> {
  const res = await fetch(`/api/briefs/${encodeURIComponent(briefId)}/change-request`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ summary }),
  });
  if (!res.ok) {
    throw new Error(await parseJsonError(res, "Could not submit change request."));
  }
  const data = (await res.json()) as { brief: SharedBriefRecord };
  return data.brief;
}

export async function respondToChangeRequest(
  token: string,
  briefId: string,
  crId: string,
  decision: "ACCEPTED" | "DISCUSS",
  note?: string
): Promise<SharedBriefRecord> {
  const res = await fetch(
    `/api/briefs/${encodeURIComponent(briefId)}/change-request/${encodeURIComponent(crId)}/respond`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ decision, note }),
    }
  );
  if (!res.ok) {
    throw new Error(await parseJsonError(res, "Could not respond to change request."));
  }
  const data = (await res.json()) as { brief: SharedBriefRecord };
  return data.brief;
}

export async function askClientQuestion(
  token: string,
  briefId: string,
  text: string
): Promise<SharedBriefRecord> {
  const res = await fetch(`/api/briefs/${encodeURIComponent(briefId)}/questions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ text }),
  });
  if (!res.ok) {
    throw new Error(await parseJsonError(res, "Could not send question to client."));
  }
  const data = (await res.json()) as { brief: SharedBriefRecord };
  return data.brief;
}
