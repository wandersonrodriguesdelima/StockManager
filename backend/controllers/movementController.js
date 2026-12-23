const { db } = require("../database/database");

function listMovements(req, res) {
    const sql = `
        SELECT m.*, p.name AS product, p.sku,
               COALESCE(m.responsible, 'Sistema') AS responsible
        FROM movements m
        LEFT JOIN products p ON p.id = m.product_id
        ORDER BY m.id DESC
    `;

    db.all(sql, [], (error, movements) => {
        if (error) {
            return res.status(500).json({
                success: false,
                message: "Erro ao consultar movimentações."
            });
        }

        res.json({
            success: true,
            total: movements.length,
            movements
        });
    });
}

function createMovement(req, res) {
    const {
        product_id,
        type,
        quantity,
        reason,
        responsible,
        notes
    } = req.body;

    const allowedTypes = ["entry", "exit"];

    if (
        !Number.isInteger(Number(product_id)) ||
        !Number.isInteger(Number(quantity)) ||
        Number(quantity) < 1 ||
        !allowedTypes.includes(type) ||
        !reason?.trim() ||
        !responsible?.trim()
    ) {
        return res.status(400).json({
            success: false,
            message: "Dados da movimentação inválidos."
        });
    }

    const productId = Number(product_id);
    const amount = Number(quantity);

    db.run("BEGIN IMMEDIATE", beginError => {
        if (beginError) {
            return res.status(500).json({
                success: false,
                message: "Não foi possível iniciar a operação."
            });
        }

        const operator = type === "entry" ? "+" : "-";

        const sql = type === "entry"
            ? `UPDATE products
               SET quantity = quantity + ?,
                   updated_at = CURRENT_TIMESTAMP
               WHERE id = ?`
            : `UPDATE products
               SET quantity = quantity - ?,
                   updated_at = CURRENT_TIMESTAMP
               WHERE id = ? AND quantity >= ?`;

        const params = type === "entry"
            ? [amount, productId]
            : [amount, productId, amount];

        db.run(sql, params, function (stockError) {
            if (stockError || this.changes !== 1) {
                return rollback(stockError || new Error(
                    "Produto inexistente ou estoque insuficiente."
                ));
            }

            db.run(
                `INSERT INTO movements
                 (product_id, type, quantity, description, responsible, reason)
                 VALUES (?, ?, ?, ?, ?, ?)`,
                [
                    productId,
                    type,
                    amount,
                    notes || reason,
                    responsible.trim(),
                    reason.trim()
                ],
                function (movementError) {
                    if (movementError) return rollback(movementError);

                    db.run("COMMIT", commitError => {
                        if (commitError) return rollback(commitError);

                        res.status(201).json({
                            success: true,
                            message: "Movimentação registrada.",
                            movementId: this.lastID
                        });
                    });
                }
            );
        });

        function rollback(error) {
            db.run("ROLLBACK", () => {
                res.status(400).json({
                    success: false,
                    message: error.message || "Erro ao registrar movimentação."
                });
            });
        }
    });
}

function getMovementSummary(req, res) {
    db.get(
        `SELECT
            COUNT(*) AS total,
            COALESCE(SUM(CASE WHEN type IN ('entry','purchase','return') THEN quantity ELSE 0 END), 0) AS entries,
            COALESCE(SUM(CASE WHEN type IN ('exit','sale','loss') THEN quantity ELSE 0 END), 0) AS exits
         FROM movements`,
        [],
        (error, summary) => {
            if (error) {
                return res.status(500).json({
                    success: false,
                    message: "Erro ao calcular resumo."
                });
            }

            res.json({
                success: true,
                summary: {
                    total: summary.total,
                    entries: summary.entries,
                    exits: summary.exits,
                    balance: summary.entries - summary.exits
                }
            });
        }
    );
}

module.exports = {
    listMovements,
    createMovement,
    getMovementSummary
};
