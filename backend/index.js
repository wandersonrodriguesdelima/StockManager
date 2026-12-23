require("dotenv").config();

const express = require("express");
const path = require("path");

const { initializeDatabase } = require("./database/database");
const { migrate } = require("./database/migrations");

const productRoutes = require("./routes/productRoutes");
const purchaseRoutes = require("./routes/purchaseRoutes");
const reportsRoutes = require("./routes/reportsRoutes");
const movementRoutes = require("./routes/movementRoutes");
const salesRoutes = require("./routes/salesRoutes");
const supplierRoutes = require("./routes/supplierRoutes");
const authRoutes = require("./routes/authRoutes");

const { requireAuth } = require("./middleware/authMiddleware");

const app = express();
const PORT = process.env.PORT || 3000;
const htmlDirectory = path.join(__dirname, "..", "html");

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Autenticação: login, logout e consulta da sessão são públicos.
app.use("/api/auth", authRoutes);

// Endpoints públicos de verificação.
app.get("/api", (req, res) => {
    res.json({
        success: true,
        message: "API StockManager funcionando!",
        version: "1.0.0"
    });
});

app.get("/api/health", (req, res) => {
    res.json({
        success: true,
        status: "online",
        system: "StockManager"
    });
});

// Todas as demais APIs exigem sessão válida.
app.use("/api", requireAuth);

app.use("/api/products", productRoutes);
app.use("/api/reports", reportsRoutes);
app.use("/api/movements", movementRoutes);
app.use("/api/sales", salesRoutes);
app.use("/api/purchases", purchaseRoutes);
app.use("/api/suppliers", supplierRoutes);

// A página de login é pública; as demais páginas HTML exigem sessão.
app.use("/html", (req, res, next) => {
    const isHtmlPage = /\.html$/i.test(req.path);
    const isLoginPage = req.path.toLowerCase() === "/login.html";

    if (!isHtmlPage || isLoginPage) {
        return next();
    }

    return requireAuth(req, res, next);
});

// Servir somente os arquivos da pasta HTML, sem expor o backend.
app.use(
    "/html",
    express.static(htmlDirectory, {
        dotfiles: "deny",
        index: false
    })
);

app.get("/", (req, res) => {
    res.redirect("/html/login.html");
});

async function startServer() {
    await initializeDatabase();
    await migrate();

    return app.listen(PORT, () => {
        console.log("STOCKMANAGER INICIADO COM SUCESSO");
        console.log(`Servidor: http://localhost:${PORT}`);
    });
}

if (require.main === module) {
    startServer().catch(error => {
        console.error("Erro ao iniciar o StockManager:", error);
        process.exit(1);
    });
}

module.exports = { app, startServer };