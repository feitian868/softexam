# 真题套题补充指引

本目录存放**近 5 年完整真题套题**，每套题一个 YAML 文件，命名规范：`real-{YYYY-MM}.yaml`，如 `real-2024-05.yaml`（2024 年上半年）。

## 标准结构

```yaml
exam_id: "2024-05"                  # 文件名必须与此一致
title: "2024年上半年 信息系统项目管理师"
note: "结构说明 / 精简说明"
sections:
  - type: "choice"                  # 固定顺序：choice → case → essay
    duration_min: 150               # 真实考试 150 分钟
    question_ids: ["ch08-001", ...] # 引用 data/choice/ 中已存在的题目 ID，真实 75 题
  - type: "case"
    duration_min: 90                # 真实 90 分钟
    question_ids: ["2024-05-case1-q1", ...]  # 引用 data/case/ 种子，真实 3 题
  - type: "essay"
    duration_min: 120               # 真实 120 分钟，2 选 1
    essay:
      - essay_id: "2024-05-essay1"
        title: "论 XX 管理"
        requirement: "完整题干（约 100-200 字）"
        reference:
          framework: "参考框架 → 可作摘要模板"
          key_points: ["要点 1", "要点 2", ...]
```

## question_ids 引用规则

| section type | 引用来源 | 校验 |
|---|---|---|
| choice | `data/choice/{chapter_id}.yaml` 中 `question_id` | 加载器自动校验，缺失会抛出明确错误 |
| case | `data/case/*.yaml` 中 `question_id` | 同上 |
| essay | 内联 `essay_id`，不引用外部文件 | 无校验 |

## essay.reference 填写规范

- `framework`：50-100 字，给出摘要+正文结构骨架
- `key_points`：5-8 条要点，每条 10-30 字
- 用于交卷后展示"参考答案"，帮助用户自评

## 建议补充顺序

1. `real-2023-11.yaml`（2023 年下）
2. `real-2023-05.yaml`（2023 年上）
3. `real-2022-11.yaml`（2022 年下）
4. `real-2022-05.yaml`（2022 年上）

注意：选择题和案例题的题干内容**不在此文件中写**，统一存放在 `data/choice/` 和 `data/case/` 中。
