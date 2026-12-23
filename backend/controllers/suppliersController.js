const { db } = require("../database/database");

function listSuppliers(req, res) {
    db.all(
        "SELECT * FROM suppliers ORDER BY id DESC",
        [],
        (error, suppliers) => {
            if (error) {
                return res.status(500).json({
                    success: false,
                    message: "Erro ao consultar fornecedores."
                });
            }

            res.json({
                success: true,
                total: suppliers.length,
                suppliers
            });
        }
    );
}

function getSupplier(req, res) {
    db.get(
        "SELECT * FROM suppliers WHERE id = ?",
        [req.params.id],
        (error, supplier) => {
            if (error) {
                return res.status(500).json({
                    success: false,
                    message: "Erro ao consultar fornecedor."
                });
            }

            if (!supplier) {
                return res.status(404).json({
                    success: false,
                    message: "Fornecedor não encontrado."
                });
            }

            res.json({ success: true, supplier });
        }
    );
}

function validateSupplier(body) {
    const { name, cnpj, phone, email, category } = body;

    if (
        typeof name !== "string" || !name.trim() ||
        typeof cnpj !== "string" || !cnpj.trim() ||
        typeof phone !== "string" || !phone.trim() ||
        typeof email !== "string" || !email.trim() ||
        typeof category !== "string" || !category.trim()
    ) {
        return false;
    }

    if (body.status !== undefined &&
        !["Ativo", "Inativo"].includes(body.status)) {
        return false;
    }

    return true;
}

function createSupplier(req, res) {
    if (!validateSupplier(req.body)) {
        return res.status(400).json({
            success: false,
            message: "Informe nome, CNPJ, telefone, e-mail e categoria válidos."
        });
    }

    const {
        name, cnpj, phone, email, category,
        status = "Ativo", address = "", notes = ""
    } = req.body;

    db.get(
        "SELECT id FROM suppliers WHERE cnpj = ? AND cnpj IS NOT NULL",
        [cnpj.trim()],
        (error, existing) => {
            if (error) {
                return res.status(500).json({
                    success: false,
                    message: "Erro ao verificar CNPJ."
                });
            }

            if (existing) {
                return res.status(409).json({
                    success: false,
                    message: "Já existe um fornecedor com esse CNPJ."
                });
            }

            db.run(
                `INSERT INTO suppliers
                (name, cnpj, phone, email, category, status, address, notes)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    name.trim(), cnpj.trim(), phone.trim(), email.trim(),
                    category.trim(), status, String(address).trim(),
                    String(notes).trim()
                ],
                function (insertError) {
                    if (insertError) {
                        return res.status(500).json({
                            success: false,
                            message: "Erro ao cadastrar fornecedor."
                        });
                    }

                    res.status(201).json({
                        success: true,
                        message: "Fornecedor cadastrado com sucesso!",
                        supplierId: this.lastID
                    });
                }
            );
        }
    );
}

function updateSupplier(req, res) {
    if (!validateSupplier(req.body)) {
        return res.status(400).json({
            success: false,
            message: "Informe os dados válidos do fornecedor."
        });
    }

    const {
        name, cnpj, phone, email, category,
        status = "Ativo", address = "", notes = ""
    } = req.body;

    db.get(
        "SELECT id FROM suppliers WHERE cnpj = ? AND id <> ?",
        [cnpj.trim(), req.params.id],
        (error, existing) => {
            if (error) {
                return res.status(500).json({
                    success: false,
                    message: "Erro ao verificar CNPJ."
                });
            }

            if (existing) {
                return res.status(409).json({
                    success: false,
                    message: "Esse CNPJ já pertence a outro fornecedor."
                });
            }

            db.run(
                `UPDATE suppliers
                 SET name = ?, cnpj = ?, phone = ?, email = ?,
                     category = ?, status = ?, address = ?, notes = ?
                 WHERE id = ?`,
                [
                    name.trim(), cnpj.trim(), phone.trim(), email.trim(),
                    category.trim(), status, String(address).trim(),
                    String(notes).trim(), req.params.id
                ],
                function (updateError) {
                    if (updateError) {
                        return res.status(500).json({
                            success: false,
                            message: "Erro ao atualizar fornecedor."
                        });
                    }

                    if (this.changes === 0) {
                        return res.status(404).json({
                            success: false,
                            message: "Fornecedor não encontrado."
                        });
                    }

                    res.json({
                        success: true,
                        message: "Fornecedor atualizado com sucesso!"
                    });
                }
            );
        }
    );
}

function deleteSupplier(req, res) {
    db.run(
        "DELETE FROM suppliers WHERE id = ?",
        [req.params.id],
        function (error) {
            if (error) {
                if (error.message.includes("FOREIGN KEY")) {
                    return res.status(409).json({
                        success: false,
                        message: "Fornecedor possui compras vinculadas e não pode ser excluído."
                    });
                }

                return res.status(500).json({
                    success: false,
                    message: "Erro ao excluir fornecedor."
                });
            }

            if (this.changes === 0) {
                return res.status(404).json({
                    success: false,
                    message: "Fornecedor não encontrado."
                });
            }

            res.json({
                success: true,
                message: "Fornecedor excluído com sucesso!"
            });
        }
    );
}

module.exports = {
    listSuppliers,
    getSupplier,
    createSupplier,
    updateSupplier,
    deleteSupplier
};