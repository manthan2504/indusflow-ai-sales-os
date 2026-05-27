import { Router } from "express";
import {
  createVendor,
  createVendorContact,
  deactivateVendorContact,
  getVendor,
  listVendorContacts,
  listVendors,
  removeVendor,
  setPrimaryVendorContact,
  updateVendor,
  updateVendorContact,
  zohoVendorSheetCallback,
  zohoVendorSheetConnectUrl,
  zohoVendorSheetStatus,
  zohoVendorSheetSync
} from "./vendors.controller.js";

const vendorsRouter = Router();

vendorsRouter.get("/", listVendors);
vendorsRouter.post("/", createVendor);
vendorsRouter.get("/zoho-sheet/status", zohoVendorSheetStatus);
vendorsRouter.get("/zoho-sheet/connect-url", zohoVendorSheetConnectUrl);
vendorsRouter.post("/zoho-sheet/callback", zohoVendorSheetCallback);
vendorsRouter.post("/zoho-sheet/sync", zohoVendorSheetSync);
vendorsRouter.get("/:id", getVendor);
vendorsRouter.patch("/:id", updateVendor);
vendorsRouter.delete("/:id", removeVendor);
vendorsRouter.get("/:vendorId/contacts", listVendorContacts);
vendorsRouter.post("/:vendorId/contacts", createVendorContact);
vendorsRouter.patch("/:vendorId/contacts/:contactId", updateVendorContact);
vendorsRouter.delete("/:vendorId/contacts/:contactId", deactivateVendorContact);
vendorsRouter.patch("/:vendorId/contacts/:contactId/set-primary", setPrimaryVendorContact);

export default vendorsRouter;
