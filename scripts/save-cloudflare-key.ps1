# Saves the Cloudflare key you just copied into the local, git-ignored settings file. Never prints it.
param([string]$File = (Join-Path $PSScriptRoot '..\.env.staging.local'), [string]$Key = (Get-Clipboard -Raw))
$Key = "$Key".Trim()
if ($Key -notmatch '^[A-Za-z0-9_-]{30,200}$') { Write-Host 'Not saved: the clipboard does not hold a key. Click the copy icon beside the key in Cloudflare, then run this again.'; exit 1 }
$path = (Resolve-Path $File).Path
$text = [IO.File]::ReadAllText($path)
if ($text -notmatch '(?m)^CLOUDFLARE_AI_TOKEN=') { Write-Host 'Not saved: the settings file has no CLOUDFLARE_AI_TOKEN line.'; exit 1 }
[IO.File]::WriteAllText($path, [regex]::Replace($text, '(?m)^CLOUDFLARE_AI_TOKEN=[^\r\n]*', "CLOUDFLARE_AI_TOKEN=$Key"))
Set-Clipboard -Value ' '
Write-Host 'Saved. The clipboard was cleared.'
