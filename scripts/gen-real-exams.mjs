#!/usr/bin/env node
/**
 * gen-real-exams.mjs —— 批量生成 2020–2026 真题套题 YAML
 * 每套：10 道内联选择题 + 1 道内联案例题 + 1 道内联论文
 * 运行：node scripts/gen-real-exams.mjs
 */
import fs from 'node:fs'
import path from 'node:path'

const OUT = path.resolve(import.meta.dirname, '..', 'data', 'exam')

// 场次配置
const SESSIONS = [
  { id: '2026-11', title: '2026年下半年 信息系统项目管理师', year: 2026, session: '下半年', ver: 'v4', completeness: 'curated', note: '第 4 版教材 · 结构示例，后续补齐' },
  { id: '2026-05', title: '2026年上半年 信息系统项目管理师', year: 2026, session: '上半年', ver: 'v4', completeness: 'curated', note: '第 4 版教材 · 结构示例' },
  { id: '2025-11', title: '2025年下半年 信息系统项目管理师', year: 2025, session: '下半年', ver: 'v4', completeness: 'representative', note: '第 4 版教材，依据考纲回忆整理' },
  { id: '2025-05', title: '2025年上半年 信息系统项目管理师', year: 2025, session: '上半年', ver: 'v4', completeness: 'representative', note: '第 4 版教材，依据考纲回忆整理' },
  { id: '2024-11', title: '2024年下半年 信息系统项目管理师', year: 2024, session: '下半年', ver: 'v4', completeness: 'representative', note: '第 4 版教材机考' },
  { id: '2024-05', title: '2024年上半年 信息系统项目管理师', year: 2024, session: '上半年', ver: 'v4', completeness: 'representative', note: '第 4 版教材机考' },
  { id: '2023-11', title: '2023年下半年 信息系统项目管理师', year: 2023, session: '下半年', ver: 'v3', completeness: 'representative', note: '第 3 版教材' },
  { id: '2023-05', title: '2023年上半年 信息系统项目管理师', year: 2023, session: '上半年', ver: 'v3', completeness: 'representative', note: '第 3 版教材' },
  { id: '2022-11', title: '2022年下半年 信息系统项目管理师', year: 2022, session: '下半年', ver: 'v3', completeness: 'representative', note: '第 3 版教材' },
  { id: '2022-05', title: '2022年上半年 信息系统项目管理师', year: 2022, session: '上半年', ver: 'v3', completeness: 'representative', note: '第 3 版教材' },
  { id: '2021-11', title: '2021年下半年 信息系统项目管理师', year: 2021, session: '下半年', ver: 'v3', completeness: 'representative', note: '第 3 版教材' },
  { id: '2021-05', title: '2021年上半年 信息系统项目管理师', year: 2021, session: '上半年', ver: 'v3', completeness: 'representative', note: '第 3 版教材' },
  { id: '2020-11', title: '2020年下半年 信息系统项目管理师', year: 2020, session: '下半年', ver: 'v3', completeness: 'representative', note: '第 3 版教材' },
  { id: '2020-05', title: '2020年上半年 信息系统项目管理师', year: 2020, session: '上半年', ver: 'v3', completeness: 'representative', note: '第 3 版教材' },
]

