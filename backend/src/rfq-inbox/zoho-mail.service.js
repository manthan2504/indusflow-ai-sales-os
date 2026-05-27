import { pool } from "../config/database.js";
import { env } from "../config/env.js";
import { decryptText, encryptText } from "../utils/crypto.js";
import { HttpError } from "../utils/http-error.js";

const ZOHO_MAIL_SCOPE = "ZohoMail.messages.READ,ZohoMail.messages.CREATE,ZohoMail.folders.READ,ZohoMail.accounts.READ";
const ZOHO_SHEET_SCOPE = "ZohoSheet.dataAPI.READ";
const ZOHO_SCOPE = `${ZOHO_MAIL_SCOPE},${ZOHO_SHEET_SCOPE}`;

function toQuery(params) {
  return new URLSearchParams(params).toString();
}

function truthyFlag(value) {
  if (typeof value === "boolean") return value;
  const text = String(value ?? "").trim().toLowerCase();
  return ["true", "1", "yes", "y"].includes(text);
}

function numberFrom(...values) {
  for (const value of values) {
    const n = Number(value);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return 0;
}

function extractEmails(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw
      .flatMap((entry) => {
        if (!entry) return [];
        if (typeof entry === "string") return [entry];
        return [entry.email, entry.address, entry.mailAddress, entry.mail_address].filter(Boolean);
      })
      .map((value) => String(value).trim().toLowerCase())
      .filter(Boolean);
  }
  return String(raw)
    .split(/[;,]/)
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
}

async function refreshAccessToken(connection) {
  const refreshToken = decryptText(connection.refresh_token_encrypted);
  const response = await fetch(`${env.zohoAccountsBaseUrl}/oauth/v2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: toQuery({
      refresh_token: refreshToken,
      client_id: env.zohoClientId,
      client_secret: env.zohoClientSecret,
      grant_type: "refresh_token"
    })
  });
  const body = await response.json();
  if (!response.ok || !body?.access_token) {
    throw new HttpError(502, "Unable to refresh Zoho Mail token");
  }
  const nextExpiry = body.expires_in ? new Date(Date.now() + Number(body.expires_in) * 1000) : null;
  await pool.query(
    `UPDATE zoho_mail_connections
     SET access_token_encrypted = $2, token_expires_at = $3, scope = COALESCE($4, scope)
     WHERE user_id = $1`,
    [connection.user_id, encryptText(body.access_token), nextExpiry, body.scope ?? null]
  );
  return body.access_token;
}

export async function getZohoAccessToken(userId) {
  const result = await pool.query("SELECT * FROM zoho_mail_connections WHERE user_id = $1", [userId]);
  const connection = result.rows[0];
  if (!connection) throw new HttpError(400, "Zoho Mail is not connected");
  if (!env.zohoClientId || !env.zohoClientSecret) throw new HttpError(500, "Zoho configuration missing");
  if (!connection.token_expires_at || new Date(connection.token_expires_at).getTime() <= Date.now() + 60000) {
    return refreshAccessToken(connection);
  }
  return decryptText(connection.access_token_encrypted);
}

async function zohoGet(userId, path, searchParams = {}) {
  const token = await getZohoAccessToken(userId);
  const query = toQuery(searchParams);
  const url = `${env.zohoMailApiBaseUrl}${path}${query ? `?${query}` : ""}`;
  const response = await fetch(url, {
    headers: { Authorization: `Zoho-oauthtoken ${token}` }
  });
  if (!response.ok) {
    let details = "";
    try {
      const body = await response.text();
      details = body ? ` - ${body.slice(0, 300)}` : "";
    } catch {}
    throw new HttpError(502, `Zoho Mail read failed (${response.status})${details}`);
  }
  return response.json();
}

async function zohoFetch(userId, path, searchParams = {}, extraHeaders = {}) {
  const token = await getZohoAccessToken(userId);
  const query = toQuery(searchParams);
  const url = `${env.zohoMailApiBaseUrl}${path}${query ? `?${query}` : ""}`;
  const response = await fetch(url, {
    headers: {
      Authorization: `Zoho-oauthtoken ${token}`,
      ...extraHeaders
    }
  });
  if (!response.ok) {
    let details = "";
    try {
      const body = await response.text();
      details = body ? ` - ${body.slice(0, 300)}` : "";
    } catch {}
    throw new HttpError(502, `Zoho Mail read failed (${response.status})${details}`);
  }
  return response;
}

async function zohoPost(userId, path, payload) {
  const token = await getZohoAccessToken(userId);
  const url = `${env.zohoMailApiBaseUrl}${path}`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Zoho-oauthtoken ${token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });
  const text = await response.text();
  let body = {};
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    body = {};
  }
  if (!response.ok) {
    const snippet = text ? ` - ${text.slice(0, 300)}` : "";
    throw new HttpError(502, `Zoho Mail write failed (${response.status})${snippet}`);
  }
  return body;
}

async function zohoUploadMultipart(userId, path, formData, searchParams = {}) {
  const token = await getZohoAccessToken(userId);
  const query = toQuery(searchParams);
  const url = `${env.zohoMailApiBaseUrl}${path}${query ? `?${query}` : ""}`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Zoho-oauthtoken ${token}`
    },
    body: formData
  });
  const text = await response.text();
  let body = {};
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    body = {};
  }
  if (!response.ok) {
    const snippet = text ? ` - ${text.slice(0, 300)}` : "";
    throw new HttpError(502, `Zoho attachment upload failed (${response.status})${snippet}`);
  }
  return body;
}

