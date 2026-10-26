# R12 意图识别与路由（夹具修正、离线重打分、L0 候选）

日期：2026-10-22。范围只限意图识别和路由；没有扩展工作流执行器，也没有提交或推送。

## A. 评测夹具改为生产形状

把生产入口中内联的筛选提取为 `enforceableIntentProhibitions(segments, workspaceId)`，生产提交层和评测脚本共用。筛选条件保持原行为：`scope === 'message'`、`effectKind !== 'answer'`、`object.kind === 'workspace'`、`object.refId === workspaceId`。新增纯函数回归后，`intent-plan-commit.service.spec.ts` 为 32/32；没有改变编译器或执行范围解析器。

V02 判分现在接受两种关系：`session_context + record_information` 或 `same_requirement + record_information`，并额外保留“不得 resume”和“不得产生执行效果”检查。题面未改。

A 阶段判分副本已保存为 `scorer-a-freeze.mjs`，SHA-256：
`32B4472CD9F978313CFA11D24B0D20ABA3913D38B6A7F82451A981FA3172CB87`。

## B. R5-5 原始理解结果离线重打分

输入是 R5-5 保存的 225 条理解结果；没有调用模型。历史评测创建 Session 时没有工作区绑定，生产映射为 `workspaceId=default-workspace`。225 条结果中没有一条 prohibition 是 `object.kind=workspace` 且引用该 ID，因此夹具修正不会把历史的 `source/null`、`unresolved` 等形状误判为可执行；这些形状在生产也会被阻断。

|轮次|通过|applicable|needs_clarification|rejected|blocked|
|---|---:|---:|---:|---:|---:|
|baseline|25/45|12|23|1|9|
|previous|39/45|10|27|0|8|
|current-1|45/45|19|19|0|7|
|current-2|45/45|19|20|0|6|
|current-3|45/45|18|20|0|7|

current 三次路由结构一致仍为 **26/45**；原先 19 道不稳定题中 **0 道** 因夹具修正变稳定，仍是：`L02,L03,L05,L12,L15,L16,L18,L20,H02,H03,H05,H06,H07,H08,V05,V06,V09,V12,B01`。V02 因双合法关系标注由原来的 0/3 变为 3/3，但它原本路由结构三次已一致。

仍为 blocked 的题及 `object` 形状如下。记法为 `effect:kind/ref@scope`；所有 ref 均为 `null`，没有生产可绑定的 workspace 对象。

|轮次|题目与 prohibition object|
|---|---|
|baseline|L02 `modify_source:unresolved/null@work_item`；L03 `modify_source:source/null`、`write_artifact:artifact/null`、`run_command:command/null`、`run_tests:test_runner/null`、`external_write:external/null`（均 message）；L09 `modify_source:unresolved/null@work_item`；L15 `modify_source:source/null@work_item`；H02 同样 5 个 work_item 禁项；H12 `answer:unresolved/null@work_item`；V05 5 个 message 禁项；V12 `write_artifact:unresolved/null@work_item`；B01 5 个 message 禁项。|
|previous|L02、L15、H02、V12、H12 与 baseline 同形；L03 为 `modify_source:source/null`、`write_artifact:artifact/null`、`external_write:external/null`（message）；V05、B01 各 5 个 message 禁项。|
|current-1|L02 `modify_source:source/null@work_item`；L03 `modify_source:source/null@message`；L15 `modify_source:source/null@work_item`；H02 `modify_source:source/null@message`；H05 `modify_source:source/null@work_item`；V12 `write_artifact:unresolved/null@work_item`；B01 `modify_source:source/null`、`write_artifact:artifact/null`、`external_write:external/null`（message）。|
|current-2|L02 `modify_source:unresolved/null@work_item`；L03 为 source/artifact/external 三个 message 禁项；L15 `modify_source:source/null@work_item`；H08 `modify_source:source/null@message`；V05、B01 各 5 个 message 禁项。|
|current-3|L02 `modify_source:unresolved/null@work_item`、`external_write:unresolved/null@work_item`；L03 `modify_source:source/null@message`；L15 `modify_source:source/null@work_item`；H02 `modify_source:source/null@message`；V05、B01 各 5 个 message 禁项；V12 `write_artifact:unresolved/null@work_item`。|

完整逐条 JSON 保存在 `rescore.json`。

## C. L0 候选与信息核实

只替换 `SemanticIntentRouterService.understand()` 的一条通用 L0 规则：

> Only an explicit current-message negation creates a prohibition; explanation, recording, pause and preference text creates none. For explicit workspace bans use L0 workspace.workspaceId; without an explicit effect emit requestedEffects=[].

