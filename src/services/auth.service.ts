import bcrypt from "bcrypt";
import jwt, { JwtPayload } from "jsonwebtoken";
import crypto from "crypto";
import { findUserByEmail } from "../repositories/auth.repository";
import { AppError } from "../utils/app-error";
import { env } from "../config/env";
import { pool } from "../config/database";
import type { PoolClient } from "pg";
interface LoginInput {
  email: string;
  password: string;
}
interface RegisterInput {
  name: string;
  email: string;
  phone: string;
  password: string;
}
type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  token_version: number;
  must_change_password: boolean;
};

const hashToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

async function issueSession(client: PoolClient, user: SessionUser) {
  const claims = { userId: user.id, role: user.role, version: user.token_version };
  const accessToken = jwt.sign(claims, env.JWT_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions["expiresIn"],
  });
  const refreshToken = jwt.sign(claims, env.JWT_REFRESH_SECRET, {
    jwtid: crypto.randomUUID(),
    expiresIn: env.JWT_REFRESH_EXPIRES_IN as jwt.SignOptions["expiresIn"],
  });
  const decoded = jwt.decode(refreshToken) as JwtPayload;
  await client.query(
    "INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, to_timestamp($3))",
    [user.id, hashToken(refreshToken), decoded.exp]
  );
  return {
    user: { id: user.id, name: user.name, email: user.email, role: user.role, mustChangePassword: user.must_change_password },
    accessToken,
    refreshToken,
  };
}

async function sessionTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export const loginUser = async ({ email, password }: LoginInput) => {
  const user = await findUserByEmail(email.trim().toLowerCase());
  if (!user || !await bcrypt.compare(password, user.password_hash)) {
    throw new AppError("Invalid email or password", 401, "INVALID_CREDENTIALS");
  }
  return sessionTransaction(async client => {
    const { rows } = await client.query(
      "SELECT id, name, email, role, token_version, must_change_password FROM users WHERE id = $1 AND token_version = $2 FOR SHARE",
      [user.id, user.token_version]
    );
    if (!rows[0]) throw new AppError("Invalid email or password", 401, "INVALID_CREDENTIALS");
    return issueSession(client, rows[0]);
  });
};

export const registerUser = async ({
  name,
  email,
  phone,
  password,
}: RegisterInput) => {
  const normalizedEmail = email.trim().toLowerCase();
  const existingUser = await findUserByEmail(normalizedEmail);
  if (existingUser) {
    throw new AppError(
      "Email is already registered",
      409,
      "EMAIL_ALREADY_EXISTS"
    );
  }
  const passwordHash = await bcrypt.hash(password, 12);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const userResult = await client.query(
      `INSERT INTO users (name, email, password_hash, role)
    VALUES($1, $2, $3, $4)
    RETURNING id, name, email, role`,
      [name.trim(), normalizedEmail, passwordHash, "patient"]
    );
    const user = userResult.rows[0];
    await client.query(
      `INSERT INTO patients (user_id, phone)
    VALUES ($1, $2)`,
      [user.id, phone.trim()]
    );
    await client.query("COMMIT");
    return user;
  } catch (error) {
    await client.query("ROLLBACK");
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "23505"
    ) {
      throw new AppError(
        "Email is already registered",
        409,
        "EMAIL_ALREADY_EXISTS"
      );
    }
    throw error;
  } finally {
    client.release();
  }
};
export const logoutUser = async (token?: string) => {
  if(!token) return;
  await pool.query(
    `UPDATE refresh_tokens
    SET revoked_at = NOW()
    WHERE token_hash = $1
    AND revoked_at IS NULL`,
    [hashToken(token)]
  );
};
export const refreshUserToken = async (token?: string) => {
  const invalid = () => new AppError("Refresh token is invalid or expired", 401, "INVALID_REFRESH_TOKEN");
  let decoded: JwtPayload;
  try {
    if (!token) throw invalid();
    const verified = jwt.verify(token, env.JWT_REFRESH_SECRET);
    if (typeof verified === "string" || typeof verified.userId !== "string") throw invalid();
    decoded = verified;
  } catch {
    throw invalid();
  }

  return sessionTransaction(async client => {
    const { rows: [user] } = await client.query(
      "SELECT id, name, email, role, token_version, must_change_password FROM users WHERE id = $1 FOR SHARE",
      [decoded.userId]
    );
    if (!user || user.role !== decoded.role || user.token_version !== (decoded.version ?? 0)) throw invalid();

    const consumed = await client.query(
      "UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND token_hash = $2 AND revoked_at IS NULL AND expires_at > NOW() RETURNING id",
      [user.id, hashToken(token)]
    );
    if (!consumed.rowCount) throw invalid();
    return issueSession(client, user);
  });
};

export async function changeUserPassword(userId: string, version: number, current: string, replacement: string) {
  const { rows: [user] } = await pool.query(
    "SELECT password_hash FROM users WHERE id = $1 AND token_version = $2",
    [userId, version]
  );
  if (!user || !await bcrypt.compare(current, user.password_hash)) {
    throw new AppError("Current password is incorrect", 400, "INVALID_CURRENT_PASSWORD");
  }
  if (await bcrypt.compare(replacement, user.password_hash)) {
    throw new AppError("Choose a password different from your current one", 400, "PASSWORD_UNCHANGED");
  }
  const replacementHash = await bcrypt.hash(replacement, 12);
  return sessionTransaction(async client => {
    const { rows: [updated] } = await client.query(
      "UPDATE users SET password_hash = $1, must_change_password = FALSE, token_version = token_version + 1 WHERE id = $2 AND token_version = $3 AND password_hash = $4 RETURNING id, name, email, role, token_version, must_change_password",
      [replacementHash, userId, version, user.password_hash]
    );
    if (!updated) throw new AppError("Password or session changed. Sign in again.", 401, "INVALID_TOKEN");
    await client.query("UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL", [userId]);
    return issueSession(client, updated);
  });
}
