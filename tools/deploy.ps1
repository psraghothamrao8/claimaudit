# Builds with the base path for GitHub Pages and force-pushes the built site to the gh-pages branch.
# Source stays on main; the Firebase web config comes from .env.local at build time.
$ErrorActionPreference = "Continue"
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root
$env:VITE_BASE = "/claimaudit/"
$env:VITE_APPCHECK_DEBUG_TOKEN = "none"  # never ship a debug token in the public build
npx vite build | Select-Object -Last 1
$env:VITE_BASE = $null; $env:VITE_APPCHECK_DEBUG_TOKEN = $null
$tmp = Join-Path $env:TEMP "ca-pages"
if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
Copy-Item dist $tmp -Recurse
Set-Location $tmp
New-Item .nojekyll -ItemType File | Out-Null
git init -q; git config core.autocrlf false
git checkout -q -b gh-pages
git add -A
git commit -q -m "Deploy built site"
git remote add origin https://github.com/psraghothamrao8/claimaudit.git
git push -q -f origin gh-pages
Set-Location $root
npx vite build | Select-Object -Last 1
"deployed"



