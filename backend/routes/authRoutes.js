const express = require("express");
const router = express.Router();

const {
    verifyPassword,
    createSession,
    findSession,
    revokeSession,
    SESSION_DURATION_HOURS
} = require("../services/authService");

const { db } = require("../database/database");

function getUserByEmail(email) {
    return new Promise((resolve, reject) => {
        db.get(
            "SELECT id, name, email, password, role FROM users WHERE email = ?",
            [email],
            (error, user) => {
                if (error) return reject(error);
                resolve(user);
            }
        );
    });
}

function getCookieToken(req) {
    const cookies = req.headers.cookie || "";
    const entry = cookies
        .split(";")
        .map(item => item.trim())
        .find(item => item.startsWith("stockmanager_session="));

    return entry ? entry.substring("stockmanager_session=".length) : null;
}

function setSessionCookie(res, token) {
    const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";

    res.setHeader(
        "Set-Cookie",
        `stockmanager_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_DURATION_HOURS * 60 * 60}${secure}`
    );
}

function clearSessionCookie(res) {
    const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";

    res.setHeader(
        "Set-Cookie",
        `stockmanager_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secure}`
    );
}

router.post("/login", async (req, res) => {
    try {
        const email = String(req.body.email || "").trim().toLowerCase();
        const password = String(req.body.password || "");

        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: "Informe e-mail e senha."
            });
        }

        const user = await getUserByEmail(email);

        if (!user || !(await verifyPassword(password, user.password))) {
            return res.status(401).json({
                success: false,
                message: "E-mail ou senha inválidos."
            });
        }

        const token = await createSession(user.id);
        setSessionCookie(res, token);

        return res.json({
            success: true,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role
            }
        });
    } catch (error) {
        console.error("Erro no login:", error);

        return res.status(500).json({
            success: false,
            message: "Não foi possível realizar o login."
        });
    }
});

router.post("/logout", async (req, res) => {
    try {
        await revokeSession(getCookieToken(req));
        clearSessionCookie(res);

        return res.json({ success: true });
    } catch (error) {
        console.error("Erro no logout:", error);

        return res.status(500).json({
            success: false,
            message: "Não foi possível encerrar a sessão."
        });
    }
});

router.get("/me", async (req, res) => {
    try {
        const user = await findSession(getCookieToken(req));

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "Sessão não autenticada."
            });
        }

        return res.json({
            success: true,
            user
        });
    } catch (error) {
        console.error("Erro ao consultar sessão:", error);

        return res.status(500).json({
            success: false,
            message: "Não foi possível consultar a sessão."
        });
    }
});

module.exports = router;
