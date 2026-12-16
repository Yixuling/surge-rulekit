// 等号按块对齐：模板靠人工对齐、由测试检查；公开配置转换后组名长度会变，由 alignEquals 重新对齐。
// 块以空行分隔；参与对齐的是 `名称 = 值` 形式的行，注释、段标题与规则行不动。

// 终端显示宽度：emoji 与中文占 2 列，变体选择符与零宽连接符不占列，国旗由两个区域指示符组成、各占 1 列
export const displayWidth = (s: string) =>
  [...s].reduce((n, ch) => {
    const c = ch.codePointAt(0)!;
    if (c === 0xfe0f || c === 0x200d) return n;
    if (c >= 0x1f1e6 && c <= 0x1f1ff) return n + 1;
    const wide = c >= 0x1f000 || (c >= 0x2600 && c <= 0x27bf) || (c >= 0x2e80 && c <= 0xa4cf) || (c >= 0xac00 && c <= 0xd7a3) || (c >= 0xff00 && c <= 0xff60);
    return n + (wide ? 2 : 1);
  }, 0);

// 规则行（TYPE, 值, 策略）在第一个 = 之前就有逗号，比如 URL 查询串里的 =，不算
const isAssignment = (line: string) =>
  !!line.trim() && !line.startsWith("#") && !line.startsWith("[") && line.includes("=") && !line.slice(0, line.indexOf("=")).includes(",");

function blocks(text: string): number[][] {
  const out: number[][] = [[]];
  text.split("\n").forEach((line, i) => {
    if (!line.trim()) out.push([]);
    else if (isAssignment(line)) out.at(-1)!.push(i);
  });
  return out.filter((b) => b.length);
}

// 同一块里第一个 = 在同一列，= 前至少一个空格、后恰好一个空格
export function misaligned(text: string): string[] {
  const lines = text.split("\n");
  const problems: string[] = [];
  for (const block of blocks(text)) {
    for (const i of block) {
      const line = lines[i]!;
      if (!/\S +=(?: \S|$)/.test(line.slice(0, line.indexOf("=") + 3))) problems.push(`第 ${i + 1} 行等号两侧空格不对：前至少一个、后恰好一个`);
    }
    const cols = new Set(block.map((i) => displayWidth(lines[i]!.slice(0, lines[i]!.indexOf("=")))));
    if (cols.size > 1) problems.push(`第 ${block[0]! + 1}–${block.at(-1)! + 1} 行的等号没有对齐`);
  }
  return problems;
}

// 把每块的等号对齐到块内最长名称之后一格
export function alignEquals(text: string): string {
  const lines = text.split("\n");
  for (const block of blocks(text)) {
    const names = block.map((i) => lines[i]!.slice(0, lines[i]!.indexOf("=")).trimEnd());
    const col = Math.max(...names.map(displayWidth)) + 1;
    block.forEach((i, k) => {
      const value = lines[i]!.slice(lines[i]!.indexOf("=") + 1).trimStart();
      lines[i] = `${names[k]}${" ".repeat(col - displayWidth(names[k]!))}=${value ? ` ${value}` : ""}`;
    });
  }
  return lines.join("\n");
}
