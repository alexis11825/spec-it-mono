#!/usr/bin/env bash
# ──────────────────────────────────────────────────────────────
# proxy.sh — Limpia variables de proxy
# Equivalente a proxy.bat
# ──────────────────────────────────────────────────────────────
unset var_proxy
unset proxy
unset http_proxy
unset https_proxy
unset HTTP_PROXY
unset HTTPS_PROXY

echo "✅ Variables de proxy eliminadas"
