import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  addChangeRequest,
  addFreelancerQuestion,
  authenticateUser,
  createUser,
  deleteBriefAsOwner,
  findUserById,
  getOrCreateDemoUser,
  joinBriefByShareCode,
  listBriefsForUser,
  listRegisteredFreelancers,
  matchFreelancerToBrief,
  respondToChangeRequest,
  saveNewBrief,
  signSessionToken,
  submitClientUpdate,
  transitionBriefStage,
  updateBriefAsOwner,
  updateFreelancerProfile,
  verifySessionToken,
  type PublicUser,
  type UserRole,
} from "./serverStore.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MAX_INPUT_CHARS = 5_000;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function extractBearerToken(req: express.Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || typeof authHeader !== "string") return null;
  if (!authHeader.startsWith("Bearer ")) return null;
  return authHeader.slice(7).trim() || null;
}

function requireAuth(
  req: express.Request,
  res: express.Response
): PublicUser | null {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: "Authentication required." });
    return null;
  }
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: "Session expired or invalid. Please sign in again." });
    return null;
  }
  const user = findUserById(payload.uid);
  if (!user) {
    res.status(401).json({ error: "Account not found. Please sign in again." });
    return null;
  }
  return user;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "128kb" }));

  // --- AUTH ENDPOINTS ---
  app.post("/api/auth/register", async (req, res) => {
    try {
      const body = req.body as {
        name?: unknown;
        email?: unknown;
        password?: unknown;
        role?: unknown;
      };
      const name = typeof body?.name === "string" ? body.name.trim() : "";
      const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
      const password = typeof body?.password === "string" ? body.password : "";
      const role: UserRole | null =
        body?.role === "freelancer" || body?.role === "client" ? body.role : null;

      if (!name || name.length > 80) {
        res.status(400).json({ error: "Please enter a valid name (1–80 characters)." });
        return;
      }
      if (!email || email.length > 160 || !EMAIL_REGEX.test(email)) {
        res.status(400).json({ error: "Please enter a valid email address." });
        return;
      }
      if (password.length < 6 || password.length > 128) {
        res.status(400).json({ error: "Password must be between 6 and 128 characters." });
        return;
      }
      if (!role) {
        res.status(400).json({ error: "Please select either Freelancer or Client role." });
        return;
      }

      const result = await createUser({ name, email, password, role });
      if ("error" in result) {
        res.status(result.status).json({ error: result.error });
        return;
      }

      const token = signSessionToken(result.user);
      res.status(201).json({ token, user: result.user });
    } catch {
      res.status(500).json({ error: "Unable to create account right now." });
    }
  });

  app.post("/api/auth/login", (req, res) => {
    try {
      const body = req.body as {
        email?: unknown;
        password?: unknown;
        role?: unknown;
      };
      const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
      const password = typeof body?.password === "string" ? body.password : "";
      const expectedRole: UserRole | undefined =
        body?.role === "freelancer" || body?.role === "client" ? body.role : undefined;

      if (!email || !password) {
        res.status(400).json({ error: "Email and password are required." });
        return;
      }

      const result = authenticateUser({ email, password, expectedRole });
      if ("error" in result) {
        res.status(result.status).json({ error: result.error });
        return;
      }

      const token = signSessionToken(result.user);
      res.status(200).json({ token, user: result.user });
    } catch {
      res.status(500).json({ error: "Unable to sign in right now." });
    }
  });

  app.post("/api/auth/demo", async (req, res) => {
    try {
      const body = req.body as { role?: unknown };
      const role: UserRole | null =
        body?.role === "client" || body?.role === "freelancer" ? body.role : null;
      if (!role) {
        res.status(400).json({ error: "Please select either client or freelancer demo role." });
        return;
      }
      const user = await getOrCreateDemoUser(role);
      const token = signSessionToken(user);
      res.status(200).json({ token, user });
    } catch {
      res.status(500).json({ error: "Unable to start demo session right now." });
    }
  });

  app.get("/api/auth/me", (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    res.status(200).json({ user });
  });

  app.patch("/api/auth/profile", async (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const body = req.body as {
      skills?: unknown;
      platforms?: unknown;
      budgetTier?: unknown;
    };
    const skills = Array.isArray(body?.skills)
      ? body.skills.filter((s): s is string => typeof s === "string" && s.trim().length > 0).map((s) => s.trim().slice(0, 40)).slice(0, 10)
      : ["Web App", "Full-Stack"];
    const platforms = Array.isArray(body?.platforms)
      ? body.platforms.filter((p): p is string => typeof p === "string" && p.trim().length > 0).map((p) => p.trim().slice(0, 40)).slice(0, 5)
      : ["Responsive Web"];
    const budgetTier =
      typeof body?.budgetTier === "string" && body.budgetTier.trim()
        ? body.budgetTier.trim().slice(0, 40)
        : "$500 – $3,000";

    const result = await updateFreelancerProfile(user.id, { skills, platforms, budgetTier });
    if ("error" in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(200).json({ user: result.user });
  });

  app.get("/api/freelancers", (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    res.status(200).json({ freelancers: listRegisteredFreelancers() });
  });

  // --- SHARED BRIEF PERSISTENCE & WORKFLOW LIFECYCLE ENDPOINTS ---
  app.get("/api/briefs", (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const briefs = listBriefsForUser(user);
    res.status(200).json({ briefs });
  });

  app.post("/api/briefs", async (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;

    try {
      const body = req.body as Record<string, unknown>;
      const title =
        typeof body.title === "string" && body.title.trim()
          ? body.title.trim().slice(0, 120)
          : "Untitled Project Brief";
      const original = typeof body.original === "string" ? body.original : "";
      if (!original.trim() || original.length > MAX_INPUT_CHARS) {
        res.status(400).json({ error: "Valid original client message is required." });
        return;
      }

      const invitedEmails = Array.isArray(body.invitedClientEmails)
        ? body.invitedClientEmails
            .filter((e): e is string => typeof e === "string" && EMAIL_REGEX.test(e.trim()))
            .map((e) => e.trim().toLowerCase())
            .slice(0, 10)
        : [];

      const created = await saveNewBrief(user, {
        title,
        invitedClientEmails: invitedEmails,
        original,
        replies: Array.isArray(body.replies)
          ? body.replies.filter((r): r is string => typeof r === "string").slice(0, 20)
          : [],
        confirmed: Array.isArray(body.confirmed) ? body.confirmed.slice(0, 50) : [],
        unclear: Array.isArray(body.unclear) ? body.unclear.slice(0, 50) : [],
        missing: Array.isArray(body.missing) ? body.missing.slice(0, 20) : [],
        deliverables: Array.isArray(body.deliverables) ? body.deliverables.slice(0, 60) : [],
        questions: Array.isArray(body.questions) ? body.questions.slice(0, 30) : [],
        mode: body.mode === "manual" ? "manual" : "rules",
        piiMaskedCount: typeof body.piiMaskedCount === "number" ? body.piiMaskedCount : 0,
      });

      res.status(201).json({ brief: created });
    } catch {
      res.status(500).json({ error: "Failed to save brief." });
    }
  });

  app.patch("/api/briefs/:id", async (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;

    try {
      const body = req.body as Record<string, unknown>;
      const invitedEmails = Array.isArray(body.invitedClientEmails)
        ? body.invitedClientEmails
            .filter((e): e is string => typeof e === "string" && EMAIL_REGEX.test(e.trim()))
            .map((e) => e.trim().toLowerCase())
            .slice(0, 10)
        : undefined;

      const result = await updateBriefAsOwner(user, req.params.id, {
        title: typeof body.title === "string" ? body.title.trim().slice(0, 120) : undefined,
        invitedClientEmails: invitedEmails,
        replies: Array.isArray(body.replies)
          ? body.replies.filter((r): r is string => typeof r === "string").slice(0, 20)
          : undefined,
        confirmed: Array.isArray(body.confirmed) ? body.confirmed.slice(0, 50) : undefined,
        unclear: Array.isArray(body.unclear) ? body.unclear.slice(0, 50) : undefined,
        missing: Array.isArray(body.missing) ? body.missing.slice(0, 20) : undefined,
        deliverables: Array.isArray(body.deliverables) ? body.deliverables.slice(0, 60) : undefined,
        questions: Array.isArray(body.questions) ? body.questions.slice(0, 30) : undefined,
        mode:
          body.mode === "manual"
            ? "manual"
            : body.mode === "rules"
            ? "rules"
            : undefined,
      });

      if ("error" in result) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(200).json({ brief: result.brief });
    } catch {
      res.status(500).json({ error: "Failed to update brief." });
    }
  });

  app.delete("/api/briefs/:id", async (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const result = await deleteBriefAsOwner(user, req.params.id);
    if ("error" in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(200).json({ ok: true });
  });

  app.post("/api/briefs/:id/match", async (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const body = req.body as {
      skills?: unknown;
      platform?: unknown;
      budgetTier?: unknown;
    };
    const skills = Array.isArray(body?.skills)
      ? body.skills.filter((s): s is string => typeof s === "string" && s.trim().length > 0).map((s) => s.trim().slice(0, 40)).slice(0, 8)
      : ["Web App"];
    const platform =
      typeof body?.platform === "string" && body.platform.trim()
        ? body.platform.trim().slice(0, 50)
        : "Responsive Web";
    const budgetTier =
      typeof body?.budgetTier === "string" && body.budgetTier.trim()
        ? body.budgetTier.trim().slice(0, 40)
        : "$500 – $3,000";

    const result = await matchFreelancerToBrief(user, req.params.id, {
      skills,
      platform,
      budgetTier,
    });
    if ("error" in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(200).json({ brief: result.brief, matchNote: result.matchNote });
  });

  app.post("/api/briefs/:id/stage", async (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const body = req.body as { stage?: unknown };
    const stage = body?.stage;
    if (stage !== "IN_PROGRESS" && stage !== "DELIVERED" && stage !== "PROJECT_CLOSED") {
      res.status(400).json({ error: "Invalid target workflow stage." });
      return;
    }
    const result = await transitionBriefStage(user, req.params.id, stage);
    if ("error" in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(200).json({ brief: result.brief });
  });

  app.post("/api/briefs/:id/questions", async (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const body = req.body as { text?: unknown };
    const text = typeof body?.text === "string" ? body.text : "";
    const result = await addFreelancerQuestion(user, req.params.id, text);
    if ("error" in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(200).json({ brief: result.brief });
  });

  app.post("/api/briefs/:id/change-request", async (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const body = req.body as { summary?: unknown };
    const summary = typeof body?.summary === "string" ? body.summary : "";
    const result = await addChangeRequest(user, req.params.id, summary);
    if ("error" in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(200).json({ brief: result.brief });
  });

  app.post("/api/briefs/:id/change-request/:crId/respond", async (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const body = req.body as { decision?: unknown; note?: unknown };
    const decision = body?.decision;
    if (decision !== "ACCEPTED" && decision !== "DISCUSS") {
      res.status(400).json({ error: "Decision must be ACCEPTED or DISCUSS." });
      return;
    }
    const note = typeof body?.note === "string" ? body.note : undefined;
    const result = await respondToChangeRequest(
      user,
      req.params.id,
      req.params.crId,
      decision,
      note
    );
    if ("error" in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(200).json({ brief: result.brief });
  });

  app.post("/api/briefs/join", async (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const body = req.body as { code?: unknown };
    const code = typeof body?.code === "string" ? body.code.trim() : "";
    if (!code || code.length > 24) {
      res.status(400).json({ error: "Please enter a valid Brief Access Code." });
      return;
    }
    const result = await joinBriefByShareCode(user, code);
    if ("error" in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(200).json({ brief: result.brief });
  });

  app.patch("/api/briefs/:id/client-response", async (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const body = req.body as {
      missingAnswers?: unknown;
      unclearClarifications?: unknown;
      appendReply?: unknown;
      signOff?: unknown;
    };

    const result = await submitClientUpdate(user, req.params.id, {
      missingAnswers:
        body?.missingAnswers && typeof body.missingAnswers === "object"
          ? (body.missingAnswers as Record<string, string>)
          : undefined,
      unclearClarifications:
        body?.unclearClarifications && typeof body.unclearClarifications === "object"
          ? (body.unclearClarifications as Record<string, string>)
          : undefined,
      appendReply: typeof body?.appendReply === "string" ? body.appendReply : undefined,
      signOff: typeof body?.signOff === "boolean" ? body.signOff : undefined,
    });

    if ("error" in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(200).json({ brief: result.brief });
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`BriefReady server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
