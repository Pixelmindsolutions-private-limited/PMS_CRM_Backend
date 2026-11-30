const express = require("express");
const router = express.Router();
const multer = require("multer");
const path = require("path");
const fs = require("fs");

// Configure multer for face uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const uploadDir = path.join(__dirname, "../uploads/temp");
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, "face_" + uniqueSuffix + ".jpg");
  },
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 },
});

const {
  staffCreationFields,
  uploadDocuments,
} = require("../middleware/upload.config");

const {
  createStaff,
  getAllStaff,
  getStaffOptions,
  getMetadata,
  verifyFace,
  checkFaceHealth,
  getStaffByEmployeeId,
  updateStaff,
  deleteStaff,
  toggleStaffStatus,
  uploadDocuments: uploadDocumentsController,
  getDocumentsByEmployeeId,
  getDocumentsByBatchId,
  getDocumentsByType,
  getDocumentsByDateRange,
  getDocumentStats,
  deleteDocument,
  deleteAllEmployeeDocuments,
  deleteBatch,
  staffLogin,
  staffLogout,
  refreshStaffToken,
  generateStaffToken,
  getStaffProfile,
  changeStaffPassword,
  getAllSessions,
  getBreakSummary,
  getBreakHistory,
  getEmployeeSessionTracking,
  getWorkSalaryReport,
  getEmployeeDailyWorkDetails,
} = require("../controllers/staff.controller");

const {
  protect,
  staffOnly,
  tenantAdminOnly,
} = require("../middleware/auth.middleware");

// ==================== PUBLIC ROUTES (No Auth Required) ====================
router.post("/login", staffLogin);

// ==================== FACE VERIFICATION ROUTES ====================
// ✅ MUST COME BEFORE ANY PARAMETER ROUTES
router.post("/verify-face", upload.single("capturedFace"), verifyFace);
router.get("/face-health", checkFaceHealth);

// ==================== STAFF CRUD ROUTES ====================
router.post(
  "/create",
  protect,
  tenantAdminOnly,
  staffCreationFields,
  createStaff,
);
router.get("/metadata", protect, tenantAdminOnly, getMetadata);
router.get("/all", protect, tenantAdminOnly, getAllStaff);
router.get(
  "/work-salary-report",
  protect,
  tenantAdminOnly,
  getWorkSalaryReport,
);
router.get(
  "/work-salary-report/daily-details",
  protect,
  tenantAdminOnly,
  getEmployeeDailyWorkDetails,
);
router.get("/all-sessions", protect, tenantAdminOnly, getAllSessions);
router.get("/break-summary", protect, tenantAdminOnly, getBreakSummary);
router.get("/break-history", protect, tenantAdminOnly, getBreakHistory);
router.get(
  "/employee-sessions/:employeeId",
  protect,
  tenantAdminOnly,
  getEmployeeSessionTracking,
);
router.get("/options", protect, tenantAdminOnly, getStaffOptions);

// ==================== PROTECTED ROUTES (Auth Required) ====================
router.get("/profile", protect, staffOnly, getStaffProfile);
router.post("/change-password", protect, staffOnly, changeStaffPassword);
router.post("/logout", protect, staffOnly, staffLogout);
router.post("/refresh-token", protect, staffOnly, refreshStaffToken);

// ==================== PARAMETER ROUTES (MUST COME LAST) ====================
// ⚠️ These catch-all routes must be after all specific routes
router.get(
  "/:employeeId",
  protect,
  tenantAdminOnly,
  getStaffByEmployeeId,
);
router.put(
  "/:employeeId",
  protect,
  tenantAdminOnly,
  staffCreationFields,
  updateStaff,
);
router.delete("/:employeeId", protect, tenantAdminOnly, deleteStaff);
router.patch("/:employeeId/toggle-status", protect, tenantAdminOnly, toggleStaffStatus);

// ==================== DOCUMENT ROUTES ====================
router.post(
  "/documents/upload/:employeeId",
  protect,
  tenantAdminOnly,
  uploadDocuments.array("documents", 10),
  uploadDocumentsController,
);
router.get(
  "/documents/:employeeId",
  protect,
  tenantAdminOnly,
  getDocumentsByEmployeeId,
);
router.get(
  "/documents/employee/:employeeId",
  protect,
  tenantAdminOnly,
  getDocumentsByEmployeeId,
);
router.get(
  "/documents/batch/:batchId",
  protect,
  tenantAdminOnly,
  getDocumentsByBatchId,
);
router.get(
  "/documents/type/:searchTerm",
  protect,
  tenantAdminOnly,
  getDocumentsByType,
);
router.get(
  "/documents/date-range",
  protect,
  tenantAdminOnly,
  getDocumentsByDateRange,
);
router.get(
  "/documents/stats/:employeeId",
  protect,
  tenantAdminOnly,
  getDocumentStats,
);
router.delete(
  "/documents/:documentId",
  protect,
  tenantAdminOnly,
  deleteDocument,
);
router.delete(
  "/documents/employee/:employeeId",
  protect,
  tenantAdminOnly,
  deleteAllEmployeeDocuments,
);
router.delete(
  "/documents/batch/:batchId",
  protect,
  tenantAdminOnly,
  deleteBatch,
);

module.exports = router;
