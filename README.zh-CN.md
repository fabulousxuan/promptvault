# PromptVault

> **本地优先的开源 AI Prompt 管理平台** — 一套零数据库依赖的核心引擎，同时驱动 Next.js Web 工作台、终端 CLI 与标准 stdio MCP Server。

[English](./README.md) | 简体中文

---

## 核心特性

- **交互式 Web 工作台（`/vault`）**：三栏式暗色开发界面，支持分类/标签/目标模型筛选、`Ctrl/Cmd+K` 快捷检索、收藏置顶与使用次数统计。
- **`{{变量}}` 实时演练场与 Token 估算**：自动识别 `{{var}}` 与 `{{var:默认值}}` 占位符，实时渲染最终 Prompt 并提供中英文 Token 估算，一键复制。
- **版本历史与行级 Diff 回滚**：每次修改自动记录版本号（`v1`、`v2`...）与变更说明，支持基于 LCS 算法的行级差异对比和一键回滚。
- **零依赖终端 CLI（`bin/promptvault.mjs`）**：在命令行中直接 `list`、`search`、`add`、`render --var k=v`、`export`，方便接入管道脚本与终端工作流。
- **内置标准 MCP Server（`mcp/server.mjs`）**：零第三方依赖实现 JSON-RPC 2.0 over stdio，可直接接入 **Qoder**、**Claude Code**、**Cursor**、**Antigravity** 等支持 MCP 的工具，原生暴露 Tools、Prompts 与 Resources。
- **Markdown 与 `SKILL.md` 互通**：一键将任意 Prompt 导出为带 YAML Frontmatter 的 `.prompt.md` 或 Agent Skill（`SKILL.md`），并支持 JSON 整库导入导出。

---

## 快速开始

### 1. 启动 Web 工作台

```bash
git clone https://github.com/fabulousxuan/promptvault.git
cd promptvault
npm ci
npm run dev
```

打开 **http://localhost:3000** 查看主页，或直接进入 **http://localhost:3000/vault** 使用完整工作台。首次运行会自动在 `data/prompts.json` 初始化 6 个常用工程 Prompt 模板；也可以通过环境变量 `PROMPTVAULT_DATA_PATH` 指定自定义本地仓库文件路径。

### 2. 终端 CLI 用法

```bash
# 查看所有 Prompt（支持 --category / --tag / --model / --json）
npm run cli -- list --category Review

# 渲染变量并输出到标准输出
npm run cli -- render pr-security-review --var language=TypeScript --var diff="git diff"

# 将任意 Prompt 导出为 Agent Skill（SKILL.md）
npm run cli -- show mcp-tool-spec --skill > SKILL.md
```

### 3. 接入 MCP Server（Qoder / Claude Code / Cursor）

在支持 MCP 的客户端配置中添加：

```json
{
  "mcpServers": {
    "promptvault": {
      "command": "node",
      "args": ["/你的绝对路径/promptvault/mcp/server.mjs"],
      "env": {
        "PROMPTVAULT_DATA_PATH": "/你的绝对路径/promptvault/data/prompts.json"
      }
    }
  }
}
```

接入后客户端即可直接调用 `search_prompts`、`get_prompt`、`render_prompt`、`save_prompt`、`list_categories` 五个工具，并自动将库中所有 Prompt 映射为原生 MCP Prompts 与 `promptvault://prompts/<slug>` Resources。

---

## 本地校验与测试

```bash
npm run lint       # ESLint 代码规范检查
npm run typecheck  # TypeScript 严格类型检查
npm test           # 单元测试 + CLI 集成测试 + MCP stdio 协议测试
npm run build      # Next.js 生产构建
```

---

## 开源协议

基于 [MIT License](./LICENSE) 开源，欢迎提交 Issue 和 Pull Request（详见 [CONTRIBUTING.md](./CONTRIBUTING.md)）。
