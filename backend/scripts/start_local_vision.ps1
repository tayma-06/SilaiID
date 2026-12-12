param([string]$Device = 'Vulkan1', [int]$Port = 8010, [ValidateSet('3B','7B')][string]$Model = '3B')
$ErrorActionPreference = 'Stop'
$backendRoot = Split-Path -Parent $PSScriptRoot
$runtimePath = Join-Path $backendRoot 'models/llama-b12719/llama-server.exe'
# 3B: Qwen Research License (non-commercial). 7B: Apache-2.0 per its model card,
# the commercially usable option. Set $env:VISION_LOCAL_MODEL on the backend to match.
$languagePath = Join-Path $backendRoot "models/qwen-gguf/Qwen2.5-VL-$Model-Instruct-Q4_K_M.gguf"
$projectorPath = Join-Path $backendRoot "models/qwen-gguf/mmproj-Qwen2.5-VL-$Model-Instruct-Q8_0.gguf"
foreach ($requiredPath in @($runtimePath,$languagePath,$projectorPath)) {
    if (-not (Test-Path -LiteralPath $requiredPath)) { throw "Missing local runtime/model file: $requiredPath" }
}
# Use --list-devices first. On the verified laptop Vulkan1 is the RTX 5050;
# Vulkan0 is the integrated AMD GPU. Binding is strictly loopback.
& $runtimePath -m $languagePath --mmproj $projectorPath --device $Device --mmproj-device $Device -ngl 99 `
    --ctx-size 8192 --parallel 1 --image-max-tokens 512 --host 127.0.0.1 --port $Port `
    --alias "ggml-org/Qwen2.5-VL-$Model-Instruct-GGUF:Q4_K_M" --no-webui
exit $LASTEXITCODE