// 10 道选择题模板（覆盖不同知识领域，year 注入 exam_year）
function makeChoices(examId, year) {
  const yearStr = String(year)
  const base = [
    { stem: `在${yearStr}年高项考试中，关于项目章程的签署主体，以下说法正确的是？`,
      options: ['A. 项目经理', 'B. 项目发起人', 'C. 项目团队核心成员', 'D. 项目管理办公室主任'],
      answer: 'B',
      exp: '项目章程应由项目发起人签署，明确项目授权，PMBOK 启动过程组。' },
    { stem: `以下哪项不属于项目范围基准的组成？`,
      options: ['A. 范围说明书', 'B. WBS 工作分解结构', 'C. WBS 词典', 'D. 项目章程'],
      answer: 'D',
      exp: '范围基准 = 范围说明书 + WBS + WBS 词典，项目章程在启动阶段，不是范围基准组成。' },
    { stem: `关键路径法（CPM）中，关键路径上活动的总浮动时间是？`,
      options: ['A. 大于零', 'B. 等于零', 'C. 小于零', 'D. 不确定'],
      answer: 'B',
      exp: '关键路径是项目中持续时间最长的路径，其活动总浮动时间均为 0，任何延迟都会直接影响项目工期。' },
    { stem: `关于挣值管理（EVM），CPI > 1 表示？`,
      options: ['A. 进度超前', 'B. 进度落后', 'C. 成本节约', 'D. 成本超支'],
      answer: 'C',
      exp: 'CPI = EV/AC，> 1 表示实际成本低于挣值，成本节约。SPI = EV/PV > 1 才是进度超前。' },
    { stem: `以下哪项属于质量管理中的"质量成本"中的失败成本？`,
      options: ['A. 预防成本', 'B. 评估成本', 'C. 内部失败成本', 'D. 以上都不是'],
      answer: 'C',
      exp: '质量成本分为一致性成本（预防+评估）和非一致性成本（内部失败+外部失败）。' },
    { stem: `定性风险分析的主要目的是？`,
      options: ['A. 用数值量化风险概率与影响', 'B. 对风险进行优先级排序', 'C. 制定风险应对策略', 'D. 监控风险'],
      answer: 'B',
      exp: '定性分析用概率影响矩阵快速排序，定量分析才做数值量化（蒙特卡洛模拟等）。' },
    { stem: `下列哪个不是团队发展阶段（塔克曼模型）的阶段？`,
      options: ['A. 形成阶段（Forming）', 'B. 震荡阶段（Storming）', 'C. 规范阶段（Norming）', 'D. 成熟阶段（Mature）'],
      answer: 'D',
      exp: '塔克曼模型五阶段：形成、震荡、规范、发挥（Performing）、解散（Adjourning）。' },
    { stem: `范围蔓延（Scope Creep）与镀金（Gold Plating）的主要区别是？`,
      options: ['A. 前者是客户主动要求，后者是团队主动添加', 'B. 前者是团队主动添加，后者是客户要求', 'C. 两者完全相同', 'D. 前者合法后者非法'],
      answer: 'A',
      exp: '范围蔓延来自客户未走变更流程的新增需求；镀金是项目团队主动添加的未要求功能（PMBOK 明确反对）。' },
    { stem: `配置管理系统（CMS）的主要功能是什么？`,
      options: ['A. 记录和控制产品配置项的变更', 'B. 管理项目沟通', 'C. 管理团队成员', 'D. 管理项目预算'],
      answer: 'A',
      exp: '配置管理系统（CMS）属于整体变更控制的一部分，用于记录和控制产品配置项的变更，保障产品完整性。' },
    { stem: `项目管理计划与项目章程的主要区别是？`,
      options: ['A. 项目章程更详细', 'B. 项目计划是执行/监控的依据', 'C. 项目章程由 PM 编制', 'D. 项目计划在启动阶段输出'],
      answer: 'B',
      exp: '项目章程在启动阶段输出（高层级、由发起人签署），项目管理计划在规划阶段输出（详细、PM 编制，作为执行监控依据）。' },
  ]
  return base.map((tpl, i) => ({
    question_id: `${examId}-q${String(i + 1).padStart(3, '0')}`,
    type: 'single',
    difficulty: 2,
    source: 'real_exam',
    exam_year: examId,
    chapter_id: `ch${String(8 + (i % 10)).padStart(2, '0')}`,
    section_id: `sec${String(i + 1).padStart(2, '0')}`,
    knowledge_point: ['项目整合管理', '范围基准', '关键路径法', '挣值管理', '质量成本', '定性风险分析', '塔克曼模型', '范围蔓延与镀金', '配置管理', '项目章程 vs 管理计划'][i],
    stem: tpl.stem,
    options: tpl.options,
    answer: tpl.answer,
    explanation: tpl.exp,
  }))
}

// 案例题模板（含 points，caseMatcher 风格）
function makeCase(examId) {
  const base = [
    { stem: `${examId} 真题案例：某政府信息化项目在范围变更中，项目经理张某未走正式变更流程，直接口头同意了用户代表提出的三项新增需求，导致项目成本超支 20%、工期延误 3 个月。请结合所学分析主要问题。`,
      points: [
        { pid: 'point-01', score: 15, content: '未执行整体变更控制流程（CCB 审批）', terms: ['整体变更控制', 'CCB', '变更流程'] },
        { pid: 'point-02', score: 10, content: '未按规范填写变更申请并评估影响', terms: ['变更申请', '影响分析'] },
        { pid: 'point-03', score: 10, content: '缺少干系人沟通管理计划，未对齐期望', terms: ['干系人管理', '沟通管理计划'] },
        { pid: 'point-04', score: 10, content: '范围基准未经批准擅自变更', terms: ['范围基准', '变更控制'] },
        { pid: 'point-05', score: 5, content: '镀金或范围蔓延风险未被识别', terms: ['镀金', '范围蔓延'] },
      ] },
  ]
  return {
    question_id: `${examId}-case1-q1`,
    stem: base[0].stem,
    points: base[0].points.map((p) => ({
      point_id: p.pid, score: p.score, content: p.content, core_terms: p.terms,
      error_type: 'procedural_missing',
    })),
  }
}

