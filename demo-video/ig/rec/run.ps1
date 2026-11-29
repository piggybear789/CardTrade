# Run the recorder for one format: .\run.ps1 desk|phone [dry]
param([string]$fmt = 'desk', [string]$mode = '', [string]$from = '')
$ErrorActionPreference = 'Continue'
Set-Location $PSScriptRoot
node plan.cjs $fmt $mode $from | Out-Host
$planFile = if ($mode -eq 'dry') { "$fmt\try_plan.json" } else { "$fmt\plan.json" }
$plan = (Resolve-Path $planFile).Path
if ($mode -ne 'dry') { Remove-Item -Recurse -Force "$fmt\scenes" -ErrorAction SilentlyContinue }
Push-Location c:\dev\demo-video-skill
node scripts\record.mjs $plan 2>&1 | ForEach-Object { "$_" } | Select-String -Pattern 'ERROR|WARN|warning|recorded|tried' | Select-Object -Last 40 | ForEach-Object { $_.Line }
Pop-Location
$rep = if ($mode -eq 'dry') { "$fmt\try_report.json" } else { "$fmt\record_report.json" }
if (Test-Path $rep) {
  $r = Get-Content $rep -Raw | ConvertFrom-Json
  foreach ($s in $r.scenes) {
    $line = "{0,-12} {1,6:N2}s overrun {2,5:N2}" -f $s.id, $s.video_s, $s.overrun
    if ($s.error) { $line += "  ERROR #$($s.error.action): $($s.error.message)" }
    if ($s.warnings) { $line += "  warn: " + (($s.warnings | Select-Object -First 2) -join ' | ') }
    $line
  }
}
