// modules/ 的约定（见 AGENTS.md）。surge-cli -c 不认 %APPEND% 与参数占位符，模块格式只能在这里检查
import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "../template";

const DIR = join(ROOT, "modules");
const files = readdirSync(DIR).filter((f) => f.endsWith(".sgmodule")).sort();

// 第一个段落标题之前的 #!key=value
function header(text: string): Map<string, string> {
  const meta = new Map<string, string>();
  for (const line of text.split("\n")) {
    if (line.startsWith("[")) break;
    const m = line.match(/^#!([\w-]+)=(.*)$/);
    if (m) meta.set(m[1]!, m[2]!);
  }
  return meta;
}

test("modules/ 至少有一个模块", () => {
  expect(files.length).toBeGreaterThan(0);
});

test("每个模块：有名称与说明、单个尾部换行", () => {
  for (const f of files) {
    const text = readFileSync(join(DIR, f), "utf8");
    const meta = header(text);
    expect(meta.get("name"), `${f} 缺 #!name`).toBeTruthy();
    expect(meta.get("desc"), `${f} 缺 #!desc`).toBeTruthy();
    expect(text, `${f} 须以单个换行结尾`).toMatch(/[^\n]\n$/);
  }
});

test("参数：写成 key:默认值、默认值不含逗号，占位符与声明一一对应", () => {
  for (const f of files) {
    const text = readFileSync(join(DIR, f), "utf8");
    const declared = new Set<string>();
    const args = header(text).get("arguments");
    if (args !== undefined) {
      for (const item of args.split(",")) {
        // 默认值里的逗号会把参数拆开，拆出的片段没有 key: 前缀
        expect(item, `${f} 的 #!arguments 项须写成 key:默认值，默认值不能含逗号`).toMatch(/^\w+:\S+$/);
        declared.add(item.slice(0, item.indexOf(":")));
      }
    }
    const used = new Set([...text.matchAll(/\{\{\{(\w+)\}\}\}/g)].map((m) => m[1]!));
    expect([...used].sort(), `${f} 的占位符须在 #!arguments 里声明，声明的参数须被使用`).toEqual([...declared].sort());
  }
});

test("不用带 SYSTEM 判断的模块级 #!requirement（tvOS 模块由 iOS 部署，模块级在 iOS 上判断）", () => {
  for (const f of files) {
    const requirement = header(readFileSync(join(DIR, f), "utf8")).get("requirement") ?? "";
    expect(requirement, `${f} 按平台限定改用行级 #!TVOS-ONLY 等写法`).not.toMatch(/SYSTEM/);
  }
});

test("每个模块都列进 README", () => {
  const readme = readFileSync(join(ROOT, "README.md"), "utf8");
  for (const f of files) expect(readme, `README 缺 modules/${f}`).toContain(`modules/${f}`);
});
