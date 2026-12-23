const { db } = require("../database/database");

function listPurchases(req, res) {
    const sql = `
        SELECT
            p.id,
            p.status,
            p.total,
            p.expected_date,
            p.created_at,
            s.name AS supplier,
            pi.product_id,
            pr.name AS product,
            pr.sku,
            pi.quantity,
            pi.received_quantity AS received,
            pi.unit_cost
        FROM purchases p
        LEFT JOIN suppliers s ON s.id = p.supplier_id
        LEFT JOIN purchase_items pi ON pi.purchase_id = p.id
        LEFT JOIN products pr ON pr.id = pi.product_id
        ORDER BY p.id DESC
    `;

    db.all(sql, [], (error, purchases) => {
        if (error) {
            return res.status(500).json({
                success: false,
                message: "Erro ao consultar compras."
            });
        }

        res.json({
            success: true,
            total: purchases.length,
            purchases
        });
    });
}

function createPurchase(req, res) {
    const {
        supplier,
        product_id,
        quantity,
        unit_cost,
        expected_date
    } = req.body;

    const productId = Number(product_id);
    const qty = Number(quantity);
    const cost = Number(unit_cost);

    if (
        !supplier || !supplier.trim() ||
        !Number.isInteger(productId) || productId <= 0 ||
        !Number.isInteger(qty) || qty <= 0 ||
        !Number.isFinite(cost) || cost <= 0
    ) {
        return res.status(400).json({
            success: false,
            message: "Informe fornecedor, produto, quantidade e custo válidos."
        });
    }

    db.serialize(() => {
        db.run("BEGIN IMMEDIATE", error => {
            if (error) {
                return res.status(500).json({
                    success: false,
                    message: "Não foi possível iniciar a compra."
                });
            }

            const rollback = (message, status = 500) => {
                db.run("ROLLBACK", () => {
                    res.status(status).json({
                        success: false,
                        message
                    });
                });
            };

            db.get(
                "SELECT id FROM suppliers WHERE LOWER(name) = LOWER(?)",
                [supplier.trim()],
                (error, existingSupplier) => {
                    if (error) return rollback("Erro ao consultar fornecedor.");

                    const continueWithSupplier = supplierId => {
                        db.get(
                            "SELECT id FROM products WHERE id = ?",
                            [productId],
                            (error, product) => {
                                if (error) return rollback("Erro ao consultar produto.");
                                if (!product) return rollback("Produto não encontrado.", 404);

                                const total = qty * cost;

                                db.run(
                                    `INSERT INTO purchases
                                    (supplier_id, status, total, expected_date)
                                    VALUES (?, 'pending', ?, ?)`,
                                    [supplierId, total, expected_date || null],
                                    function (error) {
                                        if (error) return rollback("Erro ao registrar compra.");

                                        const purchaseId = this.lastID;

                                        db.run(
                                            `INSERT INTO purchase_items
                                            (purchase_id, product_id, quantity, received_quantity, unit_cost)
                                            VALUES (?, ?, ?, 0, ?)`,
                                            [purchaseId, productId, qty, cost],
                                            error => {
                                                if (error) return rollback("Erro ao registrar item da compra.");

                                                db.run("COMMIT", error => {
                                                    if (error) return rollback("Erro ao finalizar compra.");

                                                    res.status(201).json({
                                                        success: true,
                                                        message: "Compra registrada com sucesso!",
                                                        purchaseId
                                                    });
                                                });
                                            }
                                        );
                                    }
                                );
                            }
                        );
                    };

                    if (existingSupplier) {
                        continueWithSupplier(existingSupplier.id);
                    } else {
                        db.run(
                            "INSERT INTO suppliers (name) VALUES (?)",
                            [supplier.trim()],
                            function (error) {
                                if (error) return rollback("Erro ao cadastrar fornecedor.");
                                continueWithSupplier(this.lastID);
                            }
                        );
                    }
                }
            );
        });
    });
}

function receivePurchase(req, res) {
    const purchaseId = Number(req.params.id);
    const receivedQty = Number(req.body.quantity);

    if (
        !Number.isInteger(purchaseId) || purchaseId <= 0 ||
        !Number.isInteger(receivedQty) || receivedQty <= 0
    ) {
        return res.status(400).json({
            success: false,
            message: "Informe uma quantidade recebida válida."
        });
    }

    db.serialize(() => {
        db.run("BEGIN IMMEDIATE", error => {
            if (error) {
                return res.status(500).json({
                    success: false,
                    message: "Não foi possível iniciar o recebimento."
                });
            }

            const rollback = (message, status = 500) => {
                db.run("ROLLBACK", () => {
                    res.status(status).json({
                        success: false,
                        message
                    });
                });
            };

            db.get(
                `SELECT pi.id, pi.product_id, pi.quantity, pi.received_quantity,
                        pr.name AS product
                 FROM purchase_items pi
                 JOIN products pr ON pr.id = pi.product_id
                 WHERE pi.purchase_id = ?`,
                [purchaseId],
                (error, item) => {
                    if (error) return rollback("Erro ao consultar compra.");
                    if (!item) return rollback("Compra não encontrada.", 404);

                    const remaining = item.quantity - item.received_quantity;

                    if (receivedQty > remaining) {
                        return rollback(
                            `Quantidade maior que o restante. Faltam ${remaining} unidades.`,
                            400
                        );
                    }

                    const newReceived = item.received_quantity + receivedQty;
                    const newStatus = newReceived === item.quantity ? "received" : "partial";

                    db.run(
                        "UPDATE products SET quantity = quantity + ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                        [receivedQty, item.product_id],
                        error => {
                            if (error) return rollback("Erro ao atualizar estoque.");

                            db.run(
                                "UPDATE purchase_items SET received_quantity = ? WHERE id = ?",
                                [newReceived, item.id],
                                error => {
                                    if (error) return rollback("Erro ao atualizar recebimento.");

                                    db.run(
                                        "UPDATE purchases SET status = ? WHERE id = ?",
                                        [newStatus, purchaseId],
                                        error => {
                                            if (error) return rollback("Erro ao atualizar situação da compra.");

                                            db.run(
                                                `INSERT INTO movements
                                                (product_id, type, quantity, description, reference_id)
                                                VALUES (?, 'purchase', ?, ?, ?)`,
                                                [
                                                    item.product_id,
                                                    receivedQty,
                                                    `Recebimento da compra #${purchaseId}`,
                                                    purchaseId
                                                ],
                                                error => {
                                                    if (error) return rollback("Erro ao registrar movimentação.");

                                                    db.run("COMMIT", error => {
                                                        if (error) return rollback("Erro ao concluir recebimento.");

                                                        res.json({
                                                            success: true,
                                                            message: "Recebimento registrado e estoque atualizado!",
                                                            received: newReceived,
                                                            remaining: item.quantity - newReceived,
                                                            status: newStatus
                                                        });
                                                    });
                                                }
                                            );
                                        }
                                    );
                                }
                            );
                        }
                    );
                }
            );
        });
    });
}

module.exports = {
    listPurchases,
    createPurchase,
    receivePurchase
};