---
kind: upgrade-guide
description: "Enoa Harness 不再组合任何 DeepSeek 集成；请删除已移除行的 profile 覆盖，并配置自己的提供商与遥测采集端。"
---

# 不再组合 DeepSeek 行

[English](guide.md) | 中文

## 变更

Enoa Harness 不再挂载 DeepSeek 账号、认证、模型适配器、Web 搜索与抓取提供商、会话日志上传、插件清单或 CLI 账号行。默认模型初始为空，会话遥测仅在部署指定自己的采集端时才组合。面向设置界面的账号、通知与 Web 搜索页面也不再组合。

覆盖以下任一 id 的 profile、overlay 与 preset 在升级后将无法解析：`deepseek-account`、`deepseek-auth`、`deepseek-llm-api-extensions`、`llm-deepseek`、`llm-deepseek-account`、`web-search-deepseek`、`web-deepseek-api`、`session-log-deepseek`、`plugin-package-inventory-deepseek`、`cli-account`、`product-analytics`、`desktop-product-telemetry`、`ui-settings-account`、`ui-account-notifications` 与 `ui-settings-web-search`。

## 迁移

从 profile patch 与 overlay 中删除已移除 id 的所有覆盖块。profile patch 不会被自动改写，因此必须在下次启动前删除过期块。

通过 `llm-pi-ai` 或自己的适配器配置提供商，然后在模型设置页选择提供商与模型；该选择会写入 `agent-default-model`。要启用反馈日志上传，请把 `DSH_TELEMETRY_OTLP_URL` 设为采集端的 OTLP logs 端点，并在**设置 → 通用 → 数据管理**中打开**分享反馈日志**。没有端点时不会组合遥测行，且同意字段初始为关闭。
