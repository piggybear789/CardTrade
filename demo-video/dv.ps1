# Windows wrapper for the demo-video skill's `dv` (the bundled one is bash-only).
# Usage: demo-video\dv.ps1 try|build|check|explore <args>   (run from the film's folder)
# Loads ELEVENLABS_API_KEY from the project's .env (written by the ElevenLabs CLI) into
# this process only. The value is never printed.
$env:Path = "$env:USERPROFILE\.local\bin;$env:Path"
$env:PYTHONUTF8 = '1'
$envFile = Join-Path $PSScriptRoot '..\.env'
if (-not $env:ELEVENLABS_API_KEY -and (Test-Path $envFile)) {
  $line = Select-String -Path $envFile -Pattern '^\s*ELEVENLABS_API_KEY\s*=' | Select-Object -First 1
  if ($line) { $env:ELEVENLABS_API_KEY = ($line.Line -split '=', 2)[1].Trim().Trim('"', "'") }
}
uv run --quiet --project c:\dev\demo-video-skill python c:\dev\demo-video-skill\scripts\build.py @args 2>&1 |
  ForEach-Object { "$_" } |
  Where-Object { $_ -notmatch 'NativeCommandError|CategoryInfo|^At line|~~~|RemoteException' }
