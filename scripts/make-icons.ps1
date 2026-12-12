# Gera os ícones do app (anéis concêntricos = "relevo") em icons/.
# Uso: powershell -File scripts/make-icons.ps1
Add-Type -AssemblyName System.Drawing
$out = Join-Path $PSScriptRoot '..\icons'
New-Item -ItemType Directory -Force $out | Out-Null

function New-Icon($size, $file, $rounded) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'
  $g.Clear([System.Drawing.Color]::Transparent)
  $bg = [System.Drawing.Color]::FromArgb(255, 47, 111, 106)
  if ($rounded) {
    $r = $size * 0.22
    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $path.AddArc(0, 0, 2*$r, 2*$r, 180, 90); $path.AddArc($size-2*$r, 0, 2*$r, 2*$r, 270, 90)
    $path.AddArc($size-2*$r, $size-2*$r, 2*$r, 2*$r, 0, 90); $path.AddArc(0, $size-2*$r, 2*$r, 2*$r, 90, 90)
    $path.CloseFigure()
    $g.FillPath((New-Object System.Drawing.SolidBrush $bg), $path)
  } else {
    $g.Clear($bg)
  }
  $c = $size / 2
  # anéis: raio (fração do tamanho), espessura, opacidade
  $rings = @(@(0.30, 0.050, 90), @(0.22, 0.050, 160), @(0.14, 0.050, 255))
  foreach ($ring in $rings) {
    $rad = $size * $ring[0]; $w = $size * $ring[1]
    $pen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb($ring[2], 255, 255, 255)), $w
    $g.DrawEllipse($pen, $c - $rad, $c - $rad, 2*$rad, 2*$rad)
  }
  $dot = $size * 0.045
  $g.FillEllipse([System.Drawing.Brushes]::White, $c - $dot, $c - $dot, 2*$dot, 2*$dot)
  $g.Dispose()
  $bmp.Save((Join-Path $out $file), [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}

New-Icon 192 'icon-192.png' $true
New-Icon 512 'icon-512.png' $true
New-Icon 512 'icon-maskable-512.png' $false
New-Icon 180 'apple-touch-icon.png' $false
Write-Host 'Ícones gerados em' $out
