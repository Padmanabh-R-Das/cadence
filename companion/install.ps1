# Installs the Cadence companion for this Windows user. It first copies the old tracker and /coach into dated folders,
# then stops the old tracker, installs the companion, and starts it at login. Nothing old is deleted.
#   powershell -ExecutionPolicy Bypass -File install.ps1
#   options: -Folders "C:\...\Code" -Repos "C:\...\repo" -Codeforces handle -LeetCode name
param([string[]]$Folders, [string[]]$Repos, [string]$Codeforces, [string]$LeetCode)
$ErrorActionPreference = 'Stop'
$src = Split-Path -Parent $MyInvocation.MyCommand.Path
$stamp = Get-Date -Format 'yyyyMMdd-HHmm'
$oldFocus = Join-Path $env:USERPROFILE 'MissionControl\focus'
$oldCoach = Join-Path $env:USERPROFILE '.claude\skills\coach'
$dst = Join-Path $env:USERPROFILE 'Cadence\companion'
$data = Join-Path $env:USERPROFILE '.cadence\companion'
$startup = [Environment]::GetFolderPath('Startup')

$upgrade = Test-Path (Join-Path $dst 'cadcomp')
$new = (Get-Content (Join-Path $src 'VERSION') -Raw).Trim()

$py = (Get-Command python.exe -ErrorAction Stop).Source
$pyw = Join-Path (Split-Path $py) 'pythonw.exe'
if (-not (Test-Path $pyw)) { throw "pythonw.exe not found next to $py" }

# stop the old tracker and an earlier copy of the companion
Get-CimInstance Win32_Process -Filter "Name = 'pythonw.exe' OR Name = 'python.exe'" |
    Where-Object { $_.CommandLine -like '*MissionControl\focus\tracker.py*' -or $_.CommandLine -like '*-m cadcomp*' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force }

# backups first. If a copy fails, the script stops here.
if ($upgrade -and (Test-Path $data)) {
    # settings, rules and history stay where they are; a copy is kept from before this upgrade
    $kept = Join-Path $data "backup-$stamp"
    New-Item -ItemType Directory -Force $kept | Out-Null
    Get-ChildItem $data -File | Where-Object { $_.Name -match '\.(json|db|db-wal|db-shm)$' } |
        ForEach-Object { Copy-Item $_.FullName -Destination $kept }
    Write-Output "Upgrading to $new. Settings, rules and history stay (copy: $kept)."
}
foreach ($old in @($oldFocus, $oldCoach)) {
    if (Test-Path $old) {
        $bak = "$old.backup-$stamp"
        Copy-Item $old -Destination $bak -Recurse
        Write-Output "Backed up $old -> $bak"
    }
}
$oldLink = Join-Path $startup 'Mission Control Focus.lnk'
if (Test-Path $oldLink) {
    New-Item -ItemType Directory -Force $data | Out-Null
    Move-Item $oldLink (Join-Path $data 'Mission Control Focus.lnk.off') -Force
    Write-Output 'The old tracker no longer starts at login.'
}

New-Item -ItemType Directory -Force $dst, $data | Out-Null
Get-ChildItem $src | Where-Object { $_.Name -notin @('tests', '__pycache__', 'jobs') } |
    ForEach-Object { Copy-Item $_.FullName -Destination $dst -Recurse -Force }

# quiet times as "HH:MM-HH:MM" texts: Windows PowerShell 5.1 does not write a list inside a list back reliably
function Get-QuietText($q) {
    # asked by property name: "$q.value" on a list would ask every item in it
    if ($q -and $q.PSObject.Properties['value']) { $q = $q.value }
    foreach ($w in $q) {
        if ($w -is [string]) { if ($w -match '^\s*\d{1,2}:\d\d\s*-\s*\d{1,2}:\d\d\s*$') { [string]$w } }
        else {
            $pair = @($(if ($w.PSObject.Properties['value']) { $w.value } else { $w }))
            if ($pair.Count -eq 2) { "$($pair[0])-$($pair[1])" }
        }
    }
}

