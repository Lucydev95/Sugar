# Temporary: finds a window with this text, prints what it says and presses a button in it.
param([string]$Text, [string]$Button, [string]$Shot)
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms, System.Drawing
$A = [System.Windows.Automation.AutomationElement]; $all = [System.Windows.Automation.Condition]::TrueCondition
for ($i = 0; $i -lt 60; $i++) {
  foreach ($top in $A::RootElement.FindAll('Children', $all)) {
    if ($top.Current.Name -notmatch 'Sugar') { continue }
    $parts = @($top.FindAll('Descendants', $all))
    # A question belongs to the uninstaller's window. Look in the inner one first.
    $boxes = @($parts | Where-Object { $_.Current.ClassName -eq '#32770' }) + $top
    foreach ($box in $boxes) {
      $names = @($box.FindAll('Descendants', $all) | ForEach-Object { $_.Current.Name })
      if (!($names -match $Text)) { continue }
      $b = $box.FindAll('Descendants', $all) | Where-Object { $_.Current.ClassName -eq 'Button' -and ($_.Current.Name -replace '&','') -eq $Button } | Select-Object -First 1
      if (!$b) { continue }
      if ($Shot) { $r = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $m = New-Object System.Drawing.Bitmap $r.Width, $r.Height; [System.Drawing.Graphics]::FromImage($m).CopyFromScreen(0,0,0,0,$m.Size); $m.Save("$PWD\$Shot.png") }
      Write-Output ($names -match $Text)[0]
      $focused = $A::FocusedElement.Current.Name; Write-Output "focused: $focused"
      Start-Sleep -Milliseconds 1500 # The window can still be opening.
      $b.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
      exit 0
    }
  }
  Start-Sleep -Milliseconds 500
}
Write-Output "NOT FOUND: $Text / $Button"
foreach ($top in $A::RootElement.FindAll('Children', $all)) { Write-Output "TOP $($top.Current.Name) $($top.Current.ClassName) $($top.Current.ProcessId)"
  if ($top.Current.Name -match 'Uninstall') { $top.FindAll('Descendants', $all) | ForEach-Object { "$($_.Current.ClassName)=$($_.Current.Name)" } } }
Get-Process | Where-Object { $_.Name -match 'Sugar|Un|Au_' } | ForEach-Object { "$($_.Id) $($_.Name) $($_.Path)" }
exit 1
