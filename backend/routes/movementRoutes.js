const express = require("express");
const router = express.Router();

const {
    listMovements,
    createMovement,
    getMovementSummary
} = require("../controllers/movementController");

router.get("/", listMovements);
router.get("/summary", getMovementSummary);
router.post("/", createMovement);

module.exports = router;
