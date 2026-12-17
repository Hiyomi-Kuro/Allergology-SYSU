param(
    [Parameter(Mandatory = $true)][string]$Mode,
    [string]$Label = $Mode,
    [string]$Query = '',
    [int]$WaitSeconds = 30,
    [string]$TabMatch = '中山大学变态反应学教研室',
    [string]$AssumeUrl = '',
    [switch]$NewTab
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type -AssemblyName System.Windows.Forms
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class EdgeKbd {
  [DllImport("user32.dll")] public static extern IntPtr GetKeyboardLayout(uint idThread);
  [DllImport("user32.dll")] public static extern IntPtr LoadKeyboardLayout(string pwszKLID, uint Flags);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
}
"@

function Force-Foreground([IntPtr]$handle) {
    [EdgeKbd]::ShowWindow($handle, 9) | Out-Null
    $foreground = [EdgeKbd]::GetForegroundWindow()
    [uint32]$foregroundPid = 0
    $foregroundThread = [EdgeKbd]::GetWindowThreadProcessId($foreground, [ref]$foregroundPid)
    [uint32]$targetPid = 0
    $targetThread = [EdgeKbd]::GetWindowThreadProcessId($handle, [ref]$targetPid)
    if ($foregroundThread -ne $targetThread) {
        [EdgeKbd]::AttachThreadInput($targetThread, $foregroundThread, $true) | Out-Null
        [EdgeKbd]::SetForegroundWindow($handle) | Out-Null
        [EdgeKbd]::AttachThreadInput($targetThread, $foregroundThread, $false) | Out-Null
    } else {
        [EdgeKbd]::SetForegroundWindow($handle) | Out-Null
    }
    Start-Sleep -Milliseconds 400
}

function Send-Key([byte]$virtualKey) {
    [EdgeKbd]::keybd_event($virtualKey, 0, 0, [UIntPtr]::Zero)
    Start-Sleep -Milliseconds 60
    [EdgeKbd]::keybd_event($virtualKey, 0, 2, [UIntPtr]::Zero)
}

function Send-CtrlV {
    [EdgeKbd]::keybd_event(0x11, 0, 0, [UIntPtr]::Zero)
    Send-Key 0x56
    [EdgeKbd]::keybd_event(0x11, 0, 2, [UIntPtr]::Zero)
}

if ($NewTab) {
    $root = [System.Windows.Automation.AutomationElement]::RootElement
    $windowCondition = New-Object System.Windows.Automation.PropertyCondition(
        [System.Windows.Automation.AutomationElement]::ClassNameProperty, 'Chrome_WidgetWin_1')
    $editCondition = New-Object System.Windows.Automation.PropertyCondition(
        [System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Edit)
    $target = $AssumeUrl
    if (-not $target) { throw '-NewTab requires -AssumeUrl' }
    foreach ($window in $root.FindAll([System.Windows.Automation.TreeScope]::Children, $windowCondition)) {
        $process = Get-Process -Id $window.Current.ProcessId -ErrorAction SilentlyContinue
        if (-not $process -or $process.ProcessName -ne 'msedge') { continue }
        foreach ($edit in $window.FindAll([System.Windows.Automation.TreeScope]::Descendants, $editCondition)) {
            if ($edit.Current.Name -ne '地址和搜索栏') { continue }
            Force-Foreground ([IntPtr]$window.Current.NativeWindowHandle)
            $edit.SetFocus()
            Start-Sleep -Milliseconds 300
            [System.Windows.Forms.SendKeys]::SendWait('^t')
            Start-Sleep -Seconds 1
            $value = $null
            $edit.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref]$value) | Out-Null
            $value.SetValue($target)
            $edit.SetFocus()
            Start-Sleep -Milliseconds 300
            [System.Windows.Forms.SendKeys]::SendWait('~')
            Start-Sleep -Seconds 3
            break
        }
        break
    }
    Start-Sleep -Milliseconds 500
}

function ConvertTo-SendKeys([string]$text) {
    $builder = [System.Text.StringBuilder]::new()
    foreach ($ch in $text.ToCharArray()) {
        switch ($ch) {
            '+' { [void]$builder.Append('{+}') }
            '^' { [void]$builder.Append('{^}') }
            '%' { [void]$builder.Append('{%}') }
            '~' { [void]$builder.Append('{~}') }
            '(' { [void]$builder.Append('{(}') }
            ')' { [void]$builder.Append('{)}') }
            '{' { [void]$builder.Append('{{}') }
            '}' { [void]$builder.Append('{}}') }
            '[' { [void]$builder.Append('{[}') }
            ']' { [void]$builder.Append('{]}') }
            default { [void]$builder.Append($ch) }
        }
    }
    return $builder.ToString()
}

$root = [System.Windows.Automation.AutomationElement]::RootElement
$windowCondition = New-Object System.Windows.Automation.PropertyCondition(
    [System.Windows.Automation.AutomationElement]::ClassNameProperty, 'Chrome_WidgetWin_1')
