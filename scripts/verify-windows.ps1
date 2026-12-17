# Optional local diagnostics, standard user. Never requests a login, opens
# a page, presses a control, or prints UI text, identifiers, file paths or URLs.
[CmdletBinding()]
param([switch]$Flow, [switch]$Music, [switch]$RequireSigned,
    [ValidatePattern('^[A-Fa-f0-9]{40}$')][string]$SignerThumbprint)
$ErrorActionPreference = 'Stop'
if ($env:OS -ne 'Windows_NT' -or -not [Environment]::Is64BitOperatingSystem) {
    throw 'The Windows x64 preview needs a 64-bit Windows system.'
}
$dir = Join-Path $PSScriptRoot 'dist'
$win = Join-Path $dir 'windows'
$ui = Join-Path $win 'flow-ui.exe'
$media = Join-Path $win 'flow-media.exe'
foreach ($file in @($ui, $media, (Join-Path $dir 'server.cjs'), (Join-Path $dir 'app.html'))) {
    if (-not (Test-Path -LiteralPath $file -PathType Leaf)) { throw 'Incomplete package. Extract the entire ZIP.' }
}
function Test-CraftFlowComponent([string]$File, [string]$Label) {
    $output = & $File '--self-test'
    if ($LASTEXITCODE -ne 0 -or ($output | ConvertFrom-Json).ok -ne $true) {
        throw "$Label check failed. Check system components and app permissions."
    }
    Write-Output "$Label OK"
}
function Test-CraftFlowProjectControls([object[]]$Controls, [string]$DocumentTitle) {
    # Date groups add H2s. Match the driver's unique project H1 or a
    # single heading from an older provider with no heading levels.
    $headings = @($controls | Where-Object { $_.heading -or $_.aria -eq 'heading' })
    $titles = @($headings | Where-Object { $_.headingLevel -eq 1 })
    if ($titles.Count -eq 0 -and $headings.Count -eq 1 -and $null -eq $headings[0].headingLevel) {
        $titles = $headings
    }
    $edits = @($Controls | Where-Object { $_.role -eq 'Edit' -or $_.aria -eq 'textbox' })
    $chat = @($edits | Where-Object { $_.name -cmatch '^(?:Describe your goal, @ to add media, / for direct prompting|\u8acb\u8aaa\u660e\u76ee\u6a19[\uff0c,]\s*\u8f38\u5165\s*@\s*\u53ef\u65b0\u589e\u5a92\u9ad4[\uff0c,]\s*\u8f38\u5165\s*/\s*\u53ef\u76f4\u63a5\u8f38\u5165\u63d0\u793a\u8a5e|\u63cf\u8ff0(?:\u4f60|\u60a8)?\u7684?\u76ee\u6807[\uff0c,]\s*(?:\u8f93\u5165|\u4f7f\u7528)?\s*@\s*\u6dfb\u52a0(?:\u5a92\u4f53|\u7d20\u6750)[\uff0c,]\s*(?:\u8f93\u5165|\u4f7f\u7528)?\s*/\s*(?:\u4ee5)?\u76f4\u63a5(?:\u8f93\u5165\u63d0\u793a\u8bcd|\u63d0\u793a|\u751f\u6210|\u8f93\u5165\u63d0\u793a))$' })
    $direct = @($edits | Where-Object { $_.name -cmatch '^(?:Describe the (image|video)|(?:\u63cf\u8ff0|\u8acb\u8aaa\u660e)(?:\u4f60|\u60a8)?(?:\u60f3\u8981\u751f\u6210\u7684|\u60f3\u751f\u6210\u7684|\u8981\u751f\u6210\u7684)?(\u56fe\u7247|\u56fe\u50cf|\u89c6\u9891|\u5716\u7247|\u5716\u50cf|\u5f71\u7247))$' })
    $links = @($Controls | Where-Object { $_.role -eq 'Hyperlink' -or $_.aria -eq 'link' })
    $chats = @($links | Where-Object { $_.name -cmatch '^(?:Chats|\u804a\u5929|\u5bf9\u8bdd|\u5c0d\u8a71)$' })
    $modern = $chats.Count + $chat.Count + $direct.Count -gt 0
    $buttons = @($Controls | Where-Object { $_.role -in 'Button','ComboBox' -or $_.aria -in 'button','combobox' })
    $toggles = @($Controls | Where-Object {
        ($_.role -in 'CheckBox','Button' -or $_.aria -in 'checkbox','button') -and $_.name -match '^Flow (?:Agent|\u667a\u80fd\u4f53|\u667a\u6167\u4ee3\u7406|\u667a\u80fd\u9ad4)$'
    })
    $agentSettings = @($buttons | Where-Object {
        $_.name -match '^(?:Agent settings|(?:\u667a\u80fd\u4f53|Agent|\u4ee3\u7406)\u8bbe\u7f6e|\u667a\u6167\u4ee3\u7406\u8a2d\u5b9a|\u667a\u80fd\u9ad4\u8a2d\u5b9a)(?:[\uff0c,\uff1a:]\s*(?:Standard|Deep thinking|\u6807\u51c6|\u6a19\u6e96|\u6df1\u5165\u601d\u8003|\u6df1\u5ea6\u601d\u8003|\u6df1\u5ea6\u601d\u7ef4|\u6df1\u5ea6\u601d\u7dad))?$'
    })
    $checks = [ordered]@{
        Heading = $titles.Count
        DateOrOtherHeadings = $headings.Count - $titles.Count
        Prompt = @($edits | Where-Object { $null -ne $_.value }).Count
        Buttons = @($controls | Where-Object { $_.role -eq 'Button' }).Count
        AgentSettings = $agentSettings.Count
        DirectSettings = @($buttons | Where-Object { $_.name -match '^(Settings trigger|\u751f\u6210\u8bbe\u7f6e|\u751f\u6210\u8a2d\u5b9a|\u8bbe\u7f6e\u89e6\u53d1\u5668|\u8a2d\u5b9a\u89f8\u767c\u5668|\u8a2d\u5b9a\u89f8\u767c\u689d\u4ef6)$' }).Count
        Start = @($buttons | Where-Object { ($_.role -eq 'Button' -or $_.aria -eq 'button') -and $_.name -match '^(Start generation|\u5f00\u59cb\u751f\u6210|\u958b\u59cb\u751f\u6210)$' }).Count
    }
    if ($modern) {
        $checks.DocumentTitle = [int]($DocumentTitle -cmatch '^Google Flow(?: - |\uff1a *)(?=.{1,160}$).*\S.*$')
        $checks.MediaHeading = @($headings | Where-Object { $_.headingLevel -eq 2 -and $_.name -cmatch '^(?:All media|\u6240\u6709\u5a92\u4f53|\u5168\u90e8\u5a92\u4f53|\u6240\u6709\u5a92\u9ad4|\u5168\u90e8\u5a92\u9ad4|\u6240\u6709\u7d20\u6750|\u5168\u90e8\u7d20\u6750)$' }).Count
        $checks.MediaLink = @($links | Where-Object { $_.name -cmatch '^(?:All media|\u6240\u6709\u5a92\u4f53|\u5168\u90e8\u5a92\u4f53|\u6240\u6709\u5a92\u9ad4|\u5168\u90e8\u5a92\u9ad4|\u6240\u6709\u7d20\u6750|\u5168\u90e8\u7d20\u6750)$' }).Count
        $checks.ChatsLink = $chats.Count
        $checks.ChatBox = $chat.Count
        $checks.DirectBox = $direct.Count
        $chatSettings = @($agentSettings | Where-Object { $_.name -cmatch '^(?:Agent settings, (?:Standard|Deep thinking)|(?:\u667a\u6167\u4ee3\u7406\u8a2d\u5b9a|\u667a\u80fd\u9ad4\u8a2d\u5b9a)(?:[\uff0c,\uff1a:]\s*(?:\u6a19\u6e96|\u6df1\u5165\u601d\u8003|\u6df1\u5ea6\u601d\u8003|\u6df1\u5ea6\u601d\u7dad))?|(?:\u667a\u80fd\u4f53|Agent|\u4ee3\u7406)\u8bbe\u7f6e[\uff0c,\uff1a:]\s*(?:\u6807\u51c6|\u6a19\u6e96|\u6df1\u5165\u601d\u8003|\u6df1\u5ea6\u601d\u8003|\u6df1\u5ea6\u601d\u7ef4|\u6df1\u5ea6\u601d\u7dad))$' })
        $checks.RemoveCommand = @($buttons | Where-Object { $_.name -cmatch '^(?:Remove command|\u79fb\u9664\u547d\u4ee4|\u79fb\u9664\u6307\u4ee4|\u5220\u9664\u547d\u4ee4|\u5220\u9664\u6307\u4ee4|\u522a\u9664\u547d\u4ee4|\u522a\u9664\u6307\u4ee4)$' }).Count
    }
    foreach ($item in $checks.GetEnumerator()) { Write-Output ("{0} {1}" -f $item.Key,$item.Value) }
    if ($modern) {
        if ($checks.Heading -eq 0 -and $checks.DocumentTitle -eq 1 -and $checks.MediaHeading -eq 1 -and
            $checks.MediaLink -eq 1 -and $checks.ChatsLink -eq 1 -and $checks.Start -eq 1 -and
            $edits.Count -eq 1 -and $chat.Count + $direct.Count -eq 1 -and $checks.AgentSettings -eq $chat.Count -and
            $checks.RemoveCommand -eq $direct.Count -and $checks.DirectSettings -eq $direct.Count -and
            $toggles.Count -eq 0 -and $chatSettings.Count -eq $chat.Count -and $checks.Prompt -eq $direct.Count) {
            Write-Output 'Chats layout detected. Project visibility does not confirm a direct generation mode or price.'
            return
        }
        throw 'Project controls incomplete. No action was taken.'
    }
    if ($checks.Heading -ne 1 -or ([string]$titles[0].name).Trim() -notmatch '^.{1,160}$' -or $checks.Start -ne 1) {
        throw 'Project controls incomplete. No action was taken.'
    }
    $prompts = @($edits | Where-Object { $_.name -match '^(What do you want to create\?|[\u4f60\u60a8](?:\u60f3|\u5e0c\u671b)(?:\u521b\u4f5c\u4ec0\u4e48|\u5275\u4f5c\u4ec0\u9ebc)[\uff1f?])$' })
    if ($checks.AgentSettings -gt 0) {
        # The bottom Agent toggle can replace the prompt entirely. Never infer
        # Agent mode from a missing input or a missing toggle state alone.
        $active = $toggles.Count -eq 1 -and $toggles[0].selected -is [bool] -and $toggles[0].selected
        if ($checks.AgentSettings -ne 1 -or $checks.DirectSettings -ne 0 -or $toggles.Count -gt 1 -or
            $prompts.Count -gt 1 -or ($prompts.Count -eq 0 -and -not $active)) {
            throw 'Project controls incomplete. No action was taken.'
        }
        Write-Output 'Project visible. Turn off Flow Agent before checking prices or generating.'
        return
    }
    if ($checks.DirectSettings -ne 1 -or $prompts.Count -ne 1 -or $checks.Prompt -ne 1 -or $null -eq $prompts[0].value) {
        throw 'Project controls incomplete. No action was taken.'
    }
    Write-Output 'Selected project controls visible. Check account and cost separately inside Craft Flow.'
}
# Reject mixed or damaged helper signatures before starting either process.
$signers = foreach ($helper in @($ui,$media)) {
    $sig = Get-AuthenticodeSignature -LiteralPath $helper
    if ($sig.Status -eq 'NotSigned' -and -not $RequireSigned -and -not $SignerThumbprint) {
        'unsigned'
    } elseif ($sig.Status -eq 'Valid' -and $sig.TimeStamperCertificate -and
              (-not $SignerThumbprint -or $sig.SignerCertificate.Thumbprint -eq $SignerThumbprint)) {
        $sig.SignerCertificate.Thumbprint
    } else { throw 'Invalid or missing helper signature, expected signer or timestamp. Do not run this copy.' }
}
if ($signers[0] -ne $signers[1]) { throw 'Inconsistent Windows helper signatures.' }
if ($signers[0] -eq 'unsigned') { Write-Warning 'Unsigned preview. Verify the official ZIP hash before use.' }
else { Write-Output 'Both helpers have valid, matching timestamped signatures.' }
Test-CraftFlowComponent $ui 'UI Automation'
Test-CraftFlowComponent $media 'Media Foundation'
if (-not $Flow -and -not $Music) { return }
if ($Flow -and $Music) { throw 'Select either -Flow or -Music for the front Chrome tab.' }

