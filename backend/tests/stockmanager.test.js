const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { once } = require("node:events");

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "stockmanager-tests-"));

process.env.STOCKMANAGER_DB_PATH = path.join(tempDir, "test.db");
process.env.PORT = "0";

const { app, startServer } = require("../index");
const { db } = require("../database/database");
const { hashPassword, verifyPassword } = require("../services/authService");

let server;
let baseUrl;
let productId;
let purchaseId;
let saleId;
let supplierId;
let linkedSupplierId;
let sessionCookie;

async function request(route, options = {}) {
    const response = await fetch(`${baseUrl}${route}`, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            ...(sessionCookie ? { Cookie: sessionCookie } : {}),
            ...(options.headers || {})
        }
    });

    const body = await response.json();
    return {
        status: response.status,
        body,
        cookie: response.headers.get("set-cookie")?.split(";")[0]
    };
}

function post(route, data) {
    return request(route, {
        method: "POST",
        body: JSON.stringify(data)
    });
}

before(async () => {
    server = await startServer();
    await once(server, "listening");
    baseUrl = `http://127.0.0.1:${server.address().port}`;
    const passwordHash = await hashPassword("TesteStockManager2026!");
    await new Promise((resolve, reject) => {
        db.run(
            "INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)",
            ["Administrador Teste", "admin@stockmanager.test", passwordHash, "admin"],
            error => error ? reject(error) : resolve()
        );
    });
});

after(async () => {
    if (server) {
        await new Promise(resolve => server.close(resolve));
    }

    await new Promise((resolve, reject) => {
        db.close(error => error ? reject(error) : resolve());
    });

    fs.rmSync(tempDir, { recursive: true, force: true });
});

