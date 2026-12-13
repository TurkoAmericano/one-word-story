# Shared helpers for the GCP scripts. Works in Windows PowerShell 5.1.
$ErrorActionPreference = 'Stop'

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
# Belgium: close to the Neon database in London, at Cloud Run's lower price tier.
# Must match the region in firebase.json.
$Region = 'europe-west1'
$Registry = "$Region-docker.pkg.dev"

# Runs a command and stops the script if it fails
function Invoke-Checked {
    param([scriptblock]$Command, [string]$What)
    $ErrorActionPreference = 'Continue'
    & $Command | Out-Host
    if ($LASTEXITCODE -ne 0) { throw "Failed: $What (exit code $LASTEXITCODE)" }
}

# Returns whether a command succeeds, hiding its output
function Test-Command {
    param([scriptblock]$Command)
    $ErrorActionPreference = 'Continue'
    & $Command 2>&1 | Out-Null
    return ($LASTEXITCODE -eq 0)
}

function Write-TempFile {
    param([string]$Content, [string]$Extension = '.txt')
    $path = Join-Path ([IO.Path]::GetTempPath()) ([Guid]::NewGuid().ToString() + $Extension)
    # No byte order mark and no trailing newline: both would corrupt secrets
    [IO.File]::WriteAllText($path, $Content, (New-Object Text.UTF8Encoding $false))
    return $path
}

function Read-Settings {
    $path = Join-Path $PSScriptRoot '.env'
    if (-not (Test-Path $path)) { throw "Missing $path. Copy .env.example to .env and fill it in." }
    $settings = @{}
    foreach ($line in [IO.File]::ReadAllLines($path)) {
        if ($line -match '^\s*([A-Z_]+)\s*=\s*(.*?)\s*$') {
            $name = $Matches[1]
            $settings[$name] = $Matches[2] -replace '^(["''])(.*)\1$', '$2'
        }
    }
    return $settings
}

function Assert-Settings {
    param([hashtable]$Settings, [string[]]$Names)
    $missing = @($Names | Where-Object { -not $Settings[$_] })
    if ($missing.Count) { throw "Fill in these values in deploy/gcp/.env: $($missing -join ', ')" }
}

function Assert-Ready {
    param([string]$ProjectId)
    foreach ($tool in 'gcloud.cmd', 'docker', 'npm.cmd') {
        if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) { throw "$tool is not installed or not on PATH." }
    }
    if (-not (Test-Command { docker info })) { throw 'Docker is not running. Start Docker Desktop.' }
    $env:CLOUDSDK_CORE_PROJECT = $ProjectId
    $env:CLOUDSDK_CORE_DISABLE_PROMPTS = '1'
    if (-not (Test-Command { gcloud.cmd projects describe $ProjectId })) {
        throw "Cannot open project $ProjectId. Run 'gcloud auth login' and check the project ID."
    }
    $billing = gcloud.cmd billing projects describe $ProjectId '--format=value(billingEnabled)'
    if ($billing -ne 'True') { throw "Project $ProjectId has no active billing account linked." }
}

function Initialize-ServiceAccount {
    param([string]$Name, [string]$ProjectId)
    $email = "$Name@$ProjectId.iam.gserviceaccount.com"
    if (-not (Test-Command { gcloud.cmd iam service-accounts describe $email })) {
        Invoke-Checked { gcloud.cmd iam service-accounts create $Name } "create service account $Name"
        # New accounts take a few seconds to become usable
        Start-Sleep -Seconds 15
    }
    return $email
}

function Initialize-ImageRepository {
    if (-not (Test-Command { gcloud.cmd artifacts repositories describe ows "--location=$Region" })) {
        Invoke-Checked { gcloud.cmd artifacts repositories create ows --repository-format=docker "--location=$Region" } 'create image repository'
    }
    # Old images would use up the 0.5 GB of free storage
    Invoke-Checked {
        gcloud.cmd artifacts repositories set-cleanup-policies ows "--location=$Region" "--policy=$PSScriptRoot\cleanup-policy.json" --no-dry-run
    } 'set image cleanup policy'
    Invoke-Checked { gcloud.cmd auth configure-docker $Registry --quiet } 'configure Docker login'
}

function Publish-Image {
    param([string]$Name, [string]$Source, [string]$ProjectId)
    $image = "$Registry/$ProjectId/ows/${Name}:$(Get-Date -Format 'yyyyMMdd-HHmmss')"
    Invoke-Checked { docker build --platform linux/amd64 --provenance=false -t $image $Source } "build $Name image"
    Invoke-Checked { docker push $image } "push $Name image"
    return $image
}
