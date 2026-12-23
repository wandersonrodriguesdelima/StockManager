const { db } = require("./database");

function ensureColumn(table, column, definition) {
    return new Promise((resolve, reject) => {
        db.all(`PRAGMA table_info(${table})`, [], (error, columns) => {
            if (error) return reject(error);

            if (columns.some(item => item.name === column)) {
                return resolve();
            }

            db.run(
                `ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`,
                error => error ? reject(error) : resolve()
            );
        });
    });
}

function runMigration(sql) {
    return new Promise((resolve, reject) => {
        db.run(sql, error => error ? reject(error) : resolve());
    });
}

async function migrate() {
    await ensureColumn("sales", "customer", "TEXT");
    await ensureColumn("sales", "notes", "TEXT");
    await ensureColumn("movements", "responsible", "TEXT");
    await ensureColumn("movements", "reason", "TEXT");

    await ensureColumn("suppliers", "category", "TEXT");
    await ensureColumn("suppliers", "status", "TEXT NOT NULL DEFAULT 'Ativo'");
    await ensureColumn("suppliers", "address", "TEXT");
    await ensureColumn("suppliers", "notes", "TEXT");

    await runMigration(`
        CREATE TABLE IF NOT EXISTS sessions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            token_hash TEXT NOT NULL UNIQUE,
            expires_at DATETIME NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )
    `);

    await runMigration(`
        CREATE INDEX IF NOT EXISTS idx_sessions_token_hash
        ON sessions(token_hash)
    `);
}

module.exports = { migrate };
