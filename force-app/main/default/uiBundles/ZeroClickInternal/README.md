# React Internal App

An internal React template for the Salesforce platform. Includes an Agentforce conversation client and global search; intended for internal (non-Experience Cloud) deployment. Built with React, Vite, TypeScript, and Tailwind/shadcn.

For project-level details (metadata, deploy), see the [project README](../../../../../../README.md).

## Prerequisites

```bash
npm install
```

## Run (development)

```bash
npm run dev
```

Starts the Vite dev server (default: http://localhost:5173).

## Build

```bash
npm run build
```

Writes the production bundle to `dist/` inside the UI Bundle folder.

## Test

```bash
npm test
```

Runs the unit test suite (Vitest).

## CSV Lead Import

The CSV Lead Import page calls the authenticated Apex REST adapter in
`CSVImportRestController`, which delegates import, job-history, and status
requests to the existing `CSVImportController` and `CSVLeadBatch`. Users need
the `ZeroClickInternal_Access` permission set for Apex class access and the
existing `Export_Import_CSV` custom permission to import. Assign that custom
permission only to authorized users; the access permission set does not grant
it.

The existing batch parser reads physical lines, so CSV values containing
embedded line breaks are previewable but cannot be imported. Commas and
escaped quotes are supported.

Build the UI Bundle, then deploy only its metadata and the CSV-related Apex and
permission-set metadata from the repository root:

```powershell
Push-Location force-app/main/default/uiBundles/ZeroClickInternal
npm run build
Pop-Location

sf project deploy start --metadata ApexClass:CSVImportController --metadata ApexClass:CSVImportControllerTest --metadata ApexClass:CSVUtils --metadata ApexClass:CSVUtilsTest --metadata ApexClass:CSVImportRestController --metadata ApexClass:CSVImportRestControllerTest --metadata PermissionSet:ZeroClickInternal_Access --metadata UIBundle:ZeroClickInternal --test-level RunSpecifiedTests --tests CSVImportRestControllerTest --tests CSVImportControllerTest --tests CSVUtilsTest --tests CSVLeadBatchTest --target-org <alias>
```

Replace `<alias>` with the target org alias. This does not deploy or modify the
existing LWC.
