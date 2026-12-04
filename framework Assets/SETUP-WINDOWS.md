# Playwright Workspace Setup Guide — Windows

This guide walks you through setting up the Data-Driven Playwright POM framework on a Windows machine using PowerShell.

## 1. Prerequisites
Ensure you have **Node.js LTS (v20 or higher)** installed. Download the official `.msi` package from [nodejs.org](https://nodejs.org/). Make sure to check the box to **"Add to PATH"** during your installation setup.

To check if Node.js and npm are available in your system path, open **PowerShell** and run:
```powershell
node -v
npm -v
```

## 2. Framework Creation Steps

### Step 1: Install Repository Dependencies
From the repository root, install the pinned dependencies and Playwright browser:
```powershell
npm ci
npx playwright install chromium
```

### Step 2: Add an Application
Each application gets its own folder under `UI-applications/` (up to ten). Use `sample-app` as the template for the expected config, fixtures, pages, data, and tests structure. Set its `paths`, suite/environment map, and base URLs in `config/application.json`.

For a new application, create its directories like this:
```powershell
New-Item -ItemType Directory -Force -Path "UI-applications\my-app\config", "UI-applications\my-app\fixtures", "UI-applications\my-app\pages", "UI-applications\my-app\test-data", "UI-applications\my-app\tests"
```

## 3. Execution Commands
* **Run Smoke:** `npm run test:smoke -- --application my-app`
* **Run in interactive UI Mode:** `$env:APPLICATION="my-app"; npx playwright test --ui`
* **Generate the app's suite matrix:** `npm run matrix:generate -- --application my-app`
* **Reports and traces:** `UI-artifacts\my-app\`
