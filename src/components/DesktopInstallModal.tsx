import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  FileCode2,
  FolderArchive,
  Globe,
  HardDriveDownload,
  Laptop,
  MonitorDown,
  Server,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Usb,
  WifiOff,
  X,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { DEVELOPER_CREDIT } from '../data/seedData';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { downloadJSON } from '../utils/csvExport';
import { generateLibraryIcoBytes } from '../utils/iconGenerator';
import { createZipBlob } from '../utils/zipBuilder';

interface DesktopInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNotify: (type: 'success' | 'info' | 'error', title: string, detail?: string) => void;
}

const SHARED_APP_URL = 'https://ais-pre-u455pougxmiubvxp65uf6u-671305426401.asia-east1.run.app';
const LOCALHOST_DEFAULT_URL = 'http://localhost:8080';

function getDefaultOnlineUrl(): string {
  if (typeof window === 'undefined') return LOCALHOST_DEFAULT_URL;
  const origin = window.location.origin;
  if (origin.startsWith('http://localhost') || origin.startsWith('http://127.0.0.1')) {
    return origin;
  }
  return LOCALHOST_DEFAULT_URL;
}

function injectBackupIntoPortableHtml(templateHtml: string, backupJson: string): string {
  const safeJson = backupJson
    .replace(/<\/(script)/gi, '<\\/$1')
    .replace(/<!--/g, '<\\!--');
  const scriptTag = `<script>window.__BUNYAWAT_INITIAL_BACKUP__ = ${safeJson};</script>`;
  if (templateHtml.includes('<!--__PORTABLE_DATA_HOOK__-->')) {
    return templateHtml.replace('<!--__PORTABLE_DATA_HOOK__-->', scriptTag);
  }
  return templateHtml.replace('<script>', `${scriptTag}\n<script>`);
}

function buildRootRedirectHtml(libraryName: string): string {
  return `<!doctype html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="refresh" content="0; url=App/BunyawatLibrary.html" />
  <title>${libraryName}</title>
  <style>
    body {
      margin: 0; font-family: Tahoma, Sarabun, sans-serif;
      background: #0F172A; color: #F8FAFC; min-height: 100vh;
      display: flex; align-items: center; justify-content: center; padding: 24px;
    }
    .box {
      max-width: 460px; width: 100%; background: #1E293B; border: 1px solid #334155;
      border-radius: 18px; padding: 28px; text-align: center;
    }
    a.btn {
      display: inline-block; margin-top: 16px; padding: 12px 24px;
      background: #0EA5E9; color: #fff; text-decoration: none;
      font-weight: bold; border-radius: 10px;
    }
  </style>
  <script>window.location.replace('App/BunyawatLibrary.html');</script>
</head>
<body>
  <div class="box">
    <h2>${libraryName}</h2>
    <p>กำลังเปิดโปรแกรมห้องสมุด...</p>
    <a class="btn" href="App/BunyawatLibrary.html">คลิกเพื่อเข้าโปรแกรมทันที</a>
  </div>
</body>
</html>`;
}

function buildLocalServerPs1(): string {
  return [
    'param(',
    '  [int]$Port = 48291',
    ')',
    '',
    "$ErrorActionPreference = 'Stop'",
    '$HtmlPath = Join-Path $PSScriptRoot "BunyawatLibrary.html"',
    'if (-not (Test-Path -LiteralPath $HtmlPath)) { exit 1 }',
    '',
    'try {',
    "  $probe = New-Object System.Net.Sockets.TcpClient('127.0.0.1', $Port)",
    '  $probe.Close()',
    '  exit 0',
    '} catch {}',
    '',
    '[byte[]]$htmlBytes = [System.IO.File]::ReadAllBytes($HtmlPath)',
    '$listener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, $Port)',
    '$listener.Start()',
    '',
    'while ($true) {',
    '  try {',
    '    $client = $listener.AcceptTcpClient()',
    '    $stream = $client.GetStream()',
    '    $stream.ReadTimeout = 3000',
    '    $buf = New-Object byte[] 4096',
    '    $read = 0',
    '    try { $read = $stream.Read($buf, 0, $buf.Length) } catch {}',
    '    $reqText = if ($read -gt 0) { [System.Text.Encoding]::ASCII.GetString($buf, 0, $read) } else { "" }',
    '    if ($reqText -match "^GET\\s+/favicon\\.ico") {',
    '      $icoPath = Join-Path $PSScriptRoot "library.ico"',
    '      if (Test-Path -LiteralPath $icoPath) {',
    '        [byte[]]$icoBytes = [System.IO.File]::ReadAllBytes($icoPath)',
    '        $h = "HTTP/1.1 200 OK`r`nContent-Type: image/x-icon`r`nContent-Length: $($icoBytes.Length)`r`nConnection: close`r`n`r`n"',
    '        $hb = [System.Text.Encoding]::ASCII.GetBytes($h)',
    '        $stream.Write($hb, 0, $hb.Length)',
    '        $stream.Write($icoBytes, 0, $icoBytes.Length)',
    '      } else {',
    '        $resp = [System.Text.Encoding]::ASCII.GetBytes("HTTP/1.1 204 No Content`r`nConnection: close`r`n`r`n")',
    '        $stream.Write($resp, 0, $resp.Length)',
    '      }',
    '    } else {',
    '      $header = "HTTP/1.1 200 OK`r`nContent-Type: text/html; charset=utf-8`r`nContent-Length: $($htmlBytes.Length)`r`nCache-Control: no-store`r`nConnection: close`r`n`r`n"',
    '      $headerBytes = [System.Text.Encoding]::ASCII.GetBytes($header)',
    '      $stream.Write($headerBytes, 0, $headerBytes.Length)',
    '      $stream.Write($htmlBytes, 0, $htmlBytes.Length)',
    '    }',
    '    $stream.Flush()',
    '    $client.Close()',
    '  } catch {',
    '    Start-Sleep -Milliseconds 30',
    '  }',
    '}',
  ].join('\r\n');
}

