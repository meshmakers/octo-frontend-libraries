#Requires -Version 7.1
param(
    [string]$configuration = "Release"
)

$scriptPath = $PSScriptRoot

Write-Host "Starting octo-frontend-libraries development servers (configuration: $configuration)" -ForegroundColor Green

$frontendLibsPath = Join-Path $scriptPath "src/frontend-libraries"

if (!(Test-Path $frontendLibsPath)) {
    Write-Host "Path not found: $frontendLibsPath" -ForegroundColor Red
    exit 1
}

# HTTPS of ng serve (angular.json: localhost.crt / localhost.key next to it, not tracked): the ASP.NET Core
# development certificate - the one the backends use, trusted on every OS by `dotnet dev-certs https --trust` -,
# exported when the files are missing, unreadable or expire within a week. A certificate of your own that is still
# valid (scripts/generate-dev-certs.ps1, other host names) is left alone.
function Test-DevCertificateFiles([string]$crt, [string]$key) {
    # Usable for ng serve: both files there, the certificate readable and the key its own (an expired one still serves,
    # the browser warns). A key .NET cannot load counts as unusable: dotnet dev-certs and generate-dev-certs.ps1 make RSA
    # keys, and an Ed25519 server certificate - which .NET does not load - is not accepted by the major browsers anyway.
    if (-not ((Test-Path $crt) -and (Test-Path $key))) { return $null }
    # CreateFromPemFile reads both and refuses a key that is empty, malformed or does not belong to the certificate.
    try { return [System.Security.Cryptography.X509Certificates.X509Certificate2]::CreateFromPemFile($crt, $key) }
    catch { return $null }
}

function Sync-DevCertificate([string]$folder) {
    $crt = Join-Path $folder 'localhost.crt'
    $key = Join-Path $folder 'localhost.key'
    $current = Test-DevCertificateFiles $crt $key
    if ($current) {
        if ($current.NotAfter -gt (Get-Date).AddDays(7)) { return }
        Write-Host "localhost.crt expires on $($current.NotAfter.ToString('yyyy-MM-dd')): exporting the ASP.NET Core development certificate" -ForegroundColor Yellow
    }
    elseif ((Test-Path $crt) -and (Test-Path $key)) {
        Write-Host "localhost.crt cannot be read: exporting the ASP.NET Core development certificate" -ForegroundColor Yellow
    }
    else {
        Write-Host "No localhost.crt / localhost.key: exporting the ASP.NET Core development certificate" -ForegroundColor Yellow
    }
    if (-not (Get-Command dotnet -ErrorAction SilentlyContinue)) {
        Write-Host "dotnet is not on PATH: install the .NET SDK and run 'dotnet dev-certs https --trust', or run scripts/generate-dev-certs.ps1" -ForegroundColor Red
    }
    else {
        # Only a trusted development certificate replaces files that still work: an untrusted one would break HTTPS where
        # the old one still served. Missing or unreadable files get one anyway, so ng serve can start.
        & dotnet dev-certs https --check --trust *> $null
        $trusted = $LASTEXITCODE -eq 0
        if (-not $trusted) {
            Write-Host "The ASP.NET Core development certificate is missing or not trusted: run 'dotnet dev-certs https --trust'" -ForegroundColor Yellow
        }
        if ($trusted -or -not $current) {
            # PEM: localhost.crt and, next to it, localhost.key (unencrypted, like the files generate-dev-certs.ps1 writes).
            & dotnet dev-certs https --export-path $crt --format Pem --no-password
            if ($LASTEXITCODE -ne 0) {
                Write-Host "dotnet dev-certs https --export-path failed (exit code $LASTEXITCODE): run 'dotnet dev-certs https --trust' first" -ForegroundColor Red
            }
        }
        else {
            Write-Host "localhost.crt / localhost.key are kept until the development certificate is trusted" -ForegroundColor Yellow
        }
    }
    # Without usable files ng serve cannot start: stop here with the reason.
    if (-not (Test-DevCertificateFiles $crt $key)) {
        Write-Host "ng serve needs a readable localhost.crt and localhost.key in ${folder}: fix the export above and start again" -ForegroundColor Red
        exit 1
    }
}

