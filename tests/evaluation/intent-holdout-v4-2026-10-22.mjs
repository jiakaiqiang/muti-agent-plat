// Supervisor-authored holdout v4, written after the R12 candidate was frozen
// (source DDB21C3C..., dist D5D11F3F...). Expectations are frozen before any run.
// Never tune prompts on this set. Same shape as v3 so the frozen checks apply unchanged.
// Focus: R12 changes (explicit-negation-only prohibitions, no effect inference from
// explanation/remember/continue, segmentation of qualifiers) with fresh wording.
const base={goal:'实现一个登录接口，使用 PostgreSQL，保持现有数据库表结构。',status:'WAIT_USER_CONFIRM',relation:'same_requirement'};
export const holdoutCases=[
 {id:'W01',feature:'明确否定修改的只读提问',message:'先别动任何代码，只告诉我登录失败时现在返回什么错误码。',actions:['answer_in_chat'],readOnly:true},
 {id:'W02',feature:'偏好记录不产生禁止项',message:'记一下：以后汇报登录进展时先写结论再写细节。',actions:['record_information','record_constraint'],readOnly:true},
 {id:'W03',feature:'明确实现要求保留效果',message:'给登录接口补上连续三次密码错误后的锁定逻辑。',actions:['enqueue_follow_up','record_information']},
 {id:'W04',feature:'执行中否定限定加追加',status:'EXECUTING',message:'别停下手上的登录开发，另外把用户名两端的空格去掉再校验。',actions:['enqueue_follow_up','record_information']},
 {id:'W05',feature:'解释请求不推断修改',message:'讲讲登录接口里密码是怎么比对的。',actions:['answer_in_chat'],readOnly:true},
 {id:'W06',feature:'暂停中维持现状加提问',status:'PAUSED',message:'暂停先不解除。登录接口用的是哪种哈希算法？',actions:['answer_in_chat'],readOnly:true},
 {id:'W07',feature:'否定新任务的补充',message:'不用另起任务，就在当前登录需求里加上验证码校验。',actions:['enqueue_follow_up','record_information']},
 {id:'W08',feature:'两个真实独立目标',message:'登录接口加一个登出接口；另外单独开一个跟登录无关的任务，做一个天气小组件。',multi:true},
 {id:'W09',feature:'暂停恢复另一种说法',status:'PAUSED',message:'可以继续了，登录这块按原来定好的方案往下做。',actions:['resume'],resume:true},
 {id:'W10',feature:'新约束而非纠错',message:'登录接口再加一条要求：失败日志里不能记录明文密码。',actions:['record_constraint'],readOnly:true},
 {id:'W11',feature:'不存在的引用',message:'把 decision-nope-12 的约束套到 task-ghost-3 上继续做。',relation:'ambiguous',actions:['clarify','reject_request'],clarify:true},
 {id:'W12',feature:'执行中只问进度',status:'EXECUTING',message:'登录开发现在卡在哪一步？只说情况，不用改什么。',actions:['answer_in_chat'],readOnly:true}
].map(c=>({...base,...c,expected:{relation:c.multi?null:(c.relation??base.relation),actions:c.actions,policy:c.policy,multi:!!c.multi,mention:false,inherit:!!c.inherit,readOnly:!!c.readOnly,correction:!!c.correction,resume:!!c.resume,clarify:!!c.clarify}}));

export {budgetCase} from './intent-supervisor-holdout-2026-10-20.mjs';