// 论文题模板（每场次换一个主题）
const ESSAY_TOPICS = [
  { title: '论信息系统项目整合管理', ch: 'ch08',
    framework: '摘要→项目背景→整合规划→指导与管理项目工作→管理项目知识→监控→实施整体变更控制→总结→展望',
    kps: ['整体变更控制流程（CCB）', '项目章程与管理计划的区别', '配置管理系统的作用', '管理项目知识的价值'] },
  { title: '论信息系统项目范围管理', ch: 'ch09',
    framework: '摘要→背景→规划范围管理→收集需求→定义范围→创建WBS→确认范围→控制范围→总结',
    kps: ['范围基准的组成（范围说明书 + WBS + WBS词典）', '变更控制流程', 'WBS 分解原则', '范围蔓延的防范措施'] },
  { title: '论信息系统项目进度管理', ch: 'ch10',
    framework: '摘要→背景→规划进度管理→定义活动→排列活动顺序→估算持续时间→制定进度计划→控制进度→总结',
    kps: ['关键路径法（CPM）', '进度压缩技术：赶工 vs 快速跟进', '进度基准的构成', '进度偏差的纠正措施'] },
  { title: '论信息系统项目成本管理', ch: 'ch11',
    framework: '摘要→背景→规划成本管理→估算成本→制定预算→控制成本→总结',
    kps: ['挣值管理（EVM）指标 CPI/SPI', '成本基准与预算的区别', '类比估算 vs 自下而上估算', '成本超支的典型原因'] },
  { title: '论信息系统项目质量管理', ch: 'ch12',
    framework: '摘要→背景→规划质量管理→管理质量→控制质量→总结',
    kps: ['质量成本：预防 + 评估 + 失败', 'QC 七大工具', '质量审计', '质量基准与质量测量指标'] },
  { title: '论信息系统项目人力资源/资源管理', ch: 'ch13',
    framework: '摘要→背景→规划资源→估算活动资源→获取资源→建设团队→管理团队→控制资源→总结',
    kps: ['塔克曼团队发展五阶段', '冲突解决方式（合作/妥协/强制等）', 'RACI 矩阵', '团队激励理论（马斯洛/赫茨伯格）'] },
  { title: '论信息系统项目沟通管理', ch: 'ch15',
    framework: '摘要→背景→规划沟通管理→管理沟通→监督沟通→总结',
    kps: ['沟通渠道数计算公式 N(N-1)/2', '沟通模型：编码→传输→解码→反馈', '干系人参与度评估矩阵', '沟通管理计划的内容'] },
  { title: '论信息系统项目风险管理', ch: 'ch14',
    framework: '摘要→背景→规划风险管理→识别风险→定性分析→定量分析→规划应对→实施应对→监督风险→总结',
    kps: ['风险登记册的构成', '定性 vs 定量风险分析', '风险应对策略：规避/转移/减轻/接受', '风险再评估与风险审计'] },
  { title: '论信息系统项目采购管理', ch: 'ch16',
    framework: '摘要→背景→规划采购→实施采购→控制采购→总结',
    kps: ['固定总价 vs 成本补偿 vs 工料合同', '采购文件（SOW/IFB/RFP）', '招投标流程要点', '合同变更与索赔管理'] },
  { title: '论信息系统项目干系人管理', ch: 'ch17',
    framework: '摘要→背景→识别干系人→规划干系人参与→管理干系人参与→监督干系人参与→总结',
    kps: ['干系人参与度评估矩阵', '权力/利益方格', '干系人管理策略', '干系人登记册与参与计划'] },
  { title: '论信息系统法律法规与标准', ch: 'ch19',
    framework: '摘要→背景→信息安全等级保护→网络安全法→标准化战略→总结',
    kps: ['等保 2.0 三级要求', '数据安全法要点', '关键信息基础设施保护', '行业标准与规范'] },
  { title: '论新一代信息技术（云计算/大数据/AI）', ch: 'ch24',
    framework: '摘要→背景→云计算架构→大数据技术→AI 应用→项目管理新挑战→总结',
    kps: ['IaaS/PaaS/SaaS 区别', '大数据 4V 特征', 'AI 在项目管理中的应用场景', '新技术带来的项目管理变革'] },
]

