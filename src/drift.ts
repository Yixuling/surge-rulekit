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

// 规范化后的 unified diff，语义一致返回空串。配置含 MITM 私钥，临时文件放私有临时目录、用完即删
export function semanticDiff(from: string, to: string, fromLabel: string, toLabel: string): string {
  const a = normalize(from);
  const b = normalize(to);
  if (a === b) return "";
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
