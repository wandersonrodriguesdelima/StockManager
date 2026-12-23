const express = require("express");
const router = express.Router();

const {
    listSales,
    createSale,
    cancelSale
} = require("../controllers/salesController");

router.get("/", listSales);
router.post("/", createSale);
router.post("/:id/cancel", cancelSale);

module.exports = router;