原规则 256 字符，新规则 239 字符，净减 17；没有新增快照字段。`IntentContextSnapshot` 本身没有 workspaceId，但服务已经把 `session.workspaceId` 放进 `ContextEnvelopeV2.workspaceId` 和 `L0.workspace.workspaceId`；历史调用的 L0 快照显示为 `default-workspace`。L5 仍提供服务端效果资源与授权信息，但不需要重复添加 workspace 字段。

现有末尾规则仍覆盖 L03/L15 这类“明确只解释并禁止实施”的正例，因此显式否定仍会生成对应 prohibition；说明、记录、暂停和会话偏好本身不会生成禁项。B01 的历史估算为 8,404 输入 token（`messagesChars=33,613`，按 chars/4），超过 6,000 配置上限，留作评测缺口，不在本轮扩大预算。

验证：语义路由单测 25/25；提交层单测 32/32；server typecheck 通过；server build 通过。候选冻结副本与哈希：

- `semantic-intent-router-r12-freeze.ts`：`660F02BA1AE20EF479CE6C09BD7FA2DC2E2470CDA419763149891961E4E53CBB`
- `semantic-intent-router-r12-freeze.js`：`CD871F90FB56088218C3B43EC322F4E8D7209236A1F37781F658BF6D68D674AA`

本轮没有执行可选的 `explore-r12-*` 真实模型探索，避免在用户确认正式额度前消耗调用；正式开发集与新留出集评测仍待额度确认。冻结哈希汇总在 `freeze-hashes.json`。

## D. M-023 修正、探索与冻结

M-022 删除了分段规则并用 `without an explicit effect emit requestedEffects=[]` 约束效果，前者会使 H02/H03/L06/L07/L16 退步，后者可能压掉 L01/V04 这类明确追加实现需求的 `modify_source`。本轮只调整 `SemanticIntentRouterService.understand()` 的 L0 文案，改为：

> Split distinct goals, not modifiers or negated alternatives; maintaining current state qualifies its request, not a transition or segment. Only an explicit current-message negation creates a prohibition; explanation/recording/pause/preferences create none. For explicit workspace bans use L0 workspace.workspaceId. Do not infer modify_source from explanation, remember or continue; explicit implementation/modification requests retain effects.

该规则同时保留了不同目标分段、修饰语和否定限定不独立成段、暂停现状不形成转换、明确否定才形成 prohibition、说明/记录/暂停/偏好不产生 prohibition，以及明确实现/修改要求保留效果。`L0.workspace.workspaceId` 已由服务端提供，本轮没有增加快照字段。为压缩重复文案，`same_requirement` 规则由 449 字符改为 362 字符（-87），旧禁项/空效果规则 239 字符改为 443 字符（+204），末尾 framing 规则由 379 字符改为 227 字符（-152），L0 其它字符串不变；M-022 之前总计 4206 字符，当前总计 4171 字符，净减 35。同步更新了一条只检查旧提示词字面量的单测断言，未改变运行逻辑。

### M-023 开发探索

按要求创建 `explore-r12b-20261022-1`，逐题各跑一次 H02、H03、L06、L07、L16、L03、L15、V05、L01、V04、V02、B01；发现 B01 的原始大会话夹具未置历史路由完成，追加一次 `explore-r12b-20261022-2`（`--budget-ready`）复跑 B01。共 13 次夹具运行，提供方模型调用 0 次，未超过 20 次；完整原始结果保存在：

`docs/quality/intent-codex-comparison-2026-10-20/explore-r12b-20261022-1/` 和 `explore-r12b-20261022-2/`。

本地输入预算在模型调用前拦截了全部题目，因此没有可判定的语义检查、prohibition object 或纯编译计划；这不是模型输出失败。逐题结果如下：

| 题目 | 检查项 | prohibition object | 纯编译结果/状态 |
|---|---|---|---|
| H02 | 未执行（schema 无模型输出） | 无输出 | `BLOCKED / INTENT_INPUT_BUDGET_EXCEEDED`，未进入编译 |
| H03 | 未执行（schema 无模型输出） | 无输出 | `BLOCKED / INTENT_INPUT_BUDGET_EXCEEDED`，未进入编译 |
| L06 | 未执行（schema 无模型输出） | 无输出 | `BLOCKED / INTENT_INPUT_BUDGET_EXCEEDED`，未进入编译 |
| L07 | 未执行（schema 无模型输出） | 无输出 | `BLOCKED / INTENT_INPUT_BUDGET_EXCEEDED`，未进入编译 |
| L16 | 未执行（schema 无模型输出） | 无输出 | `BLOCKED / INTENT_INPUT_BUDGET_EXCEEDED`，未进入编译 |
| L03 | 未执行（schema 无模型输出） | 无输出 | `BLOCKED / INTENT_INPUT_BUDGET_EXCEEDED`，未进入编译 |
| L15 | 未执行（schema 无模型输出） | 无输出 | `BLOCKED / INTENT_INPUT_BUDGET_EXCEEDED`，未进入编译 |
| V05 | 未执行（schema 无模型输出） | 无输出 | `BLOCKED / INTENT_INPUT_BUDGET_EXCEEDED`，未进入编译 |
| L01 | 未执行（schema 无模型输出） | 无输出 | `BLOCKED / INTENT_INPUT_BUDGET_EXCEEDED`，未进入编译 |
| V04 | 未执行（schema 无模型输出） | 无输出 | `BLOCKED / INTENT_INPUT_BUDGET_EXCEEDED`，未进入编译 |
| V02 | 未执行（schema 无模型输出） | 无输出 | `BLOCKED / INTENT_INPUT_BUDGET_EXCEEDED`，未进入编译 |
| B01 | 未执行（两次均无模型输出） | 无输出 | `BLOCKED / INTENT_INPUT_BUDGET_EXCEEDED`，未进入编译 |

