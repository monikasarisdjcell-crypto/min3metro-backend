"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createRepositories = createRepositories;
const env_1 = require("../config/env");
const mockRepositories_1 = require("./mock/mockRepositories");
const mysqlRepositories_1 = require("./mysql/mysqlRepositories");
function createRepositories() {
    if (env_1.env.DB_DRIVER === "mysql") {
        return (0, mysqlRepositories_1.createMysqlRepositories)();
    }
    return (0, mockRepositories_1.createMockRepositories)();
}
//# sourceMappingURL=index.js.map