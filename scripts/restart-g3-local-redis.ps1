$ErrorActionPreference = 'Stop'

$redisServer = $env:G3_REDIS_SERVER
$redisPort = if ($env:G3_REDIS_PORT) { [int]$env:G3_REDIS_PORT } else { 6380 }
$redisDataDir = if ($env:G3_REDIS_DATA_DIR) { $env:G3_REDIS_DATA_DIR } else { Join-Path $PWD '.tmp\g3-redis-data' }
$pidFile = if ($env:G3_REDIS_PID_FILE) { $env:G3_REDIS_PID_FILE } else { Join-Path $redisDataDir 'redis.pid' }
$stdoutLog = Join-Path $redisDataDir 'redis.stdout.log'
$stderrLog = Join-Path $redisDataDir 'redis.stderr.log'

if (-not $redisServer -or -not (Test-Path -LiteralPath $redisServer)) {
  throw "G3_REDIS_SERVER must point to redis-server.exe."
}

New-Item -ItemType Directory -Force -Path $redisDataDir | Out-Null

function Test-PortOpen {
  param([int]$Port)
  $client = [System.Net.Sockets.TcpClient]::new()
  try {
    $async = $client.BeginConnect('127.0.0.1', $Port, $null, $null)
    if (-not $async.AsyncWaitHandle.WaitOne(500)) {
      return $false
    }
    $client.EndConnect($async)
    return $true
  } catch {
    return $false
  } finally {
    $client.Dispose()
  }
}

if (Test-Path -LiteralPath $pidFile) {
  $oldPid = Get-Content -LiteralPath $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($oldPid -match '^\d+$') {
    Stop-Process -Id ([int]$oldPid) -Force -ErrorAction SilentlyContinue
  }
}

$deadline = (Get-Date).AddSeconds(10)
while ((Get-Date) -lt $deadline -and (Test-PortOpen -Port $redisPort)) {
  Start-Sleep -Milliseconds 200
}

$args = @(
  '--port', "$redisPort",
  '--appendonly', 'yes',
  '--save', '1', '1',
  '--loglevel', 'warning'
)

$process = Start-Process -FilePath $redisServer `
  -ArgumentList $args `
  -WorkingDirectory $redisDataDir `
  -WindowStyle Hidden `
  -RedirectStandardOutput $stdoutLog `
  -RedirectStandardError $stderrLog `
  -PassThru

Set-Content -LiteralPath $pidFile -Value $process.Id -Encoding ascii

$deadline = (Get-Date).AddSeconds(15)
while ((Get-Date) -lt $deadline) {
  if ($process.HasExited) {
    $stdout = if (Test-Path -LiteralPath $stdoutLog) { Get-Content -LiteralPath $stdoutLog -Raw } else { '' }
    $stderr = if (Test-Path -LiteralPath $stderrLog) { Get-Content -LiteralPath $stderrLog -Raw } else { '' }
    throw "Redis exited before readiness. ExitCode=$($process.ExitCode) STDOUT=$stdout STDERR=$stderr"
  }
  if (Test-PortOpen -Port $redisPort) {
    Write-Host "Redis restarted on 127.0.0.1:$redisPort with pid $($process.Id)"
    exit 0
  }
  Start-Sleep -Milliseconds 250
}

throw "Redis did not become reachable on 127.0.0.1:$redisPort after restart."
