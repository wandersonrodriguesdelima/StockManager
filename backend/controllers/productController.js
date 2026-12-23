const { db } = require("../database/database");

// Listar produtos
function listProducts(req, res) {
    const sql = `
        SELECT * FROM products
        ORDER BY id DESC
    `;

    db.all(sql, [], (error, products) => {
        if (error) {
            return res.status(500).json({
                success: false,
                message: "Erro ao buscar produtos."
            });
        }

        res.json({
            success: true,
            total: products.length,
            products
        });
    });
}

// Consultar produto por ID
function getProduct(req, res) {
    const { id } = req.params;

    db.get(
        "SELECT * FROM products WHERE id = ?",
        [id],
        (error, product) => {
            if (error) {
                return res.status(500).json({
                    success: false,
                    message: "Erro ao consultar produto."
                });
            }

            if (!product) {
                return res.status(404).json({
                    success: false,
                    message: "Produto não encontrado."
                });
            }

            res.json({ success: true, product });
        }
    );
}

// Cadastrar produto
function createProduct(req, res) {
    const {
        name,
        sku,
        category,
        description,
        purchase_price,
        sale_price,
        quantity,
        minimum_stock
    } = req.body;

    if (!name || !sku || purchase_price === undefined || sale_price === undefined) {
        return res.status(400).json({
            success: false,
            message: "Nome, SKU, preço de compra e preço de venda são obrigatórios."
        });
    }

    const values = [
        name,
        sku,
        category || null,
        description || null,
        purchase_price,
        sale_price,
        quantity ?? 0,
        minimum_stock ?? 5
    ];

    const sql = `
        INSERT INTO products (
            name, sku, category, description,
            purchase_price, sale_price, quantity, minimum_stock
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `;

    db.run(sql, values, function (error) {
        if (error) {
            if (error.message.includes("UNIQUE")) {
                return res.status(409).json({
                    success: false,
                    message: "Já existe um produto com esse SKU."
                });
            }

            return res.status(500).json({
                success: false,
                message: "Erro ao cadastrar produto."
            });
        }

        res.status(201).json({
            success: true,
            message: "Produto cadastrado com sucesso!",
            productId: this.lastID
        });
    });
}

// Atualizar produto
function updateProduct(req, res) {
    const { id } = req.params;

    const {
        name,
        sku,
        category,
        description,
        purchase_price,
        sale_price,
        minimum_stock
    } = req.body;

    if (
        !name || !sku ||
        !Number.isFinite(purchase_price) || purchase_price < 0 ||
        !Number.isFinite(sale_price) || sale_price < 0 ||
        !Number.isInteger(minimum_stock) || minimum_stock < 0
    ) {
        return res.status(400).json({
            success: false,
            message: "Dados inválidos para atualizar o produto."
        });
    }

    const sql = `
        UPDATE products
        SET name = ?,
            sku = ?,
            category = ?,
            description = ?,
            purchase_price = ?,
            sale_price = ?,
            minimum_stock = ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
    `;

    db.run(sql, [
        name, sku, category || null, description || null,
        purchase_price, sale_price, minimum_stock, id
    ], function (error) {
        if (error) {
            if (error.message.includes("UNIQUE")) {
                return res.status(409).json({
                    success: false,
                    message: "Esse SKU já está sendo usado."
                });
            }

            return res.status(500).json({
                success: false,
                message: "Erro ao atualizar produto."
            });
        }

        if (this.changes === 0) {
            return res.status(404).json({
                success: false,
                message: "Produto não encontrado."
            });
        }

        res.json({
            success: true,
            message: "Produto atualizado com sucesso!"
        });
    });
}

// Excluir produto
function deleteProduct(req, res) {
    const { id } = req.params;

    db.run(
        "DELETE FROM products WHERE id = ?",
        [id],
        function (error) {
            if (error) {
                if (error.message.includes("FOREIGN KEY")) {
                    return res.status(409).json({
                        success: false,
                        message: "Produto possui histórico e não pode ser excluído."
                    });
                }

                return res.status(500).json({
                    success: false,
                    message: "Erro ao excluir produto."
                });
            }

            if (this.changes === 0) {
                return res.status(404).json({
                    success: false,
                    message: "Produto não encontrado."
                });
            }

            res.json({
                success: true,
                message: "Produto excluído com sucesso!"
            });
        }
    );
}

module.exports = {
    listProducts,
    getProduct,
    createProduct,
    updateProduct,
    deleteProduct
};
