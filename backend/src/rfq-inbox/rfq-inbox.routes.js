import { Router } from "express";
import { companyAnalysis, convertDetected, generateAiReplyDraft, getDetected, getThread, ignoreDetected, linkExistingLead, listAttachments, listSentReplies, scanInbox, sendThreadReply, streamAttachment, summariseThread, zohoConnectUrl, zohoOauthCallback, zohoStatus } from "./rfq-inbox.controller.js";

const rfqInboxRouter = Router();

rfqInboxRouter.get("/scan", scanInbox);
rfqInboxRouter.get("/detected", getDetected);
rfqInboxRouter.get("/company-analysis", companyAnalysis);
rfqInboxRouter.get("/sent", listSentReplies);
rfqInboxRouter.get("/:detectedId/thread", getThread);
rfqInboxRouter.post("/:detectedId/thread-summary", summariseThread);
rfqInboxRouter.post("/:detectedId/ai-reply-draft", generateAiReplyDraft);
rfqInboxRouter.post("/:detectedId/send-reply", sendThreadReply);
rfqInboxRouter.get("/:detectedId/attachments", listAttachments);
rfqInboxRouter.get("/:detectedId/attachments/:attachmentId/content", streamAttachment);
rfqInboxRouter.post("/:detectedId/convert", convertDetected);
rfqInboxRouter.post("/:detectedId/ignore", ignoreDetected);
rfqInboxRouter.post("/:detectedId/link-existing-lead", linkExistingLead);
rfqInboxRouter.get("/zoho/status", zohoStatus);
rfqInboxRouter.get("/zoho/connect-url", zohoConnectUrl);
rfqInboxRouter.post("/zoho/callback", zohoOauthCallback);

export default rfqInboxRouter;