function buildLaunchWindowsPs1(options: {
  port: number;
  profileMode: 'portable' | 'appdata' | 'localhost';
  openHost: '127.0.0.1' | 'localhost';
}): string {
  return [
    "$ErrorActionPreference = 'SilentlyContinue'",
    '$AppDir = $PSScriptRoot',
    '$RootDir = Split-Path -Parent $AppDir',
    '$HtmlPath = Join-Path $AppDir "BunyawatLibrary.html"',
    '$ServerPs1 = Join-Path $AppDir "local-server.ps1"',
    `$Port = ${options.port}`,
    '',
    options.profileMode === 'portable'
      ? '$ProfileDir = Join-Path $RootDir "LibraryData\\BrowserProfile"'
      : options.profileMode === 'appdata'
        ? '$ProfileDir = Join-Path $env:LOCALAPPDATA "BunyawatLibraryApp\\BrowserProfile"'
        : '$ProfileDir = ""',
    'if ($ProfileDir -and -not (Test-Path -LiteralPath $ProfileDir)) {',
    '  New-Item -ItemType Directory -Path $ProfileDir -Force | Out-Null',
    '}',
    '',
    '$ServerReady = $false',
    'try {',
    "  $probe = New-Object System.Net.Sockets.TcpClient('127.0.0.1', $Port)",
    '  $probe.Close()',
    '  $ServerReady = $true',
    '} catch {}',
    '',
    'if (-not $ServerReady -and (Test-Path -LiteralPath $ServerPs1)) {',
    '  Start-Process -FilePath "powershell.exe" -ArgumentList @("-NoProfile", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-File", $ServerPs1, "-Port", "$Port") -WindowStyle Hidden',
    '  for ($i = 0; $i -lt 30; $i++) {',
    '    try {',
    "      $c = New-Object System.Net.Sockets.TcpClient('127.0.0.1', $Port)",
    '      $c.Close()',
    '      $ServerReady = $true',
    '      break',
    '    } catch {',
    '      Start-Sleep -Milliseconds 150',
    '    }',
    '  }',
    '}',
    '',
    `$TargetHost = "${options.openHost}"`,
    'if ($ServerReady -and $TargetHost -eq "localhost") {',
    '  try {',
    '    $lh = New-Object System.Net.Sockets.TcpClient("localhost", $Port)',
    '    $lh.Close()',
    '  } catch {',
    '    $TargetHost = "127.0.0.1"',
    '  }',
    '}',
    '$TargetUrl = if ($ServerReady) { "http://${TargetHost}:$Port/" } else { ([System.Uri]::new($HtmlPath)).AbsoluteUri }',
    '',
    '$Candidates = @(',
    '  (Join-Path ${env:ProgramFiles(x86)} "Microsoft\\Edge\\Application\\msedge.exe"),',
    '  (Join-Path $env:ProgramFiles "Microsoft\\Edge\\Application\\msedge.exe"),',
    '  (Join-Path $env:ProgramFiles "Google\\Chrome\\Application\\chrome.exe"),',
    '  (Join-Path ${env:ProgramFiles(x86)} "Google\\Chrome\\Application\\chrome.exe"),',
    '  (Join-Path $env:LocalAppData "Google\\Chrome\\Application\\chrome.exe")',
    ')',
    '',
    '$BrowserExe = $Candidates | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -First 1',
    'if ($BrowserExe -and $ServerReady) {',
    '  $ArgsList = @("--app=$TargetUrl")',
    '  if ($ProfileDir) { $ArgsList += "--user-data-dir=$ProfileDir" }',
    '  Start-Process -FilePath $BrowserExe -ArgumentList $ArgsList',
    '} elseif ($ServerReady) {',
    '  Start-Process $TargetUrl',
    '} else {',
    '  Start-Process $HtmlPath',
    '}',
  ].join('\r\n');
}

function buildLauncherCs(): string {
  return [
    'using System;',
    'using System.Diagnostics;',
    'using System.IO;',
    '',
    'class BunyawatLibraryExe {',
    '  [STAThread]',
    '  static void Main() {',
    '    string baseDir = AppDomain.CurrentDomain.BaseDirectory;',
    '    string appDir = Path.Combine(baseDir, "App");',
    '    string launchPs1 = Path.Combine(appDir, "launch-windows.ps1");',
    '    string htmlPath = Path.Combine(appDir, "BunyawatLibrary.html");',
    '    try {',
    '      if (File.Exists(launchPs1)) {',
    '        ProcessStartInfo psi = new ProcessStartInfo();',
    '        psi.FileName = "powershell.exe";',
    '        psi.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \\"" + launchPs1 + "\\"";',
    '        psi.WorkingDirectory = baseDir;',
    '        psi.WindowStyle = ProcessWindowStyle.Hidden;',
    '        psi.CreateNoWindow = true;',
    '        psi.UseShellExecute = false;',
    '        Process p = Process.Start(psi);',
    '        if (p != null) p.WaitForExit(8000);',
    '        return;',
    '      }',
    '    } catch {}',
    '    if (File.Exists(htmlPath)) {',
    '      ProcessStartInfo fallback = new ProcessStartInfo(htmlPath);',
    '      fallback.UseShellExecute = true;',
    '      Process.Start(fallback);',
    '    }',
    '  }',
    '}',
  ].join('\r\n');
}

function buildExePs1(exeBaseName: string, shortcutName: string): string {
  return [
    'param([switch]$Quiet)',
    "$ErrorActionPreference = 'SilentlyContinue'",
    '$AppDir = $PSScriptRoot',
    '$RootDir = Split-Path -Parent $AppDir',
    '$IcoPath = Join-Path $AppDir "library.ico"',
    '$CsPath = Join-Path $AppDir "launcher.cs"',
    `$OutExe = Join-Path $RootDir "${exeBaseName}.exe"`,
    '$DesktopDir = [Environment]::GetFolderPath("Desktop")',
    '',
    '$CscCandidates = @(',
    '  (Join-Path $env:WINDIR "Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe"),',
    '  (Join-Path $env:WINDIR "Microsoft.NET\\Framework\\v4.0.30319\\csc.exe")',
    ')',
    '$CscExe = $CscCandidates | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1',
    '',
    'if ($CscExe -and (Test-Path -LiteralPath $CsPath)) {',
    '  $Args = @("/nologo", "/target:winexe", "/optimize+", "/out:`"$OutExe`"")',
    '  if (Test-Path -LiteralPath $IcoPath) { $Args += "/win32icon:`"$IcoPath`"" }',
    '  $Args += "`"$CsPath`""',
    '  $proc = Start-Process -FilePath $CscExe -ArgumentList $Args -WindowStyle Hidden -Wait -PassThru',
    '}',
    '',
    '$WshShell = New-Object -ComObject WScript.Shell',
    `$LnkPath = Join-Path $DesktopDir "${shortcutName}.lnk"`,
    '$shortcut = $WshShell.CreateShortcut($LnkPath)',
    'if (Test-Path -LiteralPath $OutExe) {',
    '  $shortcut.TargetPath = $OutExe',
    '  $shortcut.Arguments = ""',
    '} else {',
    '  $LaunchPs1 = Join-Path $AppDir "launch-windows.ps1"',
    '  $shortcut.TargetPath = "powershell.exe"',
    '  $shortcut.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$LaunchPs1`""',
    '}',
    '$shortcut.WorkingDirectory = $RootDir',
    'if (Test-Path -LiteralPath $IcoPath) { $shortcut.IconLocation = "$IcoPath, 0" }',
    '$shortcut.WindowStyle = 7',
    '$shortcut.Save()',
    '',
    'if (-not $Quiet) {',
    '  Add-Type -AssemblyName PresentationFramework',
    '  $msg = if (Test-Path -LiteralPath $OutExe) {',
    `    "สร้างไฟล์โปรแกรม ${exeBaseName}.exe และไอคอนบนหน้าจอ Desktop เรียบร้อยแล้ว!"`,
    '  } else {',
    `    "สร้างไอคอน '${shortcutName}' บนหน้าจอ Desktop เรียบร้อยแล้ว!"`,
    '  }',
    '  [System.Windows.MessageBox]::Show($msg, "Bunyawat Library", 0, 64) | Out-Null',
    '}',
  ].join('\r\n');
}

