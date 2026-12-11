import mysql, { Pool } from "mysql2/promise";
import { ragConfig } from "./config";

const globalForDb = globalThis as unknown as { __milkyPool?: Pool };

export function getPool(): Pool {
  if (!globalForDb.__milkyPool) {
    const c = ragConfig.mysql;
    globalForDb.__milkyPool = mysql.createPool({
      host: c.host,
      port: c.port,
      user: c.user,
      password: c.password,
      database: c.database,
      charset: "utf8mb4",
      waitForConnections: true,
      connectionLimit: 8,
      decimalNumbers: true,
    });
  }
  return globalForDb.__milkyPool;
}
