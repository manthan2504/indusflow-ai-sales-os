import { Router } from "express";
import { requireWorkspaceSettingsManager } from "../middleware/role.middleware.js";
import {
  createDocumentTemplateController,
  createWorkspaceAccessUserController,
  deactivateWorkspaceAccessUserController,
  deleteWorkspaceAccessUserController,
  getWorkspaceSettingsController,
  updateDocumentPreferencesController,
  updateWorkflowAutomationSettingsController,
  updateWorkspaceAccessUserController,
  updateWorkspaceProfileController
} from "./settings.controller.js";

const settingsRouter = Router();

settingsRouter.get("/workspace", requireWorkspaceSettingsManager, getWorkspaceSettingsController);
settingsRouter.patch("/workspace/profile", requireWorkspaceSettingsManager, updateWorkspaceProfileController);
settingsRouter.patch("/workspace/workflow-automation", requireWorkspaceSettingsManager, updateWorkflowAutomationSettingsController);
settingsRouter.patch("/workspace/document-preferences", requireWorkspaceSettingsManager, updateDocumentPreferencesController);
settingsRouter.post("/workspace/document-templates", requireWorkspaceSettingsManager, createDocumentTemplateController);
settingsRouter.post("/workspace/access-users", requireWorkspaceSettingsManager, createWorkspaceAccessUserController);
settingsRouter.patch("/workspace/access-users/:id", requireWorkspaceSettingsManager, updateWorkspaceAccessUserController);
settingsRouter.delete("/workspace/access-users/:id", requireWorkspaceSettingsManager, deactivateWorkspaceAccessUserController);
settingsRouter.delete("/workspace/access-users/:id/permanent", requireWorkspaceSettingsManager, deleteWorkspaceAccessUserController);

export default settingsRouter;
