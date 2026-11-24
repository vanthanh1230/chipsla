export const defaults = [{ below: 9900, credit: 2500 }, { below: 9950, credit: 1000 }];

export function compile(rules, consecutive = true) {
  if (!Array.isArray(rules) || !rules.length || rules.length > 16) throw Error("Use 1–16 tiers");
  const tiers = [...rules].sort((a, b) => a.below - b.below);
  for (const [i, { below, credit }] of tiers.entries()) {
    if (!Number.isInteger(below) || below < 1 || below > 10000 ||
        !Number.isInteger(credit) || credit < 1 || credit > (consecutive ? 5000 : 10000) ||
        (i && (below === tiers[i - 1].below || credit > tiers[i - 1].credit))) {
      throw Error("Use distinct thresholds and credits that increase as uptime falls");
    }
  }

  const nIn = 14;
  const gates = [];
  const add = (...gate) => gates.push(gate) + nIn + 1;
  const nand = (a, b) => add(0, a, b);
  const not = a => nand(a, a);
  const and = (a, b) => not(nand(a, b));
  const or = (a, b) => nand(not(a), not(b));
  const latch = consecutive ? add(1, 0) : 0;
  function below(threshold) {
    let result = 0;
    for (let bit = 0; bit < nIn; bit++) {
      const zero = not(bit + 2);
      result = threshold & (1 << bit) ? or(zero, result) : and(zero, result);
    }
    return result;
  }

  const limits = tiers.map(tier => below(tier.below));
  if (consecutive) gates[0][1] = limits.at(-1);
  const boosted = and(latch, limits.at(-1));
  const active = limits.map((limit, i) => i ? and(limit, not(limits[i - 1])) : limit);
  const outputs = Array.from({ length: 14 }, (_, bit) => {
    let base = 0;
    let doubled = 0;
    for (const [i, tier] of tiers.entries()) {
      if (tier.credit & (1 << bit)) base = or(base, active[i]);
      if ((tier.credit * 2) & (1 << bit)) doubled = or(doubled, active[i]);
    }
    return consecutive ? or(and(base, not(boosted)), and(doubled, boosted)) : base;
  });
  const inverted = outputs.map(not);
  inverted.forEach(not);

  const netlist = Uint8Array.from(gates.flatMap(([op, ...signals]) =>
    [op, ...signals.flatMap(signal => [signal >> 16, (signal >> 8) & 255, signal & 255])]));
  return { nIn, nOut: outputs.length, nState: Number(consecutive), gateCount: gates.length, netlist };
}

export function evaluate(circuit, uptime, previousBreach = false) {
  if (!Number.isInteger(uptime) || uptime < 0 || uptime > 10000) throw Error("Invalid uptime bps");
  const signals = [0, 1];
  for (let bit = 0; bit < circuit.nIn; bit++) signals.push((uptime >> bit) & 1);
  const data = circuit.netlist;
  const index = i => (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
  let next = null;
  for (let i = 0; i < data.length;) {
    const kind = data[i++];
    const a = index(i);
    i += 3;
    if (kind === 1) {
      next = a;
      signals.push(Number(previousBreach));
    } else {
      signals.push(1 - (signals[a] & signals[index(i)]));
      i += 3;
    }
  }
  const credit = signals.slice(-circuit.nOut).reduce((value, bit, i) => value | (bit << i), 0);
  return { credit, breached: next !== null && Boolean(signals[next]) };
}
