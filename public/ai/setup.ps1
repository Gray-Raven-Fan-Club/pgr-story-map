# 备好改地标模型要用的东西：Git、Node.js 22、Blender、仓库和依赖。已经有的不重装，可以反复运行。
# 用法：powershell -NoProfile -ExecutionPolicy Bypass -File setup.ps1 [-Folder 放仓库的位置]
# 软件只用 Windows 自带的 winget 从各自的官方来源装。安装时可能弹出系统的权限窗口，要由人来点。
param([string]$Folder = (Join-Path (Get-Location) 'pgr-story-map'), [string]$Repo = 'https://github.com/Gray-Raven-Fan-Club/pgr-story-map.git', [string]$Branch = '')
$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
function Stop-Here($t) { Write-Host "没备好：$t"; exit 1 }
function Update-Path { $env:Path = (@([Environment]::GetEnvironmentVariable('Path', 'Machine'), [Environment]::GetEnvironmentVariable('Path', 'User'), $env:Path) | Where-Object { $_ }) -join ';' }
function Install-App($id, $name, $url) {
  if (-not (Get-Command winget -ErrorAction SilentlyContinue)) { Stop-Here "这台电脑没有 winget。请到 $url 下载安装 $name，再运行一次这个脚本" }
  Write-Host "正在装 $name，弹出权限窗口时请点“是”……"
  winget install --id $id -e --source winget --accept-package-agreements --accept-source-agreements --disable-interactivity | Out-Host
  Update-Path
}
function Test-Node { $v = if (Get-Command node -ErrorAction SilentlyContinue) { node --version } else { '' }; return ($v -match '^v(\d+)') -and ([int]$Matches[1] -ge 22) }

Write-Host '1/5 Git'
if (-not (Get-Command git -ErrorAction SilentlyContinue)) { Install-App 'Git.Git' 'Git' 'https://git-scm.com/downloads/win' }
if (-not (Get-Command git -ErrorAction SilentlyContinue)) { Stop-Here '装了 Git 还是找不到，关掉这个窗口重开一个再运行' }

Write-Host '2/5 Node.js'
if (-not (Test-Node)) { Install-App 'OpenJS.NodeJS.22' 'Node.js 22' 'https://nodejs.org/' }
if (-not (Test-Node)) { Stop-Here '需要 Node.js 22 或更新的版本。装过旧版的先卸掉，再运行一次' }

Write-Host '3/5 仓库（约 300 MB，第一次要等几分钟）'
if (Test-Path (Join-Path $Folder 'scripts/model/take.mjs')) { Write-Host '已经有了，不重新下载' }
elseif (Test-Path $Folder) { Stop-Here "$Folder 已经存在，但不是这个仓库的新版本。换个位置：-Folder 另一个文件夹" }
else {
  $extra = @(); if ($Branch) { $extra = @('--branch', $Branch) }
  foreach ($n in 1..2) { git clone --depth 1 @extra $Repo $Folder; if ($LASTEXITCODE -eq 0) { break }; Write-Host '没下成，再试一次' }
  if ($LASTEXITCODE -ne 0) { Stop-Here '连不上 GitHub。检查网络后再运行一次' }
}
Set-Location $Folder

Write-Host '4/5 依赖'
npm.cmd ci --no-audit --no-fund | Out-Host; if ($LASTEXITCODE -ne 0) { Stop-Here 'npm ci 没成功，看上面的报错，多半是网络' }
npm.cmd ci --prefix scripts/model --no-audit --no-fund | Out-Host; if ($LASTEXITCODE -ne 0) { Stop-Here '模型工具的依赖没装成，看上面的报错，多半是网络' }

Write-Host '5/5 Blender'
$b = node scripts/model/edit.mjs --where
if ($LASTEXITCODE -ne 0) { Install-App 'BlenderFoundation.Blender' 'Blender' 'https://www.blender.org/download/'; $b = node scripts/model/edit.mjs --where }
if ($LASTEXITCODE -ne 0) { Stop-Here '找不到 Blender。装在别处的，把 blender.exe 的完整路径写进环境变量 BLENDER' }
Write-Host "都备好了。仓库：$((Get-Location).Path)　Blender：$b"