async function getAccountAndInbox(userId) {
  const data = await zohoGet(userId, "/accounts", {});
  const accountId = data?.data?.[0]?.accountId || data?.data?.[0]?.account_id || data?.accountId;
  if (!accountId) throw new HttpError(502, "Zoho account not found");
  const inbox = await zohoGet(userId, `/accounts/${accountId}/folders`, {});
  const folders = inbox?.data ?? [];
  return { accountId, folders };
}

async function getAttachmentInfo(userId, accountId, folderId, messageId) {
  const response = await zohoGet(
    userId,
    `/accounts/${accountId}/folders/${folderId}/messages/${messageId}/attachmentinfo`,
    { includeInline: "false" }
  );
  const attachments = Array.isArray(response?.data?.attachments) ? response.data.attachments : [];
  return attachments.map((item) => ({
    id: String(item.attachmentId ?? item.attachment_id ?? item.id ?? ""),
    name: String(item.attachmentName ?? item.attachment_name ?? item.fileName ?? item.filename ?? "").trim(),
    size: Number(item.attachmentSize ?? item.attachment_size ?? item.size ?? 0)
  })).filter((item) => item.name || item.id);
}

async function getMessageContent(userId, accountId, folderId, messageId) {
  const response = await zohoGet(
    userId,
    `/accounts/${accountId}/folders/${folderId}/messages/${messageId}/content`,
    { includeBlockContent: "true" }
  );
  return String(response?.data?.content ?? "");
}

export async function fetchMessageContent(userId, folderId, messageId) {
  const { accountId } = await getAccountAndInbox(userId);
  return getMessageContent(userId, accountId, folderId, messageId);
}

export async function listMessageAttachments(userId, folderId, messageId) {
  const { accountId } = await getAccountAndInbox(userId);
  return getAttachmentInfo(userId, accountId, folderId, messageId);
}

export async function fetchAttachmentContent(userId, folderId, messageId, attachmentId) {
  const { accountId } = await getAccountAndInbox(userId);
  const attachments = await getAttachmentInfo(userId, accountId, folderId, messageId);
  const attachment = attachments.find((item) => item.id === attachmentId);
  if (!attachment) throw new HttpError(404, "Attachment not found");
  const response = await zohoFetch(
    userId,
    `/accounts/${accountId}/folders/${folderId}/messages/${messageId}/attachments/${attachmentId}`,
    {},
    { Accept: "application/octet-stream" }
  );
  return {
    response,
    attachment
  };
}

export async function fetchAttachmentBuffer(userId, folderId, messageId, attachmentId) {
  const { response, attachment } = await fetchAttachmentContent(userId, folderId, messageId, attachmentId);
  return {
    attachment,
    buffer: Buffer.from(await response.arrayBuffer())
  };
}

