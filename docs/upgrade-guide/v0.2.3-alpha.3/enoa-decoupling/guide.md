---
kind: upgrade-guide
description: "Enoa Harness composes no DeepSeek integration; remove profile overrides for dropped rows and configure your own provider and telemetry collector."
---

# DeepSeek rows are no longer composed

English | [中文](guide.zh.md)

## Change

Enoa Harness no longer mounts DeepSeek account, authentication, model adapters, web search and fetch providers, session-log upload, plugin inventory, or CLI account rows. The default model starts unset, and session telemetry is composed only when a deployment names its own collector. Settings-facing account, notification, and web-search pages are no longer composed either.

Profiles, overlays, and presets that override any of these ids fail to resolve after upgrading: `deepseek-account`, `deepseek-auth`, `deepseek-llm-api-extensions`, `llm-deepseek`, `llm-deepseek-account`, `web-search-deepseek`, `web-deepseek-api`, `session-log-deepseek`, `plugin-package-inventory-deepseek`, `cli-account`, `product-analytics`, `desktop-product-telemetry`, `ui-settings-account`, `ui-account-notifications`, and `ui-settings-web-search`.

## Migration

Delete every override block for a removed id from your profile patch and overlays. Profile patches are not rewritten automatically, so a stale block must be removed before the next launch.

Configure a provider through `llm-pi-ai` or your own adapter, then choose its provider and model in the Models page; that selection is saved to `agent-default-model`. To enable feedback-log upload, set `DSH_TELEMETRY_OTLP_URL` to your collector's OTLP logs endpoint and switch on **Share feedback logs** in **Settings → General → Data management**. Without the endpoint the telemetry row is not composed, and the consent field starts off.
