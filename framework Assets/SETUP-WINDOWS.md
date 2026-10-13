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

### Step 1: Create the Project Directory
Open **PowerShell** (as Administrator is recommended to avoid permission restrictions) and execute:
```powershell
mkdir playwright-excel-framework
cd playwright-excel-framework
```

### Step 2: Initialize Playwright Engine
Run the native Playwright initializer inside your active directory location:
```powershell
npm init playwright@latest
```
**Select the following configuration prompts:**
* Choose **JavaScript**
* Where to put your end-to-end tests: **tests**
* Add a GitHub Actions workflow? **false**
* Install Playwright browsers? **true**

### Step 3: Install Excel Support
Install the SheetJS framework dependency:
```powershell
npm install xlsx
```

### Step 4: Generate Page Object and Data Directories
Execute the `New-Item` utility to create the decoupled architecture structure safely on Windows:
```powershell
New-Item -ItemType Directory -Force -Path "src\pages", "src\utils", "src\test-data"
```

## 3. Execution Commands
* **Run all tests:** `npx playwright test`
* **Run in interactive UI Mode:** `npx playwright test --ui`
* **View execution HTML reports:** `npx playwright show-report`
