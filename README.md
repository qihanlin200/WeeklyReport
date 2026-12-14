# WeeklyReport · 双周海报工作室

面向 DSH 的项目周报与双周报插件，当前版本 **1.30.0**。

- 三套内置信纸、自定义背景与模板、图层编辑和文字对齐。
- 动态栏目、富文本、图片、表格、里程碑和甘特图。
- Word / Markdown 统一导入，解析预览、目录过滤和章节调整。
- 当前栏目 / 全文 AI 润色、AI 6G 热点资讯。
- 高、中、低风险标签及图标插入。
- Markdown、高清 PDF、图片、EML 导出与 Outlook 撰写入口。

## 核心网周报智能润色

使用 [周报智能润色 Skill](skills/weekly-report-polish/SKILL.md) 识别技术洞察、性能、项目计划、交付、风险和人员贡献，按内容选择呈现方式。处理记录与流式正文分开展示，支持原文对照和撤销。

普通表格可选择指标卡、前后对照、条形、柱状、折线、环形、堆叠条、雷达及风险矩阵等视图。图表跟随原表数据，编辑数值请修改表格。单位、范围或日期不明确时优先保留明细。具体字段和限制见 [AI 润色使用说明](poster-studio/docs/ai-polish.md)。

## 开发与构建

需要 Node.js 和 npm。在项目根目录运行：

```sh
npm ci --prefix poster-studio
npm test --prefix poster-studio
npm run build --prefix poster-studio
```

`poster-studio/bundle/` 是可安装的 DSH 插件包，构建时会复制 `skills/weekly-report-polish`。按照 DSH 的本地插件安装机制加载该目录；更新宿主命令后保存草稿并退出、重启 DSH。

DSH 插件名称为 `@local/poster-studio`。模型和联网调用使用当前 DSH 会话的能力，不在本仓库配置 API 密钥。前端通过宿主命令执行本地保存、导出和 Outlook 操作。

## 目录

- `poster-studio/src/`：编辑器与导入、预览、导出界面。
- `poster-studio/index.js`、`polish.js`、`hotspots.js`、`save-dialog.js`：DSH 宿主逻辑。
- `poster-studio/assets/`、`locale/`、`licenses/`：资源、语言文件及第三方许可证。
- `poster-studio/tests/`：模型输出校验、资讯检索流程和 PDF 分页测试。
- `skills/`：Word 转周报与周报智能润色指引。
- `docs/`：需求分析与评审；`poster-studio/docs/`：功能说明。

安装包、构建目录、依赖、旧版本与过程截图不纳入 Git。项目包含示例内容，不代表真实业务数据。

导出邮件中正文保持可编辑，标题牌匾和复杂装饰以嵌入图片保留；邮件客户端可能有渲染差异，尚不能保证所有 Outlook 版本与预览逐像素一致。
