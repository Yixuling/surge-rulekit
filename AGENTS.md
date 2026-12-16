# AGENTS.md

Surge 个人配置与规则库。用法见 README（面向使用者）与 `docs/template.md`（面向维护者：私有层、命令、图标重建）。本文件只记维护约束与决策。私有上下文（机场实名、实测数据、本机端口）在 `private/NOTES.md`。

## 工作流

- 改配置只改 `Surge.tpl.conf` 或 `private/`，改完依次跑 `bun run render`、`bun test`、`surge-cli -c` 逐个校验 `dist/Surge.conf` 与根目录的 `Surge-*.conf`（render 不检查 Surge 语法，`-c` 也不检查参数名，见下文实测行为）。`dist/` 是产物，勿手改
- render 同时在根目录生成三份公开配置 `Surge-Single.conf`、`Surge-Dual.conf`、`Surge-Merged.conf`（单机场、双机场分开订阅、双机场合并订阅），由 `src/public.ts` 从模板转换、提交入库、勿手改。改模板后连同这三份一起提交，`bun test` 会检查两者同步；转换按模板原文匹配，模板措辞变了导致匹配不上时 render 直接报错，按报错同步 `src/public.ts`
- **`bun run deploy` 必须先征得用户同意**：它会改写 iCloud 里正在运行的 `Surge.conf`（Mac 与 iOS 共用）并重载
- 查 UI 或 iOS 上改过什么用 `bun run drift`（只读，滤掉 UI 保存造成的格式改写，只留语义差异）。deploy 因漂移停下时，先把要保留的部分回填进模板或 `private/`，drift 第二段确认已回填后再用 `--force`
- 新增模板变量时，同步在 `private.example/` 里加示例值，否则 CI 失败。改过 `private/` 后执行 `bun run private:backup`（需要 `op` 已登录）
- `rules/`、`icons/` 通过 raw URL 引用：推送后 Surge 按外部资源的 `update-interval`（默认 86400 秒）自动刷新，最多滞后 24 小时；要立即生效执行 `surge-cli external-resource update all`
- `surge-scripts/` 放 Surge 执行的 JS 脚本，同样经 raw URL 引用（`script-update-interval` 默认 86400 秒）。脚本不含私有值，私有参数经 `argument` 写在 `private/snippets/`。新增或改名脚本要先推送再 deploy，否则 Surge 下载 404；改了脚本要立即生效执行 `surge-cli reload`
- `modules/` 放公开模块，同样经 raw URL 引用，每个都列进 README「模块」表。私有值写成 `#!arguments` 参数（默认值用通用值，真实值只在设备上填）。只在 tvOS 生效的行用行级 `#!TVOS-ONLY`：tvOS 读不到 iCloud，配置由 iOS 部署过去，模块级 `#!requirement` 在 iOS 上判断会挡掉部署。语法以 manual.nssurge.com 的 `profile/module.html`、`profile/requirement.html` 为准；`surge-cli -c` 不认 `%APPEND%` 与参数占位符，不能用来校验模块，格式由 `src/tests/modules.test.ts` 检查
- `icons/*.png` 由 `bun run icons` 生成，勿手工出图。重建逐字节可复现，`git status` 里出现的图标就是像素真的变了；换来源或升级版本后要核对图标 diff
- surge-cli 不在 PATH：`/Applications/Surge.app/Contents/Applications/surge-cli`

surge-cli 实测行为（官方文档没写）：`test-policy` 对订阅节点静默无效，测延迟要用 `test-group "<地区 Smart 组名>"`，再读 HTTP API 的 `benchmark_results`；`test-all-policies` 并发高，可能出现假超时，下结论前先低并发复测。`-c` 只查结构，写错或不存在的参数名（如 `bogus-param=true`）照样返回 OK；新参数的写法以 Surge 自带的示例为准，用 `rg -a '<参数名>' /Applications/Surge.app/Contents/MacOS/Surge` 查。

## 脱敏

公开仓库（含提交信息）不得出现：MITM CA、订阅 URL、HTTP API 密钥、隐私直连域名、机场实名。公开层一律用「主力机场 / 备用机场 / 专线」。

扫描清单由 `SECRET_*` 的值、`deny.txt` 与私有片段里的域名组成。太短或太常见、会误报的值不要用 `SECRET_` 前缀，改在 `deny.txt` 加一条带更长上下文的片段。`HTTP_API_KEY` 有意不加前缀、不换长随机串：API 只监听 127.0.0.1，靠 `deny.txt` 的上下文片段兜底，已评估保留。扫描只认得已知的值，提交前仍要人工过目 diff。

## 约束与决策