export async function listThreadMessages(userId, folderId, threadId) {
  const { accountId } = await getAccountAndInbox(userId);
  let rows = [];
  try {
    const response = await zohoGet(userId, `/accounts/${accountId}/messages/view`, {
      threadId: String(threadId),
      threadedMails: "true",
      includesent: "true",
      includearchive: "true",
      start: "1",
      limit: "100",
      sortorder: "true"
    });
    rows = Array.isArray(response?.data) ? response.data : [];
  } catch (error) {
    try {
      const folderScoped = await zohoGet(userId, `/accounts/${accountId}/messages/view`, {
        folderId: String(folderId),
        threadId: String(threadId),
        threadedMails: "true",
        start: "1",
        limit: "100",
        sortorder: "true"
      });
      rows = Array.isArray(folderScoped?.data) ? folderScoped.data : [];
    } catch {
      const fallback = await zohoGet(userId, `/accounts/${accountId}/messages/search`, {
        searchKey: `threadId:${threadId}`,
        limit: "100"
      });
      rows = Array.isArray(fallback?.data) ? fallback.data : Array.isArray(fallback?.data?.emails) ? fallback.data.emails : [];
    }
  }
  const messages = [];
  for (const row of rows) {
    const messageId = String(row.messageId ?? row.message_id ?? row.id ?? "");
    const currentFolderId = String(row.folderId ?? row.folder_id ?? folderId);
    if (!messageId) continue;
    let content = "";
    try {
      content = await getMessageContent(userId, accountId, currentFolderId, messageId);
    } catch {
      content = "";
    }
    let attachmentFilenames = [];
    try {
      const attachments = await getAttachmentInfo(userId, accountId, currentFolderId, messageId);
      attachmentFilenames = attachments.map((item) => item.name).filter(Boolean);
    } catch {
      attachmentFilenames = [];
    }
    messages.push({
      provider_message_id: messageId,
      folder_id: currentFolderId,
      thread_id: String(row.threadId ?? row.thread_id ?? threadId),
      sender_name: row.fromAddress?.name ?? row.senderName ?? row.sender ?? "",
      sender_email: row.fromAddress?.email ?? row.fromAddress ?? row.senderAddress ?? "",
      subject: row.subject ?? "",
      received_at: row.receivedTime ? new Date(Number(row.receivedTime)).toISOString() : row.receivedAt ?? null,
      snippet: row.summary ?? row.snippet ?? "",
      content,
      cc_recipients: extractEmails(row.ccAddress ?? row.cc ?? row.ccEmails).join(","),
      bcc_recipients: extractEmails(row.bccAddress ?? row.bcc ?? row.bccEmails).join(","),
      has_attachments: truthyFlag(row.hasAttachment ?? row.hasAttachments) || attachmentFilenames.length > 0,
      attachment_count: numberFrom(row.attachmentsCount, row.attachmentCount, attachmentFilenames.length),
      attachment_filenames: attachmentFilenames
    });
  }
  return messages;
}

function toZohoAddress(email) {
  const trimmed = String(email ?? "").trim();
  if (!trimmed) return "";
  return trimmed;
}

function normalizeSendAttachments(attachments) {
  if (!Array.isArray(attachments) || attachments.length === 0) return undefined;
  return attachments.map((item) => ({
    attachmentName: item.attachmentName,
    attachmentPath: item.attachmentPath,
    storeName: item.storeName
  }));
}

async function uploadMessageAttachment(userId, accountId, attachment) {
  const form = new FormData();
  const bytes = attachment?.bytes;
  if (!bytes) throw new HttpError(400, "Attachment bytes are required");
  const blob = new Blob([bytes], { type: attachment.mimeType || "application/pdf" });
  form.append("attachment", blob, attachment.filename || "quotation.pdf");
  const data = await zohoUploadMultipart(userId, `/accounts/${accountId}/messages/attachments`, form, { uploadType: "multipart" });
  const row = Array.isArray(data?.data) ? data.data[0] : (data?.data ?? data);
  const storeName = row?.storeName ?? row?.store_name ?? row?.storename ?? null;
  const attachmentName = row?.attachmentName ?? row?.attachment_name ?? row?.fileName ?? attachment.filename;
  const attachmentPath = row?.attachmentPath ?? row?.attachment_path ?? row?.path ?? null;
  if (!storeName || !attachmentPath) throw new HttpError(502, "Zoho attachment upload response is missing attachment metadata");
  return { storeName, attachmentName, attachmentPath };
}