$process = New-Object System.Diagnostics.Process
$process.StartInfo.FileName = $ui
$process.StartInfo.Arguments = '--stdio'
$process.StartInfo.UseShellExecute = $false
$process.StartInfo.RedirectStandardInput = $true
$process.StartInfo.RedirectStandardOutput = $true
$process.StartInfo.StandardOutputEncoding = [Text.Encoding]::UTF8
$process.StartInfo.CreateNoWindow = $true
function Read-CraftFlowControls([string]$Command, [string[]]$Fields) {
    $line = $Command
    foreach ($value in $Fields) {
        $line += "`t" + [BitConverter]::ToString([Text.Encoding]::UTF8.GetBytes($value)).Replace('-','')
    }
    $process.StandardInput.WriteLine($line)
    $process.StandardInput.Flush()
    $task = $process.StandardOutput.ReadLineAsync()
    if (-not $task.Wait(15000)) { throw 'UI Automation read timed out.' }
    try { $reply = $task.Result | ConvertFrom-Json } catch { throw 'Invalid component reply.' }
    if (-not $reply -or $reply.error) {
        if ($Music) {
            if ($Command -eq 'musicFront') {
                throw 'No Flow Music conversation detected. Open https://www.flowmusic.app/session in regular Chrome. Sign in if prompted, then keep the chat selected in the front unminimized window.'
            }
            throw 'Could not read the selected Flow Music chat. Keep that tab selected, wait for it to load, then run the check again.'
        }
        throw 'Could not read the selected project. Check Chrome and retry.'
    }
    return $reply
}
if (-not $process.Start()) { throw 'Cannot start UI Automation.' }
try {
    if ($Music) {
        $w = Read-CraftFlowControls 'musicFront' @()
        $page = Read-CraftFlowControls 'snapshot' @($w.pid, $w.window, $w.doc, $w.url)
        $checks = [ordered]@{
            Profile = @($page.nodes | Where-Object { $_.name -match '^(Profile|\u4e2a\u4eba\u8d44\u6599|\u500b\u4eba\u8cc7\u6599)$' -and $_.url }).Count
            Composer = @($page.nodes | Where-Object { $_.name -match '^(Chat message|\u804a\u5929\u6d88\u606f|\u804a\u5929\u8a0a\u606f)$' -and $null -ne $_.value }).Count
            Producer = @($page.nodes | Where-Object { $_.name -match '^(Producer settings|\u5236\u4f5c\u4eba\u8bbe\u7f6e|\u88fd\u4f5c\u4eba\u8a2d\u5b9a)$' }).Count
            Settings = @($page.nodes | Where-Object { $_.name -match '^(Settings menu|\u8bbe\u7f6e\u83dc\u5355|\u8a2d\u5b9a\u9078\u55ae)$' }).Count
        }
        foreach ($item in $checks.GetEnumerator()) { Write-Output ("{0} {1}" -f $item.Key,$item.Value) }
        if (@($checks.Values | Where-Object { $_ -ne 1 }).Count) { throw 'Music controls incomplete. No action was taken.' }
        Write-Output 'Music controls visible. No model, account balance, generation or download was tested.'
        return
    }
    $result = Read-CraftFlowControls 'windows' @()
    $selected = @($result.windows | Where-Object { $_.front -and -not $_.minimized -and $_.url -match '^https://flow\.google\.com/(u/[0-9]+/)?project/[0-9a-f-]{36}/?$' })
    if ($selected.Count -ne 1) {
        if ($result.incomplete) { throw 'Could not identify a unique Flow document. Keep one unminimized Flow project in front of Chrome and retry the check.' }
        throw 'Select a Flow project in the front Chrome window and try again.'
    }
    $w = $selected[0]
    $page = Read-CraftFlowControls 'snapshot' @($w.pid, $w.window, $w.doc, $w.url)
    Test-CraftFlowProjectControls -Controls @($page.nodes) -DocumentTitle $page.documentTitle
} finally {
    if (-not $process.HasExited) {
        $process.StandardInput.Close()
        if (-not $process.WaitForExit(1500)) { $process.Kill() }
    }
    $process.Dispose()
}
