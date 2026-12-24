#!/bin/bash
# Run once, in Google Cloud Shell, by the owner of the project. It lets this repository's main branch publish Cadence without a stored key:
# a robot account that may only publish the site, the database rules and the indexes, and that only this repository can use.
set -e
P=cadence-today; REPO=Padmanabh-R-Das/cadence; SA=publisher@$P.iam.gserviceaccount.com
N=$(gcloud projects describe $P --format='value(projectNumber)')
gcloud services enable iam.googleapis.com iamcredentials.googleapis.com sts.googleapis.com firebasehosting.googleapis.com firebaserules.googleapis.com cloudresourcemanager.googleapis.com serviceusage.googleapis.com --project $P
gcloud iam service-accounts create publisher --display-name='Publishes Cadence from GitHub' --project $P 2>/dev/null || true
sleep 8
for R in firebasehosting.admin firebaserules.admin datastore.indexAdmin firebase.viewer serviceusage.serviceUsageConsumer; do gcloud projects add-iam-policy-binding $P --member=serviceAccount:$SA --role=roles/$R --condition=None -q >/dev/null; echo "role $R"; done
gcloud iam workload-identity-pools create github --location=global --display-name=GitHub --project $P 2>/dev/null || true
gcloud iam workload-identity-pools providers create-oidc cadence --location=global --workload-identity-pool=github --issuer-uri=https://token.actions.githubusercontent.com \
  --attribute-mapping=google.subject=assertion.sub,attribute.repository=assertion.repository \
  --attribute-condition="assertion.repository=='$REPO' && assertion.ref=='refs/heads/main'" --project $P 2>/dev/null || true
gcloud iam service-accounts add-iam-policy-binding $SA --role=roles/iam.workloadIdentityUser --member=principalSet://iam.googleapis.com/projects/$N/locations/global/workloadIdentityPools/github/attribute.repository/$REPO --project $P -q >/dev/null
echo READY
