import { buildApp } from "./app";
import { closeMysqlPool } from "./config/db";
import { env } from "./config/env";
import { ensureUploadDir } from "./utils/upload";

async function start(): Promise<void> {
  await ensureUploadDir();

  const app = await buildApp();

  const shutdown = async (signal: string) => {
    app.log.info(`Menerima sinyal ${signal}, menutup server...`);
    await app.close();
    await closeMysqlPool();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  await app.listen({
    port: env.PORT,
    host: env.HOST
  });

  app.log.info(
    `Server MIN 3 Metro aktif di http://${env.HOST}:${env.PORT} (DB_DRIVER=${env.DB_DRIVER})`
  );
}

start().catch((err) => {
  console.error("Gagal menjalankan server:", err);
  process.exit(1);
});

