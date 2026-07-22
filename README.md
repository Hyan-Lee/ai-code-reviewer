# AI Code Reviewer

一个基于大语言模型（LLM）的 **AI 代码审查与质量管控** VSCode 插件。
它能对当前文件、选中片段、Git 变更或整个工作区进行智能评审，直接把问题以 VSCode Diagnostics 的形式标注在编辑器中，并生成可交互的质量报告。

## ✨ 主要能力

- 📄 **多粒度审查**：当前文件 / 选中代码 / Git 变更 / 整个工作区
- 🧠 **多模型接入**：OpenAI / Azure OpenAI / DeepSeek / 混元（HunYuan）/ 任意 OpenAI 兼容端点
- 🔎 **六维质量检查**：安全、性能、可读性、可维护性、最佳实践、潜在 Bug
- 🩺 **原生 Diagnostics**：问题直接标记在编辑器，出现在“问题”面板中
- 🖥️ **质量报告 Webview**：聚合评分、错误/警告/提示统计，逐条查看并跳转
- 🗂️ **侧边栏视图**：按文件分组的问题清单 + 审查历史
- 💾 **保存即审查（可选）**：`aiCodeReviewer.reviewOnSave` 开启后自动触发
- 🔐 **API Key 安全存储**：使用 VSCode SecretStorage，不写入配置文件

## 🚀 快速开始

### 1. 安装依赖

```bash
cd ai-code-reviewer
npm install
```

### 2. 以插件开发模式运行

在 VSCode 中打开本目录，按 <kbd>F5</kbd>（或菜单 Run → Start Debugging），会启动一个新的 **Extension Development Host** 窗口。

### 3. 配置 API Key

在新窗口中打开命令面板（<kbd>Ctrl+Shift+P</kbd>），执行：

```
AI Review: 配置 API Key
```

或在 `设置` 中调整：

- `aiCodeReviewer.provider`
- `aiCodeReviewer.apiBaseUrl`
- `aiCodeReviewer.model`

### 4. 开始审查

- 命令面板执行 `AI Review: 审查当前文件`
- 编辑器右键菜单选择 `AI Review: 审查选中代码`
- 状态栏点击 `$(shield) AI Review` 打开质量报告

## 📋 命令列表

| 命令 | 说明 |
| --- | --- |
| `AI Review: 审查当前文件` | 审查当前编辑器中的文件 |
| `AI Review: 审查选中代码` | 审查选中片段（行号会自动映射回原文件） |
| `AI Review: 审查 Git 变更` | 仅审查工作区/暂存区变更的文件 |
| `AI Review: 审查整个工作区` | 批量审查工作区所有源码文件（有确认提示） |
| `AI Review: 打开质量报告` | 打开可交互的 Webview 报告面板 |
| `AI Review: 清除审查标记` | 清空所有 Diagnostics 与缓存 |
| `AI Review: 配置 API Key` | 设置 / 清除已保存的 API Key |

## ⚙️ 配置项

| 配置 | 默认值 | 说明 |
| --- | --- | --- |
| `aiCodeReviewer.provider` | `openai` | 提供商标签（记录用） |
| `aiCodeReviewer.apiBaseUrl` | `https://api.openai.com/v1` | OpenAI 兼容 Base URL |
| `aiCodeReviewer.model` | `gpt-4o-mini` | 模型名称 |
| `aiCodeReviewer.temperature` | `0.2` | 采样温度 |
| `aiCodeReviewer.maxTokens` | `4096` | 单次最大输出 token |
| `aiCodeReviewer.reviewOnSave` | `false` | 保存文件时自动审查 |
| `aiCodeReviewer.severityThreshold` | `info` | 最低展示的严重级别 |
| `aiCodeReviewer.rules` | 全开 | 启用的审查维度 |
| `aiCodeReviewer.excludeGlobs` | `node_modules/dist/...` | 排除文件规则 |
| `aiCodeReviewer.language` | `zh-CN` | 审查反馈语言 |

### 使用 DeepSeek 示例

```json
{
  "aiCodeReviewer.provider": "deepseek",
  "aiCodeReviewer.apiBaseUrl": "https://api.deepseek.com/v1",
  "aiCodeReviewer.model": "deepseek-coder"
}
```

### 使用 Azure OpenAI 示例

```json
{
  "aiCodeReviewer.provider": "azure",
  "aiCodeReviewer.apiBaseUrl": "https://<resource>.openai.azure.com/openai/deployments/<deployment>",
  "aiCodeReviewer.model": "gpt-4o"
}
```

## 🏗️ 项目结构

```
ai-code-reviewer/
├── package.json              # 插件清单（命令、菜单、配置贡献点）
├── tsconfig.json
├── webpack.config.js
├── src/
│   ├── extension.ts          # 主入口：命令注册与生命周期
│   ├── config.ts             # 配置读取 & API Key 存取
│   ├── types.ts              # 类型定义
│   ├── prompt.ts             # System / User Prompt 构建
│   ├── llmClient.ts          # OpenAI 兼容 HTTP 客户端
│   ├── parser.ts             # 模型输出 JSON 提取与规范化
│   ├── reviewEngine.ts       # 审查引擎（编排 prompt → LLM → 解析）
│   ├── reviewStore.ts        # 结果缓存 & 聚合统计
│   ├── diagnostics.ts        # 问题 → VSCode Diagnostic 映射
│   ├── treeViews.ts          # 侧边栏问题/历史视图
│   ├── reportPanel.ts        # 质量报告 Webview
│   └── statusBar.ts          # 状态栏
└── .vscode/                  # F5 调试配置
```

## 🛠️ 打包发布

```bash
npm install -g @vscode/vsce
npm run package
vsce package
```

生成的 `.vsix` 可直接安装到 VSCode 或上架 Marketplace。

## 📎 说明

- 本插件仅通过用户配置的 `apiBaseUrl` 调用其**自有**的 LLM 服务，不会上报任何遥测。
- 单个文件超过 20,000 字符会自动截断以控制成本，请酌情拆分大文件。
- 若模型返回的 JSON 无法解析，将在 `AI Code Reviewer` 输出通道中记录原始响应以便排查。

## 📜 License

MIT
