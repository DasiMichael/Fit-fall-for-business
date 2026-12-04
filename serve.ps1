# Tiny static file server for local preview (no Node/Python needed).
#   powershell -NoProfile -ExecutionPolicy Bypass -File serve.ps1 -Port 5173
#   add -Lan to open it to other devices on your Wi-Fi (e.g. your phone); needs an Administrator PowerShell
param([int]$Port = 5173, [switch]$Lan)

$root = $PSScriptRoot
$mime = @{
  '.html' = 'text/html; charset=utf-8'; '.css' = 'text/css; charset=utf-8'
  '.js' = 'text/javascript; charset=utf-8'; '.mjs' = 'text/javascript; charset=utf-8'
  '.json' = 'application/json; charset=utf-8'; '.webmanifest' = 'application/manifest+json'; '.svg' = 'image/svg+xml'
  '.png' = 'image/png'; '.jpg' = 'image/jpeg'; '.jpeg' = 'image/jpeg'; '.webp' = 'image/webp'
  '.woff' = 'font/woff'; '.woff2' = 'font/woff2'; '.ico' = 'image/x-icon'
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add($(if ($Lan) { "http://+:$Port/" } else { "http://localhost:$Port/" }))
try { $listener.Start() }
catch {
  if ($Lan) { Write-Host "Could not listen on the network. Run this from a PowerShell opened as Administrator." -ForegroundColor Red; exit 1 }
  throw
}
Write-Host "Serving $root at http://localhost:$Port/"
if ($Lan) {
  Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notmatch '^(127|169\.254)\.' } |
    ForEach-Object { Write-Host "On your phone (same Wi-Fi), open: http://$($_.IPAddress):$Port/" -ForegroundColor Green }
}

# Several workers answer requests at the same time, so one slow client (a phone on weak Wi-Fi downloading a big
# image) can't hold up everyone else.
$worker = {
  param($listener, $root, $mime)
  while ($listener.IsListening) {
    try { $ctx = $listener.GetContext() } catch { break }
    try {
      $path = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath)
      if ($path.EndsWith('/')) { $path += 'index.html' }
      $file = [System.IO.Path]::GetFullPath((Join-Path $root $path.TrimStart('/')))
      if ($file.StartsWith($root + '\') -and [System.IO.File]::Exists($file)) {
        $ext = [System.IO.Path]::GetExtension($file).ToLower()
        $type = $mime[$ext]; if (-not $type) { $type = 'application/octet-stream' }
        $bytes = [System.IO.File]::ReadAllBytes($file)
        $ctx.Response.ContentType = $type
        $ctx.Response.Headers.Add('Cache-Control', 'no-cache')
        $ctx.Response.ContentLength64 = $bytes.Length
        $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
      } else {
        $ctx.Response.StatusCode = 404
      }
    } catch {
      try { $ctx.Response.StatusCode = 500 } catch {}
    } finally {
      try { $ctx.Response.Close() } catch {}
    }
  }
}

$pool = [runspacefactory]::CreateRunspacePool(1, 8)
$pool.Open()
1..8 | ForEach-Object {
  $ps = [powershell]::Create()
  $ps.RunspacePool = $pool
  [void]$ps.AddScript($worker).AddArgument($listener).AddArgument($root).AddArgument($mime)
  [void]$ps.BeginInvoke()
}
while ($listener.IsListening) { Start-Sleep -Seconds 1 }
