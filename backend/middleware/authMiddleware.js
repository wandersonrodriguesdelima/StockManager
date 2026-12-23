const { findSession } = require("../services/authService");

function getCookieToken(req) {
    const cookies = req.headers.cookie || "";

    const entry = cookies
        .split(";")
        .map(item => item.trim())
        .find(item => item.startsWith("stockmanager_session="));

    return entry
        ? entry.substring("stockmanager_session=".length)
        : null;
}

async function requireAuth(req, res, next) {
    try {
        const user = await findSession(getCookieToken(req));

        if (!user) {
            if (req.originalUrl.startsWith("/api/")) {
                return res.status(401).json({
                    success: false,
                    message: "Autenticação necessária."
                });
            }

            return res.redirect("/html/login.html");
        }

        req.user = user;
        return next();
    } catch (error) {
        console.error("Erro ao verificar autenticação:", error);

        return res.status(500).json({
            success: false,
            message: "Erro ao verificar sessão."
        });
    }
}

module.exports = { requireAuth };