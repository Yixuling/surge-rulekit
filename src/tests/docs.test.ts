// 文档里写死的数字与版本，须与配置一致：模板改了而文档没跟上时在这里报错
import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { readTemplate, ROOT } from "../template";

const read = (path: string) => readFileSync(join(ROOT, path), "utf8");

test("README 写的服务分流组数量与模板一致", () => {
  const n = readTemplate().split("\n").filter((l) => !l.startsWith("#") && l.includes("category = 🧩 Services")).length;
  const readme = read("README.md");
  const claims = [...readme.matchAll(/服务分流组 × (\d+)|(\d+) 个服务分流组/g)].map((m) => Number(m[1] ?? m[2]));
  expect(claims.length, "README 里找不到服务分流组数量").toBeGreaterThan(0);
  for (const c of claims) expect(c, "README 的服务分流组数量").toBe(n);
});

test("维护文档写的图标数量与 icons/ 一致", () => {
  const n = readdirSync(join(ROOT, "icons")).filter((f) => f.endsWith(".png")).length;
  expect(read("docs/template.md")).toContain(`${n} 个策略组图标`);
});

// 版本号按段比较
const cmp = (a: string, b: string) => {
  const [x, y] = [a.split(".").map(Number), b.split(".").map(Number)];
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
};

test("模板头部的建议版本不低于模板与规则集注释里要求的版本", () => {
  const template = readTemplate();
  const header = template.match(/建议版本：Surge Mac ([\d.]+)\+ \/ iOS ([\d.]+)\+/);
  expect(header, "模板头部缺少「建议版本：Surge Mac x+ / iOS y+」").not.toBeNull();
  const [, mac, ios] = header!;
  const comments = [template, ...readdirSync(join(ROOT, "rules")).map((f) => read(`rules/${f}`))]
    .flatMap((t) => t.split("\n"))
    .filter((l) => l.startsWith("#") && !l.includes("建议版本"))
    .join("\n");
  for (const [, v] of comments.matchAll(/Mac ([\d.]+)/g)) expect(cmp(mac!, v!), `注释要求 Mac ${v}，头部只写了 ${mac}`).toBeGreaterThanOrEqual(0);
  for (const [, v] of comments.matchAll(/iOS ([\d.]+)/g)) expect(cmp(ios!, v!), `注释要求 iOS ${v}，头部只写了 ${ios}`).toBeGreaterThanOrEqual(0);
});
