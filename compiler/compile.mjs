import { readFileSync } from "node:fs";
import { compile, defaults } from "../web/compiler.mjs";
const rules = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], "utf8")) : defaults;
const result = compile(rules, !process.argv.includes("--stateless"));
console.log(JSON.stringify({ ...result, netlist: "0x" + Buffer.from(result.netlist).toString("hex") }, null, 2));
