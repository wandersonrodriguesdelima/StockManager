const express = require("express");
const router = express.Router();

const {
    listProducts,
    getProduct,
    createProduct,
    updateProduct,
    deleteProduct
} = require("../controllers/productController");

// GET: listar produtos
router.get("/", listProducts);

// GET: consultar produto específico
router.get("/:id", getProduct);

// POST: cadastrar produto
router.post("/", createProduct);

// PUT: atualizar produto
router.put("/:id", updateProduct);

// DELETE: excluir produto
router.delete("/:id", deleteProduct);

module.exports = router;
