# Stops the companion and removes its login shortcut. Your data and backups stay.
# -RestoreOld also puts back the newest backup of /coach and starts the old tracker at login again.
param([switch]$RestoreOld)
$ErrorActionPreference = 'Stop'
$startup = [Environment]::GetFolderPath('Startup')
$data = Join-Path $env:USERPROFILE '.cadence\companion'
Get-CimInstance Win32_Process -Filter "Name = 'pythonw.exe' OR Name = 'python.exe'" |
    Where-Object { $_.CommandLine -like '*-m cadcomp*' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
$lnk = Join-Path $startup 'Cadence Companion.lnk'
if (Test-Path $lnk) { Remove-Item $lnk }
$menu = Join-Path ([Environment]::GetFolderPath('Programs')) 'Cadence companion.lnk'
if (Test-Path $menu) { Remove-Item $menu }
if ($RestoreOld) {
    $off = Join-Path $data 'Mission Control Focus.lnk.off'
    if (Test-Path $off) { Move-Item $off (Join-Path $startup 'Mission Control Focus.lnk') -Force }
    $skills = Join-Path $env:USERPROFILE '.claude\skills'
    $bak = Get-ChildItem $skills -Directory -Filter 'coach.backup-*' | Sort-Object Name | Select-Object -First 1
    if ($bak) { Copy-Item (Join-Path $bak.FullName '*') (Join-Path $skills 'coach') -Recurse -Force; Write-Output "Restored /coach from $($bak.Name)" }
}
Write-Output 'Stopped. Remove the Chrome extension in chrome://extensions, and disconnect in Cadence (Settings, Laptop companion).'