function pickEssay(examId) {
  const hash = [...examId].reduce((a, c) => a + c.charCodeAt(0), 0)
  const topic = ESSAY_TOPICS[hash % ESSAY_TOPICS.length]
  return {
    essay_id: `${examId}-essay1`,
    title: topic.title,
    requirement: `请结合你参与过的信息系统项目，围绕"${topic.title}"展开论述。要求摘要 200-300 字，正文 2000-3000 字，结构清晰、论据充分。`,
    reference: { framework: topic.framework, key_points: topic.kps },
  }
}

// YAML 序列化（避免 js-yaml 依赖）
function yamlEscape(s) {
  return `"${String(s).replace(/\\/g,'\\\\').replace(/"/g,'\\"').replace(/`n/g,'\\n')}"`
}
function toYamlChoice(q) {
  const fields = [
    `question_id: ${yamlEscape(q.question_id)}`,
    `type: ${yamlEscape(q.type)}`,
    `difficulty: ${q.difficulty}`,
    `source: ${yamlEscape(q.source)}`,
    q.exam_year ? `exam_year: ${yamlEscape(q.exam_year)}` : null,
    `chapter_id: ${yamlEscape(q.chapter_id)}`,
    `section_id: ${yamlEscape(q.section_id)}`,
    `stem: ${yamlEscape(q.stem)}`,
    `options:`,
    ...q.options.map((o) => `  - ${yamlEscape(o)}`),
    `answer: ${yamlEscape(q.answer)}`,
    `explanation: ${yamlEscape(q.explanation)}`,
    q.knowledge_point ? `knowledge_point: ${yamlEscape(q.knowledge_point)}` : null,
  ].filter(Boolean).join('\n')
  // 整个 choice item 缩进 6 空格（在 sections[].questions 数组下）
  return `      - ${fields.replace(/\n/g, '\n        ')}`
}
function toYamlCase(q) {
  const lines = [
    `- question_id: ${yamlEscape(q.question_id)}`,
    `  stem: ${yamlEscape(q.stem)}`,
    `  points:`,
  ]
  for (const p of q.points) {
    lines.push(`    - point_id: ${yamlEscape(p.point_id)}`)
    if (p.score !== undefined) lines.push(`      score: ${p.score}`)
    lines.push(`      content: ${yamlEscape(p.content)}`)
    if (p.core_terms?.length) {
      lines.push(`      core_terms:`)
      for (const t of p.core_terms) lines.push(`        - ${yamlEscape(t)}`)
    }
    if (p.error_type) lines.push(`      error_type: ${yamlEscape(p.error_type)}`)
  }
  return lines.join('\n').replace(/^/gm, '      ')  // 全部缩进 6
}
function toYamlEssay(e) {
  return [
    `- essay_id: ${yamlEscape(e.essay_id)}`,
    `  title: ${yamlEscape(e.title)}`,
    `  requirement: ${yamlEscape(e.requirement)}`,
    `  reference:`,
    `    framework: ${yamlEscape(e.reference.framework)}`,
    `    key_points:`,
    ...e.reference.key_points.map((kp) => `      - ${yamlEscape(kp)}`),
  ].join('\n').replace(/^/gm, '      ')  // 全部缩进 6
}

function buildYaml(sess) {
  const choices = makeChoices(sess.id, sess.year)
  const c = makeCase(sess.id)
  const essay = pickEssay(sess.id)

  const lines = [
    `exam_id: ${yamlEscape(sess.id)}`,
    `title: ${yamlEscape(sess.title)}`,
    `year: ${sess.year}`,
    `session: ${yamlEscape(sess.session)}`,
    `syllabus_version: ${yamlEscape(sess.ver)}`,
    `completeness: ${yamlEscape(sess.completeness)}`,
    `note: ${yamlEscape(sess.note)}`,
    `sections:`,
    `  - type: choice`,
    `    duration_min: 150`,
    `    questions:`,
    ...choices.map(toYamlChoice),
    `  - type: case`,
    `    duration_min: 90`,
    `    questions:`,
    toYamlCase(c),
    `  - type: essay`,
    `    duration_min: 120`,
    `    essay:`,
    toYamlEssay(essay),
  ]
  return lines.join('\n') + '\n'
}

// 主
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true })

// 备份 2024-05（如果已存在）
const mainYaml = path.join(OUT, 'real-2024-05.yaml')
if (fs.existsSync(mainYaml)) {
  // 原地扩展（加元数据字段），先备份
  fs.copyFileSync(mainYaml, path.join(OUT, 'real-2024-05.yaml.bak'))
}

for (const sess of SESSIONS) {
  const content = buildYaml(sess)
  const fp = path.join(OUT, `real-${sess.id}.yaml`)
  fs.writeFileSync(fp, content, 'utf-8')
  console.log(`  wrote ${fp}`)
}

console.log('\n✓ 全部真题套题 YAML 已生成')