# your old rules, and your old quiet times while there are none here
$rules = Join-Path $data 'rules.json'
if (-not (Test-Path $rules) -and (Test-Path (Join-Path $oldFocus 'rules.json'))) { Copy-Item (Join-Path $oldFocus 'rules.json') $rules }
$cfgFile = Join-Path $data 'config.json'
$cfg = @{}
if (Test-Path $cfgFile) { (Get-Content $cfgFile -Raw -Encoding UTF8 | ConvertFrom-Json).psobject.Properties | ForEach-Object { $cfg[$_.Name] = $_.Value } }
$oldCfg = Join-Path $oldFocus 'config.json'
$quiet = @(Get-QuietText $cfg['quiet'])
if (Test-Path $oldCfg) {
    if (-not $quiet.Count) {
        $o = Get-Content $oldCfg -Raw -Encoding UTF8 | ConvertFrom-Json
        $quiet = @(Get-QuietText $o.quiet)
    }
    if (-not $cfg.ContainsKey('phone') -and (Test-Path (Join-Path $env:USERPROFILE 'MissionControl\platform-tools\adb.exe'))) { $cfg['phone'] = @{ enabled = $true } }
}
if ($quiet.Count) { $cfg['quiet'] = [string[]]$quiet }
if ($Folders) { $cfg['folders'] = @($Folders) }
if ($Repos) { $cfg['repos'] = @($Repos) }
# nothing given and nothing set: look for the code, so that nobody has to type a path
$needFolders = -not @($cfg['folders'] | Where-Object { $_ }).Count
$needRepos = -not @($cfg['repos'] | Where-Object { $_ }).Count
if ($needFolders -or $needRepos) {
    try {
        Push-Location $dst
        try { $found = (& $py -m cadcomp find) | ConvertFrom-Json } finally { Pop-Location }
        if ($needFolders -and @($found.folders).Count) {
            $cfg['folders'] = [string[]]@($found.folders)
            Write-Output "Found your code in: $($cfg['folders'] -join ', ')"
        }
        if ($needRepos -and @($found.repos).Count) {
            $cfg['repos'] = [string[]]@($found.repos)
            Write-Output "Found these git repositories: $($cfg['repos'] -join ', ')"
        }
        Write-Output 'You can change these in Cadence: Laptop, Settings.'
    } catch {
        Write-Output 'Could not look for your code. Add the folders in Cadence: Laptop, Settings.'
    }
}
if ($Codeforces) { $cfg['codeforces'] = $Codeforces }
if ($LeetCode) { $cfg['leetcode'] = $LeetCode }
[IO.File]::WriteAllText($cfgFile, ($cfg | ConvertTo-Json -Depth 8))

# the new /coach, over the old one (which is in the backup). Its journal lives in your code folder and stays.
New-Item -ItemType Directory -Force (Join-Path $oldCoach 'scripts') | Out-Null
Copy-Item (Join-Path $src 'coach\SKILL.md') (Join-Path $oldCoach 'SKILL.md') -Force
Copy-Item (Join-Path $src 'coach\scripts\*.py') (Join-Path $oldCoach 'scripts') -Force

$lnk = Join-Path $startup 'Cadence Companion.lnk'
$s = (New-Object -ComObject WScript.Shell).CreateShortcut($lnk)
$s.TargetPath = $pyw
$s.Arguments = '-m cadcomp run'
$s.WorkingDirectory = $dst
$s.Description = 'Cadence companion'
$s.Save()
# through Explorer, so that it runs on its own and not inside the app that ran this script
Start-Process -FilePath explorer.exe -ArgumentList "`"$lnk`""

# the Start menu: the companion panel in a small window of its own (also Ctrl+Alt+Space)
$menu = Join-Path ([Environment]::GetFolderPath('Programs')) 'Cadence companion.lnk'
$m = (New-Object -ComObject WScript.Shell).CreateShortcut($menu)
$m.TargetPath = $pyw
$m.Arguments = '-m cadcomp panel'
$m.WorkingDirectory = $dst
$m.Description = 'Talk to the Cadence companion'
$m.Save()

$db = Join-Path $oldFocus 'data\focus.db'
if (-not $upgrade -and (Test-Path $db)) {
    Start-Sleep -Seconds 4
    Push-Location $dst
    try { & $py -m cadcomp import $db } finally { Pop-Location }
    Write-Output 'Old history is queued. It reaches the Log once Cadence is connected.'
}
Write-Output "Installed version $new in $dst. Settings and data: $data"
if ($upgrade) {
    Write-Output 'Chrome: chrome://extensions, press the reload arrow on Cadence Companion. Cadence reconnects by itself.'
} else {
    Write-Output "Chrome: chrome://extensions, Developer mode, remove 'Mission Control Focus', Load unpacked: $dst\extension"
    Write-Output 'Cadence: Settings, Laptop companion, Connect.'
}
