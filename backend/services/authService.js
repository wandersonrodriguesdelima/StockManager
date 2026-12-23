const crypto = require("node:crypto");
const { promisify } = require("node:util");
const { db } = require("../database/database");

const scrypt = promisify(crypto.scrypt);
const SESSION_DURATION_HOURS = 8;

function dbRun(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function (error) {
            if (error) return reject(error);
            resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function dbGet(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.get(sql, params, (error, row) => {
            if (error) return reject(error);
            resolve(row);
        });
    });
}

async function hashPassword(password) {
    const salt = crypto.randomBytes(16);
    const derivedKey = await scrypt(password, salt, 64);

    return `scrypt$${salt.toString("hex")}$${derivedKey.toString("hex")}`;
}

async function verifyPassword(password, storedHash) {
    try {
        const [algorithm, saltHex, keyHex] = storedHash.split("$");

        if (algorithm !== "scrypt" || !saltHex || !keyHex) {
            return false;
        }

        const salt = Buffer.from(saltHex, "hex");
        const originalKey = Buffer.from(keyHex, "hex");

        if (salt.length !== 16 || originalKey.length !== 64) {
            return false;
        }

        const derivedKey = await scrypt(password, salt, 64);

        return crypto.timingSafeEqual(originalKey, derivedKey);
    } catch {
        return false;
    }
}

function hashSessionToken(token) {
    return crypto.createHash("sha256").update(token).digest("hex");
}

async function createSession(userId) {
    const token = crypto.randomBytes(32).toString("hex");
    const tokenHash = hashSessionToken(token);

    await dbRun(
        `INSERT INTO sessions (user_id, token_hash, expires_at)
         VALUES (?, ?, datetime('now', '+${SESSION_DURATION_HOURS} hours'))`,
        [userId, tokenHash]
    );

    return token;
}

async function findSession(token) {
    if (!token || !/^[a-f0-9]{64}$/i.test(token)) {
        return null;
    }

    const tokenHash = hashSessionToken(token);

    return dbGet(
        `SELECT users.id, users.name, users.email, users.role
         FROM sessions
         INNER JOIN users ON users.id = sessions.user_id
         WHERE sessions.token_hash = ?
         AND sessions.expires_at > CURRENT_TIMESTAMP`,
        [tokenHash]
    );
}

async function revokeSession(token) {
    if (!token || !/^[a-f0-9]{64}$/i.test(token)) {
        return;
    }

    await dbRun(
        "DELETE FROM sessions WHERE token_hash = ?",
        [hashSessionToken(token)]
    );
}

module.exports = {
    hashPassword,
    verifyPassword,
    createSession,
    findSession,
    revokeSession,
    SESSION_DURATION_HOURS
};
