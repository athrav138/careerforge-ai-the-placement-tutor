param(
  [ValidateSet('offline', 'api', 'e2e')]
  [string]$Suite = 'offline',
  [string]$Spec,
  [string]$Grep,
  [switch]$LifecycleOnly,
  [switch]$SimulateStartupFailure
)

$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$nodePath = (Get-Command node.exe -ErrorAction Stop).Source
$playwrightCommand = Join-Path $projectRoot 'node_modules/.bin/playwright.cmd'
$dummyDatabaseUrl = 'postgresql://playwright:playwright@127.0.0.1:9/careerforge_test?sslmode=disable'
$serverProcess = $null
$serverIdentity = $null
$exitCode = 1
$oldEnv = @{}
$script:interrupted = $false
$cancelHandler = [ConsoleCancelEventHandler]{
  param($sender, $eventArgs)
  $eventArgs.Cancel = $true
  $script:interrupted = $true
  $script:exitCode = 130
  Write-Diagnostic 'runner.interrupt signal=Ctrl+C cleanup=finally'
}

function Write-Diagnostic([string]$Message) {
  $line = "[$([DateTimeOffset]::Now.ToString('o'))] $Message"
  [Console]::WriteLine($line)
  [Console]::Out.Flush()
  if ($script:diagnosticLog) { Add-Content -LiteralPath $script:diagnosticLog -Value $line -Encoding utf8 }
}

function Get-FreeLoopbackPort {
  $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, 0)
  try {
    $listener.Start()
    return ([System.Net.IPEndPoint]$listener.LocalEndpoint).Port
  } finally { $listener.Stop() }
}

$resultsDir = Join-Path $projectRoot 'test-results'
New-Item -ItemType Directory -Force -Path $resultsDir | Out-Null
$runId = [Guid]::NewGuid().ToString('N')
$script:diagnosticLog = Join-Path $resultsDir "offline-$runId.log"
$stdoutLog = Join-Path $resultsDir "offline-server-$runId.stdout.log"
$stderrLog = Join-Path $resultsDir "offline-server-$runId.stderr.log"
$reportDir = Join-Path $resultsDir "offline-report-$runId"
$port = Get-FreeLoopbackPort
$serverUrl = "http://127.0.0.1:$port"
$startedAt = [DateTimeOffset]::Now