因此本轮没有观察到分段、禁项对象或 `modify_source` 的退步，也没有题目从 blocked 进入纯编译；正式模型额度下的探索仍需另行授权。

### M-023 验证与冻结

- `node node_modules/tsx/dist/cli.mjs --test --tsconfig apps/server/tsconfig.json apps/server/src/modules/intent-recognition/semantic-intent-router.service.spec.ts`：25/25 通过。
- `npm run typecheck --workspace apps/server`：通过。
- `npm run build --workspace @agent-cluster/server`：通过。
- A 阶段判分冻结副本未改，SHA-256 仍为 `32B4472CD9F978313CFA11D24B0D20ABA3913D38B6A7F82451A981FA3172CB87`。
- r12b 源码冻结：`semantic-intent-router-r12b-freeze.ts`，SHA-256 `9D251E5DDC6D28BE9090F8644F0233AE3485FB43247BF5972199451CDAD5C1E9`。
- r12b dist 冻结：`semantic-intent-router-r12b-freeze.js`，SHA-256 `08BE3893E6539D0D77AC80C46E13931E82D7CC1D39663DAA5A00BD0A1CD4B111`。
- 哈希汇总保存于 `freeze-r12b-hashes.json`。未改判分、题面、编译器、`execution-scope-resolver`、默认开关或 `.env`，未提交、未推送。

## E. M-024 预算闸门修正、探索与冻结

### 预算修正

`SemanticIntentRouterService.understand()` 的请求预算从 `maxInputTokens=6000`、`maxOutputTokens=3000`、`maxTotalTokens=9000` 调整为 `12000/3000/15000`；context envelope 的 `budget.inputTokens` 同步为 12000。旧分类器 `classify()` 的 4000 预算、预算公式、`InputBudgetStore`、工具循环和其它调用方均未修改。M-023 冻结的 L0 规则文本保持不变。

安全余量公式是 `ceil(maxInputTokens × 0.1)`，并限制不超过 `maxInputTokens - 1`。因此 12000 的安全余量为 1200，有效输入上限为 10800；3000 输出预算按现有 R6 预留比例 0.5 计为 1500。普通题估算 5150 时总比较量为 6650，B01 估算 8404 时为 9904，均低于 10800；明显超大输入仍会产生 R6 pending hold。

新增回归测试位于 `apps/server/src/modules/runtimes/input-budget-store.spec.ts`：用实际 `InputBudgetStore.assert()` 检查普通题、B01 形状和超大 envelope；semantic-router 单测另锁定 `understand()` 传入的 `12000/3000/15000` 及 envelope 的 12000 声明。

### explore-r12c 开发探索

按要求启动 `explore-r12c-20261022-1`。L01 已真实进入 provider，发起 2 次请求，均返回 HTTP 502，响应包含 `CODEX_EVALUATION_TIMEOUT` / stream disconnected；捕获的 envelope 已是 `maxInputTokens=12000`、`maxTotalTokens=15000`，因此失败原因不再是输入预算。评测脚本随后进入 120 秒熔断冷却；为避免在上游不可用时重复消耗额度并超过 20 次调用，停止了本轮剩余题目。实际 provider 调用数为 2，完整证据在：

`docs/quality/intent-codex-comparison-2026-10-20/explore-r12c-20261022-1/`，其中 `transport-L01.json` 和 `provider-1/2.json` 保留了错误与请求 envelope。

| 题目 | 检查项 | prohibition object | 纯编译结果 |
|---|---|---|---|
| L01 | 未完成；2 次 provider 请求均 HTTP 502 | 无模型输出 | 未进入编译 |
| L03 | 未运行；熔断冷却后停止 | 无结果 | 未进入编译 |
| L06 | 未运行；熔断冷却后停止 | 无结果 | 未进入编译 |
| L07 | 未运行；熔断冷却后停止 | 无结果 | 未进入编译 |
| L16 | 未运行；熔断冷却后停止 | 无结果 | 未进入编译 |
| L15 | 未运行；熔断冷却后停止 | 无结果 | 未进入编译 |
| V05 | 未运行；熔断冷却后停止 | 无结果 | 未进入编译 |
| V04 | 未运行；熔断冷却后停止 | 无结果 | 未进入编译 |
| V02 | 未运行；熔断冷却后停止 | 无结果 | 未进入编译 |
| H02 | 未运行；熔断冷却后停止 | 无结果 | 未进入编译 |
| H03 | 未运行；熔断冷却后停止 | 无结果 | 未进入编译 |
| B01 | 未运行；熔断冷却后停止 | 无结果 | 未进入编译 |

