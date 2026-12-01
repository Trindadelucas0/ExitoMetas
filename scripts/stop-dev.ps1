$ErrorActionPreference = 'Stop'
$ports = @(3333, 5173, 5174)
$connections = @(Get-NetTCPConnection -State Listen -LocalPort $ports -ErrorAction SilentlyContinue)

if ($connections.Count -eq 0) {
  Write-Host 'Nenhum servidor antigo do Exito League esta ativo.'
  exit 0
}

$processes = @(Get-CimInstance Win32_Process)
$rootIds = [System.Collections.Generic.HashSet[int]]::new()

foreach ($connection in $connections) {
  $process = $processes | Where-Object ProcessId -eq $connection.OwningProcess | Select-Object -First 1
  if (-not $process) { continue }

  $isExitoServer = if ($connection.LocalPort -eq 3333) {
    $process.CommandLine -match '(src[\\/]server\.ts|apps[\\/]api[\\/]dist[\\/]server\.js)'
  } else {
    $process.CommandLine -match "vite.*--port\s+$($connection.LocalPort)"
  }

  if (-not $isExitoServer) {
    throw "A porta $($connection.LocalPort) esta ocupada por outro programa. Feche-o antes de iniciar o Exito League."
  }

  $rootId = [int]$process.ProcessId
  $current = $process
  for ($depth = 0; $depth -lt 10; $depth++) {
    $parent = $processes | Where-Object ProcessId -eq $current.ParentProcessId | Select-Object -First 1
    if (-not $parent) { break }
    if ($parent.CommandLine -match 'npm-cli\.js.*run dev(?:\s|$)') { $rootId = [int]$parent.ProcessId }
    $current = $parent
  }
  [void]$rootIds.Add($rootId)
}

foreach ($rootId in $rootIds) {
  & taskkill.exe /PID $rootId /T /F | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Não foi possível encerrar o servidor antigo (PID $rootId)." }
}

Write-Host 'Servidores antigos do Exito League encerrados.'
