const express = require("express");
const router = express.Router();

const {
    listPurchases,
    createPurchase,
    receivePurchase
} = require("../controllers/purchaseController");

router.get("/", listPurchases);
router.post("/", createPurchase);
router.post("/:id/receive", receivePurchase);

module.exports = router;