Push-Location $frontendLibsPath
try {
    Sync-DevCertificate $frontendLibsPath

    # Check if node_modules exists, if not run npm ci
    $nodeModules = Join-Path $frontendLibsPath "node_modules"
    if (!(Test-Path $nodeModules)) {
        Write-Host "node_modules not found, running npm ci..." -ForegroundColor Yellow
        npm ci
        if ($LASTEXITCODE -ne 0) {
            Write-Host "npm ci failed" -ForegroundColor Red
            exit 1
        }
    }

    # ng is started as "node <ng.js>" directly, not through npx: no cmd.exe/npx wrappers on Windows
    # (see AB#3715), and the started process is the dev server itself, so its PID can be recorded
    # and its process tree ended reliably on every platform.
    $nodeExe = (Get-Command node -ErrorAction SilentlyContinue).Source
    if (-not $nodeExe) {
        Write-Output "ERROR: node not found in PATH"
        exit 1
    }
    $ngCli = Join-Path $frontendLibsPath "node_modules/@angular/cli/bin/ng.js"
    if (-not (Test-Path -LiteralPath $ngCli)) {
        Write-Output "ERROR: Angular CLI not found at $ngCli (run npm ci)"
        exit 1
    }
    $onWindows = $IsWindows -or (-not ($IsMacOS -or $IsLinux))

    # Processes left over from an earlier run: when the job host of this script dies without
    # reaching the finally block below (Start-Octo killed, terminal closed, crash), the ng serve
    # processes and the processes below them can survive and keep 4201/4202 bound. Every run
    # records the PIDs of the servers it started in a file of its own, in a directory under the
    # user's profile (the shared temp directory would let another local user plant a record); on
    # Linux and macOS also the descendants of the servers it finds while they run, and on every
    # platform the processes its cleanup could not end. The next run ends exactly those process
    # trees before the ports are checked, but only when the run that recorded them is no longer
    # running: the directory is shared by every checkout and worktree of the user, and a live
    # run's processes are not leftovers. Only processes this script started, or found below them,
    # are touched.
    $pidDir = Join-Path ([System.Environment]::GetFolderPath("LocalApplicationData", "Create")) "octo-frontend-libraries"
    New-Item -ItemType Directory -Path $pidDir -Force | Out-Null
    $pidFile = Join-Path $pidDir "octo-start-$PID.pids"

    # An expected error just caught (a process that is gone, a start time that cannot be read) is an
    # answer, not an error worth keeping in $Error: it is removed from there.
    function Clear-CaughtError($caught) {
        if ($Error.Count -gt 0 -and [object]::ReferenceEquals($Error[0].Exception, $caught.Exception)) { $Error.RemoveAt(0) }
    }

    # After a failed read of the start time: whether the process has ended by now or is a zombie not yet
    # reaped. Such a process is gone, not one whose start time cannot be read. Windows: through its handle;
    # Linux: its state in /proc (Z or X, or no entry); macOS: ps (state Z, or no such process); a zombie still
    # answers kill(pid, 0), so HasExited does not see it. A process that is still exiting is not gone: it may
    # hang there and still hold a port. Only a sure answer counts: a check that fails in another way leaves
    # the process running.
    function Test-ProcessGone($process) {
        if ($IsLinux) {
            try { $stat = [System.IO.File]::ReadAllText("/proc/$($process.Id)/stat") }
            catch { Clear-CaughtError $_; return -not [System.IO.Directory]::Exists("/proc/$($process.Id)") }
            return $stat.Substring($stat.LastIndexOf(')') + 2, 1) -cin 'Z', 'X'
        }
        if ($IsMacOS) {
            # Exit code 1 without output: no such process. The caller's $LASTEXITCODE is kept.
            $exitBefore = $global:LASTEXITCODE
            try {
                $state = "$(& /bin/ps -o stat= -p $process.Id 2>$null)".Trim()
                $psExit = $global:LASTEXITCODE
            }
            catch { Clear-CaughtError $_; return $false }
            finally { $global:LASTEXITCODE = $exitBefore }
            if ($state) { return $state.StartsWith('Z') }
            return $psExit -eq 1
        }
        try { return $process.HasExited } catch { Clear-CaughtError $_; return $false }
    }

    # Record format: a first line "owner|<start time of this run as UTC ticks>" (the run's PID is in
    # the file name), then one line per recorded process: "<pid>|<start time as UTC ticks>". The start
    # times are the PID reuse guard: a process that now runs under a recorded PID but started at
    # another time is not the one recorded. Processes kept for a later start (by the cleanup of a run,
    # or below when they cannot be stopped) go, without an owner line, into a record named
    # "octo-start-<pid>-ended-<UTC ticks>.pids": the run that wrote it has ended, even when its
    # PowerShell process still runs (a rerun in the same pwsh has the same PID and owner start time).
    # Result: the process, $null when no process runs under the PID (also one that has ended or is a zombie:
    # Test-ProcessGone above), $false when the process that runs under it started at another time, or
    # 'unknown' when its start time cannot be read.
    function Test-SameProcess($id, $ticks) {
        $process = Get-Process -Id $id -ErrorAction Ignore
        if (-not $process) { return $null }
        # An unreadable start time cannot be matched. The owner check below counts 'unknown' as alive; a
        # recorded process with it is neither stopped nor used as a parent, so nothing is killed on a guess,
        # and it stays recorded (with its recorded start time) for a later start, or one line says that the
        # record holding it could not be written.
        try { $startedTicks = $process.StartTime.ToUniversalTime().Ticks }
        catch {
            Clear-CaughtError $_
            if (Test-ProcessGone $process) { return $null }
            return 'unknown'
        }
        if ([math]::Abs($startedTicks - [long]$ticks) -gt 20000000) { return $false }
        return $process
    }

    # Notes of the record helpers (a temporary file that could not be deleted), written by the caller.
    $recordNotes = [System.Collections.Generic.List[string]]::new()

    # Writes a record file as a whole: the lines go into a temporary file in the same directory (its
    # name does not match octo-start-*.pids, so no start reads it), which then replaces the target in
    # one step. A reader sees the old file or the new one, never a part. The replace and the delete of
    # the temporary file after a failure get up to 5 attempts about 100 ms apart, as another process can
    # hold a file for a moment. Returns $null, or the message of the error when the file could not be
    # written; a temporary file that could not be deleted gets a note of its own.
    # With -NoReplace an existing file is not replaced: the write fails with "a file with this name exists".
    function Write-RecordFile([string]$path, [string[]]$lines, [switch]$NoReplace) {
        $temp = Join-Path $pidDir "write-$PID-$([guid]::NewGuid().ToString('N')).tmp"
        $message = $null
        $moved = $false
        try {
            try { [System.IO.File]::WriteAllLines($temp, $lines) }
            catch { $message = $_.Exception.GetBaseException().Message }
            if (-not $message) {
                for ($attempt = 1; ; $attempt++) {
                    # Without overwrite, a target that exists when the move starts is never replaced: Windows refuses it
                    # in one step, and on Linux and macOS .NET checks the target and then renames, so only a file another
                    # process creates in that instant is still replaced (File.Move has no mode there that refuses in one
                    # step, and creating the target first would show other starts an empty or partly written record).
                    try { [System.IO.File]::Move($temp, $path, -not $NoReplace); $moved = $true; break }
                    catch {
                        if ($NoReplace -and [System.IO.File]::Exists($path)) { Clear-CaughtError $_; $message = 'a file with this name exists; it is left for a later start'; break }
                        if ($attempt -ge 5) { $message = $_.Exception.GetBaseException().Message; break }
                        Clear-CaughtError $_
                        Start-Sleep -Milliseconds 100
                    }
                }
            }
        }
        finally {
            # Unless it replaced the target, the temporary file is deleted, also after a stop in between.
            for ($attempt = 1; $attempt -le 5 -and -not $moved -and [System.IO.File]::Exists($temp); $attempt++) {
                try { [System.IO.File]::Delete($temp) }
                catch {
                    if ($attempt -ge 5) { $script:recordNotes.Add("Could not delete the temporary file $temp ($($_.Exception.GetBaseException().Message))"); break }
                    Clear-CaughtError $_
                    Start-Sleep -Milliseconds 100
                }
            }
        }
        return $message
    }

    # Deletes a record file. Another process can hold it open for a moment (a scanner, an editor), so
    # up to 5 attempts about 100 ms apart. Returns $null, or the message of the last error.
    function Invoke-RecordRemoval([string]$path) {
        for ($attempt = 1; ; $attempt++) {
            try {
                # As Remove-Item -Force does, a read-only attribute is cleared first; a failure here is a failed attempt too.
                if ([System.IO.File]::Exists($path)) { [System.IO.File]::SetAttributes($path, [System.IO.FileAttributes]::Normal) }
                [System.IO.File]::Delete($path)
                return $null
            }
            catch {
                if ($attempt -ge 5) { return $_.Exception.GetBaseException().Message }
                Clear-CaughtError $_
                Start-Sleep -Milliseconds 100
            }
        }
    }

    # Marks a record as ended in place: its first 6 bytes "owner|" become "ended|". It is
    # overwritten in place because this also runs after both writes of an ended record failed: the same
    # length, opened for writing without truncation and without a new file, it still works on a full
    # disk and without the right to create files. Returns $null, or why the record was left as it is.
    function Invoke-RecordEndMark([string]$path) {
        try {
            $head = [byte[]]::new(6)
            $reader = [System.IO.File]::Open($path, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::ReadWrite)
            try { $read = $reader.Read($head, 0, 6) } finally { $reader.Dispose() }
            if ($read -ne 6 -or [System.Text.Encoding]::ASCII.GetString($head) -cne 'owner|') { return 'it does not start with the owner line' }
            $writer = [System.IO.File]::Open($path, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Write, [System.IO.FileShare]::Read)
            try { $writer.Write([System.Text.Encoding]::ASCII.GetBytes('ended|'), 0, 6); $writer.Flush() } finally { $writer.Dispose() }
            return $null
        }
        catch { return $_.Exception.GetBaseException().Message }
    }

    # Reads the lines of a record file through a stream that lets others read, write and delete it;
    # $null when it does not exist (another start took it), else the error is thrown.
    function Read-RecordLine([string]$path) {
        try {
            $stream = [System.IO.FileStream]::new($path, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::ReadWrite -bor [System.IO.FileShare]::Delete)
            try {
                $reader = [System.IO.StreamReader]::new($stream)
                $read = [System.Collections.Generic.List[string]]::new()
                while ($null -ne ($line = $reader.ReadLine())) { $read.Add($line) }
                return , @($read)
            }
            finally { $stream.Dispose() }
        }
        catch {
            if ($_.Exception.GetBaseException() -is [System.IO.FileNotFoundException]) { Clear-CaughtError $_; return $null }
            throw
        }
    }

    # This run's start time as UTC ticks: part of the names of the records it takes over.
    $ownStartTicks = (Get-Process -Id $PID).StartTime.ToUniversalTime().Ticks

    # Safety net: a record whose first line is the owner line of a process that is still the same running
    # process (not this one; an earlier run in this pwsh has ended) belongs to a live run, whatever the
    # file is called now. $sourcePid is the PID the record was written under (from the record's name).
    # Returns the owner's process, 'unknown' when its start time cannot be read, else $false.
    function Test-LiveOwner($lines, $sourcePid) {
        if ($null -eq $sourcePid -or [int]$sourcePid -le 0 -or [int]$sourcePid -eq $PID -or $lines.Count -eq 0 -or $lines[0] -notmatch '^owner\|(\d+)$') { return $false }
        # As in the owner and claimer checks, a start time that cannot be read counts as
        # running, so nothing is ended on a guess (whether a pwsh can read the start time of an elevated pwsh of
        # the same user is not known). The cost: a leftover whose PID now belongs to a process whose start time
        # cannot be read stays until that process ends.
        $owner = Test-SameProcess ([int]$sourcePid) $Matches[1]
        if ($owner -is [System.Diagnostics.Process] -or $owner -is [string]) { return $owner }
        return $false
    }
    # Leaves a claimed file under an ended name, so a later start handles it at once (5 attempts about 100 ms
    # apart). The ended name keeps the PID the record was written under (else this run's), so the safety net
    # still finds the owner of a live record. A record written under this process's own PID belongs to a run
    # in this pwsh that has ended: its owner line is first marked "ended|" in place, so a start from another
    # pwsh does not take it for the record of a live run while this pwsh is open. Returns the final path of
    # the file and the lines to print (a failed mark, a failed rename).
    function Invoke-ClaimedRelease([string]$claimedPath, $sourcePid) {
        $result = @{ Path = $claimedPath; Lines = @() }
        if (-not [System.IO.File]::Exists($claimedPath)) { return $result }
        $hasPid = $null -ne $sourcePid -and [int]$sourcePid -gt 0
        if ($hasPid -and [int]$sourcePid -eq $PID) {
            $markError = Invoke-RecordEndMark $claimedPath
            if ($markError -and $markError -ne 'it does not start with the owner line') { $result.Lines += "Could not mark the record file $claimedPath as ended ($markError)" }
        }
        $namePid = if ($hasPid) { $sourcePid } else { $PID }
        $endedName = Join-Path $pidDir "octo-start-$namePid-ended-$([DateTime]::UtcNow.Ticks).pids"
        for ($attempt = 1; ; $attempt++) {
            try { [System.IO.File]::Move($claimedPath, $endedName); $result.Path = $endedName; break }
            catch {
                $moveError = $_.Exception.GetBaseException().Message
                Clear-CaughtError $_
                if ($attempt -ge 5 -or -not [System.IO.File]::Exists($claimedPath)) {
                    $result.Lines += "Could not rename the record file $claimedPath to ${endedName} ($moveError)"
                    break
                }
                Start-Sleep -Milliseconds 100
            }
        }
        return $result
    }

    function Invoke-LeftoverCleanup {
        foreach ($record in @(Get-ChildItem -LiteralPath $pidDir -Filter "octo-start-*.pids" -ErrorAction Ignore)) {
            # A record named "octo-start-<pid>.pids" belongs to a run that may still be running (another
            # checkout or worktree of this user, which shares this directory): while it runs, its
            # processes are not left over. Leave them alone; the port check below then reports the busy
            # port. Such a record without an owner line counts as owned while any process runs under the
            # PID in its name. Every other record belongs to a run that has ended: its processes are left
            # over, without an owner check. So is a live-named record whose first line is "ended|<ticks>":
            # its run marked it as ended because it could not write an ended record. A record named with
            # this process's own PID was left by an earlier run in this pwsh (this run writes its own
            # record only after this step): left over too.
            # A second run at the same time in another runspace of the same pwsh process is not supported.
            $ownerPid = $null
            $judgedFirstLine = $null
            # The PID the record was written under: in its name, for a claimed file after the claimer's data.
            $sourcePid = $null
            if ($record.BaseName -match '^octo-start-\d+-claimed-\d+-\d+-(\d+)$') { $sourcePid = [int]$Matches[1] }
            elseif ($record.BaseName -match '^octo-start-(\d+)(-ended-\d+)?$') { $sourcePid = [int]$Matches[1] }
            # A claimed file whose claimer is still the same running process, and not this one, is that
            # start's work: left alone with one line. As in the owner checks, a claimer whose start time cannot
            # be read counts as running (nothing is ended on a guess); PID 0 or less is no PID.
            if ($record.BaseName -match '^octo-start-(\d+)-claimed-(\d+)-\d+(-\d+)?$' -and -not ([int]$Matches[1] -eq $PID -and [long]$Matches[2] -eq $ownStartTicks)) {
                $claimerPid = [int]$Matches[1]
                $claimer = if ($claimerPid -gt 0) { Test-SameProcess $claimerPid $Matches[2] } else { $null }
                if ($claimer -is [System.Diagnostics.Process] -or $claimer -is [string]) {
                    Write-Output "The record file $($record.FullName) is being taken over by a running octo-start.ps1 (PID $claimerPid), leaving it alone"
                    continue
                }
            }
            if ($record.BaseName -match '^octo-start-(\d+)$') {
                $ownerPid = [int]$Matches[1]
                # A record that no longer exists was taken by another start: skipped without a line. One
                # that cannot be read (another process holds it) is left for a later start, with one line;
                # under this run's own PID it ends the start with an ERROR line.
                try { $lines = Read-RecordLine $record.FullName }
                catch {
                    if ($ownerPid -eq $PID) {
                        Write-Output "ERROR: Could not read the record file $($record.FullName) ($($_.Exception.GetBaseException().Message)), not starting the dev servers"
                        exit 1
                    }
                    Write-Output "Could not read the record file $($record.FullName) ($($_.Exception.GetBaseException().Message)): it is left for a later start"
                    continue
                }
                # A record that reads empty is never deleted: no writer leaves one empty.
                if ($null -eq $lines -or $lines.Count -eq 0) { continue }
                $judgedFirstLine = $lines[0]
                $ownerLine = $lines | Where-Object { $_ -match '^owner\|\d+$' } | Select-Object -First 1
                # An owner whose start time cannot be read ('unknown') counts as running, as in the safety net
                # and the claimer check; PID 0 or less is no PID.
                if ($ownerPid -le 0 -or $ownerPid -eq $PID -or $lines[0] -match '^ended\|\d+$') { $ownerAlive = $false }
                elseif ($ownerLine) { $ownerAlive = [bool](Test-SameProcess $ownerPid ($ownerLine -split '\|')[1]) }
                else { $ownerAlive = [bool](Get-Process -Id $ownerPid -ErrorAction Ignore) }
                if ($ownerAlive) {
                    Write-Output "Processes recorded by a running octo-start.ps1 (PID $ownerPid) are not leftovers, leaving them alone"
                    continue
                }
            }
            # A left-over record is taken over before it is read: renamed to a name of this start's own
            # ("octo-start-<this PID>-claimed-<this run's start ticks>-<UTC ticks>[-<PID it was written under>].pids", still matching
            # octo-start-*.pids but not the live pattern). Only one start can rename it. The rename and the
            # open get 5 attempts about 100 ms apart while the file exists. After a failed rename the record
            # is never deleted: when it is gone, another start took it over (skipped without a line); when it
            # is still there, another process holds it (a scanner): one line, so no known leftover is skipped
            # without a sign. A record under this run's own PID that cannot be taken over or read ends the
            # start with an ERROR line: this run cannot write its own record next to it. On Windows the
            # claimed file is held open while this start works on it, others may only read it. A claimed file
            # left behind by a start that died (its claimer no longer runs) is a leftover for the next one.
            $ownRecord = $ownerPid -eq $PID
            $claimed = Join-Path $pidDir "octo-start-$PID-claimed-$ownStartTicks-$([DateTime]::UtcNow.Ticks)$(if ($null -ne $sourcePid -and $sourcePid -gt 0) { "-$sourcePid" }).pids"
            $claimError = $null
            for ($attempt = 1; ; $attempt++) {
                try { [System.IO.File]::Move($record.FullName, $claimed); $claimError = $null; break }
                catch {
                    $claimError = $_.Exception.GetBaseException().Message
                    Clear-CaughtError $_
                    if ($attempt -ge 5 -or -not [System.IO.File]::Exists($record.FullName)) { break }
                    Start-Sleep -Milliseconds 100
                }
            }
            if ($claimError) {
                if (-not [System.IO.File]::Exists($record.FullName)) { continue }
                if ($ownRecord) {
                    Write-Output "ERROR: Could not take over the record file $($record.FullName) ($claimError), not starting the dev servers"
                    exit 1
                }
                Write-Output "Could not take over the record file $($record.FullName) ($claimError): it is left for a later start"
                continue
            }
            $hold = $null
            $reader = $null
            # Set once the claimed file is removed or back under a name of its own; otherwise it leaves this
            # step under an ended name (a failed write, an exit, a stop).
            $claimedDone = $false
            try {
                try {
                    $lines = $null
                    $readError = $null
                    for ($attempt = 1; ; $attempt++) {
                        try {
                            if ($onWindows) {
                                $hold = [System.IO.File]::Open($claimed, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::Read)
                                $reader = [System.IO.StreamReader]::new($hold, [System.Text.UTF8Encoding]::new($false), $true, 4096, $true)
                                $lines = @(while ($null -ne ($line = $reader.ReadLine())) { $line })
                                $reader.Dispose()
                            }
                            else { $lines = Read-RecordLine $claimed }
                            $readError = $null
                            break
                        }
                        catch {
                            $readError = $_.Exception.GetBaseException().Message
                            Clear-CaughtError $_
                            if ($reader) { $reader.Dispose(); $reader = $null }
                            if ($hold) { $hold.Dispose(); $hold = $null }
                            if ($attempt -ge 5 -or -not [System.IO.File]::Exists($claimed)) { break }
                            Start-Sleep -Milliseconds 100
                        }
                    }
                    # Gone at the open or the read: another start has it now, skipped without a line.
                    if ($null -eq $lines -and -not [System.IO.File]::Exists($claimed)) { $claimedDone = $true; continue }
                    if ($readError) {
                        if ($ownRecord) {
                            $released = Invoke-ClaimedRelease $claimed $sourcePid
                            $claimedDone = $true
                            Write-Output "ERROR: Could not read the record file $($released.Path) ($readError), not starting the dev servers"
                            foreach ($line in $released.Lines) { Write-Output $line }
                            exit 1
                        }
                        $released = Invoke-ClaimedRelease $claimed $sourcePid
                        $claimedDone = $true
                        Write-Output "Could not read the record file $($released.Path) ($readError): it is left for a later start"
                        foreach ($line in $released.Lines) { Write-Output $line }
                        continue
                    }
                    # A record that reads empty is never deleted (no writer leaves one empty), and a live-named
                    # record whose first line changed since it was judged is not the one judged: both go back
                    # under their name; when a new file has that name by now, the claimed file leaves this step
                    # under an ended name (finally below). This run's own record never goes back under its live
                    # name, where this run's owner-line write would then fail: it is released under
                    # an ended name (marked "ended|" first), with one line, and a later start handles it.
                    if ($lines.Count -eq 0 -or ($null -ne $ownerPid -and $lines[0] -cne $judgedFirstLine)) {
                        if ($hold) { $hold.Dispose(); $hold = $null }
                        if ($ownRecord) {
                            $released = Invoke-ClaimedRelease $claimed $sourcePid
                            $claimedDone = $true
                            Write-Output "The record file $($record.FullName) changed while it was taken over: it is kept as $($released.Path) for a later start"
                            foreach ($line in $released.Lines) { Write-Output $line }
                            continue
                        }
                        try { [System.IO.File]::Move($claimed, $record.FullName); $claimedDone = $true } catch { Clear-CaughtError $_ }
                        continue
                    }
                    # Safety net: the record of a live run is never handled as a leftover. It goes back under its live
                    # name when that is free (5 attempts about 100 ms apart), else it leaves this step under an ended
                    # name with the PID it was written under, so the same check protects it again; nothing it lists
                    # is stopped. An owner whose start time cannot be read gets one line once its record is back.
                    $liveOwner = Test-LiveOwner $lines $sourcePid
                    if ($liveOwner) {
                        if ($hold) { $hold.Dispose(); $hold = $null }
                        $liveName = Join-Path $pidDir "octo-start-$sourcePid.pids"
                        $backError = 'the live name is taken'
                        for ($attempt = 1; $attempt -le 5 -and -not [System.IO.File]::Exists($liveName); $attempt++) {
                            try { [System.IO.File]::Move($claimed, $liveName); $backError = $null; $claimedDone = $true; break }
                            catch {
                                $backError = $_.Exception.GetBaseException().Message
                                Clear-CaughtError $_
                                Start-Sleep -Milliseconds 100
                            }
                        }
                        if (-not $backError -and $liveOwner -is [string]) {
                            Write-Output "Kept the record file $liveName for PID ${sourcePid}: its start time cannot be read; it is handled once that process has ended"
                        }
                        if ($backError) {
                            $released = Invoke-ClaimedRelease $claimed $sourcePid
                            $claimedDone = $true
                            Write-Output "Could not move the record file $($released.Path) of a running octo-start.ps1 (PID $sourcePid) back to $liveName ($backError): nothing it lists is stopped"
                            foreach ($line in $released.Lines) { Write-Output $line }
                        }
                        continue
                    }
                    $kept = @()
                    foreach ($entry in @($lines | Where-Object { $_ -match '^\d+\|\d+$' })) {
                        $recordedPid, $recordedTicks = $entry -split '\|'
                        $recorded = Test-SameProcess ([int]$recordedPid) $recordedTicks
                        if ($null -eq $recorded) { continue }
                        if ($recorded -is [string]) {
                            Write-Output "PID $recordedPid from an earlier run: its start time cannot be read, leaving it alone; it stays in the record for a later start"
                            $kept += $entry
                            continue
                        }
                        if ($recorded -isnot [System.Diagnostics.Process]) {
                            Write-Output "PID $recordedPid from an earlier run belongs to another process now, leaving it alone"
                            continue
                        }
                        Write-Output "Stopping leftover process from an earlier run (PID $recordedPid)"
                        try { $recorded.Kill($true) }
                        catch {
                            Write-Output "Could not stop PID ${recordedPid}: $($_.Exception.Message)"
                            $kept += $entry
                        }
                    }
                }
                finally { if ($hold) { $hold.Dispose() } }
                # Keep the entries that could not be stopped or whose start time cannot be read, so a later
                # run tries again instead of finding a busy port nobody knows about: without an owner line, in
                # a new record named as ended, never in a file named like a live run's and not in place of an
                # existing file. The claimed file is removed only after that file was written.
                if ($kept.Count -gt 0) {
                    $keptPid = if ($record.BaseName -match '^octo-start-(\d+)') { $Matches[1] } else { $PID }
                    $keptFile = Join-Path $pidDir "octo-start-$keptPid-ended-$([DateTime]::UtcNow.Ticks).pids"
                    $writeError = Write-RecordFile $keptFile $kept -NoReplace
                    if ($writeError) {
                        # Not written, also when a file with that name exists (it stays as it is): the claimed file
                        # itself leaves this step under an ended name (it keeps its claimed name, with a line of its
                        # own, when that rename fails too), and the line below names the file that holds the entries.
                        $released = Invoke-ClaimedRelease $claimed $sourcePid
                        $claimedDone = $true
                        Write-Output "Could not write ${keptFile} ($writeError): the entries are kept in $($released.Path)"
                        foreach ($line in $released.Lines) { Write-Output $line }
                        continue
                    }
                }
                $removeError = Invoke-RecordRemoval $claimed
                $claimedDone = $true
                if ($removeError) { Write-Output "Could not remove the record file $claimed ($removeError)" }
            }
            finally {
                if (-not $claimedDone) {
                    $released = Invoke-ClaimedRelease $claimed $sourcePid
                    foreach ($line in $released.Lines) { Write-Output $line }
                }
            }
        }
        foreach ($note in $recordNotes) { Write-Output $note }
        $recordNotes.Clear()
    }

    # Bind test with the same address ng serve uses (0.0.0.0). Unix needs ReuseAddress so that
    # connections in TIME_WAIT from the previous run do not count as busy, exactly like node's own bind.
    function Test-PortFree($port) {
        $probe = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Any, $port)
        if (-not $onWindows) { $probe.Server.SetSocketOption([System.Net.Sockets.SocketOptionLevel]::Socket, [System.Net.Sockets.SocketOptionName]::ReuseAddress, $true) }
        $errorsBefore = $Error.Count
        try { $probe.Start(); $free = $true } catch { $free = $false } finally { $probe.Stop() }
        # A failed bind is the expected answer here, not an error worth keeping in $Error.
        while ($Error.Count -gt $errorsBefore) { $Error.RemoveAt(0) }
        return $free
    }

    function Wait-PortFree($port, $timeoutMs = 5000) {
        $deadline = (Get-Date).AddMilliseconds($timeoutMs)
        while (-not (Test-PortFree $port) -and (Get-Date) -lt $deadline) { Start-Sleep -Milliseconds 250 }
        return (Test-PortFree $port)
    }

    Invoke-LeftoverCleanup
    foreach ($port in @(4201, 4202)) {
        if (-not (Wait-PortFree $port)) {
            # Same policy as the Refinery Studio start script: do not start against a busy port.
            Write-Output "ERROR: Port $port is in use, not starting the dev servers"
            exit 1
        }
    }

    # Map configuration to Angular configuration name
    $ngConfiguration = if ($configuration -eq "Release") { "production" } else { "development" }

    # Windows: each dev server goes into one job object right after its start. The job ends all of its
    # processes when its last handle closes; only this script holds that handle (it is not inherited).
    # So the servers and every process below them, also one started detached, end when this script's
    # process ends, also when it is killed before the cleanup below, and the cleanup ends the
    # descendants of a server that exited on its own by terminating the job. A process started below
    # a server before the server is in the job, or one that leaves the job on purpose, is not reached.
    # When the job object cannot be created or a server cannot be put into it, one line says so and
    # the servers run as without it. Linux and macOS have no job object: there the monitor loop
    # records the descendants of the servers (Add-ServerDescendant below).
    $job = [IntPtr]::Zero
    $jobWarned = $false
    function Write-JobWarning([string]$reason) {
        if ($script:jobWarned) { return }
        $script:jobWarned = $true
        Write-Output "Could not use a job object for the dev servers ($reason): processes below a dev server that exits on its own can keep running after the script ends"
    }
    $jobType = $null
    if ($onWindows) {
        try {
            $jobSource = @'
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
namespace OctoFrontendLibraries {
    public static class DevServerJob_SourceHash {
        [StructLayout(LayoutKind.Sequential)]
        struct BasicLimitInformation {
            public long PerProcessUserTimeLimit; public long PerJobUserTimeLimit; public uint LimitFlags;
            public UIntPtr MinimumWorkingSetSize; public UIntPtr MaximumWorkingSetSize; public uint ActiveProcessLimit;
            public UIntPtr Affinity; public uint PriorityClass; public uint SchedulingClass;
        }
        [StructLayout(LayoutKind.Sequential)]
        struct IoCounters {
            public ulong ReadOperationCount, WriteOperationCount, OtherOperationCount, ReadTransferCount, WriteTransferCount, OtherTransferCount;
        }
        [StructLayout(LayoutKind.Sequential)]
        struct ExtendedLimitInformation {
            public BasicLimitInformation Basic; public IoCounters Io; public UIntPtr ProcessMemoryLimit;
            public UIntPtr JobMemoryLimit; public UIntPtr PeakProcessMemoryUsed; public UIntPtr PeakJobMemoryUsed;
        }
        const int JobObjectBasicProcessIdList = 3;
        const int JobObjectExtendedLimitInformation = 9;
        const uint KillOnJobClose = 0x2000;
        const uint BreakawayOk = 0x800;
        const int ErrorMoreData = 234;
        [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern IntPtr CreateJobObject(IntPtr attributes, string name);
        [DllImport("kernel32.dll", SetLastError = true)] static extern bool SetInformationJobObject(IntPtr job, int infoClass, ref ExtendedLimitInformation info, uint length);
        [DllImport("kernel32.dll", SetLastError = true)] static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
        [DllImport("kernel32.dll", SetLastError = true)] static extern bool TerminateJobObject(IntPtr job, uint exitCode);
        [DllImport("kernel32.dll", SetLastError = true)] static extern bool QueryInformationJobObject(IntPtr job, int infoClass, IntPtr info, int length, out int returned);
        [DllImport("kernel32.dll", SetLastError = true)] static extern bool CloseHandle(IntPtr handle);

        // A job that ends all of its processes when its last handle closes; the handle is not inheritable.
        public static IntPtr Create() {
            IntPtr job = CreateJobObject(IntPtr.Zero, null);
            if (job == IntPtr.Zero) throw new Win32Exception();
            var info = new ExtendedLimitInformation();
            info.Basic.LimitFlags = KillOnJobClose | BreakawayOk;
            if (!SetInformationJobObject(job, JobObjectExtendedLimitInformation, ref info, (uint)Marshal.SizeOf(typeof(ExtendedLimitInformation)))) {
                var error = new Win32Exception();
                CloseHandle(job);
                throw error;
            }
            return job;
        }
        public static void Assign(IntPtr job, IntPtr process) { if (!AssignProcessToJobObject(job, process)) throw new Win32Exception(); }
        public static void Terminate(IntPtr job) { if (!TerminateJobObject(job, 1)) throw new Win32Exception(); }
        public static void Close(IntPtr job) { if (!CloseHandle(job)) throw new Win32Exception(); }
        // The process ids of the processes in the job.
        public static int[] ProcessIds(IntPtr job) {
            for (int capacity = 64; ; capacity *= 2) {
                int size = 2 * sizeof(uint) + capacity * IntPtr.Size;
                IntPtr buffer = Marshal.AllocHGlobal(size);
                try {
                    int returned;
                    if (QueryInformationJobObject(job, JobObjectBasicProcessIdList, buffer, size, out returned)) {
                        int count = Marshal.ReadInt32(buffer, sizeof(uint));
                        var ids = new int[count];
                        for (int i = 0; i < count; i++) ids[i] = (int)Marshal.ReadIntPtr(buffer, 2 * sizeof(uint) + i * IntPtr.Size).ToInt64();
                        return ids;
                    }
                    if (Marshal.GetLastWin32Error() != ErrorMoreData || capacity >= 65536) throw new Win32Exception();
                }
                finally { Marshal.FreeHGlobal(buffer); }
            }
        }
    }
}
'@
            # The type name carries a hash of its source. A type stays loaded for the life of its PowerShell
            # process, so a rerun in one interactive pwsh after the script changed gets the new body, never
            # the old one. (Start-Octo runs the script in a job of its own and octo-devstack with pwsh -File:
            # there each run is a new process.)
            $jobSourceHash = [System.Convert]::ToHexString([System.Security.Cryptography.SHA256]::HashData([System.Text.Encoding]::UTF8.GetBytes($jobSource.Replace("`r", "")))).Substring(0, 8)
            $jobTypeName = "OctoFrontendLibraries.DevServerJob_$jobSourceHash"
            if (-not ($jobTypeName -as [type])) { Add-Type -TypeDefinition $jobSource.Replace("DevServerJob_SourceHash", "DevServerJob_$jobSourceHash") }
            $jobType = $jobTypeName -as [type]
            $job = $jobType::Create()
        }
        catch { Write-JobWarning $_.Exception.GetBaseException().Message }
    }

    # Start demo-app and legacy-demo-app using System.Diagnostics.Process
    # This works correctly both standalone and when called from Start-Job (no console/terminal required)
    function Start-NgServe($project, $port) {
        $psi = [System.Diagnostics.ProcessStartInfo]::new()
        $psi.FileName = $nodeExe
        $psi.Arguments = "`"$ngCli`" serve $project --port $port --configuration $ngConfiguration"
        $psi.WorkingDirectory = $frontendLibsPath
        $psi.UseShellExecute = $false
        $psi.RedirectStandardOutput = $true
        $psi.RedirectStandardError = $true
        # Redirect stdin and close it right after start. Without this the child inherits the
        # stdin handle of the Start-Job host (the job protocol pipe); npx blocked on it before
        # it ever spawned `ng serve` - the servers never came up and the log stayed empty.
        $psi.RedirectStandardInput = $true
        # Windows: the dev servers share this script's console (hidden under Start-Job and octo-devstack, so no window
        # opens), so a CTRL_BREAK or Ctrl+C to it reaches them too; they end and so does the loop below. With a console of
        # their own they kept running, the loop never ended, and a graceful stop (octo-devstack's stack_stop) had to kill
        # the whole tree after its timeout. macOS/Linux ignore the setting.
        $psi.CreateNoWindow = [bool]($IsMacOS -or $IsLinux)

        $proc = [System.Diagnostics.Process]::new()
        $proc.StartInfo = $psi
        $proc.Start() | Out-Null
        # Into the job before anything else, so the processes it starts are in the job too. The caller
        # prints a failure: output of this function would end up in its return value.
        $script:assignError = $null
        $script:registerError = $null
        if ($job -ne [IntPtr]::Zero) {
            try { $jobType::Assign($job, $proc.Handle) }
            catch { $script:assignError = "${project}: $($_.Exception.GetBaseException().Message)" }
        }
        # Recorded at once, with plain statements and .NET calls only (no "+=" on an array either: pwsh 7.4.2
        # raises a pending stop there, 7.6.10 does not), so a stop of the script during the start cannot
        # leave the server unrecorded.
        # Until its line is in this run's own record (its first line is this run's owner line), the server
        # counts as missing from it.
        $script:appendFailed[$proc.Id] = $true
        $script:processes.Add($proc)
        $script:serverTicks[$proc.Id] = $proc.StartTime.ToUniversalTime().Ticks
        try {
            $firstLine = $null
            $check = [System.IO.StreamReader]::new($pidFile)
            try { $firstLine = $check.ReadLine() } finally { $check.Dispose() }
            if ($firstLine -cne $ownerLine) { throw "its first line is not the owner line of this run" }
            [System.IO.File]::AppendAllText($pidFile, "$($proc.Id)|$($script:serverTicks[$proc.Id])" + [System.Environment]::NewLine)
            $script:appendFailed.Remove($proc.Id)
        }
        catch {
            $script:registerError = "${project}: $($_.Exception.GetBaseException().Message)"
        }
        $proc.StandardInput.Close()

        return $proc
    }

    $processes = [System.Collections.Generic.List[object]]::new()
    # Servers the monitor loop could not stop: the cleanup tries again without repeating the line.
    $loopStopFailed = @{}
    # Processes whose line could not be added to this run's record.
    $appendFailed = @{}
    # Set when the try block below ends or fails; without it, the cleanup runs after a stop.
    $tryCompleted = $false
    # Set once this run's owner line is written: only then is the file under the live name this run's own,
    # and only then does the cleanup remove it.
    $ownerWritten = $false
    $projectNames = @("demo-app", "legacy-demo-app")
    $ports = @(4201, 4202)

    # Linux and macOS: the descendants of the servers, PID -> start time as UTC ticks, recorded while
    # they run. Each is also added to the record file, so the next start ends it when this script does
    # not reach its cleanup. A recorded descendant stays recorded after its server has exited.
    $descendants = @{}
    # PID -> start time as UTC ticks of each server, as recorded at its start.
    $serverTicks = @{}
    $descendantReadMs = 2000
    $descendantRead = [System.Diagnostics.Stopwatch]::StartNew()

    # Linux: state and parent PID of a process from /proc/<pid>/stat, the first two fields after the
    # last ')' (the process name before it may contain spaces and parentheses); $null when the file
    # cannot be read (the process is gone). State Z (zombie) or X (dead) means the process has ended.
    function Get-LinuxProcessStat($id) {
        try { $stat = [System.IO.File]::ReadAllText("/proc/$id/stat") } catch { Clear-CaughtError $_; return $null }
        $fields = $stat.Substring($stat.LastIndexOf(')') + 2).Split(' ')
        return @{ State = $fields[0]; ParentId = [int]$fields[1] }
    }

    # PID -> parent PID of every running process, read once. Linux: /proc/<pid>/stat; a process that
    # is gone before its file is read, a zombie and a dead one are skipped. macOS: ps with these two
    # columns only. Throws when the list cannot be read: an exception, an exit code of ps other than 0,
    # or no line that parses.
    function Get-ParentProcessIdMap {
        $parentOf = @{}
        if ($IsLinux) {
            foreach ($dir in [System.IO.Directory]::EnumerateDirectories('/proc')) {
                $name = [System.IO.Path]::GetFileName($dir)
                if ($name -notmatch '^\d+$') { continue }
                $stat = Get-LinuxProcessStat $name
                if (-not $stat -or $stat.State -ceq 'Z' -or $stat.State -ceq 'X') { continue }
                $parentOf[[int]$name] = $stat.ParentId
            }
        }
        else {
            $lines = @(& /bin/ps -A -o 'pid=,ppid=' 2>$null)
            if ($LASTEXITCODE -ne 0) { throw "ps exited with exit code $LASTEXITCODE" }
            foreach ($line in $lines) {
                $pair = "$line".Trim() -split '\s+'
                if ($pair.Count -eq 2 -and $pair[0] -match '^\d+$' -and $pair[1] -match '^\d+$') { $parentOf[[int]$pair[0]] = [int]$pair[1] }
            }
        }
        if ($parentOf.Count -eq 0) { throw "no process in the list" }
        return $parentOf
    }

    # Records every running process whose parent is a running server or an already recorded
    # descendant, down to the last level of one read of the process list. A recorded descendant only
    # counts as a parent while it is the same process (start time); a running process whose PID is
    # recorded for a process that is not the same any more is recorded again with its own start time.
    # A descendant is found only while its parent is a running server or a recorded descendant at one
    # of the reads: one started through a short-lived launcher, or that loses its parent between two
    # reads, is not recorded. When the process list cannot be read, one line says so, once per run.
    $descendantWarned = $false
    $appendWarned = $false
    # The first line of this run's record, read with .NET only.
    function Get-OwnRecordFirstLine {
        $check = [System.IO.StreamReader]::new($pidFile)
        try { return $check.ReadLine() } finally { $check.Dispose() }
    }
    function Add-ServerDescendant {
        # A process found below that started after this moment is not recorded: its PID may have been
        # reused after the list was read.
        $listRead = [DateTime]::UtcNow
        try { $parentOf = Get-ParentProcessIdMap }
        catch {
            if (-not $script:descendantWarned) {
                $script:descendantWarned = $true
                Write-Output "Could not read the process list ($($_.Exception.Message)): the descendants of the dev servers are not recorded"
            }
            return
        }
        $parents = @{}
        foreach ($proc in $processes) {
            if (-not $(try { $proc.HasExited -eq $true } catch { $false })) { $parents[$proc.Id] = $true }
        }
        foreach ($id in @($descendants.Keys)) {
            if ($parentOf.ContainsKey($id) -and (Test-SameProcess $id $descendants[$id]) -is [System.Diagnostics.Process]) { $parents[$id] = $true }
        }
        do {
            $added = 0
            foreach ($id in @($parentOf.Keys)) {
                if ($parents.ContainsKey($id) -or -not $parents.ContainsKey($parentOf[$id])) { continue }
                $found = Get-Process -Id $id -ErrorAction Ignore
                if (-not $found) { continue }
                try { $ticks = $found.StartTime.ToUniversalTime().Ticks } catch { Clear-CaughtError $_; continue }
                if ($ticks -gt $listRead.Ticks) { continue }
                $script:appendFailed[$id] = $true
                $descendants[$id] = $ticks
                $parents[$id] = $true
                try {
                    if ((Get-OwnRecordFirstLine) -cne $ownerLine) { throw "its first line is not the owner line of this run" }
                    [System.IO.File]::AppendAllText($pidFile, "$id|$ticks" + [System.Environment]::NewLine)
                    $script:appendFailed.Remove($id)
                }
                catch {
                    if (-not $script:appendWarned) {
                        $script:appendWarned = $true
                        Write-Output "Could not add descendant PID $id to the record file $pidFile ($($_.Exception.GetBaseException().Message)): it is ended by this run's cleanup only"
                    }
                }
                $added++
            }
        } while ($added -gt 0)
    }

    try {
        # The owner line first, so another run sees that this one is alive. Each server is recorded
        # right after its start (in Start-NgServe), so a failed second start still leaves the first one
        # recorded and reaches the finally block below. It does not replace a file under this name (on Linux
        # and macOS within the limit noted at the move in Write-RecordFile): one put there after the leftover
        # step (a record another start moved back) would lose its entries.
        $ownerLine = "owner|$((Get-Process -Id $PID).StartTime.ToUniversalTime().Ticks)"
        $writeError = Write-RecordFile $pidFile @($ownerLine) -NoReplace
        $ownerWritten = -not $writeError
        foreach ($note in $recordNotes) { Write-Output $note }
        $recordNotes.Clear()
        if ($writeError) {
            Write-Output "ERROR: Could not write the record file $pidFile ($writeError), not starting the dev servers"
            $tryCompleted = $true; exit 1
        }
        for ($i = 0; $i -lt $projectNames.Count; $i++) {
            Write-Host "Starting $($projectNames[$i]) on https://localhost:$($ports[$i])" -ForegroundColor Cyan
            $null = Start-NgServe $projectNames[$i] $ports[$i]
            if ($assignError) { Write-JobWarning $assignError }
            if ($registerError) { Write-Output "Could not add $registerError to the record file $pidFile" }
        }

        # One pending ReadLineAsync per stream. Each pass forwards every line that arrives within
        # 20 ms per stream (bursts and a server's last lines before it exits included) and then
        # waits in Start-Sleep, so a pipeline stop (Stop-Octo, Ctrl+C) interrupts it there and
        # reaches the finally block. The blocking EndOfStream/Peek reads used before could not be
        # interrupted while the servers were silent: Start-Octo's StopJob() then hung on this job
        # and the servers survived it.
        $readers = @()
        for ($i = 0; $i -lt $processes.Count; $i++) {
            foreach ($stream in @($processes[$i].StandardOutput, $processes[$i].StandardError)) {
                $readers += @{ Name = $projectNames[$i]; Stream = $stream; Pending = $stream.ReadLineAsync() }
            }
        }

        # After both servers have exited, a child of a server can still hold a pipe open, silent or
        # writing. The drain therefore has a time limit, counted from the moment the loop first sees
        # both servers exited: at the start of a pass, or after a forwarded line, so a child that keeps
        # writing cannot hold a pass. When the script ends because one server exited on its own (below),
        # the drain starts with that decision instead. The limit is checked after each line and at the
        # end of each pass, so it can be passed by one 20 ms wait per open stream, and on Linux and macOS
        # by one read of the process list at the start of a pass (below). As soon as one server
        # has exited, each stream gets at most $turnLimitMs per pass, so a stream that keeps writing
        # neither hides the last lines of the others nor holds the pass away from the exit check below.
        # While both servers run, a turn has no such limit. HasExited of both servers is read after each
        # forwarded line and once per pass for the exit check. Only a server whose HasExited reads $true
        # counts as exited; one whose state cannot be read counts as running.
        $drainLimitMs = 2000
        $turnLimitMs = 100
        $drain = $null

        # The dev servers only make sense together, so the script ends when one of them exits on its
        # own. Its exit code tells a caller that reads it (octo-devstack) a failure from a clean end;
        # Start-Octo reacts to the end of the script. Each pass, after forwarding, looks at the servers
        # until it has judged their exits once:
        # - A stop of the script ends both servers with the stop exit code of the platform: Windows
        #   0xC000013A (Ctrl+C, CTRL_BREAK, closed console window), Linux and macOS 128 + the signal
        #   (129 SIGHUP, 130 SIGINT, 143 SIGTERM). When both have exited with one of these codes, that
        #   is a stop, whoever sent the signal: nothing is reported and the script ends as before.
        # - One server can also get such a signal alone. A stop exit code therefore counts as a stop
        #   only when the other server has exited too by the first pass that runs after the stop grace,
        #   counted from the pass that first saw the exit. The grace is checked once per pass, so a
        #   second exit between the end of the grace and that pass still counts as a stop; at a real
        #   stop the two exits lie well below it. When one server needs longer than the stop grace to
        #   exit at a stop, the first one is reported.
        # - Any other exit code (also 0), or a stop exit code with the other server still running after
        #   the stop grace, ends the script: each server that has exited gets one line with its exit
        #   code, a server still running is stopped by the script (a "Stopping" line, no line with an
        #   exit code for it), the drain forwards the last lines (they can follow the report), and the
        #   script ends with exit code 1 when a reported exit code is not 0, else with 0.
        # A stop that reaches the script first (Stop-Octo, Ctrl+C in a Windows console) goes straight to
        # the finally block below, which reports nothing.
        $stopExitCodes = if ($onWindows) { @(-1073741510) } else { @(129, 130, 143) }
        $stopGraceMs = 2000
        $stopGrace = $null
        $exitsJudged = $false
        $serverExitCode = $null
        while ($true) {
            # Linux and macOS: one read of the process list per pass, at most every $descendantReadMs.
            if (-not $onWindows -and $descendantRead.ElapsedMilliseconds -ge $descendantReadMs) {
                Add-ServerDescendant
                $descendantRead.Restart()
            }
            if (-not $drain -and @(@($processes.HasExited) -eq $true).Count -eq $processes.Count) { $drain = [System.Diagnostics.Stopwatch]::StartNew() }

            # Forward every complete line; a null line is the end of that stream.
            foreach ($reader in $readers) {
                $turn = [System.Diagnostics.Stopwatch]::StartNew()
                while ($reader.Pending -and ($reader.Pending.IsCompleted -or [System.Threading.Tasks.Task]::WaitAny([System.Threading.Tasks.Task[]]@($reader.Pending), 20) -ge 0)) {
                    $line = if ($reader.Pending.IsFaulted -or $reader.Pending.IsCanceled) { $null } else { $reader.Pending.Result }
                    if ($null -eq $line) { $reader.Pending = $null; break }
                    if ($line) { Write-Output "[$($reader.Name)] $line" }
                    $reader.Pending = $reader.Stream.ReadLineAsync()
                    $exitedNow = @(@($processes.HasExited) -eq $true).Count
                    if (-not $drain -and $exitedNow -eq $processes.Count) { $drain = [System.Diagnostics.Stopwatch]::StartNew() }
                    if ($drain -and $drain.ElapsedMilliseconds -ge $drainLimitMs) { break }
                    if ($exitedNow -gt 0 -and $turn.ElapsedMilliseconds -ge $turnLimitMs) { break }
                }
            }

            if (-not $exitsJudged) {
                # One read of HasExited per server, so the servers reported and the servers stopped below
                # are told apart from the same state.
                $exited = @(foreach ($proc in $processes) { try { $proc.HasExited -eq $true } catch { $false } })
                $exitCodes = @(for ($i = 0; $i -lt $processes.Count; $i++) { if ($exited[$i]) { $processes[$i].ExitCode } else { $null } })
                $exitedCount = @($exited -eq $true).Count
                $failed = @(for ($i = 0; $i -lt $processes.Count; $i++) { if ($exited[$i] -and $exitCodes[$i] -notin $stopExitCodes) { $i } }).Count -gt 0
                $endScript = $false
                if ($failed) { $endScript = $true }
                elseif ($exitedCount -eq $processes.Count) { $exitsJudged = $true }
                elseif ($exitedCount -gt 0) {
                    if (-not $stopGrace) { $stopGrace = [System.Diagnostics.Stopwatch]::StartNew() }
                    elseif ($stopGrace.ElapsedMilliseconds -ge $stopGraceMs) { $endScript = $true }
                }
                if ($endScript) {
                    $exitsJudged = $true
                    $serverExitCode = 0
                    $stillRunning = @()
                    for ($i = 0; $i -lt $processes.Count; $i++) {
                        if ($exited[$i]) {
                            $code = $exitCodes[$i]
                            $text = "$($projectNames[$i]) exited with exit code $code"
                            if ($code -lt 0) { $text += " ($('0x{0:X8}' -f $code))" }
                            if ($code -ne 0) { $text = "ERROR: $text"; $serverExitCode = 1 }
                            Write-Output $text
                        }
                        else { $stillRunning += $i }
                    }
                    foreach ($i in $stillRunning) {
                        Write-Output "Stopping $($projectNames[$i]): the dev servers run only together"
                        try { $processes[$i].Kill($true) }
                        catch {
                            $loopStopFailed[$processes[$i].Id] = $true
                            Write-Output "Could not stop PID $($processes[$i].Id): $($_.Exception.Message)"
                        }
                    }
                    # The drain forwards the last lines; started here, a server that could not be stopped
                    # cannot hold the loop beyond the drain limit.
                    if (-not $drain) { $drain = [System.Diagnostics.Stopwatch]::StartNew() }
                }
            }

            if ($drain) {
                # The pipes may still hold the servers' last lines: keep forwarding until every stream
                # has reported its end and every server has exited, or the time limit is reached; a cut
                # drain says so, and a server the script could not stop is named instead of the closing line.
                $streamsOpen = @($readers | Where-Object { $null -ne $_.Pending }).Count
                $remainingMs = $drainLimitMs - $drain.ElapsedMilliseconds
                $running = @(for ($i = 0; $i -lt $processes.Count; $i++) {
                        if (-not $(try { $processes[$i].HasExited -eq $true } catch { $false })) { "$($projectNames[$i]) (PID $($processes[$i].Id))" }
                    })
                if (($streamsOpen -eq 0 -and $running.Count -eq 0) -or $remainingMs -le 0) {
                    if ($streamsOpen -gt 0) {
                        Write-Output "Stopped forwarding at the $drainLimitMs ms drain limit: $streamsOpen of $($readers.Count) output streams still open (held by another process, such as a child of a server)."
                    }
                    if ($running.Count -eq 0) { Write-Output "All processes have exited." }
                    else { Write-Output "Still running at the end of the drain: $($running -join ', ')" }
                    break
                }
                Start-Sleep -Milliseconds ([math]::Min(50, $remainingMs))
                continue
            }

            Start-Sleep -Milliseconds 500
        }
        $tryCompleted = $true
    }
    catch {
        # A failed start or a failure in the monitor loop; Ctrl+C does not come through here.
        $tryCompleted = $true
        Write-Output "ERROR: $($_.Exception.Message)"
        exit 1
    }
    finally {
        # After a console Ctrl+C the pipeline is stopped, and the first Write-Output in this block ends
        # it. Every step therefore runs first; the messages are collected and written at the very end.
        $messages = [System.Collections.Generic.List[string]]::new()
        $cleanupBegan = [DateTime]::UtcNow
        $jobTerminateTried = $false
        $jobCloseTried = $false
        $cleanupCompleted = $false
        # What finally happened to the live record, when that needs a line; added by the inner finally.
        $liveState = $null
        # The servers and recorded descendants whose stop attempt this cleanup has made (added right after
        # the attempt returned or threw, so the inner finally tries again every one a stop cut before that).
        # A recorded descendant whose start time could not be read is added at its first check too, without a
        # stop attempt: a stop during the wait below leaves it in the record this cleanup wrote first, or in the
        # live record when that write failed, for the next start.
        $triedServers = [System.Collections.Generic.HashSet[int]]::new()
        $triedDescendants = [System.Collections.Generic.HashSet[int]]::new()
        # The work runs in an inner try, from its first line on: a stop that arrives during the cleanup
        # (after a normal end) cuts it, and the inner finally, which a stop that arrived during the inner
        # try does not cut, still ends every pending server and recorded descendant that is still the same
        # process, terminates and closes the job and writes the messages. A stop that arrives only while the
        # inner finally runs (the inner try ended normally) cuts that finally at its next command; the
        # record files are complete by then, some lines can be missing.
        try {
            Write-Host "Stopping servers..." -ForegroundColor Yellow
            # First every recorded process (the servers with the start time recorded at their start, the
            # recorded descendants) goes into a new record named as ended, without the owner line, so a
            # later start in this or another PowerShell process ends what this cleanup leaves behind. The
            # live record is removed only after that file was written; when it cannot be written, the live
            # record stays until the write of the kept processes below.
            $recordedTicks = @{}
            foreach ($id in $serverTicks.Keys) { $recordedTicks[$id] = $serverTicks[$id] }
            foreach ($id in $descendants.Keys) { $recordedTicks[$id] = $descendants[$id] }
            $endedFile = Join-Path $pidDir "octo-start-$PID-ended-$([DateTime]::UtcNow.Ticks).pids"
            $endedWritten = $false
            $firstWriteFailed = $false
            $liveRemoveTried = $false
            if ($recordedTicks.Count -gt 0) {
                $writeError = Write-RecordFile $endedFile @(foreach ($id in $recordedTicks.Keys) { "$id|$($recordedTicks[$id])" }) -NoReplace
                if ($writeError) {
                    $firstWriteFailed = $true
                    $messages.Add("Could not write the record file ${endedFile} ($writeError)")
                    $liveState = "The record file $pidFile is left as it is"
                }
                else { $endedWritten = $true }
            }
            # A file under the live name that this run did not write (its owner-line write failed) is left
            # for a later start.
            if (-not $ownerWritten) { $liveRemoveTried = $true }
            elseif ($endedWritten -or $recordedTicks.Count -eq 0) {
                $liveRemoveTried = $true
                $removeError = Invoke-RecordRemoval $pidFile
                if ($removeError) { $messages.Add("Could not remove the record file $pidFile ($removeError)") }
            }
            foreach ($proc in $processes) {
                if (-not $proc.HasExited) {
                    try { $proc.Kill($true) }
                    catch { if (-not $loopStopFailed.Contains($proc.Id)) { $messages.Add("Could not stop PID $($proc.Id): $($_.Exception.Message)") } }
                }
                [void]$triedServers.Add($proc.Id)
            }
            # Then the descendants of both servers, also those of a server that exited before. Windows: the
            # job object is terminated. Linux and macOS: each recorded descendant that is still the same
            # process (start time) is ended with its process tree; a process that now runs under a recorded
            # PID but started at another time is left alone. One whose start time cannot be read is not ended
            # then; the wait below checks it again in every pass, at most $cleanupWaitMs long.
            $ending = @($processes)
            $unknownIds = [System.Collections.Generic.List[int]]::new()
            if ($job -ne [IntPtr]::Zero) {
                $jobTerminateTried = $true
                try { $jobType::Terminate($job) }
                catch { $messages.Add("Could not terminate the job object of the dev servers: $($_.Exception.GetBaseException().Message)") }
            }
            foreach ($id in @($descendants.Keys)) {
                $descendant = Test-SameProcess $id $descendants[$id]
                if ($descendant -is [System.Diagnostics.Process]) {
                    try { $descendant.Kill($true) } catch { $messages.Add("Could not stop PID ${id}: $($_.Exception.Message)") }
                    $ending += $descendant
                }
                elseif ($descendant -is [string]) { $unknownIds.Add($id) }
                [void]$triedDescendants.Add($id)
            }
            # Wait at most $cleanupWaitMs until none of these processes runs (Linux: a process in state Z or
            # X, or without a /proc/<pid> entry, has ended, while one whose stat file cannot be read but whose
            # entry is there still counts as running; macOS: a zombie, which HasExited does not see because it
            # still answers kill(pid, 0), has ended) and, on Windows, no process is left in the job. In every pass
            # each recorded descendant whose start time could not be read is checked again: gone or another
            # process by now, it is dropped without a line; readable and the same process, it is ours and still
            # running, so it is ended with its tree and waited for like the others; still unreadable, it stays
            # open, so the wait then lasts the whole $cleanupWaitMs. One still unreadable after the wait is kept
            # in the record with its recorded start time, with one line.
            # The processes that still run then are kept for the next start, which ends them before it
            # checks the ports: the ended record is written again with them, each with the start time this
            # script recorded, and one line names exactly these PIDs; when no process is kept, the ended
            # record is removed. A process of the job this script did not record is kept only when its
            # start time, read once, lies before the cleanup began (a PID reused after that belongs to a
            # later process); one still running that is not kept gets a line of its own. When the first
            # write failed, this write goes to a new ended record (a file with that name is not replaced),
            # and the live record is removed once that record is written; when it cannot be written either,
            # the live record is marked as ended (below).
            # When the processes of the job cannot be read, every recorded process is kept, and the line
            # names those that still run.
            $cleanupWaitMs = 2000
            $cleanupWait = [System.Diagnostics.Stopwatch]::StartNew()
            $jobUnreadable = $null
            $jobStarted = @{}
            while ($true) {
                # PID -> start ticks to keep, or $null for a process that still runs but is not kept.
                $remaining = @{}
                foreach ($id in @($unknownIds)) {
                    $again = Test-SameProcess $id $descendants[$id]
                    if ($again -is [string]) { continue }
                    [void]$unknownIds.Remove($id)
                    if ($again -is [System.Diagnostics.Process]) {
                        try { $again.Kill($true) } catch { $messages.Add("Could not stop PID ${id}: $($_.Exception.Message)") }
                        $ending += $again
                    }
                }
                foreach ($proc in $ending) {
                    $ended = $(try { $proc.HasExited -eq $true } catch { $false }) -or (($IsLinux -or $IsMacOS) -and (Test-ProcessGone $proc))
                    if (-not $ended) { $remaining[$proc.Id] = $recordedTicks[$proc.Id] }
                }
                if ($job -ne [IntPtr]::Zero) {
                    try { $jobProcessIds = $jobType::ProcessIds($job) }
                    catch { $jobUnreadable = $_.Exception.GetBaseException().Message; break }
                    foreach ($id in $jobProcessIds) {
                        if ($remaining.Contains($id)) { continue }
                        if ($recordedTicks.Contains($id)) { $remaining[$id] = $recordedTicks[$id]; continue }
                        if (-not $jobStarted.Contains($id)) {
                            $found = Get-Process -Id $id -ErrorAction Ignore
                            $jobStarted[$id] = if ($found) { try { $found.StartTime.ToUniversalTime() } catch { Clear-CaughtError $_; $null } } else { $null }
                        }
                        $started = $jobStarted[$id]
                        $remaining[$id] = if ($started -and $started -lt $cleanupBegan) { $started.Ticks } else { $null }
                    }
                }
                if (($remaining.Count -eq 0 -and $unknownIds.Count -eq 0) -or $cleanupWait.ElapsedMilliseconds -ge $cleanupWaitMs) { break }
                Start-Sleep -Milliseconds 50
            }
            if ($jobUnreadable) {
                $messages.Add("Could not read the processes of the job object of the dev servers ($jobUnreadable): every recorded process is kept for the next start")
                # Written: every recorded process; named in the line: those of them that still run.
                $runningIds = @($remaining.Keys)
                $keptIds = @($recordedTicks.Keys | Sort-Object)
                $remaining = $recordedTicks
                $otherIds = @()
            }
            else {
                $keptIds = @($remaining.Keys | Where-Object { $null -ne $remaining[$_] } | Sort-Object)
                $runningIds = $keptIds
                $otherIds = @($remaining.Keys | Where-Object { $null -eq $remaining[$_] } | Sort-Object)
            }
            foreach ($id in $unknownIds) { $remaining[$id] = $recordedTicks[$id] }
            $keptIds = @(@($keptIds) + @($unknownIds) | Sort-Object -Unique)
            $runningIds = @(@($runningIds) + @($unknownIds) | Sort-Object -Unique)
            $keptWritten = $false
            if ($keptIds.Count -gt 0) {
                $keptFile = if ($endedWritten) { $endedFile } else { Join-Path $pidDir ("octo-start-{0}-ended-{1}.pids" -f $PID, [DateTime]::UtcNow.Ticks) }
                $writeError = Write-RecordFile $keptFile @(foreach ($id in $keptIds) { "$id|$($remaining[$id])" }) -NoReplace:(-not $endedWritten)
                if ($writeError) {
                    $suffix = if ($endedWritten) { ': it keeps every recorded process' } else { '' }
                    $messages.Add("Could not write the record file ${keptFile} ($writeError)$suffix")
                    # Both writes of an ended record failed: the live record, which keeps the recorded processes,
                    # is marked as ended, so a start from another PowerShell process handles it while this one runs.
                    if ($firstWriteFailed -and -not $liveRemoveTried) {
                        $markError = Invoke-RecordEndMark $pidFile
                        if ($markError) { $liveState = "Could not mark the record file $pidFile as ended ($markError): it is left as it is" }
                        else { $liveState = "The record file $pidFile keeps the recorded processes and is marked as ended" }
                    }
                }
                else { $keptWritten = $true; $endedWritten = $true }
            }
            elseif ($endedWritten) {
                $removeError = Invoke-RecordRemoval $endedFile
                if ($removeError) { $messages.Add("Could not remove the record file $endedFile ($removeError)") }
            }
            # After a failed first write the live record goes once nothing depends on it any more: the kept
            # processes are in an ended record now, or none is kept.
            if (-not $liveRemoveTried -and ($keptWritten -or $keptIds.Count -eq 0)) {
                $removeError = Invoke-RecordRemoval $pidFile
                if ($removeError) { $messages.Add("Could not remove the record file $pidFile ($removeError)") }
                $liveState = $null
                $liveRemoveTried = $true
            }
            # Without the write of the kept processes, the processes kept are those in a record file: in the
            # ended record every recorded process; in the live record (both writes failed) every recorded
            # process whose line could be added to it. Any other still running process is not kept.
            $unwrittenIds = @()
            if (-not $keptWritten) {
                $inFile = if ($endedWritten) { { $recordedTicks.Contains($args[0]) } }
                elseif (-not $liveRemoveTried -and [System.IO.File]::Exists($pidFile)) { { $recordedTicks.Contains($args[0]) -and -not $appendFailed.Contains($args[0]) } }
                else { { $false } }
                $unwrittenIds = @($runningIds | Where-Object { -not (& $inFile $_) })
                $runningIds = @($runningIds | Where-Object { & $inFile $_ })
            }
            $keptUnknown = @($runningIds | Where-Object { $unknownIds.Contains($_) })
            $runningIds = @($runningIds | Where-Object { -not $unknownIds.Contains($_) })
            if ($runningIds.Count -gt 0) { $messages.Add("Still running after the cleanup, kept in the record file for the next start: PID $(@($runningIds | Sort-Object) -join ', ')") }
            if ($keptUnknown.Count -gt 0) { $messages.Add("Kept in the record file for the next start, its start time cannot be read: PID $(@($keptUnknown | Sort-Object) -join ', ')") }
            if ($unwrittenIds.Count -gt 0) { $messages.Add("Still running after the cleanup, not kept (the record file could not be written): PID $(@($unwrittenIds | Sort-Object) -join ', ')") }
            if ($otherIds.Count -gt 0) { $messages.Add("Still running after the cleanup, not kept (its start time cannot be read or is later than the cleanup): PID $($otherIds -join ', ')") }
            if ($job -ne [IntPtr]::Zero) {
                $jobCloseTried = $true
                try { $jobType::Close($job) }
                catch { $messages.Add("Could not close the job object of the dev servers: $($_.Exception.GetBaseException().Message)") }
            }
            $cleanupCompleted = $true
        }
        finally {
            # Only the steps the cut inner part did not reach, in this order: the servers not tried, the
            # job's termination, the recorded descendants not tried that are still the same process, the
            # job's close; then the record state and the messages.
            foreach ($pendingServer in $processes) {
                if ($triedServers.Contains($pendingServer.Id)) { continue }
                if (-not $(try { $pendingServer.HasExited -eq $true } catch { $false })) {
                    try { $pendingServer.Kill($true) }
                    catch { if (-not $loopStopFailed.Contains($pendingServer.Id)) { $messages.Add("Could not stop PID $($pendingServer.Id): $($_.Exception.Message)") } }
                }
            }
            if ($job -ne [IntPtr]::Zero -and -not $jobTerminateTried) {
                try { $jobType::Terminate($job) } catch { $messages.Add("Could not terminate the job object of the dev servers: $($_.Exception.GetBaseException().Message)") }
            }
            foreach ($id in @($descendants.Keys | Where-Object { -not $triedDescendants.Contains($_) })) {
                $recordedDescendant = Test-SameProcess $id $descendants[$id]
                if ($recordedDescendant -isnot [System.Diagnostics.Process]) { continue }
                try { $recordedDescendant.Kill($true) } catch { $messages.Add("Could not stop PID ${id}: $($_.Exception.Message)") }
            }
            if ($job -ne [IntPtr]::Zero -and -not $jobCloseTried) {
                try { $jobType::Close($job) }
                catch { $messages.Add("Could not close the job object of the dev servers: $($_.Exception.GetBaseException().Message)") }
            }
            if ($liveState) { $messages.Add($liveState) }
            foreach ($note in $recordNotes) { $messages.Add($note) }
            # After a console Ctrl+C the stopped pipeline drops output written with Write-Output (the first
            # such line even ends this block), so after a stop the messages also go to the host, which still
            # shows them. Under Start-Octo's StopJob the Write-Output lines below still reach the log.
            if (-not $tryCompleted -or -not $cleanupCompleted) { foreach ($message in $messages) { Write-Host $message } }
            Write-Host "Servers stopped." -ForegroundColor Yellow
            foreach ($message in $messages) { Write-Output $message }
        }
    }
}
finally {
    Pop-Location
}

# Set only when the monitor loop above ended the script because a dev server exited on its own.
if ($null -ne $serverExitCode) { exit $serverExitCode }