- **规则顺序**：约束在 `src/order.ts`（`ORDER` 成对约束 + `LEADING_RULE_SETS` 打头规则集（顺序与原因见代码） + `CATCH_ALL` 兜底规则集，所有非 DIRECT 的 RULE-SET 都须在兜底之前）。新增有顺序依赖的规则时，在 `ORDER` 里加一条 `[先, 后, 原因]` 并补测试
- **策略引用**：`[Rule]` 用到的策略、策略组成员、`include-other-group` 引用的组都须已定义，render 时由 `src/references.ts` 检查（CI 与 fork 没有 surge-cli，不能只靠 deploy 时的校验）
- **rules/ 格式由测试强制**：`src/tests/rules.test.ts` 检查三行头部、条目写法与尾部换行、每个规则集都列进 README，并核对模板引用的本仓库 `rules/`、`icons/` 文件都存在
- **策略组选择按组名记忆**：可见组（如 `🚄 Static`、服务组）改名后，引用它的组会丢失当前选择、退回第一项，改名前先告知
- **候选项顺序**：手写候选项总排在 `include-other-group` 引入项之前，重复项自动去重
- **补规则不按流量排序**：`bun run audit`（流程见 `.claude/skills/rule-audit`）只用"本月出现过的域名 + `rule match` 命中 + 最近请求的发起应用"。Surge 按域名的流量统计在界面与 CLI 里都乱跳（实测 Surge Mac 6.10.0，空闲域名也在几 KB 与几十 MB 间变动，多次取最大值不收敛），按它排序曾把几乎不用的站点排到前面；也不为求访问频率在本地后台记录请求（等于积累访问记录）。常用与否由用户判断
- **服务组保持对称**：16 个服务组候选项写法一致，不按服务单独调默认出口（试过，因不对称撤回）
- **广告追踪拦截**：只启用自维护的 `rules/Guard.list`（本机实测的纯追踪，收录标准见 `.claude/skills/rule-audit`）；上游 Advertising/Privacy/Hijacking 只注释保留作参考，不启用（大列表挤占 iOS 网络扩展内存、隐私列表误拦多，网页广告另有 AdGuard）。带跳转、风控、表单功能的追踪不收，拦了会坏功能
- **always-real-ip**：不可加 `*.apple.com` 这类宽条目，否则需代理的 Apple 域名会变成裸 IP 连接，被 `17.0.0.0/8` 抢成直连
- **extended-matching**：需代理的规则集带这个参数，直连规则集不带
- **all-hybrid 与 wifi-assist**：开 all-hybrid 时 wifi-assist 须关（手册：前者取代后者的被动切换），由 `src/tests/template.test.ts` 检查
- **不跨机场合并 Smart 组**：把两家机场合进同一个 Smart 组的方案已经实测否决，两家机场质量档位差太多（数据见 NOTES）。除非格局变化，不要重提
- **两层路由**：每家机场每个地区一个 Smart 组（直接用正则筛节点），再由 fallback 做跨机场主备。手选节点走服务组里的 `📡 Subscription`
- **rules/ 格式**：三行头部（名称 / 说明 / 来源）加 `# ===== 分组 =====`；条目写成 `DOMAIN-SUFFIX, example.com`。`AppleIntelligence.list` 以 Apple 官方 101555 文档为准
- **icons/ 规范**：144×144 透明底，keyline 分三档（圆形 136、方块 126、横长字标 142），染色取脚本里的调色板常量

## 代码与风格

- 源码：`src/template.ts` 渲染与产物头部、`src/conf.ts` 配置读取（分段与规则行，检查器与规范化都经它读，不各自解析）、`src/order.ts` 顺序约束、`src/references.ts` 策略引用检查、`src/public.ts` 公开配置转换、`src/align.ts` 等号对齐、`src/normalize.ts` 规范化与漂移判断、`src/drift.ts` iCloud 配置路径与语义 diff、`src/private.ts` 私有层与扫描清单、`src/cli/` 命令入口、`src/tests/` 测试
- 模板等号按块（空行分隔）对齐，由 `src/tests/template.test.ts` 检查；公开配置转换后组名长度会变，由 `src/align.ts` 自动重新对齐。行内参数列（如 `icon-url`）也对齐，这一项靠人工
- `scripts/` 运行在 macOS 自带 bash 3.2：变量后紧跟中文写 `${var}`，不用关联数组
- 提交信息遵循 Conventional Commits，subject 用中文

## 换机器

clone 后依次执行 `bun run private:restore` 和 `bun run hooks`（后者同时启用提交扫描 hook 与 Claude Code 的 Surge 技能软链）。各代理工具自己的配置另见其专属文件（Claude Code 见 CLAUDE.md）。
