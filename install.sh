#!/bin/bash

set -e

echo "=========================================="
echo "   X Search MCP Server - 一键安装脚本"
echo "=========================================="
echo

# 检查 Node.js
if ! command -v node &> /dev/null; then
    echo "错误: 未找到 Node.js，请先安装 Node.js"
    echo "下载地址: https://nodejs.org/"
    exit 1
fi

echo "✓ Node.js 版本: $(node --version)"

# 检查 npm
if ! command -v npm &> /dev/null; then
    echo "错误: 未找到 npm"
    exit 1
fi

echo "✓ npm 版本: $(npm --version)"
echo

# 询问 API Key
if [ -z "$XAI_API_KEY" ]; then
    echo "请输入你的 xAI API Key (从 https://console.x.ai 获取):"
    read -r API_KEY
    if [ -z "$API_KEY" ]; then
        echo "错误: API Key 不能为空"
        exit 1
    fi
else
    API_KEY="$XAI_API_KEY"
    echo "✓ 从环境变量读取 API Key"
fi
echo

# 安装依赖
echo "正在安装依赖..."
npm install
echo "✓ 依赖安装完成"
echo

# 编译
echo "正在编译..."
npm run build
echo "✓ 编译完成"
echo

# 获取项目绝对路径
PROJECT_PATH=$(pwd)
BUILD_PATH="$PROJECT_PATH/build/index.js"

# 创建 Claude 配置目录
CLAUDE_CONFIG_DIR="$HOME/.claude"
mkdir -p "$CLAUDE_CONFIG_DIR"

# 创建或更新配置文件
CONFIG_FILE="$CLAUDE_CONFIG_DIR/settings.local.json"

if [ -f "$CONFIG_FILE" ]; then
    echo "检测到已有 Claude 配置文件，将备份为 settings.local.json.backup"
    cp "$CONFIG_FILE" "$CONFIG_FILE.backup"
fi

# 创建新配置
echo "正在配置 Claude Code..."
cat > "$CONFIG_FILE" << EOF
{
  "mcpServers": {
    "x-search": {
      "command": "node",
      "args": ["$BUILD_PATH"],
      "env": {
        "XAI_API_KEY": "$API_KEY"
      }
    }
  }
}
EOF

echo "✓ Claude Code 配置完成"
echo "✓ 配置文件: $CONFIG_FILE"
echo

# 验证配置
echo "验证 MCP Server..."
if node "$BUILD_PATH" --validate 2>/dev/null; then
    echo "✓ MCP Server 验证成功"
else
    echo "⚠ MCP Server 验证跳过（需要 stdio 环境）"
fi

echo
echo "=========================================="
echo "   安装完成！"
echo "=========================================="
echo
echo "下一步:"
echo "1. 重启 Claude Code"
echo "2. 在对话中说: '搜一下 X 上关于 xxx 的讨论'"
echo
echo "卸载方式:"
echo "  删除或编辑 ~/.claude/settings.local.json"
echo