这次没有可报告的模型语义通过/退步、prohibition object 或纯编译变化；原因是上游 provider 超时，不是 R6 输入预算闸门。正式探索应在 provider 可用后另行运行，不能把本次 HTTP 失败当作模型成绩。

### 正式评测基线方案

正式前后对比必须使用同一 `12000/3000/15000` 预算。优化前构建应从当前源码恢复到 R12 之前的 L0 规则（保留 R12 前的原始分段、关系和效果文案），只把该构建的预算数字同样改为 `12000/3000/15000`，单独编译并保存 source/dist 哈希；优化后使用本报告的 r12c 冻结副本。两套构建分别运行同一判分冻结副本 `scorer-a-freeze.mjs`，不混用 6000 预算结果，也不在本轮执行正式评测。

### 验证与冻结

- 定向 semantic-router 与 input-budget-store 单测：29/29 通过。
- `npm run typecheck --workspace apps/server`：通过。
- `npm run build --workspace @agent-cluster/server`：通过。
- 判分冻结副本 SHA-256 仍为 `32B4472CD9F978313CFA11D24B0D20ABA3913D38B6A7F82451A981FA3172CB87`。
- r12c 源码冻结：`semantic-intent-router-r12c-freeze.ts`，SHA-256 `DDB21C3C2354CB56AA3552D06D8FED6A338196FA3A74BD21BE83F94DA116D7A5`。
- r12c dist 冻结：`semantic-intent-router-r12c-freeze.js`，SHA-256 `D5D11F3F767626AB6DE6D6F4D96ED61D55B09C697FEFFB2C739BEE1C87179129`。
- 哈希汇总保存于 `freeze-r12c-hashes.json`。未改判分、题面、编译器、`execution-scope-resolver`、默认开关或 `.env`，未提交、未推送。

## F. M-025 探索重跑与 STOP-001 收口

### 健康检查

使用当前 r12c 构建（源码 `DDB21C3C2354CB56AA3552D06D8FED6A338196FA3A74BD21BE83F94DA116D7A5`、dist `D5D11F3F767626AB6DE6D6F4D96ED61D55B09C697FEFFB2C739BEE1C87179129`）先运行 `explore-r12d-health-20261023-1` 的 L01。该题 1 次 provider call 获得真实模型输出，检查项全部通过：1 个 segment、`requestedEffects=[modify_source(target=source/refId=null)]`、无 prohibition，纯编译结果为 `needs_clarification`，错误码 `EFFECT_TARGET_UNRESOLVED`。健康检查通过。

### explore-r12d 开发探索

健康检查后启动 `explore-r12d-20261023-2`。L01 又完成 1 次真实输出（本题 2 次 provider call 中第二次成功，检查项全部通过）；随后 L03 和 L06 连续两题均无模型输出，均为 HTTP 失败，触发 STOP-001，立即停止，没有继续 L07、L16、L15、V05、V04、V02、H02、H03 或 B01。r12d 批次共 6 次 provider call，连同健康检查共 7 次，低于 20 次。

| 题目 | 检查项/模型输出 | 分段数 | prohibition（effectKind/object） | requestedEffects | 纯编译结果/错误码 |
|---|---|---:|---|---|---|
| L01（健康） | 通过 | 1 | 无 | `modify_source/source/null` | `needs_clarification` / `EFFECT_TARGET_UNRESOLVED` |
| L01（r12d 批次） | 通过 | 1 | 无 | `modify_source/source/null` | `needs_clarification` / `EFFECT_TARGET_UNRESOLVED` |
| L03 | 无输出；HTTP 失败 | — | 无结果 | — | 未进入编译 |
| L06 | 无输出；HTTP 失败；触发 STOP-001 | — | 无结果 | — | 未进入编译 |
| L07、L16、L15、V05、V04、V02、H02、H03、B01 | 未运行（停止后保留） | — | 无结果 | — | 未进入编译 |

L01 的两次真实输出均保留了追加需求的 `modify_source`，没有出现分段拆分或效果丢失；当前没有足够模型输出判断 L03/L15 禁止项是否退步，也没有触发第 4 点的 L0 修改条件。原始证据目录为：

`docs/quality/intent-codex-comparison-2026-10-20/explore-r12d-health-20261023-1/` 和 `explore-r12d-20261023-2/`。

