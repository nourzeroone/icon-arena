param(
  [string]$StatePath = "D:\hus\Nour01-Workspace\web\nour01ui\db\facets\table-batches\facet-release-2026-04-22\execution-state.json",
  [string]$LogPath = "D:\hus\Nour01-Workspace\web\nour01ui\tmp-facets\runner-logs\facet-release-2026-04-22.log",
  [int]$PollSeconds = 30,
  [int]$StallMinutes = 8
)

Add-Type -AssemblyName PresentationFramework

function Show-Alert {
  param(
    [string]$Title,
    [string]$Message
  )

  [console]::beep(1200, 400)
  Start-Sleep -Milliseconds 120
  [console]::beep(1200, 400)
  [void][System.Windows.MessageBox]::Show($Message, $Title, 'OK', 'Warning')
}

function Read-State {
  param([string]$Path)

  if (-not (Test-Path $Path)) {
    return $null
  }

  try {
    return Get-Content $Path -Raw | ConvertFrom-Json
  } catch {
    return $null
  }
}

function Get-ValueOrDefault {
  param(
    $Value,
    $Default
  )

  if ($null -eq $Value) {
    return $Default
  }

  return $Value
}

function Get-SignalTime {
  param(
    $State,
    [string]$LogPathValue
  )

  $times = @()

  if ($State -and $State.updatedAt) {
    try {
      $times += [datetime]::Parse($State.updatedAt).ToUniversalTime()
    } catch {
    }
  }

  if (Test-Path $LogPathValue) {
    $times += (Get-Item $LogPathValue).LastWriteTimeUtc
  }

  if ($times.Count -eq 0) {
    return $null
  }

  return ($times | Sort-Object | Select-Object -Last 1)
}

Write-Host "Facet monitor started."
Write-Host "State: $StatePath"
Write-Host "Log:   $LogPath"
Write-Host "Poll:  $PollSeconds sec | Stall threshold: $StallMinutes min"

$lastSequence = -1
$lastSignalTime = Get-Date
$alerted = $false

while ($true) {
  $state = Read-State -Path $StatePath
  $signalTime = Get-SignalTime -State $state -LogPathValue $LogPath
  $nowUtc = [datetime]::UtcNow

  if ($state) {
    $sequence = [int](Get-ValueOrDefault $state.lastCompletedSequence 0)
    $status = [string](Get-ValueOrDefault $state.status 'unknown')
    $rows = [int](Get-ValueOrDefault $state.completedRows 0)

    if ($sequence -ne $lastSequence) {
      $lastSequence = $sequence
      if ($signalTime) {
        $lastSignalTime = $signalTime
      } else {
        $lastSignalTime = $nowUtc
      }
      $alerted = $false
      Write-Host ("[{0}] status={1} sequence={2} rows={3}" -f (Get-Date), $status, $sequence, $rows)
    }

    if ($status -eq 'failed' -and -not $alerted) {
      $failureSequence = [int](Get-ValueOrDefault $state.failure.sequence 0)
      $failureTable = [string](Get-ValueOrDefault $state.failure.table 'unknown')
      Show-Alert -Title "Facet Runner Failed" -Message "The facet import stopped at sequence $failureSequence on table '$failureTable'."
      $alerted = $true
    }

    if ($status -eq 'completed' -and -not $alerted) {
      Show-Alert -Title "Facet Runner Completed" -Message "The facet import completed successfully."
      $alerted = $true
    }

    if (($status -eq 'running' -or $status -eq 'planned') -and -not $alerted) {
      $referenceTime = if ($signalTime) { $signalTime } else { $lastSignalTime }
      $idleMinutes = ($nowUtc - $referenceTime).TotalMinutes
      if ($idleMinutes -ge $StallMinutes) {
        Show-Alert -Title "Facet Runner Stalled" -Message "No new facet progress has been detected for $([math]::Round($idleMinutes, 1)) minutes."
        $alerted = $true
      }
    }
  } else {
    if (-not $alerted) {
      Show-Alert -Title "Facet Runner Monitor" -Message "The execution state file could not be read."
      $alerted = $true
    }
  }

  Start-Sleep -Seconds $PollSeconds
}
