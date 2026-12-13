# Deploys the API to Cloud Run and the frontend to Firebase Hosting.
# Safe to run again for every update. See README.md in this folder.
. "$PSScriptRoot\common.ps1"
# Run on Node 22: on Windows with Node 24 the Firebase CLI crashes as it exits
$Firebase = '--yes', '-p', 'node@22', '-p', 'firebase-tools@15.39.0', 'firebase'

$settings = Read-Settings
Assert-Settings $settings @('GCP_PROJECT_ID', 'DATABASE_URL', 'SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'FROM_EMAIL', 'ADMIN_EMAIL')
$project = $settings['GCP_PROJECT_ID']
Assert-Ready $project
$siteUrl = if ($settings['FRONTEND_URL']) { $settings['FRONTEND_URL'].TrimEnd('/') } else { "https://$project.web.app" }

Write-Host "`n== Enabling services"
Invoke-Checked {
    gcloud.cmd services enable run.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com iam.googleapis.com firebase.googleapis.com firebasehosting.googleapis.com
} 'enable services'
$serviceAccount = Initialize-ServiceAccount 'ows-backend' $project
Initialize-ImageRepository

Write-Host "`n== Secrets"
# Stores a value only if it changed, keeping one active version of each secret
# (Secret Manager allows 6 for free). An empty value keeps what is stored.
function Set-Secret {
    param([string]$Name, [string]$Value)
    if (-not (Test-Command { gcloud.cmd secrets describe $Name })) {
        Invoke-Checked { gcloud.cmd secrets create $Name --replication-policy=automatic } "create secret $Name"
    }
    Invoke-Checked {
        gcloud.cmd secrets add-iam-policy-binding $Name "--member=serviceAccount:$serviceAccount" --role=roles/secretmanager.secretAccessor '--format=none'
    } "grant access to $Name"

    $hasVersion = Test-Command { gcloud.cmd secrets versions describe latest "--secret=$Name" }
    if ($hasVersion) {
        if (-not $Value) { return }
        $current = gcloud.cmd secrets versions access latest "--secret=$Name"
        if ($current -ceq $Value) { return }
    }
    $file = Write-TempFile $Value
    try {
        Invoke-Checked { gcloud.cmd secrets versions add $Name "--data-file=$file" } "store secret $Name"
    } finally {
        Remove-Item $file -Force
    }
}

Set-Secret 'ows-database-url' $settings['DATABASE_URL']
Set-Secret 'ows-smtp-pass' $settings['SMTP_PASS']
$jwtSecret = ''
if (-not (Test-Command { gcloud.cmd secrets versions describe latest --secret=ows-jwt-secret })) {
    $bytes = New-Object byte[] 48
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    $rng.GetBytes($bytes)
    $jwtSecret = [Convert]::ToBase64String($bytes)
}
Set-Secret 'ows-jwt-secret' $jwtSecret

Write-Host "`n== Building the API"
$image = Publish-Image 'backend' (Join-Path $RepoRoot 'backend') $project

$variables = [ordered]@{
    NODE_ENV            = 'production'
    DATABASE_SSL_VERIFY = 'true'
    DATABASE_POOL_MAX   = '5'
    FRONTEND_URL        = $siteUrl
    ADMIN_EMAIL         = $settings['ADMIN_EMAIL']
    SMTP_HOST           = $settings['SMTP_HOST']
    SMTP_PORT           = $settings['SMTP_PORT']
    SMTP_SECURE         = $(if ($settings['SMTP_SECURE']) { $settings['SMTP_SECURE'] } else { 'false' })
    SMTP_USER           = $settings['SMTP_USER']
    FROM_EMAIL          = $settings['FROM_EMAIL']
    FROM_NAME           = $(if ($settings['FROM_NAME']) { $settings['FROM_NAME'] } else { 'One Word Story' })
    # Firebase Hosting and Google's front end
    TRUST_PROXY_HOPS    = '2'
}
$variablesFile = Write-TempFile ($variables | ConvertTo-Json) '.yaml'
try {
    Write-Host "`n== Database migrations"
    Invoke-Checked {
        gcloud.cmd run jobs deploy ows-migrate "--image=$image" "--region=$Region" "--service-account=$serviceAccount" "--env-vars-file=$variablesFile" '--set-secrets=DATABASE_URL=ows-database-url:latest' --command=node --args=src/utils/migrate.js --max-retries=1 --task-timeout=120s
    } 'deploy migration job'
    Invoke-Checked { gcloud.cmd run jobs execute ows-migrate "--region=$Region" --wait } 'run migrations'

    Write-Host "`n== Deploying the API"
    Invoke-Checked {
        gcloud.cmd run deploy ows-backend "--image=$image" "--region=$Region" "--service-account=$serviceAccount" "--env-vars-file=$variablesFile" '--set-secrets=DATABASE_URL=ows-database-url:latest,JWT_SECRET=ows-jwt-secret:latest,SMTP_PASS=ows-smtp-pass:latest' --allow-unauthenticated --min-instances=0 --max-instances=1 --concurrency=40 --cpu=1 --memory=512Mi --cpu-throttling --timeout=30s
    } 'deploy API'
} finally {
    Remove-Item $variablesFile -Force
}

# Old secret versions are only removed once the new revision is running
foreach ($name in 'ows-database-url', 'ows-smtp-pass', 'ows-jwt-secret') {
    $versions = @(gcloud.cmd secrets versions list $name '--filter=state=ENABLED' '--sort-by=~createTime' '--format=value(name)')
    foreach ($version in ($versions | Select-Object -Skip 1)) {
        Invoke-Checked { gcloud.cmd secrets versions destroy $version "--secret=$name" --quiet } "remove old version of $name"
    }
}

Write-Host "`n== Building and deploying the frontend"
$env:VITE_API_URL = '/api'
$env:VITE_SITE_URL = $siteUrl
$env:VITE_ADMIN_EMAIL = $settings['ADMIN_EMAIL']
Push-Location (Join-Path $RepoRoot 'frontend')
try {
    Invoke-Checked { npm.cmd ci } 'install frontend packages'
    Invoke-Checked { npm.cmd run build } 'build frontend'
} finally { Pop-Location }

Push-Location $RepoRoot
try {
    $ErrorActionPreference = 'Continue'
    $json = (npx.cmd @Firebase hosting:sites:list --project $project --json 2>$null) -join "`n"
    $listed = $LASTEXITCODE -eq 0
    $ErrorActionPreference = 'Stop'
    if (-not $listed) { throw 'Could not list hosting sites. See the sign-in step in README.md.' }
    if (-not @(($json | ConvertFrom-Json).result.sites).Count) {
        Invoke-Checked { npx.cmd @Firebase hosting:sites:create $project --project $project --non-interactive } 'create hosting site. Is Firebase added to the project? See step 1 in README.md'
    }
    Invoke-Checked { npx.cmd @Firebase deploy --only hosting --project $project --non-interactive } 'deploy frontend'
} finally { Pop-Location }

Write-Host "`n== Checking the live site"
$page = Invoke-WebRequest "https://$project.web.app/" -UseBasicParsing
if ($page.StatusCode -ne 200) { throw 'The site did not load.' }
$status = 0
try { $status = (Invoke-WebRequest "https://$project.web.app/api/auth/me" -UseBasicParsing).StatusCode }
catch { if ($_.Exception.Response) { $status = [int]$_.Exception.Response.StatusCode } }
if ($status -ne 401) { throw "The API returned $status instead of 401 for a signed-out visitor." }
Write-Host "Live at $siteUrl" -ForegroundColor Green