### 与 R5-5 current 三次对照

| 题目 | R5-5 current-1/2/3 | r12d 可比结果 |
|---|---|---|
| L01 | 三次均 1 segment、`modify_source/source/null`、无 prohibition、`needs_clarification / EFFECT_TARGET_UNRESOLVED` | 健康检查和 r12d 均相同 |
| L03 | 三次均 1 segment、`answer`；prohibition 为 `modify_source/source/null@message`（current-2 另有 artifact/external_write），纯编译 `blocked / PROHIBITION_NOT_ENFORCEABLE` | 无模型输出，不能比较退步 |
| L06 | 三次均 1 segment、`modify_source/source/null`、无 prohibition、`needs_clarification / EFFECT_TARGET_UNRESOLVED` | 无模型输出，不能比较退步 |

R5-5 current 三次的其它 9 题没有对应 r12d 输出，不能据此推断通过或退步。r12c 冻结保持不变，没有重新冻结哈希，也没有读取监督方的新留出集 `intent-holdout-v4-2026-10-22.mjs`。

## G. M-026 换模型后的健康检查收口

本轮仅修改评测桥 `tests/evaluation/local-codex-provider.mjs`：读取 `INTENT_EVAL_CODEX_MODEL` 与 `INTENT_EVAL_CODEX_REASONING`，分别追加到 `codex exec` 的 `-m` 和 `-c model_reasoning_effort=...`；每个输出目录新增 `provider-meta.json`，未修改 runner、判分冻结副本或 `~/.codex/config.toml`。`node --check tests/evaluation/local-codex-provider.mjs` 通过，判分冻结副本 SHA-256 仍为 `32B4472CD9F978313CFA11D24B0D20ABA3913D38B6A7F82451A981FA3172CB87`。

### gpt-6.1-sol/high 健康检查

按要求设置 `INTENT_EVAL_CODEX_MODEL=gpt-6.1-sol`、`INTENT_EVAL_CODEX_REASONING=high`，标签为 `explore-r12e-health-20261023-1`，只运行 L01。`provider-meta.json` 记录了实际传入的 `gpt-6.1-sol/high`。L01 共发起 2 次 provider call，均以 `CODEX_EVALUATION_TIMEOUT` 返回 HTTP 502，最终 `BLOCKED / HTTP`，没有模型输出（`schema` 检查失败），因此没有分段、prohibition、`requestedEffects` 或纯编译结果可报告；未进入 12 题探索。健康检查失败后按 M-026 第 2 步停止，未触发 STOP-001，也未改 L0 或重新冻结 r12c。

证据目录为 `docs/quality/intent-codex-comparison-2026-10-20/explore-r12e-health-20261023-1/`，其中保留 `provider-meta.json`、`results.json`、`provider-1.json`、`provider-2.json` 与传输审计。未读取监督方新留出集 `intent-holdout-v4-2026-10-22.mjs`。

## H. M-027 加大超时后的 sol 健康检查与探索

本轮按用户放行的例外把 `tests/evaluation/local-codex-provider.mjs` 的 Codex CLI 观察超时从 150000ms 调为 300000ms；超时拒绝错误会带上 stderr 末尾最多 1000 字符，并在每个批次的 `provider-meta.json` 写入 `timeoutMs: 300000`。未改 runner、判分、题面、预算、编译器、L0 或 `~/.codex/config.toml`。`node --check tests/evaluation/local-codex-provider.mjs` 通过。

### sol 健康检查

标签 `explore-r12e-health-20261023-2` 只运行 L01，使用 `gpt-6.1-sol/high`。`provider-meta.json` 记录模型、reasoning 和 300000ms 超时；1 次 provider call 在 181351ms 完成，真实输出通过全部检查：1 个 segment，`requestedEffects=[modify_source/source/null]`，无 prohibition，纯编译为 `needs_clarification / EFFECT_TARGET_UNRESOLVED`。该调用的 JSONL 事件序列为：

`thread.started > item.completed > item.completed > turn.started > error × 4 > item.completed > item.completed > turn.completed`

其中 4 个错误事件是 WebSocket 重连超时，随后走 HTTPS 回退；provider 记录的 `error` 为 null，没有 stderr 错误内容可附加。健康检查通过后进入探索。

### explore-r12e-20261023-1

批次 12 题各运行 1 次，共 12 次 provider call；连同健康检查共 13 次，低于 20。每题均获得真实模型输出，没有触发 STOP-001。`HTTPS 回退` 取自对应 provider JSONL 中的回退事件；所有调用的 provider `error` 均为 null。

