# Maintainers only. Input must be the verified, freshly built, unsigned ZIP.
# Use the certificate store, never a PFX, password or key on the command line.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Archive,
    [Parameter(Mandatory)][ValidatePattern('^[0-9A-Fa-f]{64}$')][string]$Sha256,
    [Parameter(Mandatory)][ValidatePattern('^[0-9A-Fa-f]{40}$')][string]$Thumbprint,
    [Parameter(Mandatory)][uri]$Timestamp,
    [Parameter(Mandatory)][string]$Destination
)
$ErrorActionPreference = 'Stop'
if ($env:OS -ne 'Windows_NT' -or -not $Timestamp.IsAbsoluteUri -or $Timestamp.Scheme -ne 'https' -or $Timestamp.UserInfo) {
    throw 'Windows and an HTTPS RFC 3161 server are required.'
}
$inputZip = Get-Item -LiteralPath $Archive
if ($inputZip.Name -notmatch '^Craft-Flow-\d+\.\d+\.\d+-Windows-x64-preview\.zip$' -or
    (Get-FileHash -LiteralPath $inputZip.FullName -Algorithm SHA256).Hash -ne $Sha256) { throw 'Unexpected input package.' }
$dest = [IO.Path]::GetFullPath($Destination)
if (Test-Path -LiteralPath $dest) { throw 'Use a new output directory.' }
$cert = Get-ChildItem Cert:\CurrentUser\My -CodeSigningCert | Where-Object Thumbprint -eq $Thumbprint
if (-not $cert -or -not $cert.HasPrivateKey -or $cert.NotBefore -gt (Get-Date) -or $cert.NotAfter -le (Get-Date)) {
    throw 'No matching current code signing identity in CurrentUser.'
}
$tool = (Get-Command signtool.exe -CommandType Application -ErrorAction Stop).Source
Add-Type -AssemblyName System.IO.Compression.FileSystem
$stage = Join-Path (Split-Path -Parent $dest) ('cf-sign-' + [guid]::NewGuid())
$names = @('flow-ui.exe','flow-media.exe')
function Test-CraftFlowSignature([string]$File) {
    & $tool verify /pa /all /v $File
    if ($LASTEXITCODE -ne 0) { throw 'SignTool verification failed.' }
    $signature = Get-AuthenticodeSignature -LiteralPath $File
    if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Thumbprint -ne $Thumbprint -or
        -not $signature.TimeStamperCertificate) { throw 'Signer or timestamp check failed.' }
}
$null = New-Item -ItemType Directory -Path $stage
try {
    $out = Join-Path $stage $inputZip.Name
    Copy-Item -LiteralPath $inputZip.FullName -Destination $out
    if ((Get-FileHash -LiteralPath $out -Algorithm SHA256).Hash -ne $Sha256) { throw 'Package changed.' }
    $zip = [IO.Compression.ZipFile]::Open($out, 'Update')
    try {
        $count = $zip.Entries.Count
        foreach ($name in $names) {
            $key = "craft-flow/dist/windows/$name"
            $entry = $zip.GetEntry($key)
            if (-not $entry -or $entry.Length -gt 16MB -or @($zip.Entries | Where-Object FullName -eq $key).Count -ne 1) {
                throw 'Expected a single Windows helper.'
            }
            $exe = Join-Path $stage $name
            [IO.Compression.ZipFileExtensions]::ExtractToFile($entry,$exe)
            if ((Get-AuthenticodeSignature -LiteralPath $exe).Status -ne 'NotSigned') { throw 'Expected an unsigned helper.' }
            & $tool sign /s My /sha1 $Thumbprint /fd SHA256 /tr $Timestamp.AbsoluteUri /td SHA256 $exe
            if ($LASTEXITCODE -ne 0) { throw 'Signing failed.' }
            Test-CraftFlowSignature $exe
            $entry.Delete()
            $null = [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,$exe,$key)
            Remove-Item -LiteralPath $exe
        }
    } finally { $zip.Dispose() }
    $zip = [IO.Compression.ZipFile]::OpenRead($out)
    try {
        if ($zip.Entries.Count -ne $count) { throw 'Package inventory changed.' }
        foreach ($name in $names) {
            $exe = Join-Path $stage $name
            [IO.Compression.ZipFileExtensions]::ExtractToFile($zip.GetEntry("craft-flow/dist/windows/$name"),$exe)
            Test-CraftFlowSignature $exe
            Remove-Item -LiteralPath $exe
        }
    } finally { $zip.Dispose() }
    $digest = (Get-FileHash -LiteralPath $out -Algorithm SHA256).Hash.ToLowerInvariant()
    [IO.File]::WriteAllText((Join-Path $stage 'SHA256.txt'), "$digest  $($inputZip.Name)`n", [Text.Encoding]::ASCII)
    [IO.Directory]::Move($stage,$dest)
} finally {
    if (Test-Path -LiteralPath $stage) { Remove-Item -LiteralPath $stage -Recurse -Force }
}
