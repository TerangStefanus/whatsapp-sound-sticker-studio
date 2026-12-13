param(
    [ValidateSet('arm64-v8a','x86_64')][string]$Abi = 'arm64-v8a',
    [string]$Toolchain = "$env:LOCALAPPDATA/Android/StudioToolchain",
    [string]$MediaWasm = '.runtime/rust-media/wasm32-unknown-unknown/release/studio_media.wasm'
)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot)
$wasm = (Resolve-Path -LiteralPath $MediaWasm).Path
$sdk = Join-Path $Toolchain 'sdk'
$java = (Get-ChildItem -Directory -LiteralPath (Join-Path $Toolchain 'java') | Select-Object -First 1).FullName
$env:JAVA_HOME = $java
$tools = Join-Path $sdk 'build-tools/36.0.0'
$platform = Join-Path $sdk 'platforms/android-36/android.jar'
$runtime = Join-Path (Get-Location) '.runtime/apk'
$native = Join-Path $runtime "$Abi/lib"
$links = Join-Path $runtime "$Abi/runtime-links.txt"
$runtimeFiles = Join-Path $runtime "$Abi/runtime-files.txt"
foreach ($path in @($links, $runtimeFiles, (Join-Path $native 'libstudio_node.so'), (Join-Path $native 'libstudio_ffmpeg.so'), (Join-Path $native 'libstudio_ffprobe.so'))) {
    if (-not (Test-Path -LiteralPath $path)) { throw "Runtime missing: $path. Run android/runtime.mjs first." }
}
function Invoke-Tool($Program, $Arguments) {
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Program exited with code $LASTEXITCODE." }
}
$build = Join-Path $runtime ('build-' + $Abi + '-' + [guid]::NewGuid().ToString('n').Substring(0,8))
$classes = Join-Path $build 'classes'
$dex = Join-Path $build 'dex'
$assets = Join-Path $build 'assets'
$content = Join-Path $build 'content'
$res = Join-Path $build 'res'
$nativeTarget = Join-Path $build "lib/$Abi"
New-Item -ItemType Directory -Path $classes,$dex,$assets,$content,(Join-Path $res 'drawable'),$nativeTarget -Force | Out-Null
Copy-Item -LiteralPath 'android/res/xml' -Destination $res -Recurse
Copy-Item -LiteralPath 'public/studio-icon-192.png' -Destination (Join-Path $res 'drawable/studio_icon.png')
foreach ($file in Get-Content -LiteralPath $runtimeFiles) {
    if ($file -notmatch '^libstudio_[a-z0-9]+\.so$') { throw "Invalid runtime filename: $file" }
    Copy-Item -LiteralPath (Join-Path $native $file) -Destination $nativeTarget
}
Copy-Item -LiteralPath $links -Destination (Join-Path $assets 'runtime-links.txt')
Copy-Item -LiteralPath (Join-Path $runtime "$Abi/packages.json") -Destination (Join-Path $assets 'runtime-packages.json')
Copy-Item -LiteralPath (Join-Path $runtime "$Abi/notices.txt") -Destination (Join-Path $assets 'runtime-notices.txt')
Invoke-Tool 'node' @('android/assets.mjs',$content,$wasm)
Copy-Item -LiteralPath (Join-Path $runtime 'ca-bundle.crt') -Destination $content
Push-Location $content
try { Invoke-Tool (Join-Path $java 'bin/jar.exe') @('--create','--file',(Join-Path $assets 'studio.zip'),'.') } finally { Pop-Location }
$compiledRes = Join-Path $build 'resources.zip'
$raw = Join-Path $build 'unaligned.apk'
$aligned = Join-Path $build 'aligned.apk'
$apk = Join-Path (Get-Location) "dist/Sound-Sticker-Studio-Android-$Abi.apk"
Invoke-Tool (Join-Path $tools 'aapt2.exe') @('compile','--dir',$res,'-o',$compiledRes)
Invoke-Tool (Join-Path $tools 'aapt2.exe') @('link','-I',$platform,'-A',$assets,'--manifest','android/AndroidManifest.xml','-o',$raw,$compiledRes)
Invoke-Tool (Join-Path $java 'bin/javac.exe') @('--release','8','-classpath',$platform,'-d',$classes,'android/StudioActivity.java','android/SharedMedia.java')
$bytecode = @(Get-ChildItem -Recurse -File -LiteralPath $classes -Filter '*.class' | ForEach-Object FullName)
Invoke-Tool (Join-Path $tools 'd8.bat') (@('--min-api','29','--lib',$platform,'--output',$dex) + $bytecode)
Invoke-Tool (Join-Path $java 'bin/jar.exe') @('--update','--file',$raw,'-C',$dex,'classes.dex','-C',$build,'lib')
Invoke-Tool (Join-Path $tools 'zipalign.exe') @('-f','4',$raw,$aligned)
$key = Join-Path $runtime 'studio-preview.p12'
if (-not (Test-Path -LiteralPath $key)) {
    Invoke-Tool (Join-Path $java 'bin/keytool.exe') @('-genkeypair','-keystore',$key,'-storepass','android','-alias','preview','-dname','CN=Sound Sticker Studio Local Preview','-keyalg','RSA','-keysize','2048','-validity','365')
}
New-Item -ItemType Directory -Path (Split-Path $apk) -Force | Out-Null
Invoke-Tool (Join-Path $tools 'apksigner.bat') @('sign','--ks',$key,'--ks-pass','pass:android','--out',$apk,$aligned)
Invoke-Tool (Join-Path $tools 'apksigner.bat') @('verify','--verbose',$apk)
Get-Item -LiteralPath $apk | Select-Object FullName,Length
