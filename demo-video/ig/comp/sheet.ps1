# Contact sheet of rendered stills: .\sheet.ps1 desk|phone [cols]
param([string]$fmt = 'desk', [int]$cols = 0)
Add-Type -AssemblyName System.Drawing
$dir = Join-Path $PSScriptRoot 'stills'
$files = Get-ChildItem $dir -Filter "${fmt}_*.png" | Where-Object { $_.Name -notlike '*sheet*' } |
  Sort-Object { [double]($_.BaseName -replace "^${fmt}_", '') }
if ($cols -eq 0) { $cols = if ($fmt -eq 'desk') { 3 } else { 5 } }
$tw = if ($fmt -eq 'desk') { 640 } else { 324 }
$th = if ($fmt -eq 'desk') { 360 } else { 576 }
$rows = [math]::Ceiling($files.Count / $cols)
$bmp = New-Object System.Drawing.Bitmap ($tw * $cols), ($th * $rows)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.InterpolationMode = 'HighQualityBicubic'
$font = New-Object System.Drawing.Font 'Arial', 13, ([System.Drawing.FontStyle]::Bold)
$k = 0
foreach ($f in $files) {
  $img = [System.Drawing.Image]::FromFile($f.FullName)
  $x = ($k % $cols) * $tw; $y = [math]::Floor($k / $cols) * $th
  $g.DrawImage($img, $x, $y, $tw, $th)
  $img.Dispose()
  $g.FillRectangle([System.Drawing.Brushes]::Black, $x, $y, 52, 20)
  $g.DrawString(($f.BaseName -replace "^${fmt}_", ''), $font, [System.Drawing.Brushes]::OrangeRed, $x + 2, $y + 1)
  $k++
}
$out = Join-Path $dir ("{0}_contact_{1}.png" -f $fmt, (Get-Date -Format "HHmmss"))
$bmp.Save($out)
$g.Dispose(); $bmp.Dispose()
"sheet: $out ($($files.Count) stills)"
