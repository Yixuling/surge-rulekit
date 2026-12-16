// iCloud 配置、部署基准与渲染结果之间的语义比较，deploy 与 drift 命令共用
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { normalize } from "./normalize";
import { ROOT } from "./template";

export const PROFILE =
  process.env.SURGE_PROFILE ?? join(homedir(), "Library/Mobile Documents/iCloud~com~nssurge~inc/Documents/Surge.conf");
export const BASELINE = join(ROOT, "private/state/last-deploy.conf");

export const readIfExists = (path: string): string | undefined => (existsSync(path) ? readFileSync(path, "utf8") : undefined);

// 输出会进终端与代理会话记录，这些键的值一律隐藏；两侧不同时标 A/B，改动仍看得出来
const SECRET_KEYS = /^(ca-passphrase|ca-p12|http-api)=(.*)$/gm;

export function redact(a: string, b: string): [string, string] {
  const values = (text: string) => new Map([...text.matchAll(SECRET_KEYS)].map((m) => [m[1]!, m[2]!]));
  const [va, vb] = [values(a), values(b)];
  const hide = (text: string, side: "A" | "B") =>
    text.replace(SECRET_KEYS, (_, key: string) => `${key}=<已隐藏${va.get(key) === vb.get(key) ? "" : ` ${side}`}>`);
  return [hide(a, "A"), hide(b, "B")];
}

// 规范化后的 unified diff，语义一致返回空串。配置含 MITM 私钥，临时文件放私有临时目录、用完即删
export function semanticDiff(from: string, to: string, fromLabel: string, toLabel: string): string {
  if (normalize(from) === normalize(to)) return "";
  const [a, b] = redact(normalize(from), normalize(to));
  const dir = mkdtempSync(join(tmpdir(), "surge-drift-"));
  try {
    const file = join(dir, "from.conf");
    writeFileSync(file, a, { mode: 0o600 });
    const p = Bun.spawnSync(["diff", "-u", "--label", fromLabel, "--label", toLabel, file, "-"], { stdin: Buffer.from(b), stdout: "pipe" });
    return p.stdout.toString().trimEnd();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