function buildCreateShortcutPs1(shortcutName: string, targetBatName: string): string {
  return [
    "$ErrorActionPreference = 'Stop'",
    '$AppDir = $PSScriptRoot',
    '$RootDir = Split-Path -Parent $AppDir',
    '$IcoPath = Join-Path $AppDir "library.ico"',
    '$LaunchPs1 = Join-Path $AppDir "launch-windows.ps1"',
    `$TargetBat = Join-Path $RootDir "${targetBatName}"`,
    '$DesktopDir = [Environment]::GetFolderPath("Desktop")',
    '',
    '$WshShell = New-Object -ComObject WScript.Shell',
    '$ShortcutTargets = @(',
    `  (Join-Path $DesktopDir "${shortcutName}.lnk"),`,
    `  (Join-Path $RootDir "${shortcutName}.lnk")`,
    ')',
    '',
    'foreach ($lnkPath in $ShortcutTargets) {',
    '  $shortcut = $WshShell.CreateShortcut($lnkPath)',
    '  if (Test-Path -LiteralPath $LaunchPs1) {',
    '    $shortcut.TargetPath = "powershell.exe"',
    '    $shortcut.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$LaunchPs1`""',
    '  } else {',
    '    $shortcut.TargetPath = $TargetBat',
    '  }',
    '  $shortcut.WorkingDirectory = $RootDir',
    '  if (Test-Path -LiteralPath $IcoPath) {',
    '    $shortcut.IconLocation = "$IcoPath, 0"',
    '  }',
    '  $shortcut.WindowStyle = 7',
    '  $shortcut.Save()',
    '}',
    '',
    'Add-Type -AssemblyName PresentationFramework',
    `[System.Windows.MessageBox]::Show("สร้างไอคอนเข้าโปรแกรม '${shortcutName}' บนหน้าจอ Desktop และในโฟลเดอร์เรียบร้อยแล้ว!", "Bunyawat Library", 0, 64) | Out-Null`,
  ].join('\r\n');
}

function buildPureAsciiBatWrapper(fallbackHtmlRelative: string, exeBaseName = 'BunyawatLibrary'): string {
  return [
    '@echo off',
    'cd /d "%~dp0"',
    `if exist "${exeBaseName}.exe" (`,
    `  start "" "${exeBaseName}.exe"`,
    '  exit /b 0',
    ')',
    'if exist "App\\build-exe.ps1" (',
    '  powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "App\\build-exe.ps1" -Quiet',
    ')',
    `if exist "${exeBaseName}.exe" (`,
    `  start "" "${exeBaseName}.exe"`,
    '  exit /b 0',
    ')',
    'if exist "App\\launch-windows.ps1" (',
    '  powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "App\\launch-windows.ps1"',
    '  if %errorlevel%==0 exit /b 0',
    ')',
    `start "" "${fallbackHtmlRelative}"`,
  ].join('\r\n');
}

function buildShortcutCreatorBat(): string {
  return [
    '@echo off',
    'cd /d "%~dp0"',
    'if exist "App\\build-exe.ps1" (',
    '  powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "App\\build-exe.ps1"',
    '  exit /b 0',
    ')',
    'if exist "App\\create-shortcut.ps1" (',
    '  powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "App\\create-shortcut.ps1"',
    '  exit /b 0',
    ')',
    'pause',
  ].join('\r\n');
}

function buildNodeLocalhostServerMjs(port: number): string {
  return [
    "import http from 'node:http';",
    "import fs from 'node:fs';",
    "import path from 'node:path';",
    "import { fileURLToPath } from 'node:url';",
    '',
    'const __dirname = path.dirname(fileURLToPath(import.meta.url));',
    'const htmlPath = path.join(__dirname, "BunyawatLibrary.html");',
    'const icoPath = path.join(__dirname, "library.ico");',
    `const PORT = Number(process.env.PORT || ${port});`,
    '',
    'const server = http.createServer((req, res) => {',
    '  if (req.url === "/favicon.ico" && fs.existsSync(icoPath)) {',
    '    res.writeHead(200, { "Content-Type": "image/x-icon" });',
    '    fs.createReadStream(icoPath).pipe(res);',
    '    return;',
    '  }',
    '  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });',
    '  fs.createReadStream(htmlPath).pipe(res);',
    '});',
    '',
    'server.listen(PORT, "0.0.0.0", () => {',
    '  console.log("Bunyawat Library Localhost Server running:");',
    '  console.log(`  Local:   http://localhost:${PORT}`);',
    '  console.log(`  Network: http://127.0.0.1:${PORT}`);',
    '});',
  ].join('\n');
}

function buildMacLauncherCommand(options: {
  port: number;
  useHomeProfile: boolean;
  openHost: '127.0.0.1' | 'localhost';
}): string {
  const dataDirLine = options.useHomeProfile
    ? 'PORTABLE_DATA="$HOME/.bunyawat-library-offline/BrowserProfile"'
    : 'PORTABLE_DATA="$DIR/LibraryData/BrowserProfile"';

  return [
    '#!/bin/bash',
    'DIR="$(cd "$(dirname "$0")" && pwd)"',
    'APP_HTML="$DIR/App/BunyawatLibrary.html"',
    dataDirLine,
    'mkdir -p "$PORTABLE_DATA"',
    '',
    'TARGET_URL="file://$APP_HTML"',
    'if command -v python3 >/dev/null 2>&1; then',
    `  if ! lsof -iTCP:${options.port} -sTCP:LISTEN >/dev/null 2>&1; then`,
    `    nohup python3 -m http.server ${options.port} --bind 127.0.0.1 --directory "$DIR/App" >/dev/null 2>&1 &`,
    '    sleep 1',
    '  fi',
    `  TARGET_URL="http://${options.openHost}:${options.port}/BunyawatLibrary.html"`,
    'fi',
    '',
    'if [ -d "/Applications/Google Chrome.app" ]; then',
    `  open -na "Google Chrome" --args --app="$TARGET_URL" ${options.openHost === 'localhost' ? '' : '--user-data-dir="$PORTABLE_DATA"'}`,
    'elif [ -d "/Applications/Microsoft Edge.app" ]; then',
    `  open -na "Microsoft Edge" --args --app="$TARGET_URL" ${options.openHost === 'localhost' ? '' : '--user-data-dir="$PORTABLE_DATA"'}`,
    'else',
    '  open "$TARGET_URL"',
    'fi',
  ].join('\n');
}

