# Temporary: finds a window with this text, prints what it says and presses a button in it.
param([string]$Text, [string]$Button, [string]$Shot)
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms, System.Drawing
Add-Type -Namespace W -Name U -MemberDefinition '[DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l); [DllImport("user32.dll")] public static extern IntPtr GetParent(IntPtr h); [DllImport("user32.dll")] public static extern int GetDlgCtrlID(IntPtr h); [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr h, int n);'
$A = [System.Windows.Automation.AutomationElement]; $all = [System.Windows.Automation.Condition]::TrueCondition
for ($i = 0; $i -lt 200; $i++) {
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
      foreach ($x in $box.FindAll('Descendants', $all)) { if ($x.Current.ClassName -eq 'Button' -and ([W.U]::GetWindowLong([IntPtr]$x.Current.NativeWindowHandle, -16) -band 15) -eq 1) { Write-Output "default: $($x.Current.Name -replace '&','')" } }
      Start-Sleep -Milliseconds 1500 # The window can still be opening.
$h = [IntPtr]$b.Current.NativeWindowHandle # What a click sends, without needing the active window.
      [void][W.U]::PostMessage([W.U]::GetParent($h), 0x111, [IntPtr][W.U]::GetDlgCtrlID($h), $h)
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
