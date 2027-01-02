# Cadence companion: reads the names of the documents inside a window through
# Windows UI Automation (the accessibility interface screen readers use). For the Claude app
# that name is the open chat's title. It reads names only, never the text of a page.
# Protocol: one window handle per input line; one JSON line back: {"id": "<handle>", "docs": [names]}.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$A = [System.Windows.Automation.AutomationElement]
$scope = [System.Windows.Automation.TreeScope]::Descendants
$cond = New-Object System.Windows.Automation.PropertyCondition($A::ControlTypeProperty, [System.Windows.Automation.ControlType]::Document)
$ascii = { param($m) '\u{0:x4}' -f [int][char]$m.Value }
[Console]::Out.WriteLine('{"ready": true}')
[Console]::Out.Flush()
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  $line = $line.Trim()
  $names = New-Object System.Collections.Generic.List[string]
  $err = $null
  try {
    $w = $A::FromHandle([IntPtr]([Int64]$line))
    foreach ($d in $w.FindAll($scope, $cond)) {
      $n = $d.Current.Name
      if ($n) { $names.Add($n.Substring(0, [Math]::Min($n.Length, 300))) }
    }
  } catch { $err = $_.Exception.GetType().Name }
  $out = @{ id = $line; docs = $names.ToArray() }
  if ($err) { $out.error = $err }
  $json = $out | ConvertTo-Json -Compress
  # non-ASCII as \uXXXX, so the pipe's code page can't garble Hindi or Tamil titles
  [Console]::Out.WriteLine([regex]::Replace($json, '[^\x00-\x7F]', $ascii))
  [Console]::Out.Flush()
}
