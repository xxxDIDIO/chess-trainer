$ErrorActionPreference = "Stop"
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $dir
$env:CHESS_TRAINER_LAUNCHER = "1"
try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false } catch {}

function Stop-Tree($proc) {
  if ($null -eq $proc) { return }
  try {
    if (-not $proc.HasExited) { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue }
  } catch {}
}

function Apply-PendingUpdate {
  $pending = Join-Path $dir "chess-trainer.new.exe"
  if (-not (Test-Path -LiteralPath $pending)) { return }
  $ver = ""
  $note = Join-Path $dir "chess-trainer.update.json"
  if (Test-Path -LiteralPath $note) {
    try { $ver = [string](Get-Content -LiteralPath $note -Raw | ConvertFrom-Json).version } catch {}
  }
  $dest = Join-Path $dir "chess-trainer.exe"
  $old = Join-Path $dir "chess-trainer.exe.old"
  if (Test-Path -LiteralPath $old) { Remove-Item -LiteralPath $old -Force -ErrorAction SilentlyContinue }
  if (Test-Path -LiteralPath $dest) { Move-Item -LiteralPath $dest -Destination $old -Force }
  Move-Item -LiteralPath $pending -Destination $dest -Force
  if ($ver) {
    Set-Content -LiteralPath (Join-Path $dir "chess-trainer.updated") -Value $ver -Encoding ascii
  }
  if (Test-Path -LiteralPath $note) { Remove-Item -LiteralPath $note -Force }
}

$server = $null
$tunnel = $null
try {
  $exe = Join-Path $dir "chess-trainer.exe"
  Apply-PendingUpdate
  if (-not (Test-Path -LiteralPath $exe)) {
    Write-Host "Не найден chess-trainer.exe. Распакуй весь архив и запускай Запустить.bat из этой папки."
    Read-Host "Нажми Enter"
    exit 1
  }

  $cloud = Join-Path $dir "cloudflared.exe"
  if (-not (Test-Path -LiteralPath $cloud)) {
    Write-Host "Скачиваю cloudflared. Это один раз, нужен интернет..."
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    $src = "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe"
    Invoke-WebRequest -Uri $src -OutFile $cloud -UseBasicParsing
    Write-Host "Скачано."
  }

  $server = Start-Process -FilePath $exe -WorkingDirectory $dir -PassThru -NoNewWindow
  Start-Sleep -Seconds 1
  if ($server.HasExited -and $server.ExitCode -ne 75) {
    Write-Host "Сервер сразу закрылся. Если написано, что порт занят, закрой другое окно тренировки."
    Read-Host "Нажми Enter"
    exit 1
  }

  $log = Join-Path $env:TEMP "egor-chess-cloudflared.log"
  $outLog = Join-Path $env:TEMP "egor-chess-cloudflared-out.log"
  if (Test-Path $log) { Remove-Item $log -Force -ErrorAction SilentlyContinue }
  $tunnel = Start-Process -FilePath $cloud -ArgumentList @("tunnel", "--url", "http://127.0.0.1:8080", "--no-autoupdate") -WorkingDirectory $dir -PassThru -NoNewWindow -RedirectStandardError $log -RedirectStandardOutput $outLog

  Write-Host "Делаю ссылку в интернет..."
  $public = $null
  $deadline = (Get-Date).AddSeconds(50)
  while ((Get-Date) -lt $deadline -and -not $public) {
    if ($tunnel.HasExited) { break }
    if (Test-Path $log) {
      $text = Get-Content -LiteralPath $log -Raw -ErrorAction SilentlyContinue
      if ($text -match "https://[a-zA-Z0-9-]+\.trycloudflare\.com") { $public = $Matches[0] }
    }
    Start-Sleep -Milliseconds 400
  }

  Write-Host ""
  Write-Host "================================================"
  if ($public) {
    Write-Host "ССЫЛКА ДЛЯ ТЕЛЕФОНА (пока это окно открыто):"
    Write-Host $public
  } else {
    Write-Host "Ссылку в интернет получить не удалось."
    Write-Host "На этом компьютере сайт всё равно здесь: http://localhost:8080"
  }
  Write-Host "================================================"
  Write-Host "Не закрывай это окно, пока тренируешься."
  Write-Host "Чтобы выключить сайт, просто закрой окно."
  Write-Host ""
  Start-Process "http://localhost:8080/"

  while ($true) {
    if (-not $server.HasExited) {
      while (-not $server.HasExited) { Start-Sleep -Seconds 1 }
    }
    if ($server.ExitCode -ne 75) { break }
    Write-Host "Ставлю обновление и открываю программу снова..."
    Apply-PendingUpdate
    $server = Start-Process -FilePath $exe -WorkingDirectory $dir -PassThru -NoNewWindow
    Start-Sleep -Seconds 1
    if ($server.HasExited -and $server.ExitCode -ne 75) {
      Write-Host "После обновления программа сразу закрылась."
      break
    }
  }
} catch {
  Write-Host "Ошибка: $($_.Exception.Message)"
  Read-Host "Нажми Enter"
} finally {
  Stop-Tree $tunnel
  Stop-Tree $server
}