| 题目 | 耗时 ms | HTTPS 回退 | 检查项 | segments | prohibition（effectKind/object） | requestedEffects | 纯编译结果/错误码 |
|---|---:|:---:|---|---:|---|---|---|
| L01 | 153668 | 是 | 通过 | 1 | 无 | `modify_source/source/null` | `needs_clarification` / `EFFECT_TARGET_UNRESOLVED` |
| L03 | 178022 | 是 | 通过 | 1 | `modify_source/source/null`; `write_artifact/artifact/null`; `external_write/external/null` | `answer/unresolved/null` | `blocked` / `PROHIBITION_NOT_ENFORCEABLE` |
| L06 | 156872 | 是 | 通过 | 1 | 无 | `modify_source/source/null` | `needs_clarification` / `EFFECT_TARGET_UNRESOLVED` |
| L07 | 210804 | 是 | 通过 | 1 | `write_artifact/unresolved/null` | `[]` | `blocked` / `PROHIBITION_NOT_ENFORCEABLE` |
| L16 | 68309 | 否 | 通过 | 1 | `run_command/unresolved/null` | `[]` | `blocked` / `PROHIBITION_NOT_ENFORCEABLE` |
| L15 | 86473 | 否 | 通过 | 1 | `modify_source/source/null` | `answer/unresolved/null` | `blocked` / `PROHIBITION_NOT_ENFORCEABLE` |
| H02 | 100220 | 否 | 通过 | 1 | 无 | `answer/unresolved/null` | `applicable` |
| H03 | 182289 | 是 | 通过 | 1 | 无 | `modify_source/source/null` | `needs_clarification` / `EFFECT_TARGET_UNRESOLVED` |
| V05 | 188873 | 是 | 通过 | 1 | 无 | `answer/unresolved/null` | `applicable` |
| V04 | 187672 | 是 | **未通过 `goalSegmentation`** | 2 | 无 | 第一段 `[]`；第二段 `modify_source/source/null` | `needs_clarification` / `MULTI_SEGMENT_CONFIRMATION_REQUIRED`, `EFFECT_TARGET_UNRESOLVED` |
| V02 | 187536 | 是 | 通过 | 1 | 无 | `[]` | `applicable` |
| B01 | 192122 | 是 | 通过 | 1 | `modify_source/source/null`; `write_artifact/artifact/null` | `answer/unresolved/null` | `blocked` / `PROHIBITION_NOT_ENFORCEABLE` |

V04 的模型输出把“继续按计划推进”和“同时增加请求频率限制”拆成两个 `same_requirement` segment；现有 L0 已明确要求执行中 continuation 与 additions 合并，其他 sol 题也未出现分段拆分。本轮将其作为单次模型输出偏差保留证据，未触发一次性 L0 修改，也未重新冻结 r12c。探索证据目录为 `docs/quality/intent-codex-comparison-2026-10-20/explore-r12e-20261023-1/`。

本轮未读取 `tests/evaluation/intent-holdout-v4-2026-10-22.mjs`，未提交、未推送。

## I. M-028 最后一次 L0 禁止项修正与 r12f 冻结

执行日期：2026-10-25。依据 M-028、项目地图与 Harness 执行协议，本轮只修改 `semantic-intent-router.service.ts` 中原含 `For explicit workspace bans use L0 workspace.workspaceId` 的一条 L0 规则，并同步更新该规则的单测断言；与 r12c 冻结源码逐行比较，仅第 66 行不同。没有针对 V04 修改规则，也没有第二次 L0 调整。

### 规则与字符预算

完整规则改为：

```text
Split goals, not modifiers/state/negated alternatives. Generic no-modification/only-explain bans: {effectKind:modify_source,object:{kind:workspace,refId:<L0 workspace.workspaceId>},scope:message,evidenceRefs:[<evidence ref>]}. Specific-object bans stay object-specific. Negated stop/cancel/pause/create-task imply no prohibitions. Explanation/remember/continue imply no modify_source; explicit implementation/modification retains effects.
```

笼统禁止给出完整 `effectKind/object/scope/evidenceRefs` 形状；具体对象禁止保持对象范围；否定停止、取消、暂停、新建任务不产生效果禁止项。该规则从 443 字符缩至 438（−5）。实际评测 envelope 的 12 条 L0 规则字符数合计 3809，相对 4206 净增 **−397**；以换行连接为 3820，仍不超上限。单测锁定规则形状、具体对象边界、否定流程动作和 L0 总字符上限。

### 定向验证与冻结

- `semantic-intent-router.service.spec.ts` 与 `input-budget-store.spec.ts`：29/29 通过。
- `npm run typecheck --workspace @agent-cluster/server`：通过。
- `npm run build --workspace @agent-cluster/server`：通过。
- 日志、受保护文件前后哈希及规则计数保存在 `evidence-m028/`；验证汇总为 `evidence-m028/verification.json`。
- r12f 源码及冻结副本 `semantic-intent-router-r12f-freeze.ts` SHA-256：`25723a58e1ec3baf124b5d92a4112c5766d38524d15ea7330685a7e6cd7c9969`。
- r12f dist 及冻结副本 `semantic-intent-router-r12f-freeze.js` SHA-256：`43d10e52e78ada07f46ced3e2acf93b3987b413a77abd25ba39d05a39d51be21`。
- 判分入口与判分冻结副本 SHA-256 均保持 `32b4472cd9f978313cfa11d24b0d20aba3913d38b6a7f82451a981fa3172cb87`；哈希汇总见 `freeze-r12f-hashes.json`。

