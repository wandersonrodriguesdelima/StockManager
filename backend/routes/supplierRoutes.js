const express = require("express");
const router = express.Router();

const {
    listSuppliers,
    getSupplier,
    createSupplier,
    updateSupplier,
    deleteSupplier
} = require("../controllers/suppliersController");

router.get("/", listSuppliers);
router.get("/:id", getSupplier);
router.post("/", createSupplier);
router.put("/:id", updateSupplier);
router.delete("/:id", deleteSupplier);

module.exports = router;