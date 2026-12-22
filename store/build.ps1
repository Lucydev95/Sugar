# Packs an unpacked Windows build of Sugar for the Microsoft Store.
# Needs the Windows SDK. Draw the logos first: node store/logos.js <logos>
# The Store signs the package itself, so it is not signed here.
param(
  [Parameter(Mandatory)][string]$Payload,
  [Parameter(Mandatory)][string]$Logos,
  [Parameter(Mandatory)][string]$Out
)
$ErrorActionPreference = 'Stop'
$sdk = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\10.*\x64\makeappx.exe" |
  Sort-Object { [version]$_.Directory.Parent.Name } | Select-Object -Last 1 -ExpandProperty DirectoryName
if (!$sdk) { throw 'Windows SDK not found' }
$version = (Get-Content -Raw "$Payload\resources\app\package.json" | ConvertFrom-Json).version
$stage = Join-Path ([IO.Path]::GetTempPath()) "sugar-store-$PID"
Copy-Item $Payload $stage -Recurse
# Only the other installer uses these.
Remove-Item "$stage\Uninstall.exe", "$stage\sugar-update" -Recurse -Force -ErrorAction SilentlyContinue
Copy-Item $Logos "$stage\store" -Recurse
(Get-Content -Raw "$PSScriptRoot\AppxManifest.xml").Replace('@VERSION@', $version) |
  Set-Content "$stage\AppxManifest.xml" -Encoding utf8NoBOM
# The index of logo sizes. It must not list the program's own files.
$config = "$stage.priconfig.xml"
& "$sdk\makepri.exe" createconfig /cf $config /dq en-US /pv 10.0.0 /o | Out-Null
if ($LASTEXITCODE) { throw 'makepri createconfig failed' }
# One index with every size. Separate ones are only read from a bundle.
[xml]$settings = Get-Content -Raw $config
$settings.resources.RemoveChild($settings.resources.packaging) | Out-Null
$settings.Save($config)
$index = "$stage-index"
New-Item -ItemType Directory $index | Out-Null
Copy-Item "$stage\store" "$index\store" -Recurse
Copy-Item "$stage\AppxManifest.xml" $index
& "$sdk\makepri.exe" new /pr $index /cf $config /mn "$index\AppxManifest.xml" /of "$stage\resources.pri" /o | Out-Null
if ($LASTEXITCODE) { throw 'makepri failed' }
if (Get-ChildItem "$stage\resources.*.pri") { throw 'The index of logo sizes was split' }
New-Item -ItemType Directory $Out -Force | Out-Null
$package = Join-Path $Out "SugarChat-$version-x64.msix"
& "$sdk\makeappx.exe" pack /d $stage /p $package /o | Select-Object -Last 3
if ($LASTEXITCODE) { throw 'makeappx failed' }
Remove-Item $stage, $index, $config -Recurse -Force
Write-Host $package
