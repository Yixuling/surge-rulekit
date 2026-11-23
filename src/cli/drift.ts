// bun run drift：只读，对比 iCloud 当前配置与上次部署、本次渲染的语义差异，不写任何文件
import { BASELINE, PROFILE, readIfExists, semanticDiff } from "../drift";
import { build } from "../template";

const current = readIfExists(PROFILE);
if (current === undefined) {
  console.error(`找不到 ${PROFILE}`);
  process.exit(1);
}

let rendered: string;
try {
  rendered = build();
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}

const baseline = readIfExists(BASELINE);
const changed = baseline === undefined ? undefined : semanticDiff(baseline, current, "上次部署", "iCloud 当前");
const pending = semanticDiff(current, rendered, "iCloud 当前", "本次渲染");

console.log("== UI / iOS 上的改动（上次部署 → iCloud 当前）");
console.log(changed === undefined ? "没有部署基准（本机未部署过，或 private/state/ 未恢复），跳过" : changed || "无");
console.log("\n== deploy 将带来的变化（iCloud 当前 → 本次渲染）");
console.log(pending || "无");
console.log();

if (changed && !pending) console.log("UI 改动已全部回填：deploy 会因漂移停下，确认后用 --force 即可");
else if (changed) console.log("deploy 会因漂移停下；第二段的 - 行会被覆盖，要保留的先回填进模板或 private/");
else if (pending) console.log("无漂移，deploy 会直接应用第二段的变化");
else console.log("线上与模板一致，无需 deploy");
