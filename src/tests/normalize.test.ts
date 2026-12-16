import { expect, test } from "bun:test";
import { semanticDiff } from "../drift";
import { driftReference, normalize } from "../normalize";

// 取自 Surge UI 保存前后的真实差异
const handWritten = `# 注释
[General]
loglevel = notify
ipv6 = false

[Proxy Group]
📍 Regions = select, hidden = 1, "🌀 HK", "🌀 SG"
Pool = smart, hidden = 1, include-other-group = "🇭🇰 HK | A"
Mix = select, include-other-group = "📍 Regions, AllProxies"

[Rule]
RULE-SET, https://x/ArcDia.list, Arc & Dia, extended-matching
FINAL, 🟢 Final, dns-failed

[Script]
`;
const uiSaved = `[General]
ipv6 = false
loglevel = notify

[Proxy Group]
📍 Regions = select, "🌀 HK", "🌀 SG", hidden=1
Pool = smart, hidden=1, include-other-group=🇭🇰 HK | A
Mix = select, include-other-group="📍 Regions,AllProxies"

[Rule]
RULE-SET,https://x/ArcDia.list,"Arc & Dia",extended-matching
FINAL,🟢 Final,dns-failed
`;

test("UI 改写前后语义相等", () => {
  expect(normalize(uiSaved)).toBe(normalize(handWritten));
});

test("规则尾部参数的先后、段的位置不算语义差异", () => {
  const a = "[General]\nipv6 = false\n\n[Tailscale t]\nx = 1\n\n[Rule]\nRULE-SET, https://x/AI.list, AI, no-resolve, extended-matching\n";
  const b = "[Tailscale t]\nx = 1\n\n[General]\nipv6 = false\n\n[Rule]\nRULE-SET,https://x/AI.list,AI,extended-matching,no-resolve\n";
  expect(normalize(b)).toBe(normalize(a));
  // 策略不是尾部参数，换了策略仍算不同
  expect(normalize(a.replace("AI, no-resolve", "DIRECT, no-resolve"))).not.toBe(normalize(a));
});

test("规则或成员顺序变化视为不同", () => {
  const rules = handWritten.replace(/(RULE-SET.*)\n(FINAL.*)/, "$2\n$1");
  const members = handWritten.replace('"🌀 HK", "🌀 SG"', '"🌀 SG", "🌀 HK"');
  expect(normalize(rules)).not.toBe(normalize(handWritten));
  expect(normalize(members)).not.toBe(normalize(handWritten));
});

test("保留 #! 指令", () => {
  expect(normalize("#!MANAGED-CONFIG https://x\n[General]\na = 1")).toContain("#!MANAGED-CONFIG https://x");
});

test("漂移：UI 只改格式不算，语义变化算；无基准时与本次渲染比较", () => {
  const changed = handWritten.replace("loglevel = notify", "loglevel = verbose");
  expect(driftReference(uiSaved, handWritten, "")).toBeUndefined();
  expect(driftReference(changed, handWritten, "")).toBe(handWritten);
  expect(driftReference(uiSaved, undefined, handWritten)).toBeUndefined();
  expect(driftReference(changed, undefined, handWritten)).toBe(handWritten);
});

test("semanticDiff 忽略格式差异，只列语义差异", () => {
  expect(semanticDiff("[General]\na = 1\nb = 2\n", "[General]\nb=2\n# x\na=1\n", "A", "B")).toBe("");
  const d = semanticDiff("[General]\na = 1\n", "[General]\na = 2\n", "A", "B");
  expect(d).toContain("-a=1");
  expect(d).toContain("+a=2");
});
