# R11：新链路 `replan` 执行器设计（待拍板）

范围限定为 `intent-understanding-v1`、同一 WorkItem 的「保留目标、放弃当前路线、重新规划」。本轮只写设计，不改产品代码、编译器、`execution-scope-resolver`、semantic-intent-router、`intent-runtime-policy.ts`、默认配置或 `.env`，不跑真实模型。设计依据为 [SDD §6.3](../design/intent-recognition-correction-system-development-design-v1.md#63-状态和风险) 与 R7–R10 的持久化版本栅栏。

## 1. 状态门与保留边界

SDD §6.3 原文规定：`PAUSED，停止已确认` 使用已有授权恢复；`FAILED / INTERRUPTED` 走 `retry_failed_step`，且“效果未知先对账，不能把重新执行整个任务当重试”；`EXECUTING` 的裁决是 `acknowledge`，“不重复派发；新增变更进入 enqueue/replan 分支”。因此本设计建议：

- `FAILED`、`INTERRUPTED`：允许 replan，但必须没有活动 invocation，且 R6、R8、R9、writeback 等阻塞已解决或由原卡明确关闭。
- `PAUSED`：允许 replan，但只接受已确认停止的暂停；预算 hold、未确认停止和未知效果仍阻止。
- `EXECUTING`：不直接 replan。先走现有 stop/停止确认端口，确认停止并完成事实收敛后再创建 replan；未确认时返回明确阻止原因，不产生新派发。
- `COMPLETED`、`CANCELLED`、`WAIT_USER_DECISION`（已有确认卡未解决）不直接 replan，转相应卡片或澄清。

保留当前有效且已确认的 Decision/约束及其 `decisionSetHash`；旧 Brief、旧 route、未完成任务、旧 operation 和未消费候选均保留为不可变历史，但标记 superseded/invalidated，不再消费。已经写回的源码绝不自动回滚；新 Brief 必须读取当前工作区 hash、writeback/Artifact 证据，并把已写回内容作为当前基线说明。未消费的源码候选和旧写授权不自动带入新方案。

## 2. 版本、失效与迟到结果

replan 请求先在事务内建立 `dispatchHold`，冻结旧路线并将 `executionEpoch + 1`；旧任务、operation、队列项和 outbox 仅保留审计，不再可领取。草稿阶段不改变当前有效 `intentRevision` 或 `requirementRevision`。替代 Brief 经 owner 确认的激活事务再执行：`intentRevision + 1`、`requirementRevision + 1`，沿用同一 `session/dataEpoch`，不复用旧 operation；新 Brief、step、task、operation 使用新不可变 binding。

旧 binding 的 `intentRevision`、`requirementRevision`、`executionEpoch`、`sessionGeneration`、`decisionSetHash` 或 scope/authority hash 任一不匹配，统一拒绝为 stale/superseded；迟到 invocation、queue claim、writeback 和结果回调不得更新当前状态，也不得重新创建任务。新 epoch 不因重试或进度递增，失败的旧结果只进入历史/对账视图。

## 3. 替代 Brief 与确认

复用版本化 Brief 流程：服务端把当前目标、保留 Decision、当前源码基线、已解决/未解决证据和用户的 replan 原文组成新的 draft，调用既有规划链生成替代 Brief；模型输出只是候选，不能授予权限或直接派发。服务端重新校验范围、禁止项、预算、版本和授权，生成新的 `IntentRouteRevision`。只有 owner 在结构化确认卡确认替代 Brief 后，才原子释放 hold、写入新 step/task/operation/outbox 并派发一次。

owner 拒绝或 draft 过期时零派发，保留旧历史和拒绝审计，会话停在 `WAIT_USER_DECISION`（等待新的 replan/澄清），不自动恢复旧路线。重复确认使用 session/epoch/revision/idempotency key 幂等；确认后崩溃或派发未知进入 R9 对账，不自动重派。

## 4. 前置阻塞与 R8 边界

以下任一项存在时，replan 阻止并指向原卡：R6 未决预算 hold；R8 有效但未消费的 retry checkpoint 或未知效果；R9/源码写回 reconciliation 案件；未完成或冲突的 writeback；R10 排队中的追加需求。不得用 replan 清除 hold、跳过对账、取消 writeback 或隐式吞掉追加需求。

R8 retry 是“同一失败 AgentTask/失败 nodeRun、同一检查点、只重跑一次”；R11 replan 是“放弃旧路线、生成新 Brief 和新任务”，不能互相伪装。建议优先处理安全阻塞（R6/R9/writeback），其次处理 R8 retry；存在有效 retry binding 时默认阻止 replan，只有用户明确放弃/关闭该 retry 案件后才可重新规划，且关闭动作仍走原卡和审计。

## 5. 授权、点击与实施切分

新方案若需修改源码，旧源码写授权一律不继承，按 R10 重新生成候选和授权卡；旧 grant 只能作为历史证据。只读授权可在同一 actor、workspace、资源和未撤销版本下由服务端重新核验后绑定到新 Brief，不能跨 workspace/epoch 自动继承，也不能升级为写权限。建议用户交互为：活动中先 1 次停止确认（仅 EXECUTING），1 次替代 Brief 确认；源码改动另加 1 次授权卡，冲突/对账按原卡处理。

拟拆两轮：R11a 只做 server 端 replan draft、版本冻结/激活、旧 binding 失效和 File/PostgreSQL 事务；R11b 再接 Web/Desktop 卡片与 generic_llm 的候选方案展示。拟改文件组为 shared intent/replan 合同与不变式，server `message-routing` 的 replan executor/guard、`sessions`、`orchestrator`、`queue/execution.worker`、`persistence` 及对应 spec；不解冻编译器、scope resolver 或 runtime policy。

先写红例：当前 replan 仍返回 `INTENT_ACTION_EXECUTOR_UNAVAILABLE`。转绿验收覆盖三种允许状态、EXECUTING 停止门、Decision 保留和源码不回滚、三类版本递增与迟到拒绝、拒绝零派发、R6/R8/R9/writeback/R10 阻塞、R8 与 R11 互斥、读写授权继承边界、重复/并发/重启/未知派发；File 与一次性 PostgreSQL 分别验证事务和 claim。全程 fixture/mock，不跑真实模型。

## 待用户拍板

1. EXECUTING 是否必须先停止确认后 replan（本设计建议是），还是直接拒绝。
2. PAUSED 是否纳入允许状态（本设计建议仅限已确认停止且无阻塞）。
3. 同时存在 R8 retry 时，是否允许用户用显式“放弃 retry”关闭后 replan；默认优先级建议 R6/R9/writeback > R8 > R11。
4. 同一 workspace 且未撤销的只读授权是否允许服务端重新核验后绑定新 Brief（本设计建议允许），以及拒绝 replan 后是否固定停在 `WAIT_USER_DECISION`。

本轮只交付设计，未改产品代码、未运行测试/构建或模型、未提交、未推送。
