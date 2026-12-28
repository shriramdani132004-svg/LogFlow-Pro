$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
if (!(Test-Path '.env')) {
  $bytes = New-Object byte[] 48
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
  $secret = [Convert]::ToBase64String($bytes).Replace('+','A').Replace('/','B').TrimEnd('=')
  "DB_PASSWORD=$secret" | Set-Content -Encoding ascii '.env'
}
docker compose up --build -d
if ($LASTEXITCODE -ne 0) { throw 'Docker Compose failed; check Docker Desktop.' }
Write-Host 'Dashboard: http://localhost:8000'
Write-Host 'Local ETL workbench: http://localhost:8000/workbench'
Write-Host 'FastAPI docs: http://localhost:8000/docs'