export async function sendReplyMessage(userId, { detection, replyToMessageId, toEmail, ccEmail, bccEmail, subject, body, attachments = [] }) {
  const { accountId } = await getAccountAndInbox(userId);
  const toAddress = toZohoAddress(toEmail);
  if (!toAddress) throw new HttpError(400, "Recipient email is required");
  const normalizedBody = String(body ?? "").trim();
  if (!normalizedBody) throw new HttpError(400, "Reply body is required");

  const uploadedAttachments = [];
  for (const attachment of attachments) {
    uploadedAttachments.push(await uploadMessageAttachment(userId, accountId, attachment));
  }

  const candidates = [
    {
      path: `/accounts/${accountId}/messages`,
      payload: {
        mode: "reply",
        fromEmailAddress: detection.sender_email ?? undefined,
        toAddress,
        ccAddress: String(ccEmail ?? "").trim() || undefined,
        bccAddress: String(bccEmail ?? "").trim() || undefined,
        subject,
        content: normalizedBody,
        mailFormat: "plaintext",
        inReplyTo: replyToMessageId,
        attachments: normalizeSendAttachments(uploadedAttachments)
      }
    },
    {
      path: `/accounts/${accountId}/updatemessage`,
      payload: {
        mode: "reply",
        messageId: replyToMessageId,
        toAddress,
        ccAddress: String(ccEmail ?? "").trim() || undefined,
        bccAddress: String(bccEmail ?? "").trim() || undefined,
        subject,
        content: normalizedBody,
        mailFormat: "plaintext",
        attachments: normalizeSendAttachments(uploadedAttachments)
      }
    }
  ];

  let lastError = null;
  for (const candidate of candidates) {
    try {
      const data = await zohoPost(userId, candidate.path, candidate.payload);
      const sentId =
        data?.data?.messageId ??
        data?.data?.message_id ??
        data?.messageId ??
        data?.message_id ??
        null;
      return { sent_provider_message_id: sentId };
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError ?? new HttpError(502, "Unable to send message through Zoho Mail");
}

export async function sendNewMessage(userId, { toEmail, ccEmail, bccEmail, subject, body, attachments = [] }) {
  const { accountId } = await getAccountAndInbox(userId);
  const uploadedAttachments = [];
  for (const attachment of attachments) {
    uploadedAttachments.push(await uploadMessageAttachment(userId, accountId, attachment));
  }
  const payload = {
    toAddress: String(toEmail ?? "").trim(),
    ccAddress: String(ccEmail ?? "").trim() || undefined,
    bccAddress: String(bccEmail ?? "").trim() || undefined,
    subject: String(subject ?? "").trim(),
    content: String(body ?? "").trim(),
    mailFormat: "plaintext",
    attachments: normalizeSendAttachments(uploadedAttachments)
  };
  const data = await zohoPost(userId, `/accounts/${accountId}/messages`, payload);
  const sentId =
    data?.data?.messageId ??
    data?.data?.message_id ??
    data?.messageId ??
    data?.message_id ??
    null;
  return { sent_provider_message_id: sentId };
}

export function getZohoConnectUrl(options = {}) {
  if (!env.zohoClientId || !env.zohoClientSecret || !env.zohoRedirectUri) {
    throw new HttpError(400, "Zoho integration is not configured");
  }
  const state = String(options.state ?? "rfq_inbox");
  const scope = String(options.scope ?? ZOHO_SCOPE);
  const query = toQuery({
    scope,
    client_id: env.zohoClientId,
    response_type: "code",
    access_type: "offline",
    prompt: "consent",
    redirect_uri: env.zohoRedirectUri,
    state
  });
  return `${env.zohoAccountsBaseUrl}/oauth/v2/auth?${query}`;
}

export async function exchangeCode(userId, code) {
  const existing = await pool.query(
    "SELECT refresh_token_encrypted FROM zoho_mail_connections WHERE user_id = $1",
    [userId]
  );
  const response = await fetch(`${env.zohoAccountsBaseUrl}/oauth/v2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: toQuery({
      code,
      client_id: env.zohoClientId,
      client_secret: env.zohoClientSecret,
      redirect_uri: env.zohoRedirectUri,
      grant_type: "authorization_code"
    })
  });
  const body = await response.json();
  if (!response.ok || !body?.access_token) throw new HttpError(400, "Zoho authorization failed");
  const expiry = body.expires_in ? new Date(Date.now() + Number(body.expires_in) * 1000) : null;
  const refreshTokenEncrypted = body.refresh_token
    ? encryptText(body.refresh_token)
    : (existing.rows[0]?.refresh_token_encrypted ?? null);
  if (!refreshTokenEncrypted) throw new HttpError(400, "Zoho authorization did not return a refresh token");
  await pool.query(
    `INSERT INTO zoho_mail_connections (user_id, access_token_encrypted, refresh_token_encrypted, token_expires_at, scope)
     VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (user_id)
     DO UPDATE SET access_token_encrypted=EXCLUDED.access_token_encrypted,
                   refresh_token_encrypted=EXCLUDED.refresh_token_encrypted,
                   token_expires_at=EXCLUDED.token_expires_at,
                   scope=EXCLUDED.scope`,
    [userId, encryptText(body.access_token), refreshTokenEncrypted, expiry, body.scope ?? ZOHO_SCOPE]
  );
}

export async function getZohoStatus(userId) {
  let row = null;
  try {
    const result = await pool.query("SELECT id, scope, updated_at FROM zoho_mail_connections WHERE user_id = $1", [userId]);
    row = result.rows[0] ?? null;
  } catch (error) {
    if (!(error && typeof error === "object" && "code" in error && error.code === "42P01")) {
      throw error;
    }
  }
  const configured = Boolean(env.zohoClientId && env.zohoClientSecret && env.zohoRedirectUri);
  const scope = String(row?.scope ?? "").toLowerCase();
  return {
    configured,
    connected: Boolean(row),
    scope: row?.scope ?? null,
    required_scope: ZOHO_SCOPE,
    has_send_scope: scope.includes("zohomail.messages.create"),
    has_sheet_scope: scope.includes("zohosheet.dataapi.read")
  };
}

export async function listRecentMessages(userId, days) {
  const fromDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const { accountId, folders } = await getAccountAndInbox(userId);
  const folder = folders.find((item) => String(item?.folderName ?? item?.folder_name ?? "").toLowerCase().includes("inbox")) || folders[0];
  const folderId = folder?.folderId || folder?.folder_id;
  if (!folderId) return [];
  let rows = [];
  let lastError = null;
  try {
    const messagesResp = await zohoGet(userId, `/accounts/${accountId}/messages/view`, { folderId: String(folderId), start: "1", limit: "200" });
    rows = Array.isArray(messagesResp?.data) ? messagesResp.data : Array.isArray(messagesResp?.data?.emails) ? messagesResp.data.emails : [];
  } catch (error) {
    lastError = error;
  }

  if (rows.length === 0) {
    try {
      const fallbackResp = await zohoGet(userId, `/accounts/${accountId}/folders/${folderId}/messages`, { start: "1", limit: "200" });
      rows = Array.isArray(fallbackResp?.data) ? fallbackResp.data : Array.isArray(fallbackResp?.data?.emails) ? fallbackResp.data.emails : [];
    } catch (error) {
      if (lastError) {
        throw lastError;
      }
      throw error;
    }
  }
  const mapped = rows
    .map((m) => {
      const attachmentFilenames = Array.isArray(m.attachments)
        ? m.attachments.map((a) => String(a?.fileName ?? a?.filename ?? a?.name ?? a?.attachmentName ?? "").trim()).filter(Boolean)
        : Array.isArray(m.attachmentInfo)
          ? m.attachmentInfo.map((a) => String(a?.fileName ?? a?.filename ?? a?.name ?? a?.attachmentName ?? "").trim()).filter(Boolean)
          : [];
      return {
        provider_message_id: String(m.messageId ?? m.message_id ?? m.id ?? ""),
        folder_id: String(folderId),
        thread_id: String(m.threadId ?? m.thread_id ?? ""),
        sender_name: m.fromAddress?.name ?? m.senderName ?? "",
        sender_email: m.fromAddress?.email ?? m.fromAddress ?? m.senderAddress ?? "",
        subject: m.subject ?? "",
        received_at: m.receivedTime ? new Date(Number(m.receivedTime)).toISOString() : m.receivedAt ?? null,
        snippet: m.summary ?? m.snippet ?? "",
        cc_recipients: extractEmails(m.ccAddress ?? m.cc ?? m.ccEmails).join(","),
        bcc_recipients: extractEmails(m.bccAddress ?? m.bcc ?? m.bccEmails).join(","),
        has_attachments: truthyFlag(m.hasAttachment ?? m.hasAttachments ?? m.hasAttachmentsFlag ?? m.isAttachmentAvailable ?? m.attachmentAvailable) || attachmentFilenames.length > 0,
        attachment_count: numberFrom(m.attachmentsCount, m.attachmentCount, m.attachCount, m.noOfAttachments, m.attachments?.length, m.attachmentInfo?.length, attachmentFilenames.length),
        attachment_filenames: attachmentFilenames
      };
    })
    .filter((item) => item.provider_message_id)
    .filter((item) => !item.received_at || new Date(item.received_at).toISOString() >= fromDate);

  for (const item of mapped) {
    if (item.attachment_filenames.length > 0) continue;
    try {
      const attachments = await getAttachmentInfo(userId, accountId, item.folder_id, item.provider_message_id);
      item.attachment_filenames = attachments.map((attachment) => attachment.name).filter(Boolean);
      item.attachment_count = attachments.length || item.attachment_count;
      item.has_attachments = item.attachment_count > 0;
    } catch {
      // Attachment metadata should improve scoring, but scan should not fail if Zoho withholds it.
    }
  }

  return mapped;
}
