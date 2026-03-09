@echo off
setlocal enabledelayedexpansion

echo ==========================================
echo    X Search MCP Server - 一键安装脚本
echo ==========================================
echo.

REM 检查 Node.js
where node >nul 2>nul
if errorlevel 1 (
    echo 错误: 未找到 Node.js，请先安装 Node.js
    echo 下载地址: https://nodejs.org/
    pause
    exit /b 1
)

for /f "tokens=*" %%i in ('node --version') do set NODE_VERSION=%%i
echo [*] Node.js 版本: %NODE_VERSION%

REM 检查 npm
where npm >nul 2>nul
if errorlevel 1 (
    echo 错误: 未找到 npm
    pause
    exit /b 1
)

for /f "tokens=*" %%i in ('npm --version') do set NPM_VERSION=%%i
echo [*] npm 版本: %NPM_VERSION%
echo.

REM 询问 API Key
if not defined XAI_API_KEY (
    set /p API_KEY="请输入你的 xAI API Key (从 https://console.x.ai 获取): "
    if "!API_KEY!"=="" (
        echo 错误: API Key 不能为空
        pause
        exit /b 1
    )
) else (
    set API_KEY=%XAI_API_KEY%
    echo [*] 从环境变量读取 API Key
)
echo.

REM 安装依赖
echo 正在安装依赖...
call npm install
if errorlevel 1 (
    echo 错误: 依赖安装失败
    pause
    exit /b 1
)
echo [*] 依赖安装完成
echo.

REM 编译
echo 正在编译...
call npm run build
if errorlevel 1 (
    echo 错误: 编译失败
    pause
    exit /b 1
)
echo [*] 编译完成
echo.

REM 获取项目绝对路径
set "PROJECT_PATH=%cd%"
set "BUILD_PATH=%PROJECT_PATH%\build\index.js"

REM 转换路径中的反斜杠
set "BUILD_PATH=%BUILD_PATH:\=/%"

REM 创建 Claude 配置目录
set "CLAUDE_CONFIG_DIR=%USERPROFILE%\.claude"
if not exist "%CLAUDE_CONFIG_DIR%" mkdir "%CLAUDE_CONFIG_DIR%"

REM 创建或更新配置文件
set "CONFIG_FILE=%CLAUDE_CONFIG_DIR%\settings.local.json"

if exist "%CONFIG_FILE%" (
    echo 检测到已有 Claude 配置文件，将备份为 settings.local.json.backup
    copy "%CONFIG_FILE%" "%CONFIG_FILE%.backup" >nul
)

REM 创建新配置
echo 正在配置 Claude Code...
(
echo {
echo   "mcpServers": {
echo     "x-search": {
echo       "command": "node",
echo       "args": ["%BUILD_PATH%"],
echo       "env": {
echo         "XAI_API_KEY": "%API_KEY%"
echo       }
echo     }
echo   }
echo }
) > "%CONFIG_FILE%"

echo [*] Claude Code 配置完成
echo [*] 配置文件: %CONFIG_FILE%
echo.

echo ==========================================
echo    安装完成！
echo ==========================================
echo.
echo 下一步:
echo 1. 重启 Claude Code
echo 2. 在对话中说: "搜一下 X 上关于 xxx 的讨论"
echo.
echo 卸载方式:
echo   删除或编辑 %%USERPROFILE%%\.claude\settings.local.json
echo.
pause
