// bun run deploy [--force]
// 渲染 → surge-cli 校验 → 检查 iCloud 配置是否在 UI / iOS 上被改过 → 覆盖 → 记录基准 → reload → 备份 private/
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { BASELINE, PROFILE, readIfExists, semanticDiff } from "../drift";
import { driftReference } from "../normalize";
import { build, DIST } from "../template";

const SURGE = "/Applications/Surge.app/Contents/Applications/surge-cli";

function run(cmd: string[], stdin?: string) {
  const p = Bun.spawnSync(cmd, { stdin: stdin === undefined ? "ignore" : Buffer.from(stdin), stdout: "pipe", stderr: "pipe" });
  return { ok: p.exitCode === 0, output: (p.stdout.toString() + p.stderr.toString()).trim() };
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

if (!existsSync(SURGE)) fail(`找不到 surge-cli（${SURGE}），确认已安装 Surge for Mac`);

let conf: string;
try {
  conf = build();
} catch (e) {
  fail((e as Error).message);
}
mkdirSync(dirname(DIST), { recursive: true });
writeFileSync(DIST, conf);

// 先校验再复制：坏配置一旦写进 iCloud 就会同步到 iOS
const check = run([SURGE, "-c", DIST]);
if (!check.ok) fail(`surge-cli 校验未通过，未部署：\n${check.output}`);

if (existsSync(PROFILE)) {
  const current = readFileSync(PROFILE, "utf8");
  const reference = driftReference(current, readIfExists(BASELINE), conf);
  if (reference !== undefined) {
    console.error(semanticDiff(reference, current, "预期", "iCloud 当前"));
    if (!process.argv.includes("--force")) {
      fail(
        "iCloud 里的配置与预期不一致（多半在 UI 或 iOS 上改过），以上为语义差异。\n" +
          "先把要保留的改动回填进模板或 private/（bun run drift 可确认是否已全部回填），再用 bun run deploy --force 覆盖。",
      );
    }
    console.warn("已指定 --force，覆盖上述差异");
  }
}

// 写临时文件再 rename：直接覆盖会先清空文件，iCloud 若在写完前读到，会把残缺配置同步到 iOS。
// 已实测 iCloud 对同目录 rename 覆盖不产生冲突副本，临时文件须在同目录（同卷 rename 才原子）
const tmp = join(dirname(PROFILE), `.${basename(PROFILE)}.tmp`);
writeFileSync(tmp, conf, { mode: 0o600 }); // rename 换的是新文件，不继承原文件权限，配置含 MITM 私钥
renameSync(tmp, PROFILE);
mkdirSync(dirname(BASELINE), { recursive: true });
writeFileSync(BASELINE, conf, { mode: 0o600 });

const reload = run([SURGE, "reload"]);
if (!reload.ok) fail(`已写入 ${PROFILE}，但 reload 失败：\n${reload.output}`);
console.log(`已部署到 ${PROFILE} 并重载`);

// 基准变了要随私有层一起备份，否则换机器恢复后会误报漂移；备份失败不影响已完成的部署
const retry = "基准 private/state/last-deploy.conf 已更新但未备份，稍后执行 bun run private:backup，否则换机器恢复后会误报漂移";
if (!Bun.which("op")) {
  console.warn(`未安装 1Password CLI（op）。${retry}`);
} else {
  const backup = run(["bash", join(import.meta.dir, "../../scripts/private-backup.sh")]);
  if (backup.ok) console.log(backup.output.split("\n").at(-1));
  else console.warn(`备份失败：\n${backup.output}\n${retry}`);
}
