const express = require("express");
const router = express.Router();

const { getReports, getDashboardMetrics } = require("../controllers/reportsController");

router.get("/dashboard", getDashboardMetrics);
router.get("/", getReports);

module.exports = router;
