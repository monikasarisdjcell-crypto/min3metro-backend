import { env } from "../config/env";
import { Repositories } from "../types/repositories";
import { createMockRepositories } from "./mock/mockRepositories";
import { createMysqlRepositories } from "./mysql/mysqlRepositories";

export function createRepositories(): Repositories {
  if (env.DB_DRIVER === "mysql") {
    return createMysqlRepositories();
  }
  return createMockRepositories();
}

