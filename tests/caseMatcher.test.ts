/**
 * caseMatcher 验收测试 —— 覆盖需求文档 5.1 节的 4 条验收用例
 */
import { describe, it, expect } from 'vitest'
import { scorePoint, type CasePoint } from '@/matcher/caseMatcher'

// ---------- 测试夹具：scope_change_flow 得分点 ----------
const SCOPE_CHANGE_FLOW_POINT: CasePoint = {
  point_id: 'scope_change_flow',
  error_type: '错流程',
  core_terms: ['变更控制流程', '变更管理流程'],
  logic_terms: ['没有走', '未执行', '直接', '跳过', '绕过', '未按'],
  synonym_accept: ['变更流程', '走变更', '提交变更申请', 'CCB审批', '变更控制委员会'],
  synonym_reject: ['改流程'],
  context_anchors_required: 1,
  score: 5,
}

const SAMPLE_ANCHORS = ['客户频繁变更需求', '没有提交变更申请单', '直接让开发修改']

// ---------- 验收用例 ----------

describe('caseMatcher · 5.1 节验收用例', () => {
  it('用例1："没有走变更流程，直接让开发改了" → full', () => {
    const res = scorePoint(
      '没有走变更流程，直接让开发改了。客户频繁变更需求，没有提交变更申请单。',
      SCOPE_CHANGE_FLOW_POINT,
      SAMPLE_ANCHORS,
    )
    expect(res.verdict).toBe('full')
    expect(res.score).toBe(5)
  })

  it('用例2："不需要走变更流程" → misused, score=0', () => {
    const res = scorePoint(
      '不需要走变更流程，直接让开发改代码',
      SCOPE_CHANGE_FLOW_POINT,
      SAMPLE_ANCHORS,
    )
    expect(res.verdict).toBe('misused')
    expect(res.score).toBe(0)
    expect(res.hint).toContain('术语用反')
  })

  it('用例3："变更管理有问题" → zero（术语未精确命中）', () => {
    const res = scorePoint(
      '这个项目的变更管理有问题，流程走得不好。',
      SCOPE_CHANGE_FLOW_POINT,
      SAMPLE_ANCHORS,
    )
    // "变更管理有问题" 不包含任何 core_terms 或 synonym_accept
    // （"变更流程"、"变更控制流程"、"CCB" 等都不在）
    expect(res.verdict).toBe('zero')
    expect(res.score).toBe(0)
  })

  it('用例4："应该走变更流程" 但锚点未引用 + context_anchors_required=1 → detached', () => {
    const res = scorePoint(
      '项目经理应该走变更流程来控制需求变更',
      SCOPE_CHANGE_FLOW_POINT,
      // 故意给不相关的 anchor 列表，确保引用数 = 0
      ['某个完全不相关的锚点文本'],
    )
    // 命中术语 "变更流程"，也有 "应该"（正面建议视作指出问题） → 走到步骤 4
    // 但 context_anchors_required=1 且引用数 = 0 → detached
    expect(res.verdict).toBe('detached')
    expect(res.score).toBeCloseTo(5 * 0.5, 4)
  })
})

// ---------- 补充覆盖：流水线分支 ----------

describe('caseMatcher · 流水线分支覆盖', () => {
  it('步骤 2 未命中逻辑词 → half', () => {
    const res = scorePoint(
      '我们按照变更控制流程来管理项目',
      SCOPE_CHANGE_FLOW_POINT,
      SAMPLE_ANCHORS,
    )
    // 命中术语但没有"错/未/跳过"类逻辑词，也没有"应该" → half
    expect(res.verdict).toBe('half')
    expect(res.score).toBeCloseTo(5 * 0.5, 4)
  })

  it('全半角和标点归一化生效', () => {
    const res = scorePoint(
      "没 有 走 变 更 流 程 ， CCB 审 批 跳 过 了 ！ 客 户 频 繁 变 更 需 求 。",
      SCOPE_CHANGE_FLOW_POINT,
      SAMPLE_ANCHORS,
    )
    expect(res.verdict).toBe('full')
    expect(res.score).toBe(5)
  })

  it('accept 同义词命中 + logic_term → full', () => {
    // "CCB审批" 是 synonym_accept，"跳过" 是 logic_term
    const res = scorePoint(
      'CCB审批跳过了，客户频繁变更需求',
      SCOPE_CHANGE_FLOW_POINT,
      SAMPLE_ANCHORS,
    )
    expect(res.verdict).toBe('full')
    expect(res.score).toBe(5)
  })

  it('否定词远离术语（中间有 logic 词）→ 不误判 misused', () => {
    // 否定词"不"远离术语，且"跳过"是 logic_term 在中间
    const res = scorePoint(
      '不能接受跳过变更控制流程，客户频繁变更需求，直接让开发修改',
      SCOPE_CHANGE_FLOW_POINT,
      SAMPLE_ANCHORS,
    )
    // 有否定词"不"但中间隔了 "跳过"（logic_term），且整个句子是在批评"跳过"
    expect(res.verdict).not.toBe('misused')
  })

  it('正面建议词 "应该" 触发逻辑词识别', () => {
    const res = scorePoint(
      '项目应该走变更流程来控制客户频繁变更需求，没有提交变更申请单',
      SCOPE_CHANGE_FLOW_POINT,
      SAMPLE_ANCHORS,
    )
    // "应该走变更流程" 里 "应该" 视为指出问题，加上锚点也命中 → full
    expect(res.verdict).toBe('full')
    expect(res.score).toBe(5)
  })
})