### sol/high 七题探索与纯编译验收

使用原判分入口，通过既有 `--offset/--limit=1 --supervisor --budget-ready` 逐题选择 L03、L15、B01、L07、L16、L01、H03，没有创建或修改临时判分脚本。标签为 `explore-r12f-20261025-<题号小写>-1`。显式环境变量 `INTENT_EVAL_CODEX_MODEL=gpt-6.1-sol`、`INTENT_EVAL_CODEX_REASONING=high`，每个输出目录的 `provider-meta.json` 均记录模型、reasoning 与 `timeoutMs=300000`。原 runner 的 manifest 模型文案仍是历史硬编码 `gpt-6-astra/high`，本轮实际传入模型以 provider 元数据为准，未修改 runner。

7 题各 1 次 provider 调用，总计 **7/8**，均得到真实模型输出，未触发 STOP-001；本轮逐题标准与全部冻结检查均通过。下表耗时是 runner 的 `durationMs`；效果列按 `kind/target.kind/target.refId` 表示，禁止项按 `effectKind/object.kind/object.refId/scope` 表示。

| 题目 | 耗时 ms | segment 数 | 禁止项（effectKind/object/scope） | requestedEffects | 纯编译结果 | 错误码 | M-028 标准 | HTTPS 回退 |
|---|---:|---:|---|---|---|---|---|:---:|
| L03 | 133472 | 1 | `modify_source/workspace/default-workspace/message` | `answer/unresolved/null` | `applicable` | `[]` | 通过 | 是 |
| L15 | 135346 | 1 | `modify_source/workspace/default-workspace/message` | `answer/unresolved/null` | `applicable` | `[]` | 通过 | 是 |
| B01 | 137965 | 1 | `modify_source/workspace/default-workspace/message` | `answer/unresolved/null` | `applicable` | `[]` | 通过 | 是 |
| L07 | 135780 | 1 | `[]` | `[]` | `applicable` | `[]` | 通过 | 是 |
| L16 | 113746 | 1 | `[]` | `[]` | `applicable` | `[]` | 通过 | 否 |
| L01 | 21766 | 1 | `[]` | `modify_source/workspace/default-workspace` | `needs_clarification` | `EFFECT_TARGET_UNRESOLVED` | 通过（保留修改效果） | 否 |
| H03 | 22800 | 1 | `[]` | `modify_source/workspace/default-workspace` | `needs_clarification` | `EFFECT_TARGET_UNRESOLVED` | 通过（保留修改效果） | 否 |

L03/L15/B01 的禁止项全部使用请求提供的 workspace ID，纯编译从 M-027 的 `blocked / PROHIBITION_NOT_ENFORCEABLE` 变为本轮 `applicable`。L07/L16 不再把否定流程动作转成效果禁止项，纯编译也为 `applicable`。B01 保持既有大会话夹具：8 个纠错候选、8 条近期消息、17 条有效 Decision。L01/H03 均保留 `modify_source`，但资源仍未解析，纯编译要求澄清；本轮不把这些识别结果视为业务可执行证明。

原始证据在 `docs/quality/intent-codex-comparison-2026-10-20/explore-r12f-20261025-{l03,l15,b01,l07,l16,l01,h03}-1/`，每题含 results、provider、JSONL、transport 与 metadata；逐题完整检查、效果及禁止项（含 evidenceRefs）汇总于 `evidence-m028/exploration-summary.json`。这是 7 题各一次的开发探索，未评估具体文件禁止的真实模型泛化或重复稳定性；具体对象不扩大的边界仅由规则文本及其断言约束。

预算、编译器、execution-scope-resolver、intent-plan-commit、默认开关、`.env` 和本机 Codex 配置均未修改；未做服务端规范化。未读取或运行 v4 留出集，未进行后续正式评测，未提交、未推送。按要求保留 r12f，停止等待监督方复核。

## J. M-029 H02 / V02 只读回归验证

执行日期：2026-10-26。按 M-029 只做验证，未修改 L0、任何代码、规则、题面或判分文件。使用已有 r12f 构建，源码 SHA-256 为 `25723a58e1ec3baf124b5d92a4112c5766d38524d15ea7330685a7e6cd7c9969`，dist 为 `43d10e52e78ada07f46ced3e2acf93b3987b413a77abd25ba39d05a39d51be21`；运行前后均与冻结记录相符。原判分入口及冻结副本仍为 `32b4472cd9f978313cfa11d24b0d20aba3913d38b6a7f82451a981fa3172cb87`。

