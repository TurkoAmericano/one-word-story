# Deploying to Google Cloud

| Part | Service |
|---|---|
| Frontend | Firebase Hosting |
| API | Cloud Run (at most one instance, scales to zero) |
| Database | Neon |
| Billing shutoff | Budget, Pub/Sub and a small Cloud Run service |

This is designed to stay within the free limits at hobby traffic. Usage above
them is billed to your Google Cloud billing account.

## First-time setup

You need Node.js, Docker Desktop (running) and the
[Google Cloud CLI](https://cloud.google.com/sdk/docs/install).

1. Create a project at [console.cloud.google.com](https://console.cloud.google.com)
   and link a billing account to it.
   Then add it at [console.firebase.google.com](https://console.firebase.google.com)
   with **Add Firebase to Google Cloud project**. The first time has to be done
   there, to accept Firebase's terms.
2. Create a free [Neon](https://neon.com) project in AWS Europe (London), which
   is close to the API's region (Belgium). Copy its connection string.
3. Choose an email provider and get its SMTP details. For Gmail, use
   `smtp.gmail.com`, port `587` and an
   [app password](https://myaccount.google.com/apppasswords).
4. Copy `deploy/gcp/.env.example` to `deploy/gcp/.env` and fill it in. Git
   ignores this file. Don't commit or share it.
5. Sign in. The second command is for the Firebase CLI. Tick every permission
   on the consent page:

   ```powershell
   gcloud auth login
   gcloud auth application-default login
   ```

## Deploy

From the repository root, set up the billing shutoff first, then deploy:

```powershell
powershell -ExecutionPolicy Bypass -File deploy\gcp\setup-billing-guard.ps1
powershell -ExecutionPolicy Bypass -File deploy\gcp\deploy.ps1
```

Run `deploy.ps1` again to publish any update. It runs new migrations before
switching to the new version.

## The billing shutoff

Google emails a warning when the month's spending passes `WARNING_AMOUNT`.
Both amounts count usage before credits, so free trial credit doesn't hide it.

When spending passes `BUDGET_AMOUNT`, the guard disconnects billing from the
project. **This takes the site offline**, and Google may delete resources if
billing stays disconnected. The database is on Neon, so it isn't affected.

Billing data can arrive hours late, so spending can go somewhat over the budget
before the shutoff runs.

To bring the site back, find out what caused the charge, then link the billing
account again under **Billing > Account management** in the Google Cloud
console. If the month's spending is still over the budget, raise the budget
first or the guard will disconnect billing again.

## Troubleshooting

```powershell
gcloud run services logs read ows-backend --region europe-west1 --project <project id>
```
