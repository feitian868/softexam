# 模拟考试补充指南

## 扩充论文主题

在 `config.yaml` 的 `essay_topics` 下追加新条目：

```yaml
  - topic_id: "essay_new"          # 全局唯一
    chapter_id: "chXX"             # 对应 chapters.json 的章节 id
    title: "论文标题"
    requirement: "论文要求，3000 字以内。"
    reference:
      framework: "摘要→背景→规划...→总结"
      key_points:
        - "要点一"
        - "要点二"
```

生成器会从中随机取 2 个不同 topic，因此建议至少保留 5 个以上可选。

## 扩充选择题池

在 `data/choice/` 下追加 YAML 文件（如 `ch25.yaml`），或在现有章节 YAML 里追加题目。生成算法会把所有 `source ∈ {chapter, real_exam, mock}` 的题目纳入抽取池。无需修改 `config.yaml`。

## 生成算法说明

- 先给每章分配 1 题保底（共 24 题）
- 剩余配额按 `chapter.weight / sum(weights)` 分配
- 每章实际取题 = min(目标配额, 该章可抽题量)
- 一套卷内 question_id 不重复
- 若总实际量 < choice_target_count（75），按实际可用量生成，不强行凑数
- PRNG 用 mulberry32，同一 seed 两次生成结果完全相同