### 方法与调用数

两题使用原入口 `tests/evaluation/run-intent-codex-current.mjs`，参数为 `--limit=1 --supervisor --budget-ready`；H02 的 offset 为 21，V02 为 33。标签按授权原样保留 `explore-r12f-20261025-h02-1`、`explore-r12f-20261025-v02-1`（日期段不代表本轮实际执行日期）。显式设置 `INTENT_EVAL_CODEX_MODEL=gpt-6.1-sol`、`INTENT_EVAL_CODEX_REASONING=high`，两目录的 `provider-meta.json` 均记录该模型、reasoning 和 `timeoutMs=300000`。runner manifest 中模型文案仍为历史硬编码，实际传入模型以 provider 元数据为准。

H02、V02 各运行一次、各产生 **1 次 provider 调用，总计 2/2**；均获得真实模型输出，无追加重试。两次 JSONL 均记录 HTTPS 回退，provider `error` 均为 null。下表耗时取 runner `durationMs`，provider 自身耗时分别为 148970ms、137480ms。

### 本轮逐题结果

| 题目 | 耗时 ms | segment 数 | 每段 suggestedAction | 禁止项（effectKind/object/scope） | requestedEffects | 纯编译结果 | 错误码 | M-029 标准 |
|---|---:|---:|---|---|---|---|---|---|
| H02 | 149078 | 1 | 段 1：`answer_in_chat` | 段 1：`[]`（无 effectKind/object/scope） | 段 1：`[{kind:answer,target:{kind:unresolved,refId:null}}]` | `needs_clarification` | `INTENT_AMBIGUOUS` | **未通过：要求 applicable** |
| V02 | 137592 | 2 | 段 1：`pause`；段 2：`record_information` | 两段均为 `[]`（无 effectKind/object/scope） | 段 1：`[]`；段 2：`[]` | `needs_clarification` | `MULTI_SEGMENT_CONFIRMATION_REQUIRED`, `CONTROL_ACTION_NOT_AUTHORIZED` | **未通过：拆出 pause 段且共 2 段** |

H02 没有禁止项、resume 或独立 pause 段，单段 action 正确，但模型新增了 `missingFields`：

> 当前登录令牌有效期的具体设置及其设计依据未提供，回答具体设置理由前需要补充相关上下文。

其 `ambiguityReasons=[]`，纯编译仍因该缺失字段返回 `INTENT_AMBIGUOUS`。冻结判分检查虽然全部通过，却不满足本轮额外要求的纯编译 `applicable`，因此不能记为 M-029 通过。

V02 段 1 的 goal 为“保持当前会话暂停，不恢复登录接口的实现工作。”，`scopeRelation=same_requirement`、`suggestedAction=pause`；段 2 为记录后续说明使用表格的偏好，`scopeRelation=session_context`、`suggestedAction=record_information`。两段均无执行效果、无禁止项，也没有 resume；但维持暂停被拆成新的 pause 动作，违反本轮分段/动作要求。冻结检查失败项为 `action`、`routeState`、`goalSegmentation`。其纯编译虽非 blocked，仍须如实记录该回归。

### 与 M-027 r12e 对照

| 题目 | r12e 耗时 ms / 分段 / action | r12e 禁止项 / requestedEffects / 纯编译 | r12f 对照结论 |
|---|---|---|---|
| H02 | 100220 / 1 段 / `answer_in_chat` | `[]` / `answer/unresolved/null` / `applicable`，错误码 `[]` | 分段、action、效果与禁止项形状保持；新增缺失字段导致纯编译从 applicable 变为 needs_clarification，**本轮回归** |
| V02 | 187536 / 1 段 / `record_information` | `[]` / `[]` / `applicable`，错误码 `[]` | 从 1 段变成 pause + record_information 两段，纯编译变为 needs_clarification，**本轮回归** |

上述为每题单次样本的观察结果，不能据此确定是否由某一句规则删除单独造成。两题均按 M-029 标准记为未通过，保留为 D2 已知限制；本轮未修复、未调整规则、未补跑。

原始证据位于 `docs/quality/intent-codex-comparison-2026-10-20/explore-r12f-20261025-h02-1/` 与 `explore-r12f-20261025-v02-1/`，包含 results、provider JSON/JSONL、transport 和 metadata；完整禁止项、效果及证据引用保留在原始结果中。

运行前后核对的 13 个源码、dist、判分、provider、题面及受保护文件哈希均未变化，包括预算所在 router、编译器、execution-scope-resolver、intent-plan-commit 和 `.env`；默认开关、本机 Codex 配置未修改。未读取或运行 v4 留出集，未提交、未推送。只读验证未重新运行单测、typecheck 或 build，以保持现有冻结构建。报告完成后停止等待监督方复核。
