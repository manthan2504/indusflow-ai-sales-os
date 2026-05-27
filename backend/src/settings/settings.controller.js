import { HttpError } from "../utils/http-error.js";
import { sendSuccess } from "../utils/api-response.js";
import {
  createDocumentTemplate,
  createWorkspaceAccessUser,
  deactivateWorkspaceAccessUser,
  deleteWorkspaceAccessUser,
  getWorkspaceSettings,
  updateDocumentPreferences,
  updateWorkflowAutomationSettings,
  updateWorkspaceAccessUser,
  updateWorkspaceProfile
} from "./settings.service.js";
import {
  documentPreferencesSchema,
  documentTemplateCreateSchema,
  workflowAutomationSettingsSchema,
  workspaceAccessCreateSchema,
  workspaceAccessUpdateSchema,
  workspaceProfileSchema
} from "./settings.validation.js";

function ensureAuth(req) {
  if (!req.auth) {
    throw new HttpError(401, "Unauthorized");
  }
  return req.auth;
}

export function getWorkspaceSettingsController(req, res, next) {
  void (async () => {
    ensureAuth(req);
    sendSuccess(res, await getWorkspaceSettings());
  })().catch(next);
}

export function updateWorkspaceProfileController(req, res, next) {
  void (async () => {
    const auth = ensureAuth(req);
    const payload = workspaceProfileSchema.parse(req.body ?? {});
    const profile = await updateWorkspaceProfile(payload, auth.userId);
    sendSuccess(res, { profile });
  })().catch(next);
}

export function createWorkspaceAccessUserController(req, res, next) {
  void (async () => {
    const auth = ensureAuth(req);
    const payload = workspaceAccessCreateSchema.parse(req.body ?? {});
    const item = await createWorkspaceAccessUser(payload, auth.userId);
    sendSuccess(res, { item }, 201);
  })().catch(next);
}

export function updateWorkspaceAccessUserController(req, res, next) {
  void (async () => {
    const auth = ensureAuth(req);
    const payload = workspaceAccessUpdateSchema.parse(req.body ?? {});
    const item = await updateWorkspaceAccessUser(req.params.id, payload, auth.userId);
    if (!item) throw new HttpError(404, "Access user not found");
    sendSuccess(res, { item });
  })().catch(next);
}

export function deactivateWorkspaceAccessUserController(req, res, next) {
  void (async () => {
    const auth = ensureAuth(req);
    const item = await deactivateWorkspaceAccessUser(req.params.id, auth.userId);
    if (!item) throw new HttpError(404, "Access user not found");
    sendSuccess(res, { item });
  })().catch(next);
}

export function deleteWorkspaceAccessUserController(req, res, next) {
  void (async () => {
    ensureAuth(req);
    const item = await deleteWorkspaceAccessUser(req.params.id);
    if (!item) throw new HttpError(404, "Access user not found");
    sendSuccess(res, { item });
  })().catch(next);
}

export function updateWorkflowAutomationSettingsController(req, res, next) {
  void (async () => {
    const auth = ensureAuth(req);
    const payload = workflowAutomationSettingsSchema.parse(req.body ?? {});
    const workflowAutomation = await updateWorkflowAutomationSettings(payload, auth.userId);
    sendSuccess(res, { workflowAutomation });
  })().catch(next);
}

export function updateDocumentPreferencesController(req, res, next) {
  void (async () => {
    const auth = ensureAuth(req);
    const payload = documentPreferencesSchema.parse(req.body ?? {});
    const documentPreferences = await updateDocumentPreferences(payload, auth.userId);
    sendSuccess(res, { documentPreferences });
  })().catch(next);
}

export function createDocumentTemplateController(req, res, next) {
  void (async () => {
    const auth = ensureAuth(req);
    const payload = documentTemplateCreateSchema.parse(req.body ?? {});
    const item = await createDocumentTemplate(payload, auth.userId);
    sendSuccess(res, { item }, 201);
  })().catch(next);
}
