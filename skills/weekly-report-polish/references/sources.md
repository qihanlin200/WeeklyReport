# 参考来源与改编边界

本 skill 的指令为针对 DSH 中文双周报独立编写的整合规则，未捆绑外部项目源码或脚本，也不把外部工具依赖视为 DSH 已有能力。以下为调研依据与参考范围：

- [baoyu-format-markdown](https://github.com/JimLiu/baoyu-skills/blob/main/skills/baoyu-format-markdown/SKILL.md)：结构分析、标题、重点、列表、引用、分隔与中文排版。其“只整理格式、不改写”原则适用于本 skill 的仅整理格式模式；不采用其传播性标题或 SEO/frontmatter 流程。
- [OpenAI build-report](https://github.com/openai/plugins/blob/main/plugins/data-analytics/skills/build-report/SKILL.md)：领导汇报的结论、证据、解释、限制和行动，以及单列阅读与真实来源。没有复制其专属 artifact/MCP/发布流程。
- [OpenAI visualize-data](https://github.com/openai/plugins/blob/main/plugins/data-analytics/skills/visualize-data/SKILL.md)：按数据关系与读者问题选图，核对口径、数据充分性与呈现质量。图形由当前编辑器能力实现。
- [OpenAI gantt-chart-visualization](https://github.com/openai/plugins/blob/main/plugins/build-web-data-visualization/skills/gantt-chart-visualization/SKILL.md)：区分时间跨度、关键节点、状态表与依赖关系，不把所有项目进展画成甘特图。
- [Anthropic internal-comms](https://github.com/anthropics/skills/blob/main/skills/internal-comms/SKILL.md)：事实性项目同步与领导阅读需求。没有照搬其简短 3P 版式，不强行压缩当前双周报的信息量。
- [OpenAI UML/software architecture visualization](https://github.com/openai/plugins/blob/main/plugins/build-web-data-visualization/skills/uml-and-software-architecture-visualization/SKILL.md)：为研发进展区分流程、交互、架构和依赖图。

这些来源供追溯参考，运行本 skill 不要求联网读取它们；完整执行规则在本包中。未来若引入第三方脚本、代码或资产，需要另外核对对应文件许可与部署依赖。
