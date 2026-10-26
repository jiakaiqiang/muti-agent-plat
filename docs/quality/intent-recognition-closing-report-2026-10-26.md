# 意图识别优化收尾报告（R5–R12）

日期：2026-10-26。监督方：Claude Code；执行方：Codex。
链路：新链路 `intent-understanding-v1`（`SemanticIntentRouterService.understand()`），**默认关闭**。下面的结论不适用于线上默认的旧路径（规则识别 + Coordinator）。

## 目标与完成情况

最初目标（用户 2026-10-20）：用本地 Codex 真实模型评测意图识别和路由，针对失败题目优化，给出优化前后对比报告，不扩展工作流功能。

| 目标 | 结果 |
|---|---|
| 真实模型评测 | 完成。R5 是正式评测（astra/high，3 次采样）；R12 是开发探索（sol/high，每题 1 次） |
| 针对失败题优化 | 完成。R5 修了识别类失败；R12 修了禁止项推断导致的生产阻断 |
| 优化前后对比报告 | **部分完成**。只有 R5 有留出集上的正式前后对比；R12 是在开发题上逐题对照，用户决定不做正式评测（D3） |
| 不扩展工作流功能 | R5 之后 R6–R10 一度偏离（见监督记录「偏离核对」），2026-10-22 起回到只做识别 |

## 正式对比（R5，astra/high，3 次采样）

| 题集 | 基线 | R5 优化后 | 说明 |
|---|---:|---:|---|
| 开发集 L（20） | 13 | 20 / 20 / 20 | 参与过调参 |
| 开发集 H（12） | 7 | 12 / 12 / 12 | 参与过调参 |
| **留出集 V3（12）** | **4** | **11 / 11 / 11** | 唯一的泛化证据；唯一失败 V02 是期望写得太窄 |

识别检查 3 次结果一致：45/45；**路由结构 3 次一致：只有 26/45**。不一致来自模型推断禁止项时时有时无（M-022 离线重算证实），这是 R12 要解决的问题。

## R12：禁止项推断修正（sol/high，开发探索，每题 1 次）

判断标准是**纯编译结果**，即这条消息在生产中会被放行、要求澄清，还是被 blocked。冻结判分只检查识别字段，看不出 blocked（D4）。

| 题目 | 消息要点 | r12c（M-027） | r12f（M-028/029） | 变化 |
|---|---|---|---|---|
| L03 | 只解释，不执行修改 | blocked | applicable | ✅ 修复 |
| L15 | 只分析，不要实施代码修改 | blocked | applicable | ✅ 修复 |
| B01 | 大会话，只作说明 | blocked | applicable | ✅ 修复 |
| L07 | 不要创建新任务，请继续 | blocked | applicable | ✅ 修复 |
| L16 | 不要停止，按原计划继续 | blocked | applicable | ✅ 修复 |
| L01 | 增加空密码校验 | needs_clarification | needs_clarification | 不变（保留 `modify_source`） |
| H03 | 照常推进，补齐用户名为空的报错 | needs_clarification | needs_clarification | 不变（保留 `modify_source`） |
| V02 | 先维持暂停，另外记住用表格 | applicable（1 段） | needs_clarification（拆出 `pause` 段） | ❌ 退步 |
| H02 | 仍然保持暂停，请说明理由 | applicable | needs_clarification（`INTENT_AMBIGUOUS`） | ❌ 未达标 |

L01/H03 的 `needs_clarification` 是预期结果：评测夹具里没有服务端授权的资源，修改类请求本来就要求澄清。

净结果：修复 5 题，退步 1 题（V02），未达标 1 题（H02）；r12c 中另外 3 题（L06、V04、V05）在 r12f 上没有重跑。

**V02 的原因**：M-028 为腾出字符数，删掉了「维持现状只是修饰前面的请求，不另成一段」，模型又把「先维持暂停」拆成了 `pause` 段，和 R5 基线在这题上的失败方式相同。
**H02 的原因**：不是被删的那句规则（没拆段、没有禁止项），而是模型多写了一条 `missingFields`，属于采样波动，和 R5 里 H02 结果来回变是同一类问题。

## 最终交付

- 采用 **r12f**：`semantic-intent-router.service.ts`，源码 SHA-256 `25723a58…`，dist `43d10e52…`，冻结副本和哈希见 `intent-recognition-r12-2026-10-22/freeze-r12f-hashes.json`。
- R12 的服务端改动（和提示词无关，属于评测准确性和预算）：
  - `understand()` 预算 6000 → 12000/3000/15000。R6 的预算闸门原本让每一次识别都超限，修正后保留闸门，超大输入仍会出确认卡。
  - 禁止项筛选提取为 `enforceableIntentProhibitions()`，生产和判分共用一份逻辑。
- 评测桥 `tests/evaluation/local-codex-provider.mjs`：支持用环境变量指定模型和 reasoning，超时 300 秒，记录 `provider-meta.json`。
- 验证：定向单测 29/29（监督方复跑）；server typecheck、build 通过（来自 Codex 日志）。

## 已知限制

1. **R12 没有正式成绩**。sol 上没有「优化前」的数据，没有用留出集，每题只有 1 个样本。上表是逐题观察，不是统计结论。R5（astra）和 R12（sol）的成绩不能直接相减。
2. **路由结构稳定性没有重新测**。R5 的 26/45 是否改善，需要多次采样才能回答，这次没做。
3. **V02 退步、H02 未达标**，按 D2 记为已知限制，没有再改规则（D1：只改一次）。
4. L01/H03 申请修改的目标从 `source/null` 变成了 `workspace/default-workspace`，申请范围变宽，但授权仍由服务端决定。
5. 「不要改 X 文件」这类指明具体对象的禁止，只受规则文本约束，没有真实模型样本验证。
6. 冻结判分仍不检查纯编译结果（D3 决定不做正式评测，所以没改判分）。
7. 评测上游的 WebSocket 连接不稳定，多数调用要回退到 HTTPS，每次约 70–210 秒。

## 如果以后继续

- 把「维持现状不另成段」这一句加回 L0，针对 V02。这需要用户另外放行一次 L0 修改。
- 用 `tests/evaluation/intent-holdout-v4-2026-10-22.mjs`（监督方写好、从未被读过）做正式前后对比：判分加上纯编译检查，sol 上前后各 3 次，可以同时回答稳定性问题。
- 新链路上线还依赖 SDD 的 IR06/IR09/IR13，不在本轮范围内。

## 证据索引

- 过程报告：`docs/quality/intent-recognition-r12-2026-10-22/report.md`（A–J 节）
- 监督记录：`docs/quality/intent-codex-supervisor-review-2026-10-20.md`（M-021 至 M-029 复核）
- R5 正式报告：`docs/quality/intent-codex-comparison-2026-10-20/report.md`
- R12 原始数据：`docs/quality/intent-codex-comparison-2026-10-20/explore-r12{c,d,e,f}-*/`
