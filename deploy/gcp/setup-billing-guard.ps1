# Creates a budget that disconnects billing from the project when it is passed.
# THIS TAKES THE SITE OFFLINE when triggered. See README.md in this folder.
. "$PSScriptRoot\common.ps1"

$settings = Read-Settings
Assert-Settings $settings @('GCP_PROJECT_ID', 'BUDGET_AMOUNT', 'WARNING_AMOUNT')
$budget = [decimal]$settings['BUDGET_AMOUNT']
$warning = [decimal]$settings['WARNING_AMOUNT']
if ($warning -le 0 -or $warning -ge $budget) { throw 'WARNING_AMOUNT must be above 0 and below BUDGET_AMOUNT.' }
$warningPercent = ($warning / $budget).ToString('0.####', [Globalization.CultureInfo]::InvariantCulture)
$project = $settings['GCP_PROJECT_ID']
Assert-Ready $project

Invoke-Checked {
    gcloud.cmd services enable run.googleapis.com artifactregistry.googleapis.com iam.googleapis.com pubsub.googleapis.com cloudbilling.googleapis.com billingbudgets.googleapis.com cloudresourcemanager.googleapis.com
} 'enable services'
$guardAccount = Initialize-ServiceAccount 'ows-billing-guard' $project
$pushAccount = Initialize-ServiceAccount 'ows-budget-push' $project
Initialize-ImageRepository

Invoke-Checked {
    gcloud.cmd projects add-iam-policy-binding $project "--member=serviceAccount:$guardAccount" --role=roles/billing.projectManager --condition=None '--format=none'
} 'allow the guard to disconnect billing'

$image = Publish-Image 'billing-guard' (Join-Path $PSScriptRoot 'billing-guard') $project
Invoke-Checked {
    gcloud.cmd run deploy ows-billing-guard "--image=$image" "--region=$Region" "--service-account=$guardAccount" "--set-env-vars=GUARDED_PROJECT=$project" --no-allow-unauthenticated --min-instances=0 --max-instances=1 --cpu=1 --memory=256Mi --cpu-throttling --timeout=60s
} 'deploy billing guard'
Invoke-Checked {
    gcloud.cmd run services add-iam-policy-binding ows-billing-guard "--region=$Region" "--member=serviceAccount:$pushAccount" --role=roles/run.invoker '--format=none'
} 'allow budget messages to reach the guard'

$topic = "projects/$project/topics/ows-budget"
if (-not (Test-Command { gcloud.cmd pubsub topics describe ows-budget })) {
    Invoke-Checked { gcloud.cmd pubsub topics create ows-budget } 'create topic'
}
$url = gcloud.cmd run services describe ows-billing-guard "--region=$Region" '--format=value(status.url)'
if (-not $url) { throw 'Could not read the billing guard URL.' }
if (-not (Test-Command { gcloud.cmd pubsub subscriptions describe ows-budget-push })) {
    Invoke-Checked {
        gcloud.cmd pubsub subscriptions create ows-budget-push --topic=ows-budget "--push-endpoint=$url" "--push-auth-service-account=$pushAccount" --ack-deadline=60 --expiration-period=never
    } 'create subscription'
}

$account = (gcloud.cmd billing projects describe $project '--format=value(billingAccountName)') -replace '^billingAccounts/', ''
$existing = gcloud.cmd billing budgets list "--billing-account=$account" '--filter=displayName=ows-budget' '--format=value(name)'
if ($LASTEXITCODE -ne 0) { throw 'Could not list budgets.' }
if ($existing) {
    Invoke-Checked { gcloud.cmd billing budgets update $existing "--budget-amount=$($settings['BUDGET_AMOUNT'])" --credit-types-treatment=exclude-all-credits --clear-threshold-rules "--add-threshold-rule=percent=$warningPercent" --add-threshold-rule=percent=1.0 } 'update budget'
} else {
    Invoke-Checked {
        gcloud.cmd billing budgets create "--billing-account=$account" --display-name=ows-budget "--budget-amount=$($settings['BUDGET_AMOUNT'])" "--filter-projects=projects/$project" --credit-types-treatment=exclude-all-credits "--threshold-rule=percent=$warningPercent" --threshold-rule=percent=1.0 "--notifications-rule-pubsub-topic=$topic"
    } 'create budget'
}
Write-Host 'Billing guard is set up.' -ForegroundColor Green