$tabCondition = New-Object System.Windows.Automation.PropertyCondition(
    [System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::TabItem)
$editCondition = New-Object System.Windows.Automation.PropertyCondition(
    [System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Edit)

$targetWindow = $null
$omnibox = $null
foreach ($window in $root.FindAll([System.Windows.Automation.TreeScope]::Children, $windowCondition)) {
    $process = Get-Process -Id $window.Current.ProcessId -ErrorAction SilentlyContinue
    if (-not $process -or $process.ProcessName -ne 'msedge') { continue }
    foreach ($edit in $window.FindAll([System.Windows.Automation.TreeScope]::Descendants, $editCondition)) {
        if ($edit.Current.Name -ne '地址和搜索栏') { continue }
        $value = $null
        if (-not $edit.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref]$value)) { continue }
        if ($value.Current.Value -like 'https://gmk.zssy.com.cn/*') {
            $targetWindow = $window
            $omnibox = $edit
            break
        }
    }
    if ($omnibox) { break }
}
if (-not $omnibox) {
    foreach ($window in $root.FindAll([System.Windows.Automation.TreeScope]::Children, $windowCondition)) {
        $process = Get-Process -Id $window.Current.ProcessId -ErrorAction SilentlyContinue
        if (-not $process -or $process.ProcessName -ne 'msedge') { continue }
        foreach ($tab in $window.FindAll([System.Windows.Automation.TreeScope]::Descendants, $tabCondition)) {
            if ($tab.Current.Name -like "*$TabMatch*") {
                $tab.GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern).Select()
                Start-Sleep -Milliseconds 500
                $targetWindow = $window
                foreach ($edit in $window.FindAll([System.Windows.Automation.TreeScope]::Descendants, $editCondition)) {
                    if ($edit.Current.Name -eq '地址和搜索栏') { $omnibox = $edit }
                }
                break
            }
        }
        if ($omnibox) { break }
    }
}
if (-not $omnibox -and $AssumeUrl) {
    foreach ($window in $root.FindAll([System.Windows.Automation.TreeScope]::Children, $windowCondition)) {
        $process = Get-Process -Id $window.Current.ProcessId -ErrorAction SilentlyContinue
        if (-not $process -or $process.ProcessName -ne 'msedge') { continue }
        foreach ($edit in $window.FindAll([System.Windows.Automation.TreeScope]::Descendants, $editCondition)) {
            if ($edit.Current.Name -ne '地址和搜索栏') { continue }
            $value = $null
            if (-not $edit.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref]$value)) { continue }
            $value.SetValue($AssumeUrl)
            $edit.SetFocus()
            Start-Sleep -Milliseconds 300
            [System.Windows.Forms.SendKeys]::SendWait('~')
            Start-Sleep -Seconds 3
            $targetWindow = $window
            $omnibox = $edit
            break
        }
        if ($omnibox) { break }
    }
}
if (-not $omnibox) {
    throw "No Edge tab with a gmk.zssy.com.cn address (or title '$TabMatch') was found."
}
try {
    Force-Foreground ([IntPtr]$targetWindow.Current.NativeWindowHandle)
    $omnibox.SetFocus()
    Start-Sleep -Milliseconds 300
    $value = $null
    $omnibox.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref]$value) | Out-Null
    $value.SetValue('')
    Start-Sleep -Milliseconds 200

    $url = "http://127.0.0.1:8090/__capture.js?mode=$([uri]::EscapeDataString($Mode))&label=$([uri]::EscapeDataString($Label))"
    if ($Query) { $url += "&$Query" }
    $js = "javascript:void(document.head.appendChild(Object.assign(document.createElement('script'),{src:'$url&t='+Date.now()})))"

    $started = Get-Date
    # Edge strips a leading "javascript:" from pasted text, so type the
    # scheme prefix and paste only the remainder.
    $clipboardBefore = $null
    try { $clipboardBefore = Get-Clipboard -Raw -ErrorAction Stop } catch { }
    try {
        Set-Clipboard -Value ('script:' + $js.Substring('javascript:'.Length))
        $value.SetValue('java')
        $omnibox.SetFocus()
        Start-Sleep -Milliseconds 250
        Send-CtrlV
        Start-Sleep -Milliseconds 400
    } finally {
        if ($null -ne $clipboardBefore) { Set-Clipboard -Value $clipboardBefore }
    }
    $typed = $null
    $omnibox.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref]$typed) | Out-Null
    $typedValue = $typed.Current.Value
    if ($typedValue -notlike 'javascript:*') {
        throw "Address bar did not receive the script (got: $($typedValue.Substring(0, [Math]::Min(80, $typedValue.Length))))"
    }
    Send-Key 0x0D

    $expected = Join-Path (Split-Path -Parent $PSScriptRoot) "data\auth\auth-$Label.json"
    $deadline = (Get-Date).AddSeconds($WaitSeconds)
    while ((Get-Date) -lt $deadline) {
        if (Test-Path -LiteralPath $expected) {
            $item = Get-Item -LiteralPath $expected
            if ($item.LastWriteTime -ge $started.AddSeconds(-2)) {
                Write-Output "captured: $expected ($($item.Length) bytes)"
                exit 0
            }
        }
        Start-Sleep -Seconds 1
    }

    Write-Output "capture did not arrive within $WaitSeconds s (expected $expected)"
    exit 1
} finally {
}
