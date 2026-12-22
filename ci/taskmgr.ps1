# Temporary: what Windows and Task Manager call the running program.
$ErrorActionPreference = 'Stop'
$exe = "$env:LOCALAPPDATA\Programs\-Sugar-\-Sugar-.exe"
Start-Process $exe; Start-Sleep 12
Get-Process -Name '-Sugar-' | Select-Object Id, Description, Product, Company, FileVersion, MainWindowTitle | Format-Table -AutoSize | Out-String -Width 200 | Write-Host
Add-Type -AssemblyName System.Drawing, UIAutomationClient, UIAutomationTypes, System.Windows.Forms
[System.Drawing.Icon]::ExtractAssociatedIcon($exe).ToBitmap().Save("$PWD\icon.png")
Write-Host "ICON $([Convert]::ToBase64String([IO.File]::ReadAllBytes("$PWD\icon.png")))"
Start-Process taskmgr; Start-Sleep 12
$root = [System.Windows.Automation.AutomationElement]::RootElement
$c = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::NameProperty, 'Task Manager')
$w = $root.FindFirst('Children', $c)
if ($w) { $w.FindAll('Descendants', [System.Windows.Automation.Condition]::TrueCondition) | ForEach-Object { $_.Current.Name } | Where-Object { $_ -match 'Sugar|Electron|rally' } | Select-Object -Unique | ForEach-Object { Write-Host "TASKMGR $_" } } else { Write-Host 'No Task Manager window' }
$b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
$i = New-Object System.Drawing.Bitmap $b.Width, $b.Height
[System.Drawing.Graphics]::FromImage($i).CopyFromScreen(0, 0, 0, 0, $i.Size)
$i.Save("$PWD\s.jpg", [System.Drawing.Imaging.ImageFormat]::Jpeg)
$t = [Convert]::ToBase64String([IO.File]::ReadAllBytes("$PWD\s.jpg"))
for ($n = 0; $n -lt $t.Length; $n += 4000) { Write-Host "SHOT $($t.Substring($n, [Math]::Min(4000, $t.Length - $n)))" }
