const { db } = require("../database/database");

function listSales(req, res) {
    const sql = `
        SELECT s.*,
               COUNT(si.id) AS item_count,
               GROUP_CONCAT(p.name, ', ') AS products
        FROM sales s
        LEFT JOIN sale_items si ON si.sale_id = s.id
        LEFT JOIN products p ON p.id = si.product_id
        GROUP BY s.id
        ORDER BY s.id DESC
    `;

    db.all(sql, [], (error, sales) => {
        if (error) {
            return res.status(500).json({
                success: false,
                message: "Erro ao consultar vendas."
            });
        }

        res.json({ success: true, total: sales.length, sales });
    });
}

function createSale(req, res) {
    const {
        customer,
        product_id,
        quantity,
        unit_price,
        payment_method,
        status = "completed",
        notes
    } = req.body;

    const validStatuses = ["completed", "pending"];

    if (
        !customer?.trim() ||
        !Number.isInteger(Number(product_id)) ||
        !Number.isInteger(Number(quantity)) ||
        Number(quantity) < 1 ||
        !Number.isFinite(Number(unit_price)) ||
        Number(unit_price) <= 0 ||
        !payment_method ||
        !validStatuses.includes(status)
    ) {
        return res.status(400).json({
            success: false,
            message: "Dados da venda inválidos."
        });
    }

    const productId = Number(product_id);
    const amount = Number(quantity);
    const price = Number(unit_price);
    const total = amount * price;

    db.get(
        "SELECT id, name, quantity FROM products WHERE id = ?",
        [productId],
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

            if (status === "completed" && product.quantity < amount) {
                return res.status(409).json({
                    success: false,
                    message: "Estoque insuficiente.",
                    available: product.quantity
                });
            }

            db.run("BEGIN IMMEDIATE", beginError => {
                if (beginError) {
                    return res.status(500).json({
                        success: false,
                        message: "Não foi possível iniciar a venda."
                    });
                }

                db.run(
                    `INSERT INTO sales
                     (total, payment_method, status, customer, notes)
                     VALUES (?, ?, ?, ?, ?)`,
                    [total, payment_method, status, customer.trim(), notes || null],
                    function (insertError) {
                        if (insertError) {
                            return rollback(insertError);
                        }

                        const saleId = this.lastID;

                        db.run(
                            `INSERT INTO sale_items
                             (sale_id, product_id, quantity, unit_price)
                             VALUES (?, ?, ?, ?)`,
                            [saleId, productId, amount, price],
                            itemError => {
                                if (itemError) return rollback(itemError);

                                if (status !== "completed") {
                                    return commit(saleId);
                                }

                                db.run(
                                    `UPDATE products
                                     SET quantity = quantity - ?,
                                         updated_at = CURRENT_TIMESTAMP
                                     WHERE id = ? AND quantity >= ?`,
                                    [amount, productId, amount],
                                    function (stockError) {
                                        if (stockError || this.changes !== 1) {
                                            return rollback(stockError || new Error("Estoque insuficiente."));
                                        }

                                        db.run(
                                            `INSERT INTO movements
                                             (product_id, type, quantity, description, reference_id)
                                             VALUES (?, 'sale', ?, ?, ?)`,
                                            [
                                                productId,
                                                amount,
                                                `Venda para ${customer.trim()}`,
                                                saleId
                                            ],
                                            movementError => {
                                                if (movementError) return rollback(movementError);
                                                commit(saleId);
                                            }
                                        );
                                    }
                                );
                            }
                        );

                        function rollback(cause) {
                            db.run("ROLLBACK", () => {
                                res.status(400).json({
                                    success: false,
                                    message: cause.message || "Erro ao registrar venda."
                                });
                            });
                        }

                        function commit(id) {
                            db.run("COMMIT", commitError => {
                                if (commitError) {
                                    return db.run("ROLLBACK", () => {
                                        res.status(500).json({
                                            success: false,
                                            message: "Erro ao finalizar venda."
                                        });
                                    });
                                }

                                res.status(201).json({
                                    success: true,
                                    message: "Venda registrada com sucesso.",
                                    saleId: id,
                                    total
                                });
                            });
                        }
                    }
                );
            });
        }
    );
}

function cancelSale(req, res) {
    const id = Number(req.params.id);

    db.get(
        "SELECT * FROM sales WHERE id = ?",
        [id],
        (error, sale) => {
            if (error) {
                return res.status(500).json({
                    success: false,
                    message: "Erro ao consultar venda."
                });
            }

            if (!sale) {
                return res.status(404).json({
                    success: false,
                    message: "Venda não encontrada."
                });
            }

            if (sale.status === "cancelled") {
                return res.status(409).json({
                    success: false,
                    message: "Esta venda já foi cancelada."
                });
            }

            db.run("BEGIN IMMEDIATE", beginError => {
                if (beginError) {
                    return res.status(500).json({
                        success: false,
                        message: "Não foi possível iniciar o cancelamento."
                    });
                }

                db.all(
                    "SELECT product_id, quantity FROM sale_items WHERE sale_id = ?",
                    [id],
                    (itemsError, items) => {
                        if (itemsError) return rollback();

                        let index = 0;

                        function restoreNext() {
                            if (index >= items.length) {
                                return db.run(
                                    "UPDATE sales SET status = 'cancelled' WHERE id = ?",
                                    [id],
                                    updateError => {
                                        if (updateError) return rollback();

                                        db.run("COMMIT", commitError => {
                                            if (commitError) return rollback();

                                            res.json({
                                                success: true,
                                                message: "Venda cancelada e estoque restaurado."
                                            });
                                        });
                                    }
                                );
                            }

                            const item = items[index++];

                            if (sale.status !== "completed") {
                                return restoreNext();
                            }

                            db.run(
                                `UPDATE products
                                 SET quantity = quantity + ?,
                                     updated_at = CURRENT_TIMESTAMP
                                 WHERE id = ?`,
                                [item.quantity, item.product_id],
                                stockError => {
                                    if (stockError) return rollback();

                                    db.run(
                                        `INSERT INTO movements
                                         (product_id, type, quantity, description, reference_id)
                                         VALUES (?, 'return', ?, ?, ?)`,
                                        [
                                            item.product_id,
                                            item.quantity,
                                            `Estorno da venda #${id}`,
                                            id
                                        ],
                                        movementError => {
                                            if (movementError) return rollback();
                                            restoreNext();
                                        }
                                    );
                                }
                            );
                        }

                        function rollback() {
                            db.run("ROLLBACK", () => {
                                res.status(500).json({
                                    success: false,
                                    message: "Erro ao cancelar venda. Operação desfeita."
                                });
                            });
                        }

                        restoreNext();
                    }
                );
            });
        }
    );
}

module.exports = { listSales, createSale, cancelSale };
