import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { attest, measure, typedMeasurement } from "./measurement.mjs";

const [file, mode] = process.argv.slice(2);
const config = JSON.parse(readFileSync(file, "utf8"));
const metrics = config.agreedMeasurement ?? await measure(config);
const data = typedMeasurement(config.chainId, config.bond, config.period, metrics);
if (mode === "--ledger") {
  if (!config.agreedMeasurement) throw Error("Supply agreedMeasurement after reviewing independent probe results");
  const signed = await attest(data, value => execFileSync(
    "cast", ["wallet", "sign", "--data", "--ledger", JSON.stringify(value)],
    { encoding: "utf8", stdio: ["inherit", "pipe", "inherit"] }
  ));
  console.log(JSON.stringify(signed, null, 2));
} else {
  if (mode) throw Error("Unknown signing option");
  console.log(JSON.stringify(data, null, 2));
}
