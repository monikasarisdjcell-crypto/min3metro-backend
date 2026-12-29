"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildCsv = buildCsv;
/**
 * Generator CSV aman dengan UTF-8 BOM + mitigasi CSV formula injection.
 */
function csvCell(value) {
    let str = String(value ?? "");
    if (/^[=+\-@\t\r]/.test(str)) {
        str = `'${str}`;
    }
    return `"${str.replace(/"/g, '""')}"`;
}
function buildCsv(headers, rows) {
    const lines = [
        headers.map(csvCell).join(","),
        ...rows.map((row) => row.map(csvCell).join(","))
    ];
    return "\uFEFF" + lines.join("\r\n");
}
//# sourceMappingURL=csv.js.map