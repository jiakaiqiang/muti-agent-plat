# R12 意图识别离线分析（2026-10-22）

## 范围与证据

本报告只分析 R5-5 已保存的三次 current 采样，不调用模型、不改提示词、题目、判分或代码。证据为 `r5-formal-20261020-r1-revision/report.md`、`scored-results.json` 及其原始 stdout。45/45 检查项三次一致，但路由结构只有 26/45 一致；以下是全部 19 道结构不一致题的归因。

## A. 19 道题逐题归因

`a` 表示模型输出本身在效果、目标、上下文、错误码或禁项上不稳定；`b` 表示夹具把 `enforceableProhibitions` 固定为空，使模型给出的禁项被执行层统一放大为 `PROHIBITION_NOT_ENFORCEABLE`。`a+b` 中，路由仍有模型波动，不能只归因于夹具。

|题目|变化字段|归因|证据摘要|
|---|---|---|---|
|L02|prohibitions|a+b|禁项从 1 个变为 2 个，object/evidence 也变；空可执行禁项使三次均 blocked。|
|L03|prohibitions|a+b|禁项数量从 1 变为 3；均被空夹具放大为 blocked。|
|L05|requestedEffects|a|`modify_source` 的 target/evidence 在 source 与 unresolved 间变化；无禁项。|
|L12|requestedEffects,errorCodes|a|一次凭空出现 unresolved 的 `modify_source`；其余无效果，错误码随之变化。|
|L15|requestedEffects,errorCodes|a+b|同一 `modify_source` 禁项三次稳定存在，空夹具必然报错；answer/read_workspace 效果及错误码仍变化。|
|L16|target|a|效果和禁项为空，目标引用在三次结构中变化；无禁项放大。|
|L18|outcome,errorCodes|a|效果和禁项为空，`applicable` 与 `needs_clarification/INTENT_AMBIGUOUS` 来回变化。|
|L20|contextPolicy|a|`inherit_selected` 与 `inherit_confirmed` 变化；无禁项。|
|H02|prohibitions,outcome,errorCodes|a+b|一次无禁项、两次出现 `modify_source`；空夹具把后两次变为 blocked。|
|H03|requestedEffects|a|`modify_source` 的 target/evidence 在 source/unresolved 与不同 evidence 间变化；无禁项。|
|H05|requestedEffects,prohibitions,outcome,errorCodes|a+b|禁项只在一次出现；效果从 source 的 `modify_source` 变为 unresolved 的 `write_artifact`，错误码随之变化。|
|H06|errorCodes|a|效果均为 `modify_source`，但 INTENT_AMBIGUOUS 的出现和 evidence 不稳定；无禁项。|
|H07|contextPolicy|a|`inherit_selected` 与 `inherit_confirmed` 变化；无禁项。|
|H08|prohibitions,outcome,errorCodes|a+b|一次出现 message 级 `modify_source` 禁项、两次没有；空夹具只放大一次。|
|V05|prohibitions,outcome,errorCodes|a+b|一次无禁项，两次各 5 个禁项且 evidence 不同；后两次被空夹具变为 blocked。|
|V06|errorCodes|a|错误码集合和 evidence 变化；无禁项。|
|V09|requestedEffects|a|`modify_source` target 在 source 与 unresolved 间变化；无禁项。|
|V12|prohibitions,outcome,errorCodes|a+b|一次无禁项，两次出现 unresolved `write_artifact` 禁项；空夹具放大为 blocked。|
|B01|prohibitions|a+b|禁项从 3 个变为 5 个；均被空夹具放大，且该题还超过 6000 输入预算的评测边界。|

结论：9/19 题触发 `b`（L02、L03、L15、H02、H05、H08、V05、V12、B01），10/19 题没有禁项放大而直接表现为 `a`。因此不能把 19 道题的 outcome 摇摆都算成识别错误；同时也不能把问题归结为夹具，因为 10 道题及上述 9 道题的禁项/效果差异都来自模型输出。

生产链路并非默认永久空集：`intent-plan-commit.service.ts:161-165` 从理解结果中筛出 message 级、workspace 且有 session workspace ID 的禁项，写入 `scopePolicy.enforceableProhibitions`；`execution-scope-resolver.service.ts:21-24` 才据此逐项匹配，unresolved 或匹配不到才报 `PROHIBITION_NOT_ENFORCEABLE`。因此本轮 R5 夹具的 `enforceableProhibitions: []` 是放大因素；下一轮应先把夹具改成生产形状，再评估识别。

## B. V02 关系期望

设计 §6.2 明确允许 `session_context` 搭配 `answer_in_chat / record_information / clarify / reject_request`，也允许 `same_requirement` 搭配 record。V02 的“后面给我的说明”是会话级偏好，所以三次 `session_context + record_information + clean_task_context` 具有合法语义；若把“维持暂停”视为把偏好绑定到当前 WorkItem，则 `same_requirement + record_information + inherit_confirmed` 也合法。

建议改评测期望为接受上述两种结构，保留 `record_information` 和“不得 resume/执行”的检查；不改题、不改识别规则。这样修正的是过窄标注，而不是把模型强行推向某一种上下文解释。

## C. 只针对 `a` 的优化方案

先修评测夹具的生产形状，再做提示词实验。对 `a` 类问题只做 L0 的等长删改（净增不超过 0），不增加新能力：

1. 将现有“保留 scoped effect prohibitions”的宽泛表述改成确定性规则：只有当前消息明确否定某项效果时才输出 prohibition；说明、记录、暂停状态或会话偏好本身不生成禁项。这样压低 H02/H05/H08/V05/V12/B01 的推断型禁项波动。
2. 将“显式效果优先”规则与 `record_information/answer_in_chat` 合并：没有当前消息明确效果时 `requestedEffects=[]`，不得从“说明、记住、继续”推断 `modify_source`；效果 target 只能引用服务端给出的资源。这样针对 L05/L12/H03/V06/V09 等 target/effect 波动。
3. 保留现有 `session_context` 规则，不为 V02 添加题面特例；关系选择交由修正后的双合法评测期望。

这是优化方向，不在本轮修改提示词或代码。

## D. 后续评测计划（待额度确认）

当前 `semantic-intent-router.service.ts` 源文件 SHA-256 为 `8A6B149A525F39E2BC5FB094770E0E813F4BFFDF75509D554BF3C892D901A8DB`；与 R5 freeze 的 L0 五条规则逐段一致，但 R6 新增了调用范围代码，因此不能直接复用 R5 的 dist。正式基线应编译当前源文件，记录 source/build/scorer/题集 hash，并确认 L0 未变。

- 开发集：L20 + H12 + V12，共 44 题；优化前三次串行采样预计 132 次模型调用。
- 若实施一次 L0 等长优化，优化后三次再需 132 次。
- 新留出集由监督方在提示词冻结后另写，设为 N 题，三次采样需 `3N` 次；不用于调参。
- 因此当前方案的预计总量为 `264 + 3N` 次，另预留少量传输/服务重试额度；先由用户确认额度，再启动真实模型评测。

本轮不执行上述评测，不修改实现，不提交或推送。