export const DesktopInstallModal: React.FC<DesktopInstallModalProps> = ({
  isOpen,
  onClose,
  onNotify,
}) => {
  const { db, exportDatabaseJSON } = useLibrary();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const [installMode, setInstallMode] = useState<'portable' | 'offline' | 'online'>('portable');
  const [customUrl, setCustomUrl] = useState(() => getDefaultOnlineUrl());
  const [offlineCacheCount, setOfflineCacheCount] = useState<number | null>(null);
  const [warmingCache, setWarmingCache] = useState(false);
  const [buildingPackage, setBuildingPackage] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (typeof caches !== 'undefined') {
      caches.keys().then(async (keys) => {
        let total = 0;
        for (const k of keys) {
          const c = await caches.open(k);
          const reqs = await c.keys();
          total += reqs.length;
        }
        setOfflineCacheCount(total);
      });
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const targetUrl = (customUrl.trim() || LOCALHOST_DEFAULT_URL).replace(/\/+$/, '');

  const fetchStandaloneHtmlWithLiveData = async (): Promise<string> => {
    const backupJson = exportDatabaseJSON();
    let templateHtml: string | null = null;

    if (typeof window !== 'undefined' && window.location.protocol !== 'file:') {
      const resp = await fetch('/portable-app.html', { cache: 'no-store' });
      if (resp.ok) {
        templateHtml = await resp.text();
      }
    }

    if (!templateHtml && typeof document !== 'undefined') {
      templateHtml = `<!doctype html>\n${document.documentElement.outerHTML}`;
    }

    if (!templateHtml) {
      throw new Error('ไม่พบเทมเพลตโปรแกรมพกพา');
    }

    return injectBackupIntoPortableHtml(templateHtml, backupJson);
  };

  const handleNativeInstall = async () => {
    const ok = await install();
    if (ok) {
      onNotify('success', 'ติดตั้งโปรแกรมลงเครื่องสำเร็จ', 'สามารถเปิดใช้งานจากหน้าจอเดสก์ท็อปได้ทันที');
      onClose();
    }
  };

  const handleWarmOfflineCache = async () => {
    setWarmingCache(true);
    try {
      const urlsToCache = ['/', '/index.html', '/icon.svg', '/pwa-192x192.png', '/pwa-512x512.png'];
      await Promise.allSettled(urlsToCache.map((u) => fetch(u, { cache: 'reload' })));
      if ('serviceWorker' in navigator) {
        await navigator.serviceWorker.ready;
      }
      if (typeof caches !== 'undefined') {
        const keys = await caches.keys();
        let total = 0;
        for (const k of keys) {
          const c = await caches.open(k);
          const reqs = await c.keys();
          total += reqs.length;
        }
        setOfflineCacheCount(total);
      }
      onNotify('success', 'เตรียมแคชเบราว์เซอร์เรียบร้อย');
    } finally {
      setWarmingCache(false);
    }
  };

  const downloadWindowsOnlineLauncher = () => {
    const batLines = [
      '@echo off',
      'if exist "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" (',
      `  start "" "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" --app=${targetUrl}`,
      '  exit',
      ')',
      'if exist "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" (',
      `  start "" "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" --app=${targetUrl}`,
      '  exit',
      ')',
      'if exist "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" (',
      `  start "" "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" --app=${targetUrl}`,
      '  exit',
      ')',
      `start "" "${targetUrl}"`,
    ];

    const blob = new Blob([batLines.join('\r\n')], { type: 'application/x-msdos-program' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'โปรแกรมห้องสมุด-Online-Shortcut.bat';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('success', `ดาวน์โหลดทางลัดเปิด ${targetUrl} (.bat) แล้ว`);
  };

  const downloadMacOnlineLauncher = () => {
    const shLines = [
      '#!/bin/bash',
      `APP_URL="${targetUrl}"`,
      'if [ -d "/Applications/Google Chrome.app" ]; then',
      '  open -na "Google Chrome" --args --app="$APP_URL"',
      'elif [ -d "/Applications/Microsoft Edge.app" ]; then',
      '  open -na "Microsoft Edge" --args --app="$APP_URL"',
      'else',
      '  open "$APP_URL"',
      'fi',
    ];

    const blob = new Blob([shLines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'LibrarySystem-Online-Mac.command';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('success', `ดาวน์โหลดตัวเปิดโปรแกรมสำหรับ macOS (${targetUrl}) แล้ว`);
  };

  const handleDownloadOfflineBackup = () => {
    const content = exportDatabaseJSON();
    downloadJSON(`library-offline-data-${new Date().toISOString().slice(0, 10)}.json`, content);
    onNotify(
      'success',
      'ส่งออกไฟล์ฐานข้อมูลสำหรับย้ายเครื่อง (.json) เรียบร้อย',
      'นำไปกดนำเข้าในหน้าตั้งค่าของเครื่องปลายทางได้ทันที',
    );
  };

  const handleDownloadSingleOfflineHtml = async () => {
    setBuildingPackage(true);
    try {
      const standaloneHtml = await fetchStandaloneHtmlWithLiveData();
      const blob = new Blob([standaloneHtml], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `เข้าโปรแกรมห้องสมุด-Offline-${new Date().toISOString().slice(0, 10)}.html`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      onNotify(
        'success',
        'ดาวน์โหลดไฟล์โปรแกรมเดี่ยว Offline (.html) สำเร็จ',
        'ดับเบิลคลิกไฟล์ที่โหลดได้เพื่อเข้าโปรแกรมทันทีโดยไม่ต้องต่อเน็ต และไม่ต้อง Login Google',
      );
    } catch (err) {
      onNotify(
        'error',
        'สร้างไฟล์ Offline ไม่สำเร็จ',
        err instanceof Error ? err.message : 'กรุณาลองใหม่อีกครั้ง',
      );
    } finally {
      setBuildingPackage(false);
    }
  };

  const handleDownloadOfflineWorkstationZip = async () => {
    setBuildingPackage(true);
    try {
      const [standaloneHtml, icoBytes] = await Promise.all([
        fetchStandaloneHtmlWithLiveData(),
        generateLibraryIcoBytes(),
      ]);
      const backupJson = exportDatabaseJSON();
      const rootDir = 'BunyawatLibrary-Offline-PC';

      const readmeTxt = [
        `=== ${db.settings.libraryName} (${db.settings.schoolName}) ===`,
        'ชุดติดตั้งโปรแกรมลงเครื่องคอมพิวเตอร์ (Offline 100% + สร้างไอคอนเข้าโปรแกรมบนหน้าจอได้)',
        '',
        'วิธีใช้งาน:',
        '  1. แตกไฟล์ ZIP นี้ทั้งหมดลงในโฟลเดอร์บนเครื่อง (เช่น D:\\BunyawatLibrary)',
        '  2. ดับเบิลคลิก 1-เปิดโปรแกรมห้องสมุด-Offline.bat (ระบบจะสร้างไฟล์ BunyawatLibrary.exe + ไอคอนรูปหนังสือให้อัตโนมัติและเปิดทันที)',
        '  3. หรือกด 2-สร้างไฟล์-EXE-และไอคอน.bat เพื่อสร้างไฟล์ .exe และไอคอนรูปหนังสือไว้บนหน้าจอ Desktop',
        '  4. หรือเปิดไฟล์ 0-เข้าโปรแกรมห้องสมุด.html ได้โดยตรง ไม่ต้อง Login Google',
        '',
        DEVELOPER_CREDIT.line1,
        DEVELOPER_CREDIT.line2,
      ].join('\r\n');

      const zipBlob = createZipBlob([
        {
          path: `${rootDir}/0-เข้าโปรแกรมห้องสมุด.html`,
          content: buildRootRedirectHtml(db.settings.libraryName),
        },
        {
          path: `${rootDir}/1-เปิดโปรแกรมห้องสมุด-Offline.bat`,
          content: buildPureAsciiBatWrapper('App\\BunyawatLibrary.html', 'BunyawatLibrary'),
        },
        {
          path: `${rootDir}/2-สร้างไฟล์-EXE-และไอคอน.bat`,
          content: buildShortcutCreatorBat(),
        },
        {
          path: `${rootDir}/3-เปิดโปรแกรมห้องสมุด-Mac.command`,
          content: buildMacLauncherCommand({
            port: 48292,
            useHomeProfile: true,
            openHost: '127.0.0.1',
          }),
        },
        { path: `${rootDir}/App/BunyawatLibrary.html`, content: standaloneHtml },
        { path: `${rootDir}/App/local-server.ps1`, content: buildLocalServerPs1() },
        {
          path: `${rootDir}/App/launch-windows.ps1`,
          content: buildLaunchWindowsPs1({
            port: 48292,
            profileMode: 'appdata',
            openHost: '127.0.0.1',
          }),
        },
        { path: `${rootDir}/App/launcher.cs`, content: buildLauncherCs() },
        {
          path: `${rootDir}/App/build-exe.ps1`,
          content: buildExePs1('BunyawatLibrary', 'โปรแกรมห้องสมุดโรงเรียนบุญวาทย์'),
        },
        {
          path: `${rootDir}/App/create-shortcut.ps1`,
          content: buildCreateShortcutPs1(
            'โปรแกรมห้องสมุดโรงเรียนบุญวาทย์',
            '1-เปิดโปรแกรมห้องสมุด-Offline.bat',
          ),
        },
        { path: `${rootDir}/App/library.ico`, content: icoBytes },
        { path: `${rootDir}/LibraryData/backup-library.json`, content: backupJson },
        { path: `${rootDir}/วิธีใช้งาน-Offline-README.txt`, content: readmeTxt },
      ]);

      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `BunyawatLibrary-Offline-PC-${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      onNotify(
        'success',
        'ดาวน์โหลดชุดติดตั้ง Offline ลงเครื่อง (.zip) สำเร็จ',
        'แตกไฟล์แล้วกดสร้างไอคอนเข้าโปรแกรมบน Desktop หรือเปิด 0-เข้าโปรแกรมห้องสมุด.html ได้ทันที',
      );
    } catch (err) {
      onNotify(
        'error',
        'สร้างชุดติดตั้ง Offline ไม่สำเร็จ',
        err instanceof Error ? err.message : 'กรุณาลองใหม่อีกครั้ง',
      );
    } finally {
      setBuildingPackage(false);
    }
  };

  const handleDownloadPortableFolderZip = async () => {
    setBuildingPackage(true);
    try {
      const [standaloneHtml, icoBytes] = await Promise.all([
        fetchStandaloneHtmlWithLiveData(),
        generateLibraryIcoBytes(),
      ]);
      const backupJson = exportDatabaseJSON();
      const exportedAt = new Date().toLocaleString('th-TH');
      const rootDir = 'BunyawatLibrary-Portable';

      const readmeTxt = [
        `=== ${db.settings.libraryName} (${db.settings.schoolName}) ===`,
        'ชุดโปรแกรมสำเร็จรูปแบบพกพาใส่แฟลชไดรฟ์ (พร้อมไอคอนเข้าโปรแกรม + Offline 100%)',
        `สร้างชุดข้อมูลเมื่อ: ${exportedAt}`,
        '',
        'วิธีใช้งานง่ายที่สุด:',
        '  1. แตกไฟล์ ZIP นี้ลงในแฟลชไดรฟ์ (ต้องกด Extract All / แตกไฟล์ก่อนห้ามรันในซิปโดยตรง)',
        '  2. เข้าใช้งานได้ทันที (ไม่ต้อง Login Google):',
        '     - ดับเบิลคลิก 1-เปิดโปรแกรมห้องสมุด-Windows.bat (สร้างไฟล์ BunyawatLibrary.exe รูปหนังสือให้ทันทีพร้อมเก็บข้อมูลลงแฟลชไดรฟ์)',
        '     - ดับเบิลคลิก 2-สร้างไฟล์-EXE-และไอคอน.bat เพื่อสร้างไฟล์ BunyawatLibrary.exe และไอคอนบน Desktop',
        '     - หรือดับเบิลคลิก 0-เข้าโปรแกรมห้องสมุด.html เปิดผ่าน Chrome/Edge ได้ทันที',
        '',
        DEVELOPER_CREDIT.line1,
        DEVELOPER_CREDIT.line2,
      ].join('\r\n');

      const zipBlob = createZipBlob([
        {
          path: `${rootDir}/0-เข้าโปรแกรมห้องสมุด.html`,
          content: buildRootRedirectHtml(db.settings.libraryName),
        },
        {
          path: `${rootDir}/1-เปิดโปรแกรมห้องสมุด-Windows.bat`,
          content: buildPureAsciiBatWrapper('App\\BunyawatLibrary.html', 'BunyawatLibrary'),
        },
        {
          path: `${rootDir}/2-สร้างไฟล์-EXE-และไอคอน.bat`,
          content: buildShortcutCreatorBat(),
        },
        {
          path: `${rootDir}/3-เปิดโปรแกรมห้องสมุด-Mac.command`,
          content: buildMacLauncherCommand({
            port: 48291,
            useHomeProfile: false,
            openHost: '127.0.0.1',
          }),
        },
        { path: `${rootDir}/App/BunyawatLibrary.html`, content: standaloneHtml },
        { path: `${rootDir}/App/local-server.ps1`, content: buildLocalServerPs1() },
        {
          path: `${rootDir}/App/launch-windows.ps1`,
          content: buildLaunchWindowsPs1({
            port: 48291,
            profileMode: 'portable',
            openHost: '127.0.0.1',
          }),
        },
        { path: `${rootDir}/App/launcher.cs`, content: buildLauncherCs() },
        {
          path: `${rootDir}/App/build-exe.ps1`,
          content: buildExePs1('BunyawatLibrary', 'โปรแกรมห้องสมุดโรงเรียนบุญวาทย์'),
        },
        {
          path: `${rootDir}/App/create-shortcut.ps1`,
          content: buildCreateShortcutPs1(
            'โปรแกรมห้องสมุดโรงเรียนบุญวาทย์',
            '1-เปิดโปรแกรมห้องสมุด-Windows.bat',
          ),
        },
        { path: `${rootDir}/App/library.ico`, content: icoBytes },
        { path: `${rootDir}/LibraryData/backup-library.json`, content: backupJson },
        { path: `${rootDir}/วิธีใช้งานบนแฟลชไดรฟ์-README.txt`, content: readmeTxt },
      ]);

      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `BunyawatLibrary-Portable-${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      onNotify(
        'success',
        'สร้างโฟลเดอร์ใส่แฟลชไดรฟ์พร้อมไฟล์ .exe และไอคอนโปรแกรม (.zip) สำเร็จ',
        'แตกไฟล์แล้วเปิด 1-เปิดโปรแกรมห้องสมุด-Windows.bat หรือ 2-สร้างไฟล์-EXE-และไอคอน.bat เพื่อเข้าผ่าน BunyawatLibrary.exe ได้ทันที',
      );
    } catch (err) {
      onNotify(
        'error',
        'สร้างโฟลเดอร์โปรแกรมพกพาไม่สำเร็จ',
        err instanceof Error ? err.message : 'กรุณาลองใหม่อีกครั้ง',
      );
    } finally {
      setBuildingPackage(false);
    }
  };

  const handleDownloadLocalhostOnlineZip = async () => {
    setBuildingPackage(true);
    try {
      const [standaloneHtml, icoBytes] = await Promise.all([
        fetchStandaloneHtmlWithLiveData(),
        generateLibraryIcoBytes(),
      ]);
      const backupJson = exportDatabaseJSON();
      const rootDir = 'BunyawatLibrary-Localhost-Online';

      const readmeTxt = [
        `=== ${db.settings.libraryName} (${db.settings.schoolName}) ===`,
        'ชุดติดตั้งโหมด Online บน Localhost (http://localhost:8080)',
        '',
        'วิธีติดตั้งบน Localhost:',
        '  1. แตกไฟล์ ZIP นี้ลงในโฟลเดอร์บนเครื่องเซิร์ฟเวอร์หรือเครื่องห้องสมุด (เช่น C:\\BunyawatLibrary-Server)',
        '  2. ดับเบิลคลิก 1-เปิดเซิร์ฟเวอร์-Localhost.bat -> ระบบจะรันเว็บเซิร์ฟเวอร์ที่ http://localhost:8080 และสร้าง BunyawatLibrary-Localhost.exe ให้ทันที',
        '  3. ดับเบิลคลิก 2-สร้างไฟล์-EXE-และไอคอน.bat -> สร้างไฟล์ .exe และไอคอนเข้าโปรแกรมไว้บน Desktop ของเครื่อง',
        '  4. เมื่อเบราว์เซอร์เปิด http://localhost:8080 แล้ว สามารถกดปุ่ม "Install App" (ไอคอนติดตั้งมุมขวาบนช่อง URL) เพื่อติดตั้งเป็นแอป PWA บน Localhost ได้เลย',
        '  5. หากมี Node.js สามารถรันคำสั่ง "node App/server-nodejs.mjs" เพื่อให้เครื่องอื่นในวง LAN เปิดผ่าน IP เครื่องนี้พอร์ต 8080 ได้ด้วย',
        '',
        DEVELOPER_CREDIT.line1,
        DEVELOPER_CREDIT.line2,
      ].join('\r\n');

      const zipBlob = createZipBlob([
        {
          path: `${rootDir}/1-เปิดเซิร์ฟเวอร์-Localhost.bat`,
          content: buildPureAsciiBatWrapper('App\\BunyawatLibrary.html', 'BunyawatLibrary-Localhost'),
        },
        {
          path: `${rootDir}/2-สร้างไฟล์-EXE-และไอคอน.bat`,
          content: buildShortcutCreatorBat(),
        },
        {
          path: `${rootDir}/3-เปิดเซิร์ฟเวอร์-Localhost-Mac.command`,
          content: buildMacLauncherCommand({
            port: 8080,
            useHomeProfile: false,
            openHost: 'localhost',
          }),
        },
        { path: `${rootDir}/App/BunyawatLibrary.html`, content: standaloneHtml },
        { path: `${rootDir}/App/local-server.ps1`, content: buildLocalServerPs1() },
        {
          path: `${rootDir}/App/launch-windows.ps1`,
          content: buildLaunchWindowsPs1({
            port: 8080,
            profileMode: 'localhost',
            openHost: 'localhost',
          }),
        },
        { path: `${rootDir}/App/launcher.cs`, content: buildLauncherCs() },
        {
          path: `${rootDir}/App/build-exe.ps1`,
          content: buildExePs1('BunyawatLibrary-Localhost', 'โปรแกรมห้องสมุด-Localhost'),
        },
        {
          path: `${rootDir}/App/create-shortcut.ps1`,
          content: buildCreateShortcutPs1(
            'โปรแกรมห้องสมุด-Localhost',
            '1-เปิดเซิร์ฟเวอร์-Localhost.bat',
          ),
        },
        { path: `${rootDir}/App/server-nodejs.mjs`, content: buildNodeLocalhostServerMjs(8080) },
        { path: `${rootDir}/App/library.ico`, content: icoBytes },
        { path: `${rootDir}/LibraryData/backup-library.json`, content: backupJson },
        { path: `${rootDir}/วิธีติดตั้งบน-Localhost-README.txt`, content: readmeTxt },
      ]);

      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `BunyawatLibrary-Localhost-Online-${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      onNotify(
        'success',
        'ดาวน์โหลดชุดติดตั้ง Localhost Online (.zip) สำเร็จ',
        'แตกไฟล์แล้วเปิด 1-เปิดเซิร์ฟเวอร์-Localhost.bat เพื่อเข้าใช้งานที่ http://localhost:8080 ได้ทันที',
      );
    } catch (err) {
      onNotify(
        'error',
        'สร้างชุดติดตั้ง Localhost ไม่สำเร็จ',
        err instanceof Error ? err.message : 'กรุณาลองใหม่อีกครั้ง',
      );
    } finally {
      setBuildingPackage(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 no-print">
      <div className="bg-[var(--surface)] border border-[var(--border)] theme-card w-full max-w-3xl max-h-[92vh] flex flex-col text-[var(--ink)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <MonitorDown className="w-5 h-5 text-[var(--primary)]" />
            <div>
              <h2 className="text-base font-semibold">
                ดาวน์โหลดโปรแกรมสำเร็จรูป (แฟลชไดรฟ์ / Offline / ติดตั้งบน Localhost)
              </h2>
              <p className="text-[11px] text-[var(--ink-muted)]">
                มาพร้อมไอคอนเข้าโปรแกรมบนหน้าจอ Desktop, ไฟล์เปิดตรง (.html), และชุดติดตั้ง Localhost Server
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            aria-label="ปิด"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {isInstalled && (
            <div className="p-3.5 bg-[#10B981]/10 border border-[#10B981]/30 theme-control flex items-center gap-3 text-xs sm:text-sm text-[#10B981]">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>กำลังเปิดใช้งานในโหมดแอปพลิเคชันเดสก์ท็อป (Standalone PWA) อยู่แล้ว</span>
            </div>
          )}

          {/* Mode Selector Tabs: Portable Folder vs Offline vs Online/Localhost */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => setInstallMode('portable')}
              className={`p-3.5 border-2 theme-card text-left transition-colors cursor-pointer flex items-start gap-3 ${
                installMode === 'portable'
                  ? 'border-[#F59E0B] bg-[#F59E0B]/10'
                  : 'border-[var(--border)] bg-[var(--background)] hover:border-[#F59E0B]'
              }`}
            >
              <Usb className="w-5 h-5 text-[#F59E0B] shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-bold text-[var(--ink)]">โฟลเดอร์ใส่แฟลชไดรฟ์</div>
                <div className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                  มีไอคอนเข้าโปรแกรม + ไฟล์เปิดตรง ไม่ต้องต่อเน็ต ไม่ต้อง Login Google
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setInstallMode('offline')}
              className={`p-3.5 border-2 theme-card text-left transition-colors cursor-pointer flex items-start gap-3 ${
                installMode === 'offline'
                  ? 'border-[#10B981] bg-[#10B981]/10'
                  : 'border-[var(--border)] bg-[var(--background)] hover:border-[#10B981]'
              }`}
            >
              <WifiOff className="w-5 h-5 text-[#10B981] shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-bold text-[var(--ink)]">โหมด Offline (ลงเครื่อง)</div>
                <div className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                  โหลดไฟล์โปรแกรมเดี่ยว (.html) หรือชุดลงเครื่องพร้อมไอคอน Desktop
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setInstallMode('online')}
              className={`p-3.5 border-2 theme-card text-left transition-colors cursor-pointer flex items-start gap-3 ${
                installMode === 'online'
                  ? 'border-[var(--primary)] bg-[var(--primary)]/10'
                  : 'border-[var(--border)] bg-[var(--background)] hover:border-[var(--primary)]'
              }`}
            >
              <Server className="w-5 h-5 text-[var(--primary)] shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-bold text-[var(--ink)]">โหมด Online / Localhost</div>
                <div className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                  ติดตั้งบนเครื่อง Localhost (http://localhost:8080) หรือเปิดผ่านเว็บ
                </div>
              </div>
            </button>
          </div>

          {installMode === 'portable' && (
            <div className="space-y-4">
              <div className="bg-[var(--surface-elevated)] border border-[#F59E0B]/40 theme-card p-5 space-y-4">
                <div className="flex items-start gap-3">
                  <FolderArchive className="w-6 h-6 text-[#F59E0B] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h3 className="text-sm sm:text-base font-bold text-[var(--ink)]">
                      ชุดโปรแกรมพกพาใส่แฟลชไดรฟ์ (รองรับสร้างไฟล์ .exe พร้อมไอคอนรูปหนังสือ)
                    </h3>
                    <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
                      เมื่อแตกไฟล์ลงแฟลชไดรฟ์แล้ว สามารถกด{' '}
                      <strong className="text-[var(--ink)]">1-เปิดโปรแกรมห้องสมุด-Windows.bat</strong> (สร้างไฟล์{' '}
                      <span className="font-mono-tabular">BunyawatLibrary.exe</span> ให้อัตโนมัติและเปิดใช้งานทันที),{' '}
                      <strong className="text-[var(--ink)]">2-สร้างไฟล์-EXE-และไอคอน.bat</strong>{' '}
                      เพื่อสร้างไอคอนบนหน้าจอ Desktop หรือเปิด{' '}
                      <strong className="text-[var(--ink)]">0-เข้าโปรแกรมห้องสมุด.html</strong> ได้ทันที
                    </p>
                  </div>
                </div>

                <div className="p-3 bg-[#10B981]/10 border border-[#10B981]/30 theme-control flex items-center gap-2.5 text-xs text-[#10B981]">
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>
                    แก้ไขปัญหาจอดำ/ไม่ทำงานในไฟล์พกพาเรียบร้อยแล้ว พร้อมตัวสร้าง <span className="font-mono-tabular">BunyawatLibrary.exe</span> และไอคอนเข้าโปรแกรมบนหน้าจอ
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs bg-[var(--background)] border border-[var(--border)] theme-control p-3.5">
                  <div>
                    <div className="font-semibold text-[var(--ink)]">ไฟล์เข้าโปรแกรมในชุด ZIP:</div>
                    <ul className="mt-1.5 space-y-1 text-[var(--ink-muted)] list-disc list-inside">
                      <li>1-เปิดโปรแกรมห้องสมุด-Windows.bat (สร้าง &amp; เปิด .exe)</li>
                      <li>2-สร้างไฟล์-EXE-และไอคอน.bat (วาง .exe + ไอคอนหน้าจอ)</li>
                      <li>0-เข้าโปรแกรมห้องสมุด.html (คลิกเปิดตรงผ่านเบราว์เซอร์)</li>
                      <li>3-เปิดโปรแกรมห้องสมุด-Mac.command</li>
                      <li>App/BunyawatLibrary.html + App/library.ico</li>
                    </ul>
                  </div>
                  <div>
                    <div className="font-semibold text-[var(--ink)]">ข้อมูลปัจจุบันที่แพ็กลงแฟลชไดรฟ์:</div>
                    <div className="mt-1.5 space-y-1 text-[var(--ink-muted)] font-mono-tabular">
                      <div>หนังสือ: {db.books.length.toLocaleString('th-TH')} เรื่อง ({db.copies.length.toLocaleString('th-TH')} เล่ม)</div>
                      <div>สมาชิก: {db.members.length.toLocaleString('th-TH')} คน</div>
                      <div>ประวัติยืม-คืน: {db.loans.length.toLocaleString('th-TH')} รายการ</div>
                      <div>ข้อมูลจองห้องเรียน: {db.roomBookings.length.toLocaleString('th-TH')} รายการ</div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={buildingPackage}
                    onClick={handleDownloadPortableFolderZip}
                    className="py-3 px-4 text-sm font-bold bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D12] theme-control flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <FolderArchive className="w-4 h-4 shrink-0" />
                    <span>
                      {buildingPackage ? 'กำลังสร้างชุดพกพา...' : 'โหลดโฟลเดอร์ใส่แฟลชไดรฟ์ (.zip)'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={buildingPackage}
                    onClick={handleDownloadSingleOfflineHtml}
                    className="py-3 px-4 text-xs sm:text-sm font-semibold bg-[var(--background)] border border-[var(--border)] hover:border-[#F59E0B] text-[var(--ink)] theme-control flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <FileCode2 className="w-4 h-4 text-[#F59E0B] shrink-0" />
                    <span>โหลดไฟล์เดียวเปิดตรง (.html)</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {installMode === 'offline' && (
            <div className="space-y-4">
              <div className="bg-[var(--surface-elevated)] border border-[#10B981]/40 theme-card p-5 space-y-3.5">
                <div className="flex items-start gap-3">
                  <WifiOff className="w-5 h-5 text-[#10B981] shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-[var(--ink)]">
                      ดาวน์โหลดโปรแกรม Offline (มีไอคอน Desktop และไฟล์เปิดตรง)
                    </h3>
                    <p className="text-xs text-[var(--ink-muted)] mt-1 leading-relaxed">
                      เลือก <strong className="text-[var(--ink)]">ไฟล์โปรแกรมเดี่ยว (.html)</strong> เพื่อดับเบิลคลิกเปิดจากหน้า Desktop ได้ทันที หรือ{' '}
                      <strong className="text-[var(--ink)]">ชุดติดตั้งลงเครื่อง (.zip)</strong> ที่มีไฟล์สร้างไอคอน Desktop และตัวเปิดแอปเต็มจอ
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={buildingPackage}
                    onClick={handleDownloadSingleOfflineHtml}
                    className="py-3 px-4 text-xs sm:text-sm font-bold bg-[#10B981] hover:bg-[#059669] text-white theme-control flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <FileCode2 className="w-4 h-4 shrink-0" />
                    <span>{buildingPackage ? 'กำลังสร้างไฟล์...' : 'ดาวน์โหลดไฟล์โปรแกรมเดี่ยว (.html)'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={buildingPackage}
                    onClick={handleDownloadOfflineWorkstationZip}
                    className="py-3 px-4 text-xs sm:text-sm font-semibold bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white theme-control flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <FolderArchive className="w-4 h-4 shrink-0" />
                    <span>{buildingPackage ? 'กำลังสร้างชุดติดตั้ง...' : 'ชุดลงเครื่อง + ไอคอน Desktop (.zip)'}</span>
                  </button>
                </div>
              </div>

              <div className="bg-[var(--surface-elevated)] border border-[var(--border)] theme-card p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[var(--ink)] flex items-center gap-2">
                    <HardDriveDownload className="w-4 h-4 text-[#10B981]" />
                    <span>เสริม: บันทึกแคชเว็บ &amp; สำรองข้อมูล JSON</span>
                  </h3>
                  {offlineCacheCount !== null && (
                    <span className="text-xs font-mono-tabular text-[#10B981] font-semibold">
                      แคชแล้ว {offlineCacheCount} ไฟล์
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={warmingCache}
                    onClick={handleWarmOfflineCache}
                    className="py-2.5 px-4 text-xs font-medium bg-[var(--background)] border border-[var(--border)] hover:border-[#10B981] text-[var(--ink)] theme-control flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <HardDriveDownload className="w-3.5 h-3.5 text-[#10B981]" />
                    <span>{warmingCache ? 'กำลังเตรียมแคช...' : 'บันทึกไฟล์ลงแคชเบราว์เซอร์นี้'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadOfflineBackup}
                    className="py-2.5 px-4 text-xs font-medium bg-[var(--background)] border border-[#10B981]/50 hover:border-[#10B981] text-[#10B981] theme-control flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Database className="w-3.5 h-3.5" />
                    <span>ส่งออกเฉพาะไฟล์ฐานข้อมูล (.json)</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {installMode === 'online' && (
            <div className="space-y-4">
              <div className="bg-[var(--surface-elevated)] border border-[var(--primary)]/50 theme-card p-5 space-y-3.5">
                <div className="flex items-start gap-3">
                  <Server className="w-6 h-6 text-[var(--primary)] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h3 className="text-sm sm:text-base font-bold text-[var(--ink)]">
                      ติดตั้งโหมด Online บน Localhost (http://localhost:8080)
                    </h3>
                    <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
                      ดาวน์โหลดชุดเซิร์ฟเวอร์สำเร็จรูปไปติดตั้งบนเครื่องห้องสมุด (ไม่ต้องลงโปรแกรมเสริม)
                      กดรัน <strong className="text-[var(--ink)]">1-เปิดเซิร์ฟเวอร์-Localhost.bat</strong>{' '}
                      เพื่อเปิดใช้งานผ่าน <span className="font-mono-tabular">http://localhost:8080</span> และกดติดตั้ง PWA หรือสร้างไอคอนหน้าจอได้ทันที
                    </p>
                  </div>
                </div>

                <div className="p-3 bg-[var(--primary)]/10 border border-[var(--primary)]/30 theme-control flex items-center gap-2.5 text-xs text-[var(--ink)]">
                  <ShieldCheck className="w-4 h-4 text-[var(--primary)] shrink-0" />
                  <span>
                    รองรับทั้ง PowerShell บน Windows ในตัว (พอร์ต 8080), Node.js (<span className="font-mono-tabular">server-nodejs.mjs</span>) สำหรับแชร์ในวง LAN, และ macOS
                  </span>
                </div>

                <button
                  type="button"
                  disabled={buildingPackage}
                  onClick={handleDownloadLocalhostOnlineZip}
                  className="w-full py-3 px-4 text-sm font-bold bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white theme-control flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Server className="w-4 h-4" />
                  <span>
                    {buildingPackage
                      ? 'กำลังสร้างชุดติดตั้ง Localhost...'
                      : 'ดาวน์โหลดชุดติดตั้งบน Localhost (http://localhost:8080) (.zip)'}
                  </span>
                </button>
              </div>

              <div className="bg-[var(--background)] border border-[var(--border)] theme-control p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-medium text-[var(--ink-secondary)]">
                    ทางลัดเปิด URL (Localhost / เว็บออนไลน์):
                  </label>
                  <div className="flex flex-wrap items-center gap-2.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setCustomUrl('http://localhost:8080')}
                      className="text-[var(--primary)] hover:underline cursor-pointer"
                    >
                      localhost:8080
                    </button>
                    <button
                      type="button"
                      onClick={() => setCustomUrl('http://localhost:3000')}
                      className="text-[var(--primary)] hover:underline cursor-pointer"
                    >
                      localhost:3000
                    </button>
                    <button
                      type="button"
                      onClick={() => setCustomUrl(SHARED_APP_URL)}
                      className="text-[var(--ink-muted)] hover:text-[var(--ink)] hover:underline cursor-pointer"
                    >
                      ลิงก์คลาวด์
                    </button>
                  </div>
                </div>
                <input
                  type="url"
                  value={customUrl}
                  onChange={(e) => setCustomUrl(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control focus:outline-none focus:border-[var(--primary)]"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <button
                    onClick={downloadWindowsOnlineLauncher}
                    className="py-2 px-3 text-xs font-semibold bg-[var(--surface-elevated)] border border-[var(--border)] hover:border-[var(--primary)] text-[var(--ink)] theme-control flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[var(--primary)]" />
                    <span>สร้างตัวเปิด Windows (.bat)</span>
                  </button>
                  <button
                    onClick={downloadMacOnlineLauncher}
                    className="py-2 px-3 text-xs font-medium bg-[var(--surface-elevated)] border border-[var(--border)] hover:border-[var(--primary)] text-[var(--ink)] theme-control flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>สร้างตัวเปิด macOS (.command)</span>
                  </button>
                </div>
              </div>

              <div className="bg-[var(--surface-elevated)] border border-[var(--border)] theme-card p-4 space-y-2.5">
                <h3 className="text-sm font-semibold text-[var(--ink)] flex items-center gap-2">
                  <Laptop className="w-4 h-4 text-[var(--primary)]" />
                  <span>ติดตั้งเป็นแอปเดสก์ท็อป PWA จากเบราว์เซอร์นี้</span>
                </h3>
                {isInstallable ? (
                  <button
                    onClick={handleNativeInstall}
                    className="w-full py-2.5 px-4 text-sm font-semibold bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white theme-control flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Globe className="w-4 h-4" />
                    <span>ติดตั้งเป็นแอปลงเครื่องนี้ทันที</span>
                  </button>
                ) : isIOS ? (
                  <div className="p-3 bg-[var(--background)] border border-[var(--border)] theme-control text-xs text-[var(--ink-muted)] flex items-start gap-2">
                    <Smartphone className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
                    <span>
                      สำหรับ iPad / iPhone: แตะ <strong className="text-[var(--ink)]">Share</strong> แล้วเลือก{' '}
                      <strong className="text-[var(--ink)]">Add to Home Screen</strong>
                    </span>
                  </div>
                ) : (
                  <div className="p-3 bg-[var(--background)] border border-[var(--border)] theme-control text-xs text-[var(--ink-muted)]">
                    เมื่อเปิดเซิร์ฟเวอร์ผ่าน <span className="font-mono-tabular text-[var(--ink)]">http://localhost:8080</span> สามารถคลิกไอคอน{' '}
                    <strong className="text-[var(--ink)]">Install App</strong> ที่แถบ URL ของ Chrome/Edge เพื่อสร้างไอคอนแอปบนหน้าจอได้เลย
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="px-6 py-3 border-t border-[var(--border)] bg-[var(--background)] text-[11px] text-[var(--ink-muted)] text-center shrink-0 space-y-0.5">
          <div>{DEVELOPER_CREDIT.line1}</div>
          <div>{DEVELOPER_CREDIT.line2}</div>
        </div>
      </div>
    </div>
  );
};
