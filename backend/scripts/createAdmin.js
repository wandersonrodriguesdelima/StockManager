const { db, initializeDatabase } = require("../database/database");
const { migrate } = require("../database/migrations");
const { hashPassword } = require("../services/authService");

function countUsers() {
    return new Promise((resolve, reject) => {
        db.get("SELECT COUNT(*) AS total FROM users", [], (error, row) => {
            if (error) return reject(error);
            resolve(row.total);
        });
    });
}

function createAdmin(name, email, passwordHash) {
    return new Promise((resolve, reject) => {
        db.run(
            `INSERT INTO users (name, email, password, role)
             VALUES (?, ?, ?, 'admin')`,
            [name, email, passwordHash],
            function (error) {
                if (error) return reject(error);
                resolve(this.lastID);
            }
        );
    });
}

async function main() {
    try {
        const name = process.env.STOCKMANAGER_ADMIN_NAME?.trim();
        const email = process.env.STOCKMANAGER_ADMIN_EMAIL?.trim().toLowerCase();
        const password = process.env.STOCKMANAGER_ADMIN_PASSWORD;
        const confirmation = process.env.STOCKMANAGER_ADMIN_PASSWORD_CONFIRM;

        if (!name || !email || !password || !confirmation) {
            throw new Error("Dados incompletos. Execute pelo PowerShell.");
        }

        if (!email.includes("@")) {
            throw new Error("E-mail inválido.");
        }

        if (password.length < 12) {
            throw new Error("A senha precisa ter pelo menos 12 caracteres.");
        }

        if (password !== confirmation) {
            throw new Error("As senhas não coincidem.");
        }

        await initializeDatabase();
        await migrate();

        const total = await countUsers();

        if (total > 0) {
            throw new Error("Já existem usuários cadastrados. Nenhum usuário foi criado.");
        }

        const passwordHash = await hashPassword(password);
        const id = await createAdmin(name, email, passwordHash);

        console.log("\nAdministrador criado com sucesso!");
        console.log(`ID: ${id}`);
        console.log(`E-mail: ${email}`);
        console.log("Perfil: administrador");
        console.log("Senha armazenada com hash seguro.");
    } finally {
        db.close();
    }
}

main().catch(error => {
    console.error("\nErro:", error.message);
    process.exitCode = 1;
});