foreach ($name in @('DATABASE_URL','DIRECT_URL','NEON_AUTH_BASE_URL','NEON_AUTH_COOKIE_SECRET','NEXT_PUBLIC_SITE_URL','PLAYWRIGHT_BASE_URL','GEMINI_API_KEY','SESSION_SECRET','PLAYWRIGHT_EXTERNAL_SERVER','PLAYWRIGHT_DIAGNOSTICS','PLAYWRIGHT_JSON_REPORT','DASHBOARD_FIXTURE_ENABLED')) {
  $oldEnv[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
}

try {
  [Console]::add_CancelKeyPress($cancelHandler)
  Write-Diagnostic "runner.start suite=$Suite runId=$runId"
  Write-Diagnostic "port.selected port=$port baseUrl=$serverUrl (ephemeral-port reservation released; server bind verifies availability)"
  Write-Diagnostic "reports.log=$script:diagnosticLog serverStdout=$stdoutLog serverStderr=$stderrLog reportDir=$reportDir"

  $env:DATABASE_URL = $dummyDatabaseUrl
  $env:DIRECT_URL = $dummyDatabaseUrl
  $env:NEON_AUTH_BASE_URL = 'http://127.0.0.1:9/neondb/auth'
  $env:NEON_AUTH_COOKIE_SECRET = 'playwright-only-cookie-secret-not-for-deployment'
  $env:NEXT_PUBLIC_SITE_URL = $serverUrl
  $env:PLAYWRIGHT_BASE_URL = $serverUrl
  $env:GEMINI_API_KEY = 'playwright-offline-placeholder'
  $env:SESSION_SECRET = 'playwright-only-session-secret-not-for-deployment'
  $env:PLAYWRIGHT_EXTERNAL_SERVER = 'true'
  $env:PLAYWRIGHT_DIAGNOSTICS = 'true'
  $env:PLAYWRIGHT_JSON_REPORT = Join-Path $reportDir 'results.json'
  $env:DASHBOARD_FIXTURE_ENABLED = '1'

  New-Item -ItemType Directory -Force -Path $reportDir | Out-Null
  $nextCli = Join-Path $projectRoot 'node_modules/next/dist/bin/next'
  $arguments = if ($SimulateStartupFailure) { "`"$nextCli`" invalid-lifecycle-probe --hostname 127.0.0.1 --port $port" } else { "`"$nextCli`" start --hostname 127.0.0.1 --port $port" }
  $serverProcess = Start-Process -FilePath $nodePath -ArgumentList $arguments `
    -WorkingDirectory $projectRoot -WindowStyle Hidden -PassThru `
    -RedirectStandardOutput $stdoutLog -RedirectStandardError $stderrLog
  $serverIdentity = [ordered]@{
    Id = $serverProcess.Id
    StartTime = $serverProcess.StartTime.ToUniversalTime().Ticks
    Executable = [IO.Path]::GetFullPath($nodePath)
    Cli = [IO.Path]::GetFullPath($nextCli)
    Port = [string]$port
    Worktree = [IO.Path]::GetFullPath($projectRoot)
  }
  Write-Diagnostic "server.started pid=$($serverIdentity.Id) startTicks=$($serverIdentity.StartTime) executable=$($serverIdentity.Executable) cli=$($serverIdentity.Cli) port=$port"

  $deadline = [DateTimeOffset]::Now.AddSeconds(90)
  $ready = $false
  $poll = 0
  while ([DateTimeOffset]::Now -lt $deadline) {
    $poll++
    $serverProcess.Refresh()
    if ($serverProcess.HasExited) {
      throw "Owned Next.js process exited before readiness (exitCode=$($serverProcess.ExitCode)). Logs: $stderrLog"
    }
    if ($poll -eq 1 -or $poll % 10 -eq 0) { Write-Diagnostic "server.readiness.poll attempt=$poll pid=$($serverIdentity.Id)" }
    try {
      $response = Invoke-WebRequest -Uri $serverUrl -TimeoutSec 2 -UseBasicParsing
      if ($response.StatusCode -eq 200) { $ready = $true; break }
    } catch { }
    Start-Sleep -Milliseconds 500
  }
  if (-not $ready) { throw "Server readiness timed out after 90 seconds. See $stderrLog" }
  Write-Diagnostic "server.ready status=200 polls=$poll"

  if ($LifecycleOnly) {
    Write-Diagnostic 'lifecycle-only.ready; Playwright invocation intentionally skipped'
    $exitCode = 0
  } else {

  $specs = switch ($Suite) {
    'api' { @('tests/api/auth.spec.ts') }
    'e2e' { @('tests/e2e/auth.spec.ts', 'tests/e2e/auth-otp-regression.spec.ts') }
    default { @('tests/api/auth.spec.ts', 'tests/e2e/auth.spec.ts', 'tests/e2e/careerforge-browser.spec.ts') }
  }
  if ($Spec) { $specs = @($Spec) }
  $args = @('test', '--workers=1', '--reporter=list,json', '--output', $reportDir)
  if ($Grep) { $args += @('--grep', $Grep) }
  $args += $specs
  Write-Diagnostic "playwright.start specs=$($specs -join ',') workers=1"
  & $playwrightCommand @args
  $exitCode = $LASTEXITCODE
  Write-Diagnostic "playwright.exit code=$exitCode"
  }
} catch {
  Write-Diagnostic "runner.error type=$($_.Exception.GetType().Name) message=$($_.Exception.Message)"
  $exitCode = 1
} finally {
  [Console]::remove_CancelKeyPress($cancelHandler)
  if ($script:interrupted) { $exitCode = 130 }
  Write-Diagnostic "teardown.start pid=$(if ($serverIdentity) {$serverIdentity.Id} else {'not-started'})"
  if ($serverIdentity -and $serverProcess) {
    $cleanupConfirmed = $false
    try {
      $serverProcess.Refresh()
      if (-not $serverProcess.HasExited) {
        $currentStart = $serverProcess.StartTime.ToUniversalTime().Ticks
        $currentPath = [IO.Path]::GetFullPath($serverProcess.MainModule.FileName)
        $owned = $serverProcess.Id -eq $serverIdentity.Id -and
          $currentStart -eq $serverIdentity.StartTime -and
          $currentPath -ieq $serverIdentity.Executable
        if (-not $owned) { throw 'Retained process handle identity check failed; refusing to terminate an uncertain process.' }

        Write-Diagnostic "server.shutdown.request pid=$($serverIdentity.Id)"
        [void]$serverProcess.CloseMainWindow()
        if ($serverProcess.WaitForExit(5000)) { $cleanupConfirmed = $true }
        else {
          $serverProcess.Refresh()
          $currentPath = [IO.Path]::GetFullPath($serverProcess.MainModule.FileName)
          if (-not $serverProcess.HasExited -and $serverProcess.Id -eq $serverIdentity.Id -and $serverProcess.StartTime.ToUniversalTime().Ticks -eq $serverIdentity.StartTime -and $currentPath -ieq $serverIdentity.Executable) {
            $serverProcess.Kill()
            $cleanupConfirmed = $serverProcess.WaitForExit(5000)
          }
        }
      } else { $cleanupConfirmed = $true }
    } catch {
      Write-Diagnostic "cleanup.error pid=$($serverIdentity.Id) type=$($_.Exception.GetType().Name) message=$($_.Exception.Message)"
    }
    if ($cleanupConfirmed) { Write-Diagnostic "cleanup.confirmed pid=$($serverIdentity.Id)" }
    else { Write-Diagnostic "cleanup.unconfirmed pid=$($serverIdentity.Id); process was not force-terminated without verified ownership"; if ($exitCode -eq 0) { $exitCode = 1 } }
  }
  foreach ($name in $oldEnv.Keys) {
    [Environment]::SetEnvironmentVariable($name, $oldEnv[$name], 'Process')
  }
  Write-Diagnostic "runner.exit code=$exitCode elapsedSeconds=$([math]::Round(([DateTimeOffset]::Now - $startedAt).TotalSeconds, 2))"
}
exit $exitCode