test("Fluxo completo do StockManager", async t => {
    await t.test("API responde e banco temporário está funcionando", async () => {
        const result = await request("/api/health");
        console.log("RESPOSTA DO LOGIN:", result.status, result.body);
        assert.equal(result.status, 200);
        assert.equal(result.body.success, true);
        assert.equal(result.body.status, "online");
    });

    await t.test("API bloqueia acesso sem autenticação", async () => {
        const response = await fetch(`${baseUrl}/api/products`);
        assert.equal(response.status, 401);
    });

    await t.test("Login cria sessão válida para os testes", async () => {
        const result = await post("/api/auth/login", {
            email: "admin@stockmanager.test",
            password: "TesteStockManager2026!"
        });

        console.log("RESPOSTA DO LOGIN:", result.status, result.body);
        assert.equal(result.status, 200);
        assert.equal(result.body.success, true);
        assert.ok(result.cookie);

        sessionCookie = result.cookie;

        const session = await request("/api/auth/me");
        assert.equal(session.status, 200);
        assert.equal(session.body.user.email, "admin@stockmanager.test");
    });
    await t.test("Listagem inicial de fornecedores", async () => {
        const result = await request("/api/suppliers");
        console.log("RESPOSTA DO LOGIN:", result.status, result.body);
        assert.equal(result.status, 200);
        assert.equal(result.body.success, true);
        assert.ok(Array.isArray(result.body.suppliers));
    });

    await t.test("Cadastro de fornecedor", async () => {
        const result = await post("/api/suppliers", {
            name: "Fornecedor API Teste",
            cnpj: "98.765.432/0001-10",
            phone: "(11) 99999-0000",
            email: "teste@fornecedor.com",
            category: "Hardware",
            status: "Ativo",
            address: "Rua de Teste, 100",
            notes: "Cadastro automatizado"
        });

        assert.equal(result.status, 201);
        assert.equal(result.body.success, true);
        supplierId = result.body.supplierId;
        assert.ok(supplierId > 0);
    });

    await t.test("Consulta de fornecedor cadastrado", async () => {
        const result = await request(`/api/suppliers/${supplierId}`);
        console.log("RESPOSTA DO LOGIN:", result.status, result.body);
        assert.equal(result.status, 200);
        assert.equal(result.body.success, true);
        assert.equal(result.body.supplier.name, "Fornecedor API Teste");
        assert.equal(result.body.supplier.category, "Hardware");
    });

    await t.test("Bloqueio de CNPJ duplicado", async () => {
        const result = await post("/api/suppliers", {
            name: "Fornecedor Duplicado",
            cnpj: "98.765.432/0001-10",
            phone: "(11) 98888-0000",
            email: "duplicado@fornecedor.com",
            category: "Hardware"
        });

        assert.equal(result.status, 409);
    });

    await t.test("Bloqueio de cadastro incompleto", async () => {
        const result = await post("/api/suppliers", {
            name: "Fornecedor Incompleto"
        });

        assert.equal(result.status, 400);
    });

    await t.test("Atualização de fornecedor", async () => {
        const result = await request(`/api/suppliers/${supplierId}`, {
            method: "PUT",
            body: JSON.stringify({
                name: "Fornecedor API Teste Atualizado",
                cnpj: "98.765.432/0001-10",
                phone: "(11) 97777-0000",
                email: "atualizado@fornecedor.com",
                category: "Periféricos",
                status: "Ativo",
                address: "Rua Atualizada, 200",
                notes: "Dados atualizados"
            })
        });

        console.log("RESPOSTA DO LOGIN:", result.status, result.body);
        assert.equal(result.status, 200);
        assert.equal(result.body.success, true);

        const updated = await request(`/api/suppliers/${supplierId}`);
        assert.equal(updated.body.supplier.name, "Fornecedor API Teste Atualizado");
        assert.equal(updated.body.supplier.phone, "(11) 97777-0000");
    });

    await t.test("Cadastro de produto", async () => {
        const result = await post("/api/products", {
            name: "Notebook Teste",
            sku: "TESTE-001",
            category: "Informática",
            purchase_price: 100,
            sale_price: 150,
            quantity: 10,
            minimum_stock: 2
        });

        assert.equal(result.status, 201);
        assert.equal(result.body.success, true);
        productId = result.body.productId;
        assert.ok(productId > 0);
    });

    await t.test("Bloqueio de SKU duplicado", async () => {
        const result = await post("/api/products", {
            name: "Produto Duplicado",
            sku: "TESTE-001",
            purchase_price: 50,
            sale_price: 80
        });

        assert.equal(result.status, 409);
    });

    await t.test("Consulta do produto cadastrado", async () => {
        const result = await request(`/api/products/${productId}`);
        console.log("RESPOSTA DO LOGIN:", result.status, result.body);
        assert.equal(result.status, 200);
        assert.equal(result.body.product.quantity, 10);
    });

    await t.test("Cadastro de compra", async () => {
        const result = await post("/api/purchases", {
            supplier: "Fornecedor de Teste",
            product_id: productId,
            quantity: 5,
            unit_cost: 4
        });

        assert.equal(result.status, 201);
        assert.equal(result.body.success, true);
        purchaseId = result.body.purchaseId;
        assert.ok(purchaseId > 0);
    });

    await t.test("Fornecedor vinculado a compra não pode ser excluído", async () => {
        const listing = await request("/api/suppliers");
        assert.equal(listing.status, 200);

        const linked = listing.body.suppliers.find(
            supplier => supplier.name === "Fornecedor de Teste"
        );

        assert.ok(linked, "Fornecedor da compra deveria existir.");
        linkedSupplierId = linked.id;

        const result = await request(`/api/suppliers/${linkedSupplierId}`, {
            method: "DELETE"
        });

        assert.equal(result.status, 409);
    });

    await t.test("Recebimento parcial da compra", async () => {
        const result = await post(`/api/purchases/${purchaseId}/receive`, {
            quantity: 3
        });

        console.log("RESPOSTA DO LOGIN:", result.status, result.body);
        assert.equal(result.status, 200);
        assert.equal(result.body.status, "partial");
        assert.equal(result.body.remaining, 2);
    });

    await t.test("Recebimento final da compra", async () => {
        const result = await post(`/api/purchases/${purchaseId}/receive`, {
            quantity: 2
        });

        console.log("RESPOSTA DO LOGIN:", result.status, result.body);
        assert.equal(result.status, 200);
        assert.equal(result.body.status, "received");
        assert.equal(result.body.remaining, 0);

        const product = await request(`/api/products/${productId}`);
        assert.equal(product.body.product.quantity, 15);
    });

    await t.test("Bloqueio de recebimento acima do restante", async () => {
        const result = await post(`/api/purchases/${purchaseId}/receive`, {
            quantity: 1
        });

        assert.equal(result.status, 400);
    });

    await t.test("Cadastro de venda concluída", async () => {
        const result = await post("/api/sales", {
            customer: "Cliente de Teste",
            product_id: productId,
            quantity: 2,
            unit_price: 10,
            payment_method: "dinheiro",
            status: "completed"
        });

        assert.equal(result.status, 201);
        assert.equal(result.body.total, 20);
        saleId = result.body.saleId;

        const product = await request(`/api/products/${productId}`);
        assert.equal(product.body.product.quantity, 13);
    });

    await t.test("Relatórios apresentam os valores esperados", async () => {
        const result = await request("/api/reports?days=30");

        console.log("RESPOSTA DO LOGIN:", result.status, result.body);
        assert.equal(result.status, 200);
        assert.equal(result.body.success, true);
        assert.equal(result.body.metrics.revenue, 20);
        assert.equal(result.body.metrics.sales, 1);
        assert.equal(result.body.metrics.purchases, 20);
    });

    await t.test("Cancelamento da venda restaura estoque", async () => {
        const result = await post(`/api/sales/${saleId}/cancel`, {});

        console.log("RESPOSTA DO LOGIN:", result.status, result.body);
        assert.equal(result.status, 200);
        assert.equal(result.body.success, true);

        const product = await request(`/api/products/${productId}`);
        assert.equal(product.body.product.quantity, 15);
    });

    await t.test("Bloqueio de cancelamento duplicado", async () => {
        const result = await post(`/api/sales/${saleId}/cancel`, {});
        assert.equal(result.status, 409);
    });

    await t.test("Entrada manual de estoque", async () => {
        const result = await post("/api/movements", {
            product_id: productId,
            type: "entry",
            quantity: 4,
            reason: "Reposição de teste",
            responsible: "Funcionário Teste"
        });

        assert.equal(result.status, 201);
    });

    await t.test("Saída manual de estoque", async () => {
        const result = await post("/api/movements", {
            product_id: productId,
            type: "exit",
            quantity: 3,
            reason: "Saída de teste",
            responsible: "Funcionário Teste"
        });

        assert.equal(result.status, 201);

        const product = await request(`/api/products/${productId}`);
        assert.equal(product.body.product.quantity, 16);
    });

    await t.test("Bloqueio de saída acima do estoque", async () => {
        const result = await post("/api/movements", {
            product_id: productId,
            type: "exit",
            quantity: 100,
            reason: "Teste de estoque insuficiente",
            responsible: "Funcionário Teste"
        });

        assert.equal(result.status, 400);
    });

    await t.test("Resumo das movimentações", async () => {
        const result = await request("/api/movements/summary");

        console.log("RESPOSTA DO LOGIN:", result.status, result.body);
        assert.equal(result.status, 200);
        assert.equal(result.body.success, true);
        assert.equal(result.body.summary.entries, 11);
        assert.equal(result.body.summary.exits, 5);
        assert.equal(result.body.summary.balance, 6);
    });

    await t.test("Produto com histórico não pode ser excluído", async () => {
        const result = await request(`/api/products/${productId}`, {
            method: "DELETE"
        });

        assert.equal(result.status, 409);
    });

    await t.test("Listagens de produtos, compras, vendas e movimentações", async () => {
        const endpoints = [
            "/api/products",
            "/api/purchases",
            "/api/sales",
            "/api/movements"
        ];

        for (const endpoint of endpoints) {
            const result = await request(endpoint);
            assert.equal(result.status, 200, endpoint);
            assert.equal(result.body.success, true, endpoint);
        }
    });

    await t.test("Exclusão de fornecedor sem compras vinculadas", async () => {
        const result = await request(`/api/suppliers/${supplierId}`, {
            method: "DELETE"
        });

        console.log("RESPOSTA DO LOGIN:", result.status, result.body);
        assert.equal(result.status, 200);
        assert.equal(result.body.success, true);
    });

    await t.test("Fornecedor excluído retorna 404", async () => {
        const result = await request(`/api/suppliers/${supplierId}`);
        assert.equal(result.status, 404);
    });
});
